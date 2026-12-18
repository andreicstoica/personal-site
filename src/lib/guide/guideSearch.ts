import { clip, type KnowledgeFile, listField, textField } from "./knowledge";
import type { MemorySection } from "./memorySelect";

export type GuideDoc = {
	id: string;
	title: string;
	text: string;
	href?: string;
	url?: string;
	date?: string;
	slug?: string;
	tags?: string[];
};

export type SearchHit = {
	title: string;
	slug?: string;
	href?: string;
	url?: string;
	date?: string;
	text: string;
	fragmentText?: string;
};

export function noteDocs(sections: readonly MemorySection[]): GuideDoc[] {
	return sections.map((section) => ({
		id: `note:${section.id}`,
		title: section.title,
		text: section.body,
		...(section.route ? { href: section.route } : {}),
	}));
}

/** Older newsletter text without a blog URL stays out because the guide cannot cite it. */
export function postDocs(
	entries: ReadonlyArray<{ slug: string; file: KnowledgeFile }>,
): GuideDoc[] {
	const posts: GuideDoc[] = [];
	for (const { slug, file } of entries) {
		if (textField(file, "type") !== "post") continue;
		const url = textField(file, "resource");
		const title = textField(file, "title");
		if (!url?.startsWith("https://blog.andrei.bio/") || !title) continue;
		if (!file.body.trim()) continue;
		const timestamp = textField(file, "timestamp");
		const date =
			timestamp && /^\d{4}-\d{2}-\d{2}$/.test(timestamp)
				? timestamp
				: undefined;
		posts.push({
			id: `post:${slug}`,
			slug,
			title,
			text: file.body,
			url,
			tags: listField(file, "tags"),
			...(date ? { date } : {}),
		});
	}
	return posts;
}

/** Same-day posts sort by slug so the cached system-prompt prefix stays independent of fs order. */
export function postIndex(docs: readonly GuideDoc[]): GuideDoc[] {
	return docs
		.filter((doc) => doc.slug && doc.url)
		.sort(
			(a, b) =>
				(b.date ?? "").localeCompare(a.date ?? "") ||
				(a.slug ?? "").localeCompare(b.slug ?? ""),
		);
}

type Chunk = { id: string; docId: string; title: string; text: string };

const CHUNK_CHARS = 900;
const HIT_CHARS = 700;
const BM25_K1 = 1.2;
const BM25_B = 0.7;

const STOP = new Set(
	"a an and andrei are as at be but by can did do does for from has have how he him his i in is it its me my of on or so that the their this to was what when where which who why will with you your about tell show hi hey hello thanks".split(
		" ",
	),
);

function tokenize(text: string): string[] {
	return text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

function editDistanceWithin(a: string, b: string, maxDist: number): number {
	const m = a.length;
	const n = b.length;
	if (Math.abs(m - n) > maxDist) return maxDist + 1;
	let prevPrev: number[] = [];
	let prev = Array.from({ length: n + 1 }, (_, i) => i);
	for (let i = 1; i <= m; i += 1) {
		const curr = [i];
		let rowMin = i;
		const ca = a.charCodeAt(i - 1);
		for (let j = 1; j <= n; j += 1) {
			const cb = b.charCodeAt(j - 1);
			const cost = ca === cb ? 0 : 1;
			let val = Math.min(
				(prev[j] ?? 0) + 1,
				(curr[j - 1] ?? 0) + 1,
				(prev[j - 1] ?? 0) + cost,
			);
			if (
				i > 1 &&
				j > 1 &&
				ca === b.charCodeAt(j - 2) &&
				a.charCodeAt(i - 2) === cb
			) {
				val = Math.min(val, (prevPrev[j - 2] ?? maxDist + 1) + 1);
			}
			curr.push(val);
			if (val < rowMin) rowMin = val;
		}
		if (rowMin > maxDist) return maxDist + 1;
		prevPrev = prev;
		prev = curr;
	}
	return prev[n] ?? maxDist + 1;
}

type FieldIndex = {
	boost: number;
	avgLength: number;
	lengths: number[];
	postings: Map<string, Array<{ docIndex: number; tf: number }>>;
};

function buildFieldIndex<T>(
	items: readonly T[],
	textOf: (item: T) => string,
	boost: number,
	processTerm: (term: string) => string | null,
): FieldIndex {
	const postings = new Map<string, Array<{ docIndex: number; tf: number }>>();
	const lengths: number[] = [];
	let totalLength = 0;

	for (let docIndex = 0; docIndex < items.length; docIndex += 1) {
		const item = items[docIndex];
		if (!item) {
			lengths.push(0);
			continue;
		}
		const counts = new Map<string, number>();
		let length = 0;
		for (const raw of tokenize(textOf(item))) {
			const term = processTerm(raw);
			if (!term) continue;
			length += 1;
			counts.set(term, (counts.get(term) ?? 0) + 1);
		}
		lengths.push(length);
		totalLength += length;
		for (const [term, tf] of counts) {
			let list = postings.get(term);
			if (!list) {
				list = [];
				postings.set(term, list);
			}
			list.push({ docIndex, tf });
		}
	}

	return {
		boost,
		avgLength: items.length > 0 ? totalLength / items.length || 1 : 1,
		lengths,
		postings,
	};
}

function searchBm25<T>(
	items: readonly T[],
	fields: readonly FieldIndex[],
	vocabulary: readonly string[],
	query: string,
	options: {
		processTerm: (term: string) => string | null;
		docBoost?: (item: T) => number;
		prefixMinLength?: number;
		fuzzyMinLength?: number;
		fuzzyRatio?: number;
	},
): T[] {
	const queryTerms = tokenize(query)
		.map(options.processTerm)
		.filter((term): term is string => term !== null);
	if (queryTerms.length === 0 || items.length === 0) return [];

	const docCount = items.length;
	const scores = new Map<number, number>();
	const vocabSet = new Set(vocabulary);

	for (const queryTerm of queryTerms) {
		const matchedTerms = new Map<string, number>();
		if (vocabSet.has(queryTerm)) {
			matchedTerms.set(queryTerm, 1);
		}

		if (
			options.prefixMinLength !== undefined &&
			queryTerm.length >= options.prefixMinLength
		) {
			for (const term of vocabulary) {
				if (term.length > queryTerm.length && term.startsWith(queryTerm)) {
					const weight = 0.5 * (queryTerm.length / term.length);
					const prev = matchedTerms.get(term) ?? 0;
					if (weight > prev) matchedTerms.set(term, weight);
				}
			}
		}

		if (
			options.fuzzyMinLength !== undefined &&
			options.fuzzyRatio !== undefined &&
			queryTerm.length >= options.fuzzyMinLength
		) {
			const maxDist = Math.max(
				1,
				Math.round(queryTerm.length * options.fuzzyRatio),
			);
			for (const term of vocabulary) {
				if (term === queryTerm || matchedTerms.has(term)) continue;
				const dist = editDistanceWithin(queryTerm, term, maxDist);
				if (dist <= maxDist) {
					const weight = 0.35 / (1 + dist);
					matchedTerms.set(term, weight);
				}
			}
		}

		for (const [term, matchWeight] of matchedTerms) {
			for (const field of fields) {
				const list = field.postings.get(term);
				if (!list || list.length === 0) continue;
				const idf = Math.log(
					1 + (docCount - list.length + 0.5) / (list.length + 0.5),
				);
				for (const { docIndex, tf } of list) {
					const dl = field.lengths[docIndex] ?? 0;
					const norm = 1 - BM25_B + BM25_B * (dl / field.avgLength);
					const bm25 = idf * ((tf * (BM25_K1 + 1)) / (tf + BM25_K1 * norm));
					scores.set(
						docIndex,
						(scores.get(docIndex) ?? 0) + bm25 * field.boost * matchWeight,
					);
				}
			}
		}
	}

	const ranked: Array<{ docIndex: number; score: number }> = [];
	for (const [docIndex, rawScore] of scores) {
		const item = items[docIndex];
		if (!item) continue;
		const boost = options.docBoost ? options.docBoost(item) : 1;
		ranked.push({ docIndex, score: rawScore * boost });
	}
	ranked.sort((a, b) => b.score - a.score || a.docIndex - b.docIndex);

	const results: T[] = [];
	for (const { docIndex } of ranked) {
		const item = items[docIndex];
		if (item) results.push(item);
	}
	return results;
}

function chunkText(text: string): string[] {
	const paragraphs = text
		.split(/\n\s*\n/)
		.map((paragraph) => paragraph.trim())
		.filter(Boolean);
	const chunks: string[] = [];
	let current = "";
	for (const paragraph of paragraphs) {
		if (current && current.length + paragraph.length + 2 > CHUNK_CHARS) {
			chunks.push(current);
			current = "";
		}
		current = current ? `${current}\n\n${paragraph}` : paragraph;
	}
	if (current) chunks.push(current);
	return chunks;
}

const RARE_IN_POSTS = 2;
const RARE_MIN_LENGTH = 4;
const PASSAGES = 2;
/** Include neighboring chunks because the answer often sits a paragraph away from the rare term. */
const PASSAGE_CHARS = 1800;
const FRAGMENT_WORDS = 5;

function words(text: string): Set<string> {
	return new Set(text.toLowerCase().match(/[a-z0-9]+/g) ?? []);
}

function passageFragment(
	chunk: string,
	passage: string,
	post: string,
	terms: readonly string[],
): string | undefined {
	const body = post.toLowerCase();
	for (const line of chunk.split("\n")) {
		const tokens = [...line.matchAll(/[\p{L}\p{N}][\p{L}\p{M}\p{N}'’]*/gu)];
		if (tokens.length < FRAGMENT_WORDS) continue;
		for (const [index, token] of tokens.entries()) {
			if (!terms.includes(token[0].toLowerCase())) continue;
			const start = Math.min(
				Math.max(0, index - Math.floor(FRAGMENT_WORDS / 2)),
				tokens.length - FRAGMENT_WORDS,
			);
			const first = tokens[start];
			const last = tokens[start + FRAGMENT_WORDS - 1];
			if (!first || !last) continue;
			const phrase = line.slice(first.index, last.index + last[0].length);
			if (/[\]<>`*_[\\]/.test(phrase) || !passage.includes(phrase)) continue;
			const match = phrase.toLowerCase();
			if (body.indexOf(match) === body.lastIndexOf(match)) return phrase;
		}
	}
}

type PostChunk = { id: string; slug: string; index: number; text: string };

/** Selects post passages deterministically by rare-term overlap rather than leaving search to the model. */
export function createPassageFinder(
	posts: readonly GuideDoc[],
): (question: string) => SearchHit[] {
	const bySlug = new Map<string, { post: GuideDoc; chunks: PostChunk[] }>();
	for (const post of posts) {
		if (!post.slug) continue;
		const slug = post.slug;
		bySlug.set(slug, {
			post,
			chunks: chunkText(post.text).map((text, index) => ({
				id: `${slug}#${index}`,
				slug,
				index,
				text,
			})),
		});
	}
	const vocabulary = posts.map((post) => ({
		slug: post.slug,
		words: words(`${post.title} ${post.text}`),
	}));
	const allChunks = [...bySlug.values()].flatMap((entry) => entry.chunks);
	const textFieldIndex = buildFieldIndex(
		allChunks,
		(chunk) => chunk.text,
		1,
		(term) => term,
	);
	const terms = [...textFieldIndex.postings.keys()];

	return (question) => {
		const rare: string[] = [];
		for (const term of words(question)) {
			if (term.length < RARE_MIN_LENGTH) continue;
			const having = vocabulary.filter((post) => post.words.has(term)).length;
			if (having > 0 && having <= RARE_IN_POSTS) rare.push(term);
		}
		if (rare.length === 0) return [];
		const hits: SearchHit[] = [];
		const seen = new Set<string>();
		// Exact words only: fuzzy matching would reach a post without the word.
		for (const result of searchBm25(
			allChunks,
			[textFieldIndex],
			terms,
			rare.join(" "),
			{ processTerm: (term) => term },
		)) {
			const { slug, index: at } = result;
			const entry = bySlug.get(slug);
			if (!entry || seen.has(slug)) continue;
			seen.add(slug);
			const chunk = entry.chunks[at];
			if (!chunk) continue;
			const window = entry.chunks
				.slice(Math.max(0, at - 1), at + 2)
				.map((item) => item.text)
				.join("\n\n");
			const text = clip(window, PASSAGE_CHARS);
			const fragmentText = passageFragment(
				chunk.text,
				text,
				entry.post.text,
				rare,
			);
			hits.push({
				title: entry.post.title,
				slug,
				...(entry.post.url ? { url: entry.post.url } : {}),
				...(entry.post.date ? { date: entry.post.date } : {}),
				text,
				...(fragmentText ? { fragmentText } : {}),
			});
			if (hits.length >= PASSAGES) break;
		}
		return hits;
	};
}

export type GuideSearch = {
	search(query: string, limit?: number): SearchHit[];
};

export function createGuideSearch(docs: readonly GuideDoc[]): GuideSearch {
	const byId = new Map(docs.map((doc) => [doc.id, doc]));
	const chunks: Chunk[] = docs.flatMap((doc) =>
		chunkText(doc.text).map((text, index) => ({
			id: `${doc.id}#${index}`,
			docId: doc.id,
			title: doc.title,
			text,
		})),
	);
	const processTerm = (term: string): string | null =>
		term.length < 2 || STOP.has(term) ? null : term;
	const titleField = buildFieldIndex(chunks, (c) => c.title, 3, processTerm);
	const textFieldIndex = buildFieldIndex(chunks, (c) => c.text, 1, processTerm);
	const terms = [
		...new Set([
			...titleField.postings.keys(),
			...textFieldIndex.postings.keys(),
		]),
	];

	return {
		search(query, limit = 4) {
			const seen = new Set<string>();
			const hits: SearchHit[] = [];
			for (const result of searchBm25(
				chunks,
				[titleField, textFieldIndex],
				terms,
				query,
				{
					processTerm,
					// Notes are written to answer questions; posts only mention things.
					docBoost: (chunk) => (chunk.docId.startsWith("note:") ? 3 : 1),
					prefixMinLength: 4,
					fuzzyMinLength: 5,
					fuzzyRatio: 0.15,
				},
			)) {
				const doc = byId.get(result.docId);
				if (!doc || seen.has(doc.id)) continue;
				seen.add(doc.id);
				hits.push({
					title: doc.title,
					...(doc.slug ? { slug: doc.slug } : {}),
					...(doc.href ? { href: doc.href } : {}),
					...(doc.url ? { url: doc.url } : {}),
					...(doc.date ? { date: doc.date } : {}),
					text: clip(result.text, HIT_CHARS),
				});
				if (hits.length >= limit) break;
			}
			return hits;
		},
	};
}
