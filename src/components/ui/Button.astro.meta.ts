import type { ComponentMeta } from "../../lib/componentMeta";

export const buttonAstroMeta = {
	component: "Button",
	whenNotToUse: [
		{
			when: "Inline text links inside prose",
			why: "Inline links use the global dotted underline style instead of a boxed control.",
			instead: "<a>",
		},
		{
			when: "Inside an interactive .svelte island",
			why: "Astro components cannot be imported into Svelte templates.",
			instead:
				"Native <button> styled in the island with --color-primary fill and --color-text-on-primary text",
		},
	],
	limits: {
		maxLabelChars: 32,
		maxPerView: { prop: "variant", value: "primary", max: 1 },
	},
	aliases: ["CTA", "action button", "link button"],
	allowedStyles: [],
	example:
		'<Button variant="primary" href="/projects/refract">Open project</Button>',
} satisfies ComponentMeta;
