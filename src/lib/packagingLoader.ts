import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type { Loader } from "astro/loaders";
import { glob } from "astro/loaders";
import type { PackagingStore } from "./packagingStore";

/** Mirrors the stored bags into `dir`. A file's folder is named after its
 *  etag, so a build only downloads what changed since the cached one. */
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
	for (const folder of cached)
		if (!wanted.has(folder)) await rm(`${dir}/${folder}`, { recursive: true });

	for (const [folder, name] of wanted) {
		if (cached.has(folder)) continue;
		const photoName = name.replace(/\.json$/, ".webp");
		const [bag, photo] = await Promise.all([
			store.read(name),
			store.read(photoName),
		]);
		// Removed since it was listed.
		if (!bag || !photo) continue;
		await mkdir(`${dir}/${folder}`);
		await writeFile(`${dir}/${folder}/${photoName}`, photo);
		await writeFile(`${dir}/${folder}/${name}`, bag);
	}
}

/** Bags added from Cubby. Without a connected store, such as in local builds
 *  and CI, there are none. On Vercel an unreachable store fails the build, so
 *  the live page keeps its bags. */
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
			await syncUploads(store, fileURLToPath(base).replace(/\/$/, ""));
			await glob({
				base,
				pattern: "*/*.json",
				generateId: ({ entry }) => entry.replace(/^.*\/|\.json$/g, ""),
			}).load(context);
		},
	};
}
