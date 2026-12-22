import type { ComponentMeta } from "../../lib/componentMeta";

export const markdownSectionsMeta = {
	component: "MarkdownSections",
	whenNotToUse: [
		{
			when: "Rendering a standalone pages-collection route with no custom shell",
			why: "Duplicates SiteLayout + ContentDocument boilerplate.",
			instead: "<CollectionPage>",
		},
	],
	aliases: ["prose sections", "markdown grid"],
	allowedClasses: [],
	allowedStyles: [],
	example:
		'<MarkdownSections body={entry.body ?? ""} description={entry.data.description} layout={layout} />',
} satisfies ComponentMeta;
