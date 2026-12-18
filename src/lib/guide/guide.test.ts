import { afterEach, describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { APICallError } from "ai";
import { guideModel, guideModelId, outageOf, servedBy } from "./guideModel";
import { starterPrompts } from "./guidePrompts";
import {
	buildSystemPrompt,
	notesOpenPage,
	notesText,
	OUTAGE_NOTICE,
} from "./guideReply";
import {
	createGuideSearch,
	createPassageFinder,
	noteDocs,
	postDocs,
	postIndex,
} from "./guideSearch";
import { fileStem, parseKnowledgeFile } from "./knowledge";
import {
	isBannerQuestion,
	isConversational,
	isNavigationIntent,
	matchRoute,
	parseMemoryMarkdown,
	routeByHref,
	slug,
} from "./memorySelect";
import {
	experienceSections,
	linkedPage,
	markdownSections,
	namedPage,
	resolveOpenPage,
} from "./siteSections";

const notesDir = path.resolve("src/content/knowledge/notes");
const postsDir = path.resolve("src/content/knowledge/posts");

function corpus() {
	return readdirSync(notesDir)
		.filter((name) => name.endsWith(".md"))
		.flatMap((name) =>
			parseMemoryMarkdown(
				readFileSync(path.join(notesDir, name), "utf8"),
				fileStem(name),
			),
		);
}

function posts() {
	return postDocs(
		readdirSync(postsDir)
			.filter((name) => name.endsWith(".md"))
			.map((name) => ({
				slug: fileStem(name),
				file: parseKnowledgeFile(
					readFileSync(path.join(postsDir, name), "utf8"),
				),
			})),
	);
}

const search = createGuideSearch([...noteDocs(corpus()), ...posts()]);

function pageBody(slug: string): string {
	return readFileSync(
		path.resolve(`src/content/pages/${slug}.md`),
		"utf8",
	).replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "");
}

describe("memory files", () => {
	test("every section parses and only links to real routes", () => {
		const sections = corpus();
		expect(sections.length).toBeGreaterThan(10);
		for (const section of sections) {
			expect(section.title.length).toBeGreaterThan(0);
			expect(section.body.length).toBeGreaterThan(0);
			if (section.route)
				expect(routeByHref(section.route)?.href).toBe(section.route);
		}
	});

	test("every starter prompt finds the note that answers it", () => {
		const answering = ["Canon", "Writing", "Colophon"];
		starterPrompts.forEach((prompt, index) => {
			const titles = search.search(prompt.text).map((hit) => hit.title);
			expect(titles).toContain(answering[index] ?? "");
		});
	});

	test("project questions hit that project first", () => {
		expect(search.search("what is refract")[0]?.title).toBe("Refract");
		expect(search.search("tell me about courtly")[0]?.title).toBe("Courtly");
		expect(search.search("hi")).toEqual([]);
	});

	test("supports prefix, typo tolerance, stop words, and note boost", () => {
		expect(search.search("refr")[0]?.title).toBe("Refract");
		expect(search.search("refrcat")[0]?.title).toBe("Refract");
		expect(search.search("what is the and")).toEqual([]);
		const boosted = createGuideSearch([
			{
				id: "post:sample",
				slug: "sample",
				title: "Lantern",
				url: "https://blog.andrei.bio/p/lantern",
				text: "Lantern details in a post.",
			},
			{
				id: "note:sample",
				title: "Lantern",
				href: "/canon",
				text: "Lantern details in a note.",
			},
		]);
		expect(boosted.search("lantern")[0]?.href).toBe("/canon");
	});
});

describe("posts", () => {
	test("the post list is newest first, with blog URLs and slugs", () => {
		const list = postIndex(posts());
		expect(list.length).toBeGreaterThan(15);
		const dated = list.filter((post) => post.date).map((post) => post.date);
		expect([...dated].sort().reverse()).toEqual(dated);
		for (const post of list) {
			expect(post.url?.startsWith("https://blog.andrei.bio/")).toBe(true);
			expect(post.slug).toBeTruthy();
		}
	});

	test("the prompt carries every note and post, with the page last", () => {
		const notes = corpus();
		const list = postIndex(posts());
		const prompt = buildSystemPrompt({
			notes,
			posts: list,
			sectionsByPath: { "/canon": markdownSections(pageBody("canon")) },
			viewing: routeByHref("/canon"),
		});
		for (const note of notes) expect(prompt).toContain(`## ${note.title}`);
		expect(prompt).toContain(`- ${list[0]?.slug}: ${list[0]?.title}`);
		expect(prompt).toContain("/canon — Canon. Sections: writers, bloggers");
		expect(prompt.trimEnd().endsWith('"This page" means that page.')).toBe(
			true,
		);
	});

	test("the scene and passages come last, after an unchanged prefix", () => {
		const base = {
			notes: corpus(),
			posts: postIndex(posts()),
			sectionsByPath: {},
		};
		const plain = buildSystemPrompt(base);
		const passage = {
			title: "3 Weeks In",
			slug: "3-weeks-in",
			url: "https://blog.andrei.bio/p/3-weeks-in",
			date: "2025-06-21",
			text: "Bevel quantified self, built on Apple Watch",
		};
		const full = buildSystemPrompt({
			...base,
			scene: { place: "cascade-forest", weather: "rainy", time: "night" },
			passages: [passage],
		});
		expect(full.startsWith(plain)).toBe(true);
		expect(full.slice(plain.length)).toContain(
			"The banner at the top of the page shows a rainy night at Mt. Hood, OR.",
		);
		expect(full.trimEnd().endsWith(`"${passage.text}"`)).toBe(true);
	});

	test("passages come only for a word that is rare in the posts", () => {
		const find = createPassageFinder(postIndex(posts()));
		const bevel = find("What is Bevel?");
		expect(bevel.map((hit) => hit.slug)).toEqual(["3-weeks-in"]);
		expect(bevel[0]?.text).toContain("Bevel");
		expect(bevel[0]?.fragmentText).toBe("Bevel quantified self, built on");
		expect(find("Who did you visit in Boulder?")[0]?.slug).toBe(
			"small-town-america",
		);
		// The rare word sits a paragraph away from the answer.
		expect(
			find("Where did you try hosting your fine-tuned model?")[0]?.text,
		).toContain("RunPod");
		expect(find("Who do you look up to?")).toEqual([]);
		expect(find("can I make it rain up there?")).toEqual([]);
	});

	test("a post body is searchable and cites its URL", () => {
		const hit = search
			.search("dyson engineers company")
			.find((result) => result.url);
		expect(hit?.url).toContain("dyson");
		expect(hit?.text?.length).toBeGreaterThan(0);
	});

	test("keyword search finds a passage only a post body holds", () => {
		const postSearch = createGuideSearch(postIndex(posts()));
		const hits = postSearch.search("LoRA adapter matrices", 3);
		expect(hits[0]).toMatchObject({
			slug: "bot-drei",
			title: "The Making of bot-drei",
			url: "https://blog.andrei.bio/p/the-making-of-bot-drei",
		});
		expect(hits[0]?.text).toContain("LoRA");
		for (const hit of hits) expect(hit.slug).toBeTruthy();
		expect(
			postSearch.search("refract journal nudges").every((hit) => hit.url),
		).toBe(true);
	});
});

test("an ambiguous passage keeps the article URL", () => {
	const url = "https://blog.andrei.bio/p/repeated-phrase";
	const repeated = "Bevel tracks sleep and activity";
	const find = createPassageFinder([
		{
			id: "post:repeated-phrase",
			slug: "repeated-phrase",
			title: "Repeated phrase",
			url,
			text: `${repeated}\n\n${repeated.toLowerCase()}`,
		},
	]);
	const [hit] = find("What is Bevel?");
	expect(hit?.url).toBe(url);
	expect(hit?.fragmentText).toBeUndefined();
});

describe("routes", () => {
	test("matches a single page and refuses ties", () => {
		expect(matchRoute("show me courtly")?.href).toBe("/projects/courtly");
		expect(matchRoute("open the canon")?.href).toBe("/canon");
		expect(matchRoute("hello there")).toBeNull();
		expect(isNavigationIntent("please show me Refract")).toBe(true);
		expect(isNavigationIntent("what is refract")).toBe(false);
		expect(isBannerQuestion("woah this banner is cool!")).toBe(true);
		expect(isBannerQuestion("the weather at the top of home is cool")).toBe(
			true,
		);
		expect(isBannerQuestion("Do you do graphic design?")).toBe(false);
		expect(isBannerQuestion("What is the NYC tech scene like?")).toBe(false);
		expect(isConversational("hi there!")).toBe(true);
		expect(isConversational("good morning")).toBe(true);
		expect(isConversational("tell me more")).toBe(true);
		expect(isConversational("got it")).toBe(true);
		expect(isConversational("not bad")).toBe(true);
		expect(isConversational("Contax")).toBe(false);
		expect(isConversational("what is refract")).toBe(false);
		expect(isConversational("woah this banner is cool!")).toBe(false);
		expect(isConversational("show me the canon")).toBe(false);
		expect(isConversational("What does Andrei do at Liftoff?")).toBe(false);
	});
});

describe("notes answers", () => {
	test("notes stay to the first sentence", () => {
		const text = notesText("what is refract", search.search("what is refract"));
		expect(text).toBe("The journal that collaborates with you to go deeper.");
	});

	test("a post is named, not quoted in Andrei's first person", () => {
		const text = notesText("dyson", [
			{
				title: "Dyson",
				url: "https://blog.andrei.bio/p/dyson",
				text: "I bought a vacuum.",
			},
		]);
		expect(text).toBe("Andrei wrote about this in his post Dyson.");
	});

	test("social replies acknowledge the visitor without restarting the topic prompt", () => {
		expect(notesText("cool!", [])).toBe("Glad you like the site!");
		expect(notesText("thanks", [])).toBe("You're welcome!");
		expect(notesText("got it", [])).toBe("Got it.");
	});

	test("fixed replies speak about Andrei, never as him", () => {
		const firstPerson = /\b(I|I'm|me|my|we|our)\b/;
		const replies = [
			notesText("hi", []),
			notesText("hi there!", []),
			notesText("what is a quasar", []),
			...Object.values(OUTAGE_NOTICE),
		];
		expect(notesText("hi there!", [])).toBe(notesText("hi", []));
		for (const reply of replies) expect(reply).not.toMatch(firstPerson);
	});

	test("only an explicit request opens a page without the model", () => {
		expect(notesOpenPage("show me courtly")).toEqual({
			href: "/projects/courtly",
			label: "Courtly",
		});
		expect(notesOpenPage("what is refract")).toBeNull();
	});
});

describe("page sections", () => {
	test("canon sections match the rendered section ids", () => {
		const sections = markdownSections(pageBody("canon"));
		expect(sections.map((section) => section.id)).toContain("non-fiction");
		expect(sections.find((section) => section.id === "youtube")?.label).toBe(
			"YouTube",
		);
	});

	test("fitness headings use Astro's own heading ids", () => {
		const ids = [
			...markdownSections(pageBody("race")),
			...markdownSections(pageBody("outdoors")),
		].map((section) => section.id);
		expect(ids).toEqual(["running", "outdoors"]);
	});

	test("experience rows have unique ids", () => {
		const ids = experienceSections().map((section) => section.id);
		expect(new Set(ids).size).toBe(ids.length);
		expect(ids).toContain(`row-${slug("Liftoff")}`);
	});

	test("a reply's first site link becomes the page it points to", () => {
		const byPath = { "/canon": markdownSections(pageBody("canon")) };
		expect(
			linkedPage(
				"More in [2025 Favorites](https://blog.andrei.bio/p/x). More on [Canon](/canon#movies).",
				byPath,
			),
		).toEqual({
			href: "/canon",
			label: "Canon",
			section: { id: "movies", label: "Movies" },
		});
		expect(
			linkedPage("See [Canon](https://www.andrei.bio/canon/).", byPath)?.href,
		).toBe("/canon");
		expect(linkedPage("[nowhere](/not-a-page)", byPath)).toBeNull();
		expect(linkedPage("More on the canon page: [/canon]", byPath)).toBeNull();
	});

	test("a plain pointer line names the page it points to", () => {
		expect(namedPage("Books…\n\nMore on my Canon page.")).toEqual({
			href: "/canon",
			label: "Canon",
		});
		expect(namedPage("The rest is on my Colophon page.")?.href).toBe(
			"/colophon",
		);
		expect(namedPage("The rest is on the Canon page.")?.href).toBe("/canon");
		expect(namedPage("More in my Dyson post.")).toBeNull();
		expect(namedPage("The rest is on my Projects page.")).toBeNull();
	});

	test("open_page takes a section by id or label and drops an unknown one", () => {
		const byPath = { "/canon": markdownSections(pageBody("canon")) };
		expect(resolveOpenPage("/canon", "Movies", byPath)?.section).toEqual({
			id: "movies",
			label: "Movies",
		});
		expect(resolveOpenPage("/canon", "podcasts", byPath)).toEqual({
			href: "/canon",
			label: "Canon",
		});
		expect(resolveOpenPage("/nope", undefined, byPath)).toBeNull();
	});
});

describe("guide model", () => {
	const realModel = process.env.MODEL_ID;
	afterEach(() => {
		if (realModel === undefined) delete process.env.MODEL_ID;
		else process.env.MODEL_ID = realModel;
	});

	test("MODEL_ID turns the model on; unset or blank, the notes answer", () => {
		delete process.env.MODEL_ID;
		expect(guideModelId()).toBeUndefined();
		process.env.MODEL_ID = " ";
		expect(guideModelId()).toBeUndefined();
		process.env.MODEL_ID = " openai/gpt-oss-120b ";
		expect(guideModelId()).toBe("openai/gpt-oss-120b");
	});

	test("the model is the gateway's, by id", () => {
		const model = guideModel("openai/gpt-oss-120b");
		expect(typeof model === "object" && model.modelId).toBe(
			"openai/gpt-oss-120b",
		);
	});

	test("402 is out of credit, 429 is busy, anything else is an error", () => {
		const error = (statusCode: number) =>
			new APICallError({
				message: "x",
				url: "https://ai-gateway.vercel.sh/v3/ai/language-model",
				requestBodyValues: {},
				statusCode,
			});
		expect(outageOf(error(402))).toBe("budget");
		expect(outageOf(error(429))).toBe("busy");
		expect(outageOf(error(500))).toBe("error");
		expect(outageOf(new Error("socket hang up"))).toBe("error");
		expect(OUTAGE_NOTICE.budget).toContain("out of credit");
	});

	test("the trace names the host from the gateway's routing metadata", () => {
		expect(servedBy({ gateway: { routing: { finalProvider: "groq" } } })).toBe(
			"groq",
		);
		expect(servedBy(undefined)).toBeUndefined();
	});
});

test("markdown sections keep a heading route", () => {
	const sections = parseMemoryMarkdown(
		`---
type: note
title: "Projects"
resource: /
---

Overview of the work.

## Refract
resource: /projects/refract

A journal.
`,
		"projects",
	);
	expect(sections.map((section) => [section.id, section.title])).toEqual([
		["projects-projects", "Projects"],
		["projects-refract", "Refract"],
	]);
	expect(sections[1]?.route).toBe("/projects/refract");
	expect(sections[1]?.body).toBe("A journal.");
});
