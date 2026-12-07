import { experiences } from "../experience";
import { parseMarkdownContent } from "../markdownUtils";
import type { OpenPageOutput } from "./chatTypes";
import { escapeRegExp, routeByHref, siteRoutes, slug } from "./memorySelect";

/** A part of a page the guide can scroll to. `id` is the element id. */
export type PageSection = { id: string; label: string };

/** Canon headings are lowercase in the source and capitalized by CSS. */
function sentenceCase(title: string): string {
	const trimmed = title.trim();
	return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

export function markdownSections(body: string): PageSection[] {
	return parseMarkdownContent(body)
		.filter((section) => section.title.trim())
		.map((section) => ({
			id: slug(section.title),
			label: sentenceCase(section.title),
		}));
}

export function experienceRowId(name: string): string {
	return `row-${slug(name)}`;
}

export function experienceSections(): PageSection[] {
	return experiences.map((experience) => ({
		id: experienceRowId(experience.name),
		label: experience.name,
	}));
}

/** Matches a section by id or label, so "Movies" and "movies" both work. */
function findSection(
	sections: readonly PageSection[],
	wanted: string,
): PageSection | undefined {
	const key = wanted.trim().toLowerCase();
	return sections.find(
		(section) =>
			section.id === key ||
			section.label.toLowerCase() === key ||
			section.id === slug(key),
	);
}

/** Resolves an open_page call to a known route and, when it names one, a
 *  known section. An unknown section opens the page at the top. */
export function resolveOpenPage(
	path: string,
	section: string | undefined,
	sectionsByPath: Readonly<Record<string, readonly PageSection[]>>,
): OpenPageOutput | null {
	const route = routeByHref(path);
	if (!route) return null;
	const found = section
		? findSection(sectionsByPath[route.href] ?? [], section)
		: undefined;
	return {
		href: route.href,
		label: route.label,
		...(found ? { section: found } : {}),
	};
}

const SITE_LINK =
	/\]\((?:https:\/\/(?:www\.)?andrei\.bio)?(\/[a-z0-9/-]*)(?:#([a-z0-9-]+))?\)/gi;

/** The first page of this site a reply links to, such as "[Canon]
 *  (/canon#movies)", resolved against the known routes and sections. */
export function linkedPage(
	text: string,
	sectionsByPath: Readonly<Record<string, readonly PageSection[]>>,
): OpenPageOutput | null {
	for (const match of text.matchAll(SITE_LINK)) {
		const path = match[1] ?? "";
		const page = resolveOpenPage(
			path.length > 1 ? path.replace(/\/$/, "") : path,
			match[2],
			sectionsByPath,
		);
		if (page) return page;
	}
	return null;
}

/** The page a reply's pointer line names in plain words, such as "The rest
 *  is on the Canon page." Matched against the route labels, so a post
 *  pointer or an unknown page names nothing. */
export function namedPage(text: string): OpenPageOutput | null {
	const last = text.trim().split("\n").at(-1) ?? "";
	const route = siteRoutes.find((item) =>
		new RegExp(`\\b(?:my|the) ${escapeRegExp(item.label)} page\\b`, "i").test(
			last,
		),
	);
	return route ? { href: route.href, label: route.label } : null;
}
