import type { ComponentMeta } from "../../lib/componentMeta";

export const tagAstroMeta = {
	component: "Tag",
	whenNotToUse: [
		{
			when: "Interactive clickable actions or toggles",
			why: "Tag is a non-interactive label; interactive controls need focus and hover states.",
			instead: "<Button>",
		},
	],
	aliases: ["badge", "chip", "category label"],
	allowedStyles: [],
	example: '<Tag variant="personal">personal</Tag>',
} satisfies ComponentMeta;
