import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "astro/zod";
import sharp from "sharp";
import { processFrom, roasterName } from "./packagingFilters";
import type { PackagingStore } from "./packagingStore";

/** Caps what a leaked password could add. */
export const DAILY_UPLOADS = 30;
/** Cubby sends one photo of at most 340 KB, a third more as base64. */
const MAX_BODY_CHARS = 1_000_000;
const DAY_MS = 24 * 60 * 60 * 1000;

const text = (max: number) => z.string().trim().min(1).max(max);
const id = z.string().regex(/^[A-Za-z0-9-]{8,64}$/);

const uploadSchema = z.object({
	/** Cubby's id for the coffee. Sending it again replaces the bag. */
	id,
	/** A base64 JPEG. */
	photo: z.base64().min(1),
	/** The day where Cubby runs, which can differ from the server's. */
	added: z.iso.date(),
	roaster: text(160),
	name: text(160),
	roasterCountry: text(80).optional(),
	country: text(160).optional(),
	region: text(160).optional(),
	producer: text(160).optional(),
	processing: text(160).optional(),
	variety: z.array(text(80)).max(12).default([]),
	altitude: z.tuple([z.number().int(), z.number().int()]).optional(),
	roastLevel: text(80).optional(),
	species: text(80).optional(),
	decaf: z.boolean().optional(),
	tastingNotes: text(400).optional(),
});

const COUNTRY_NAMES: Record<string, string> = {
	us: "United States",
	usa: "United States",
	"united states of america": "United States",
	uk: "United Kingdom",
	"great britain": "United Kingdom",
	england: "United Kingdom",
	scotland: "United Kingdom",
	"the netherlands": "Netherlands",
};

/** One spelling per country, so the filters do not list it twice. */
function countryName(country: string): string {
	const key = country.toLowerCase().replaceAll(".", "").trim();
	return COUNTRY_NAMES[key] ?? country.trim();
}

/** A blend's label lists several countries in one string. */
function originCountries(country: string | undefined): string[] {
	const names = (country ?? "")
		.split(/[,/;&+]|\band\b/i)
		.map((name) => name.trim())
		.filter(Boolean);
	return [...new Set(names.map(countryName))];
}

/** Matches the archive's photos, and drops all metadata. */
async function compressPhoto(base64: string): Promise<Buffer | null> {
	try {
		const image = sharp(Buffer.from(base64, "base64"), {
			limitInputPixels: 25_000_000,
		});
		if ((await image.metadata()).format !== "jpeg") return null;
		return await image
			.rotate()
			.resize({
				width: 1600,
				height: 1600,
				fit: "inside",
				withoutEnlargement: true,
			})
			.webp({ quality: 75, effort: 6 })
			.toBuffer();
	} catch {
		return null;
	}
}

function json(body: unknown, status = 200): Response {
	return Response.json(body, { status });
}

const digest = (value: string) => createHash("sha256").update(value).digest();

function isAuthorized(request: Request, secret: string): boolean {
	const sent = request.headers.get("authorization") ?? "";
	return timingSafeEqual(digest(sent), digest(`Bearer ${secret}`));
}

export interface PackagingApi {
	store: PackagingStore;
	secret: string;
	/** Starts a site build. Resolves to whether one was started. */
	rebuild(): Promise<boolean>;
}

/** POST adds or replaces a bag, DELETE removes one. */
export async function handlePackaging(
	request: Request,
	{ store, secret, rebuild }: PackagingApi,
): Promise<Response> {
	if (!isAuthorized(request, secret))
		return json({ error: "The archive password is wrong." }, 401);

	const body = await request.text();
	if (body.length > MAX_BODY_CHARS)
		return json({ error: "The photo is too large." }, 413);
	let raw: unknown;
	try {
		raw = JSON.parse(body);
	} catch {
		return json({ error: "Invalid JSON body." }, 400);
	}

	if (request.method === "DELETE") {
		const parsed = z.object({ id }).safeParse(raw);
		if (!parsed.success) return json({ error: "Invalid bag id." }, 400);
		await store.remove([`${parsed.data.id}.json`, `${parsed.data.id}.webp`]);
		return json({ id: parsed.data.id, rebuilding: await rebuild() });
	}

	const parsed = uploadSchema.safeParse(raw);
	if (!parsed.success) {
		const fields = parsed.error.issues.map((issue) => issue.path.join("."));
		return json({ error: `Check these fields: ${fields.join(", ")}.` }, 400);
	}
	const { photo, ...bag } = parsed.data;

	const dayAgo = Date.now() - DAY_MS;
	const today = (await store.list()).filter(
		({ name, uploadedAt }) =>
			name.endsWith(".json") && uploadedAt.getTime() > dayAgo,
	);
	if (today.length >= DAILY_UPLOADS)
		return json({ error: "Too many bags added today." }, 429);

	const webp = await compressPhoto(photo);
	if (!webp) return json({ error: "The photo is not a readable JPEG." }, 400);

	const entry = {
		kind: "coffee",
		maker: roasterName(bag.roaster),
		name: bag.name,
		roasterCountry: bag.roasterCountry && countryName(bag.roasterCountry),
		origins: originCountries(bag.country),
		process: processFrom(bag.processing),
		varietals: bag.variety,
		photo: `./${bag.id}.webp`,
		added: bag.added,
		// Kept as Cubby sent them. The page does not show these yet.
		label: {
			region: bag.region,
			producer: bag.producer,
			processing: bag.processing,
			altitude: bag.altitude,
			roastLevel: bag.roastLevel,
			species: bag.species,
			decaf: bag.decaf,
			tastingNotes: bag.tastingNotes,
		},
	};
	// The JSON goes last: a photo on its own is ignored.
	await store.write(`${bag.id}.webp`, webp, "image/webp");
	await store.write(
		`${bag.id}.json`,
		JSON.stringify(entry),
		"application/json",
	);
	return json({ id: bag.id, rebuilding: await rebuild() });
}
