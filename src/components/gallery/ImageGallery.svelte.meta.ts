import type { ComponentMeta } from "../../lib/componentMeta";

export const imageGalleryMeta = {
	component: "ImageGallery",
	whenNotToUse: [
		{
			when: "Directly from an .astro page or component, except the captioned grid variant",
			why: "Skips build-time thumbnail generation, dimension lookup, and video poster pairing. PackagingShelf.astro does its own for the grid.",
			instead: "<MediaGallery>",
		},
	],
	aliases: ["lightbox", "carousel"],
	allowedClasses: [],
	allowedStyles: [],
	example:
		"<ImageGallery client:visible images={validImages} experienceName={experienceName} variant={variant} />",
} satisfies ComponentMeta;
