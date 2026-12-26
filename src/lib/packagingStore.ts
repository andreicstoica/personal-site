import { del, get, list, put } from "@vercel/blob";

const PREFIX = "packaging/";

export interface StoredFile {
	/** File name without the folder, such as `<id>.json`. */
	name: string;
	/** Changes whenever the content does. */
	etag: string;
	uploadedAt: Date;
}

export interface PackagingStore {
	list(): Promise<StoredFile[]>;
	read(name: string): Promise<Uint8Array | null>;
	write(name: string, body: Buffer | string, type: string): Promise<void>;
	remove(names: string[]): Promise<void>;
}

/** The private Vercel Blob store. On Vercel the SDK signs in with the
 *  project's own short-lived token, so there is no key to configure. */
export const blobStore: PackagingStore = {
	async list() {
		const files: StoredFile[] = [];
		let cursor: string | undefined;
		do {
			const page = await list({ prefix: PREFIX, cursor });
			for (const { pathname, etag, uploadedAt } of page.blobs)
				files.push({ name: pathname.slice(PREFIX.length), etag, uploadedAt });
			cursor = page.hasMore ? page.cursor : undefined;
		} while (cursor);
		return files;
	},
	async read(name) {
		// The CDN can serve a replaced file for another minute.
		const file = await get(PREFIX + name, {
			access: "private",
			useCache: false,
		});
		if (!file?.stream) return null;
		return new Uint8Array(await new Response(file.stream).arrayBuffer());
	},
	async write(name, body, type) {
		await put(PREFIX + name, body, {
			access: "private",
			allowOverwrite: true,
			contentType: type,
		});
	},
	async remove(names) {
		await del(names.map((name) => PREFIX + name));
	},
};
