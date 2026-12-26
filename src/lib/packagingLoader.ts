import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type { Loader } from "astro/loaders";
import { glob } from "astro/loaders";
import type { PackagingStore } from "./packagingStore";

/** Mirrors the stored bags into `dir`. A file's folder is named after its
 *  etag, so a build only downloads what changed since the cached one. `dir`
 *  is left alone until every download has worked. */
export async function syncUploads(
	store: PackagingStore,
	dir: string,
): Promise<void> {
	const files = await store.list();
	const byName = new Map(files.map((file) => [file.name, file]));
	const wanted = new Map<string, string>();
	for (const { name, etag } of files) {
		if (!name.endsWith(".json")) continue;
		const photo = byName.get(name.replace(/\.json$/, ".webp"));
		// The photo is written first and removed last, so this is only half a bag.
		if (!photo) continue;
		const folder = `${etag}-${photo.etag}`.replace(/[^\w-]/g, "");
		wanted.set(folder, name);
	}

	await mkdir(dir, { recursive: true });
	const cached = new Set(await readdir(dir));
	const downloads: {
		folder: string;
		files: [name: string, body: Uint8Array][];
	}[] = [];
	for (const [folder, name] of wanted) {
		if (cached.has(folder)) continue;
		const photoName = name.replace(/\.json$/, ".webp");
		const [bag, photo] = await Promise.all([
			store.read(name),
			store.read(photoName),
		]);
		// Removed since it was listed.
		if (!bag || !photo) continue;
		downloads.push({
			folder,
			files: [
				[photoName, photo],
				[name, bag],
			],
		});
	}

	for (const folder of cached)
		if (!wanted.has(folder)) await rm(`${dir}/${folder}`, { recursive: true });
	for (const { folder, files } of downloads) {
		await mkdir(`${dir}/${folder}`);
		for (const [name, body] of files)
			await writeFile(`${dir}/${folder}/${name}`, body);
	}
}

/** Falls back to the last build's bags when the store cannot be reached, so
 *  an outage does not hold up the rest of the site. Without any, it throws
 *  rather than publish the page with bags missing. */
export async function syncOrReuse(
	store: PackagingStore,
	dir: string,
	warn: (message: string) => void,
): Promise<void> {
	try {
		await syncUploads(store, dir);
	} catch (error) {
		const saved = await readdir(dir).catch(() => []);
		if (saved.length === 0) throw error;
		warn(`Storage failed (${error}). Reusing ${saved.length} saved bags.`);
	}
}

/** Bags added from Cubby. Without a connected store, such as in local builds
 *  and CI, there are none. */
export function packagingUploads(store: PackagingStore): Loader {
	return {
		name: "packaging-uploads",
		async load(context) {
			if (!process.env.BLOB_STORE_ID) {
				context.store.clear();
				return;
			}
			// Vercel keeps cacheDir between builds.
			const base = new URL("packaging-uploads/", context.config.cacheDir);
			await syncOrReuse(
				store,
				fileURLToPath(base).replace(/\/$/, ""),
				(message) => context.logger.warn(message),
			);
			await glob({
				base,
				pattern: "*/*.json",
				generateId: ({ entry }) => entry.replace(/^.*\/|\.json$/g, ""),
			}).load(context);
		},
	};
}
