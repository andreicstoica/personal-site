import type { ComponentMeta } from "../../lib/componentMeta";

export const collectionPageMeta = {
	component: "CollectionPage",
	whenNotToUse: [
		{
			when: "A page combines multiple content entries or needs a custom non-prose layout (e.g. fitness, projects)",
			why: "CollectionPage binds one pages-collection slug directly to SiteLayout + ContentDocument + MarkdownSections.",
			instead:
				"Compose <SiteLayout>, <ContentDocument>, and <MarkdownSections> directly",
		},
	],
	aliases: ["markdown page", "content page"],
	allowedClasses: ["layout"],
	allowedStyles: [],
	example: '<CollectionPage slug="canon" layout="grid" />',
} satisfies ComponentMeta;
