import type { ComponentMeta } from "../../lib/componentMeta";

export const imageGalleryMeta = {
	component: "ImageGallery",
	whenNotToUse: [
		{
			when: "Directly from an .astro page or component",
			why: "Skips build-time thumbnail generation, dimension lookup, and video poster pairing.",
			instead: "<MediaGallery>",
		},
	],
	aliases: ["lightbox", "carousel"],
	allowedStyles: [],
	example:
		"<ImageGallery client:visible images={validImages} experienceName={experienceName} variant={variant} />",
} satisfies ComponentMeta;
