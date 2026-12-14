import type { ComponentMeta } from "../../lib/componentMeta";

export const selectAstroMeta = {
	component: "Select",
	whenNotToUse: [
		{
			when: "Fewer than 3 mutually exclusive view modes shown inline",
			why: "A segmented control lets users see all options without opening a native menu.",
			instead: "Segmented button group",
		},
	],
	aliases: ["dropdown", "filter select"],
	allowedStyles: [],
	example:
		'<Select id="typeFilter" ariaLabel="Filter experience by type"><option value="">all</option></Select>',
} satisfies ComponentMeta;
