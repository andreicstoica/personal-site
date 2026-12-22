import type { ComponentMeta } from "../../lib/componentMeta";

export const mediaGalleryMeta = {
	component: "MediaGallery",
	whenNotToUse: [
		{
			when: "Inside a .svelte component",
			why: "MediaGallery resolves assets with build-time astro:assets and sharp.",
			instead: "<ImageGallery> with pre-resolved GalleryMedia[] props",
		},
		{
			when: "A single non-inspectable decorative image",
			why: "MediaGallery adds a horizontal scroll-snap strip and fullscreen lightbox.",
			instead: "<img> or Astro <Image>",
		},
	],
	aliases: ["photo strip", "lightbox gallery"],
	allowedClasses: [],
	allowedStyles: [],
	example:
		'<MediaGallery images={images} experienceName={title} variant="desktop" />',
} satisfies ComponentMeta;
