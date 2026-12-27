import type { APIRoute } from "astro";
import { blobStore } from "../../lib/packagingStore";
import { handlePackaging } from "../../lib/packagingUpload";

export const prerender = false;

/**
 * Vercel can be slow to answer the hook. Cubby gives up on the whole
 * upload after 30 s, so this leaves room for storing the bag.
 */
const HOOK_TIMEOUT_MS = 20_000;

async function rebuild(): Promise<boolean> {
	const hook = process.env.PACKAGING_DEPLOY_HOOK;
	if (!hook) return false;
	try {
		const response = await fetch(hook, {
			method: "POST",
			signal: AbortSignal.timeout(HOOK_TIMEOUT_MS),
		});
		if (!response.ok) console.error("Deploy hook answered", response.status);
		return response.ok;
	} catch (error) {
		// Log only the kind: the error can carry the hook's URL, a secret.
		// After a timeout the build may still start, but nothing confirms it.
		const timedOut = error instanceof Error && error.name === "TimeoutError";
		console.error(
			timedOut ? "Deploy hook timed out" : "Deploy hook could not be reached",
		);
		return false;
	}
}

const handle: APIRoute = ({ request }) => {
	const secret = process.env.PACKAGING_UPLOAD_SECRET;
	// Previews share the store, so only the live site may change it.
	if (process.env.VERCEL_ENV !== "production" || !secret)
		return new Response(null, { status: 404 });
	return handlePackaging(request, { store: blobStore, secret, rebuild });
};

export const POST = handle;
export const DELETE = handle;
