import { getAllProjects } from "../projects";
import { parseKnowledgeFile, textField } from "./knowledge";

export type MemorySection = {
	id: string;
	title: string;
	route?: string;
	body: string;
};

export type SiteRoute = {
	href: string;
	label: string;
	aliases: string[];
};

/** Routes the guide knows, with the words a visitor uses for them. Page
 *  routes are hand-written; project routes derive from the project data, so
 *  adding a project there adds its page here. */
const PAGE_ROUTES: readonly SiteRoute[] = [
	{
		href: "/",
		label: "Home",
		aliases: ["home", "homepage", "home page", "work history", "resume"],
	},
	{
		href: "/about",
		label: "About",
		aliases: ["about page", "about you", "who are you", "bio"],
	},
	{
		href: "/canon",
		label: "Canon",
		aliases: ["canon", "inspirations", "inspiration"],
	},
	{
		href: "/colophon",
		label: "Colophon",
		aliases: ["colophon", "design system", "this site"],
	},
	{
		href: "/sites",
		label: "Sites",
		aliases: [
			"sites page",
			"cool sites",
			"favorite sites",
			"favorite websites",
		],
	},
	{
		href: "/packaging",
		label: "Packaging",
		aliases: [
			"packaging page",
			"coffee archive",
			"coffee bags",
			"packaging archive",
		],
	},
	{
		href: "/fitness",
		label: "Fitness",
		aliases: ["fitness", "running", "outdoors", "hiking"],
	},
];

/** Extra words for a project, beyond its title. */
const PROJECT_ALIASES: Record<string, string[]> = {
	"blob-game": ["blob game", "blob", "sublobination"],
	courtly: ["tennis app"],
	"algos-visualized": [
		"algos visualized",
		"algos",
		"algorithm visualizer",
		"dijkstra",
	],
	"tarot-chat": ["tarot"],
	"stance-health": ["stance", "mystance"],
	"holdfast-network": ["aquaculture"],
};

export const siteRoutes: readonly SiteRoute[] = [
	...PAGE_ROUTES,
	...getAllProjects().map((project) => ({
		href: `/projects/${project.id}`,
		label: project.title,
		aliases: [
			...new Set([
				...(PROJECT_ALIASES[project.id] ?? []),
				project.title.toLowerCase(),
			]),
		],
	})),
];

const NAV_INTENT =
	/\b(show|open|take me|go to|navigate|visit|pull up|bring me|where (?:is|can i (?:find|see)))\b/i;

/** Lowercase words joined by hyphens, the id Astro gives rendered markdown
 *  headings for plain titles ("Running" → "running"). */
export function slug(value: string): string {
	const normalized = value
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-|-$/g, "");
	return normalized || "section";
}

export function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function mentions(haystack: string, alias: string): boolean {
	return new RegExp(`(?:^|\\b)${escapeRegExp(alias)}(?:\\b|$)`, "i").test(
		haystack,
	);
}

export function routeByHref(href: string): SiteRoute | undefined {
	return siteRoutes.find((route) => route.href === href);
}

export function isNavigationIntent(message: string): boolean {
	return NAV_INTENT.test(message);
}

const BANNER_TOPIC = /\b(banner|landscape|scenery|pixel art|weather)\b/i;

/** A message about the banner at the top of the page, which gets the scene
 *  controls whether or not the model hands them out. */
export function isBannerQuestion(message: string): boolean {
	return BANNER_TOPIC.test(message);
}

const QUESTION_WORD = /\b(what|who|where|when|why|how|which|whose)\b/i;

const THANKS = /\b(?:thanks|thank you)\b/i;
const PRAISE = /\b(?:cool|nice|amazing|fascinating|love)\b/i;

/** A reaction or continuation, matched anywhere. A long message that only
 *  contains one of these still asks something, so it stays with the agent. */
const CONVERSATIONAL_PHRASE = new RegExp(
	`${THANKS.source}|${PRAISE.source}|\\b(?:tell me more|go on|continue|what else|interesting|really|seriously|wow)\\b`,
	"i",
);

const GREETING =
	/^(?:hi|hello|hey|yo|sup|howdy|how are you|what'?s up|good morning|good evening|good afternoon)\b/i;

const ACK =
	/^(?:ok|okay|alright|got it|understood|sure|yes|no|yep|nope|yeah|nah|lol|haha|bye|goodbye|cheers)[!.?\s]*$/i;

export function isAcknowledgement(message: string): boolean {
	return ACK.test(message.trim());
}

export function isGreeting(message: string): boolean {
	return GREETING.test(message.trim());
}

/** Which social reaction a message is, for the notes fallback's reply.
 *  Greetings and thanks win over praise; an acknowledgement comes last. */
export type SocialKind = "greeting" | "thanks" | "praise" | "ack";

export function socialKind(message: string): SocialKind | undefined {
	const trimmed = message.trim();
	if (isGreeting(trimmed)) return "greeting";
	if (THANKS.test(trimmed)) return "thanks";
	if (PRAISE.test(trimmed)) return "praise";
	if (isAcknowledgement(trimmed)) return "ack";
	return undefined;
}

/** The notes fallback prefilter: a greeting, a reaction, an acknowledgement,
 *  or a short follow-up that is not a question. Those skip the model,
 *  which otherwise answers them by handing out banner controls. A banner
 *  question and a "show me" request stay with the agent. A single word
 *  that is not itself social ("Contax", "Refract") stays a topic. */
export function isConversational(message: string): boolean {
	const trimmed = message.trim();
	if (isBannerQuestion(trimmed) || isNavigationIntent(trimmed)) return false;
	if (isGreeting(trimmed) || isAcknowledgement(trimmed)) return true;
	const phrase = CONVERSATIONAL_PHRASE.test(trimmed);
	if (phrase && trimmed.length <= 40) return true;
	const shortFollowUp =
		trimmed.length < 20 && /\s/.test(trimmed) && !QUESTION_WORD.test(trimmed);
	return shortFollowUp;
}

export function matchRoute(message: string): SiteRoute | null {
	let bestLength = 0;
	const winners: SiteRoute[] = [];
	for (const route of siteRoutes) {
		let local = 0;
		for (const alias of route.aliases) {
			if (mentions(message, alias) && alias.length > local)
				local = alias.length;
		}
		if (local === 0) continue;
		if (local > bestLength) {
			bestLength = local;
			winners.length = 0;
			winners.push(route);
		} else if (local === bestLength) {
			winners.push(route);
		}
	}
	if (winners.length !== 1) return null;
	return winners[0] ?? null;
}

function sectionFrom(
	fileId: string,
	title: string,
	inheritedRoute: string | undefined,
	body: string,
): MemorySection | null {
	const lines = body.replace(/^\n/, "").split("\n");
	let route = inheritedRoute;
	// A section names the page it describes on its first line.
	if (lines[0]?.startsWith("resource:")) {
		route = lines[0].slice("resource:".length).trim();
		lines.shift();
	}
	const text = lines.join("\n").trim();
	if (!title.trim() || !text) return null;
	const known = route ? routeByHref(route) : undefined;
	return {
		id: `${fileId}-${slug(title)}`,
		title: title.trim(),
		route: known?.href,
		body: text,
	};
}

/** One note from the knowledge library: its frontmatter title and resource,
 *  then a section per `## ` heading. The file name is its id. */
export function parseMemoryMarkdown(
	raw: string,
	fileId: string,
): MemorySection[] {
	const file = parseKnowledgeFile(raw);
	const body = file.body;
	const fileTitle = textField(file, "title");
	const resource = textField(file, "resource");
	const chunks = body.split(/^## /m);
	const sections: MemorySection[] = [];
	const preamble = chunks[0] ?? "";
	const preambleSection = sectionFrom(
		fileId,
		fileTitle ?? "Notes",
		resource,
		preamble,
	);
	if (preambleSection) sections.push(preambleSection);
	for (const chunk of chunks.slice(1)) {
		const newline = chunk.indexOf("\n");
		const title = (newline === -1 ? chunk : chunk.slice(0, newline)).trim();
		const rest = newline === -1 ? "" : chunk.slice(newline + 1);
		const section = sectionFrom(fileId, title, undefined, rest);
		if (section) sections.push(section);
	}
	return sections;
}
