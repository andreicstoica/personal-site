import type { ComponentMeta } from "../../lib/componentMeta";

export const iconAstroMeta = {
	component: "Icon",
	whenNotToUse: [
		{
			when: "Inside an interactive .svelte component",
			why: "Astro components cannot be imported into Svelte templates.",
			instead: "<Icon> from src/components/ui/Icon.svelte",
		},
		{
			when: "Multi-color art or custom illustrations",
			why: "Icon only renders single-color 24x24 pixelarticons via currentColor.",
			instead: "Dedicated component or inline <svg>",
		},
	],
	aliases: ["pixelarticon", "glyph"],
	allowedStyles: [],
	example: '<Icon name={link.icon} class="size-5 mr-2" />',
} satisfies ComponentMeta;
