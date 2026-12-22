import type { ComponentMeta } from "../../lib/componentMeta";

export const filterBarAstroMeta = {
	component: "FilterBar",
	whenNotToUse: [
		{
			when: "Inside a table header cell or another spot too narrow for every option",
			why: "The options wrap onto extra lines and push the content down.",
			instead: "<Select>",
		},
		{
			when: "Moving between pages",
			why: "The options are buttons, so they have no URL to open or share.",
			instead: "Links",
		},
	],
	aliases: ["segmented control", "filter tabs", "category filter"],
	allowedClasses: [],
	allowedStyles: [],
	example:
		'<FilterBar ariaLabel="Filter sites" options={[{ value: "", label: "All", count: 85 }, { value: "studio", label: "Studios", count: 13 }]} />',
} satisfies ComponentMeta;
