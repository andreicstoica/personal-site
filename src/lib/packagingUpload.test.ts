import { describe, expect, test } from "bun:test";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { processFrom, roasterName } from "./packagingFilters";
import { syncOrReuse, syncUploads } from "./packagingLoader";
import type { PackagingStore } from "./packagingStore";
import { DAILY_UPLOADS, handlePackaging } from "./packagingUpload";

const SECRET = "test-secret";

function memoryStore() {
	const files = new Map<
		string,
		{ body: Uint8Array; etag: string; uploadedAt: Date }
	>();
	const reads: string[] = [];
	let version = 0;
	const store: PackagingStore = {
		list: async () =>
			[...files].map(([name, { etag, uploadedAt }]) => ({
				name,
				etag,
				uploadedAt,
			})),
		read: async (name) => {
			reads.push(name);
			return files.get(name)?.body ?? null;
		},
		write: async (name, body) => {
			version += 1;
			files.set(name, {
				body: new Uint8Array(Buffer.from(body)),
				etag: `"v${version}"`,
				uploadedAt: new Date(),
			});
		},
		remove: async (names) => {
			for (const name of names) files.delete(name);
		},
	};
	return { store, files, reads };
}

const photo = (
	await sharp({
		create: { width: 1200, height: 2000, channels: 3, background: "#a63" },
	})
		.withExif({ IFD0: { Copyright: "private" } })
		.jpeg()
		.toBuffer()
).toString("base64");

const bag = {
	id: "bean-0001",
	photo,
	added: "2026-12-26",
	roaster: "La Cabra",
	name: "El Vergel",
	roasterCountry: "USA",
	country: "Colombia & Ethiopia",
	region: "Tolima",
	processing: "Washed anaerobic",
	variety: ["Pink Bourbon"],
	altitude: [1550, 1750],
};

function call(
	store: PackagingStore,
	body: unknown,
	{ method = "POST", secret = SECRET, rebuilding = true } = {},
) {
	return handlePackaging(
		new Request("https://example.test/api/packaging", {
			method,
			headers: { authorization: `Bearer ${secret}` },
			body: JSON.stringify(body),
		}),
		{ store, secret: SECRET, rebuild: async () => rebuilding },
	);
}

describe("handlePackaging", () => {
	test("stores a small WebP without metadata and the bag's facts", async () => {
		const { store, files } = memoryStore();
		const response = await call(store, bag);
		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ id: bag.id, rebuilding: true });

		const stored = files.get("bean-0001.webp")?.body;
		const image = await sharp(stored).metadata();
		expect(image).toMatchObject({ format: "webp", width: 960, height: 1600 });
		expect(image.exif).toBeUndefined();

		const facts = JSON.parse(
			Buffer.from(files.get("bean-0001.json")?.body ?? []).toString(),
		);
		expect(facts).toMatchObject({
			maker: "La Cabra",
			roasterCountry: "United States",
			origins: ["Colombia", "Ethiopia"],
			process: "experimental",
			varietals: ["Pink Bourbon"],
			added: "2026-12-26",
			label: { region: "Tolima", altitude: [1550, 1750] },
		});
	});

	test("stores a roaster's short name", async () => {
		const { store, files } = memoryStore();
		await call(store, { ...bag, roaster: "Proud Mary Coffee Roasters" });
		const facts = JSON.parse(
			Buffer.from(files.get("bean-0001.json")?.body ?? []).toString(),
		);
		expect(facts.maker).toBe("Proud Mary");
	});

	test("turns away a wrong password before touching the store", async () => {
		const { store, files } = memoryStore();
		expect((await call(store, bag, { secret: "guess" })).status).toBe(401);
		expect(files.size).toBe(0);
	});

	test("rejects ids that could leave the folder, and files that are not photos", async () => {
		const { store, files } = memoryStore();
		expect((await call(store, { ...bag, id: "../../etc/x" })).status).toBe(400);
		const notPhoto = Buffer.from("<svg/>").toString("base64");
		expect((await call(store, { ...bag, photo: notPhoto })).status).toBe(400);
		expect(files.size).toBe(0);
	});

	test("stops after the daily limit", async () => {
		const { store } = memoryStore();
		for (let i = 0; i < DAILY_UPLOADS; i++)
			await store.write(`bean-${i}.json`, "{}", "application/json");
		expect((await call(store, bag)).status).toBe(429);
	});

	test("removes the bag and its photo", async () => {
		const { store, files } = memoryStore();
		await call(store, bag);
		const response = await call(store, { id: bag.id }, { method: "DELETE" });
		expect(response.status).toBe(200);
		expect(files.size).toBe(0);
	});

	test("still keeps the bag when the rebuild cannot start", async () => {
		const { store, files } = memoryStore();
		const response = await call(store, bag, { rebuilding: false });
		expect(await response.json()).toEqual({ id: bag.id, rebuilding: false });
		expect(files.size).toBe(2);
	});
});

test("syncUploads downloads only what changed and drops removed bags", async () => {
	const dir = await mkdtemp(join(tmpdir(), "packaging-"));
	try {
		const { store, reads } = memoryStore();
		await call(store, bag);
		await store.write("orphan-01.webp", "x", "image/webp");

		await syncUploads(store, dir);
		const [folder] = await readdir(dir);
		expect((await readdir(join(dir, folder ?? ""))).sort()).toEqual([
			"bean-0001.json",
			"bean-0001.webp",
		]);
		expect(reads).toHaveLength(2);

		await syncUploads(store, dir);
		expect(reads).toHaveLength(2);

		await call(store, { ...bag, name: "Renamed" });
		await syncUploads(store, dir);
		const [renamed, ...rest] = await readdir(dir);
		expect(rest).toEqual([]);
		const saved = await readFile(join(dir, renamed ?? "", "bean-0001.json"));
		expect(JSON.parse(saved.toString()).name).toBe("Renamed");

		await call(store, { id: bag.id }, { method: "DELETE" });
		await syncUploads(store, dir);
		expect(await readdir(dir)).toEqual([]);
	} finally {
		await rm(dir, { recursive: true });
	}
});

test("an unreachable store reuses the saved bags, and fails without any", async () => {
	const dir = await mkdtemp(join(tmpdir(), "packaging-"));
	try {
		const { store } = memoryStore();
		const down: PackagingStore = {
			...store,
			list: () => Promise.reject(new Error("suspended")),
		};
		const warnings: string[] = [];
		const warn = (message: string) => warnings.push(message);
		await expect(syncOrReuse(down, dir, warn)).rejects.toThrow("suspended");

		await call(store, bag);
		await syncOrReuse(store, dir, warn);
		const saved = await readdir(dir);
		await syncOrReuse(down, dir, warn);
		expect(await readdir(dir)).toEqual(saved);

		// A failed download must not cost the copy it was replacing.
		await call(store, { ...bag, name: "Renamed" });
		const flaky = { ...store, read: () => Promise.reject(new Error("503")) };
		await syncOrReuse(flaky, dir, warn);
		expect(await readdir(dir)).toEqual(saved);
		expect(warnings).toHaveLength(2);
	} finally {
		await rm(dir, { recursive: true });
	}
});

test("roasterName shortens only the listed roasters", () => {
	expect(roasterName("Valor Coffee")).toBe("Valor");
	expect(roasterName(" PROUD MARY  coffee roasters ")).toBe("Proud Mary");
	for (const name of [
		"Valor",
		"Coffee Collective",
		"Nagasawa Coffee",
		"Thoughtful Coffee",
	])
		expect(roasterName(name)).toBe(name);
});

test("processFrom sorts label wording into the filters", () => {
	expect(processFrom("Fully Washed")).toBe("washed");
	expect(processFrom("Natural Anaerobic")).toBe("experimental");
	expect(processFrom("Red Honey")).toBe("honey");
	expect(processFrom("Unwashed")).toBe("natural");
	expect(processFrom("Wet hulled")).toBeUndefined();
	expect(processFrom(undefined)).toBeUndefined();
});
