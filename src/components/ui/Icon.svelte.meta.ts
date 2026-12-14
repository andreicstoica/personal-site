import type { ComponentMeta } from "../../lib/componentMeta";

export const iconSvelteMeta = {
	component: "Icon",
	whenNotToUse: [
		{
			when: "Inside an .astro page or component",
			why: "Hydrates a Svelte island for a static SVG; ESLint already forbids importing Icon.svelte in Astro files.",
			instead: "<Icon> from src/components/ui/Icon.astro",
		},
		{
			when: "Multi-color art or custom illustrations (e.g. BeosIcon, CrossStitch)",
			why: "Icon only renders single-color 24x24 pixelarticons via currentColor.",
			instead: "Dedicated component or inline <svg>",
		},
	],
	aliases: ["pixelarticon", "glyph"],
	allowedStyles: [],
	example: '<Icon name="arrow-up" class="size-4" />',
} satisfies ComponentMeta;
