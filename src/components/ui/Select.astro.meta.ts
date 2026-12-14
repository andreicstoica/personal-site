import type { ComponentMeta } from "../../lib/componentMeta";

export const selectAstroMeta = {
	component: "Select",
	whenNotToUse: [
		{
			when: "Fewer than 3 mutually exclusive view modes shown inline",
			why: "A segmented control lets users see all options without opening a native menu.",
			instead: "Segmented button group",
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
