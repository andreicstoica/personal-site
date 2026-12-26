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
		{
			when: "A grid of captioned photos",
			why: "MediaGallery makes one uncropped 400px-high thumbnail; the grid needs cropped ones in several widths.",
			instead: '<ImageGallery variant="grid"> with thumbnailSrcset and caption',
		},
	],
	aliases: ["photo strip", "lightbox gallery"],
	allowedClasses: [],
	allowedStyles: [],
	example:
		'<MediaGallery images={images} experienceName={title} variant="desktop" />',
} satisfies ComponentMeta;
