import type { APIRoute } from "astro";
import { blobStore } from "../../lib/packagingStore";
import { handlePackaging } from "../../lib/packagingUpload";

export const prerender = false;

async function rebuild(): Promise<boolean> {
	const hook = process.env.PACKAGING_DEPLOY_HOOK;
	if (!hook) return false;
	try {
		const response = await fetch(hook, {
			method: "POST",
			signal: AbortSignal.timeout(8000),
		});
		if (!response.ok) console.error("Deploy hook answered", response.status);
		return response.ok;
	} catch {
		// The error can carry the hook's URL, which is a secret.
		console.error("Deploy hook could not be reached");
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
