import type { ComponentMeta } from "../../lib/componentMeta";

export const selectAstroMeta = {
	component: "Select",
	whenNotToUse: [
		{
			when: "A filter with room to show every option on one line, such as above a list",
			why: "Visible options show what the list holds and take one tap, not two.",
			instead: "<FilterBar>",
		},
		{
			when: "Inside an interactive .svelte component (e.g. WeatherLab)",
			why: "Astro components cannot be imported into Svelte templates.",
			instead:
				"Native <select> styled with --color-divider and --color-bg-primary",
		},
	],
	aliases: ["dropdown", "filter select"],
	allowedStyles: [],
	example:
		'<Select id="typeFilter" ariaLabel="Filter experience by type"><option value="">all</option></Select>',
} satisfies ComponentMeta;
