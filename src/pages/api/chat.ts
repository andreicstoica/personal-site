import {
	createUIMessageStream,
	createUIMessageStreamResponse,
	isStepCount,
	type LanguageModelUsage,
	type StopCondition,
	streamText,
	toUIMessageStream,
	type UIMessageStreamWriter,
} from "ai";
import type { APIRoute } from "astro";
import { z } from "astro/zod";
import { isAutomated } from "../../lib/botGuard";
import type {
	ChatTurn,
	GuideMetadata,
	GuideUIMessage,
} from "../../lib/guide/chatTypes";
import {
	guideNotes,
	guidePassages,
	guidePosts,
	guideSearch,
	pageSections,
} from "../../lib/guide/guideContent";
import { historyDateRange } from "../../lib/guide/guideHistory";
import {
	GUIDE_REASONING,
	guideModel,
	guideModelId,
	type Outage,
	outageOf,
	servedBy,
} from "../../lib/guide/guideModel";
import {
	buildSystemPrompt,
	HISTORY_REPLY_INSTRUCTIONS,
	notesOpenPage,
	notesText,
	OUTAGE_NOTICE,
} from "../../lib/guide/guideReply";
import type { SearchHit } from "../../lib/guide/guideSearch";
import { guideTools } from "../../lib/guide/guideTools";
import {
	isBannerQuestion,
	isConversational,
	routeByHref,
} from "../../lib/guide/memorySelect";
import { linkedPage, namedPage } from "../../lib/guide/siteSections";
import { PLACES, TIMES, WEATHERS } from "../../lib/weather/scene";

const turnSchema = z.object({
	role: z.enum(["user", "assistant"]),
	text: z.string().max(4000),
});

const chatRequestSchema = z.object({
	messages: z.array(turnSchema).min(1).max(12),
	/** The path the visitor is on. Only a known site route is used. */
	page: z.string().max(200).optional(),
	/** What the visitor's banner shows, so the guide can name it. */
	scene: z
		.object({
			place: z.enum(PLACES),
			weather: z.enum(WEATHERS),
			time: z.enum(TIMES),
		})
		.optional(),
});

type Writer = UIMessageStreamWriter<GuideUIMessage>;

function json(body: unknown, status: number): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { "Content-Type": "application/json" },
	});
}

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
	if (await isAutomated(request, process.env.GUIDE_EVAL_TOKEN))
		return json({ error: "Automated requests are not allowed" }, 403);

	let raw: unknown;
	try {
		raw = await request.json();
	} catch {
		return json({ error: "Invalid JSON body" }, 400);
	}

	const parsed = chatRequestSchema.safeParse(raw);
	if (!parsed.success) return json({ error: "Invalid chat request" }, 400);
	const turns = parsed.data.messages.filter((turn) => turn.text.trim());
	const last = turns.at(-1);
	if (!last || last.role !== "user" || last.text.trim().length > 2000)
		return json({ error: "Invalid chat request" }, 400);

	const viewing = parsed.data.page ? routeByHref(parsed.data.page) : undefined;
	const message = last.text.trim();

	const stream = createUIMessageStream<GuideUIMessage>({
		execute: async ({ writer }) => {
			writer.write({ type: "start" });
			const modelId = guideModelId();
			// Conversational messages need no model: given no tools, gpt-oss
			// printed a tool name into its hello, and given tools, it handed
			// out banner controls. isConversational matches greetings,
			// reactions, acknowledgements, and short follow-ups.
			if (!modelId || isConversational(message)) {
				writeNotesTurn(writer, message);
			} else {
				const notes = guideNotes();
				const posts = guidePosts();
				const passages = guidePassages(message);
				writer.write({
					type: "data-context",
					data: {
						notes: notes.length,
						posts: posts.length,
						sections: Object.values(pageSections).flat().length,
						...(viewing ? { page: viewing.label } : {}),
					},
				});
				if (passages.length > 0)
					writer.write({
						type: "data-passages",
						data: { posts: passages.map(postRef) },
					});
				await streamModelTurn(writer, {
					model: guideModel(modelId),
					modelId,
					viewing: viewing?.href,
					system: buildSystemPrompt({
						notes,
						posts,
						sectionsByPath: pageSections,
						viewing,
						scene: parsed.data.scene,
						passages,
					}),
					passages,
					turns: turns.slice(-8),
					message,
					signal: request.signal,
				});
			}
			writer.write({ type: "finish" });
		},
		onError: () => "The guide couldn't answer.",
	});
	return createUIMessageStreamResponse({ stream });
};

type GuideTools = ReturnType<typeof guideTools>;

/** open_page is the last thing a turn does. Once it is called and a reply
 *  exists, another model step would only echo the tool result. */
const openedAfterReply: StopCondition<GuideTools> = ({ steps }) =>
	steps.at(-1)?.toolCalls.some((call) => call.toolName === "open_page") ===
		true && steps.some((step) => step.text.trim().length > 0);

async function streamModelTurn(
	writer: Writer,
	turn: {
		model: ReturnType<typeof guideModel>;
		modelId: string;
		/** The path the visitor is on, when it is a known route. */
		viewing: string | undefined;
		system: string;
		/** Post passages in the prompt, for the cards of the ones it cites. */
		passages: readonly SearchHit[];
		turns: ChatTurn[];
		message: string;
		signal: AbortSignal;
	},
): Promise<void> {
	let outage: Outage | null = null;
	const started = performance.now();
	const result = streamText({
		model: turn.model,
		system: turn.system,
		messages: turn.turns.map((item) => ({
			role: item.role,
			content: item.text,
		})),
		tools: guideTools(),
		prepareStep: ({ steps, initialMessages }) => {
			const calledHistory = steps.some((step) =>
				step.toolCalls.some((call) => call.toolName === "query_site_history"),
			);
			if (!calledHistory) return undefined;
			const history = steps
				.flatMap((step) => step.toolResults)
				.find((result) => result.toolName === "query_site_history");
			return {
				instructions: HISTORY_REPLY_INSTRUCTIONS,
				toolChoice: "none",
				activeTools: [],
				messages: [
					...initialMessages
						.filter((message) => message.role === "user")
						.slice(-1),
					{
						role: "user",
						content: `Public merged PR evidence, for the summary only:\n${history ? JSON.stringify(history.output) : "GitHub history is unavailable."}`,
					},
				],
			};
		},
		// Read, hand out scene controls, open a page, reply: the longest turn.
		stopWhen: [isStepCount(4), openedAfterReply],
		temperature: 0.3,
		maxOutputTokens: 1000,
		reasoning: GUIDE_REASONING,
		// A retry on 402 or 429 only delays the notes answer.
		maxRetries: 0,
		abortSignal: AbortSignal.any([turn.signal, AbortSignal.timeout(30_000)]),
		onError: ({ error }) => {
			outage = outageOf(error);
			console.error(`Chat model unavailable (${outage}):`, error);
		},
	});

	let wroteText = false;
	let text = "";
	let pageCalled = false;
	let sceneCalled = false;
	const toolNames = new Map<string, string>();
	let historyRange: { from: string; through: string } | undefined;
	const reader = toUIMessageStream<GuideTools, GuideUIMessage>({
		stream: result.stream,
		sendStart: false,
		sendFinish: false,
		// Reasoning shows in the reply's trace. The prompt holds only public
		// notes, so a quote from it reveals nothing private.
		sendReasoning: true,
		onError: () => "",
	}).getReader();
	for (;;) {
		const { done, value: chunk } = await reader.read();
		if (done) break;
		if (chunk.type === "error") {
			outage ??= "error";
			continue;
		}
		if (chunk.type === "text-delta") {
			text += chunk.delta;
			if (chunk.delta.trim()) wroteText = true;
		}
		if (chunk.type === "tool-input-available") {
			toolNames.set(chunk.toolCallId, chunk.toolName);
		}
		if (chunk.type === "tool-output-available") {
			const toolName = toolNames.get(chunk.toolCallId);
			if (toolName === "open_page") pageCalled = true;
			if (toolName === "show_scene_controls") sceneCalled = true;
		}
		if (
			chunk.type === "tool-output-available" &&
			typeof chunk.output === "object" &&
			chunk.output !== null &&
			"repository" in chunk.output &&
			chunk.output.repository === "andreicstoica/personal-site" &&
			"from" in chunk.output &&
			typeof chunk.output.from === "string" &&
			"through" in chunk.output &&
			typeof chunk.output.through === "string"
		) {
			historyRange = { from: chunk.output.from, through: chunk.output.through };
		}
		writer.write(chunk);
	}

	if (historyRange && wroteText && !outage) {
		writeText(
			writer,
			`\n\n${historyDateRange(historyRange.from, historyRange.through)}`,
		);
	}

	// The model names the page it points to, but does not always call
	// open_page for it. Its pointer line (or a link) still opens the page;
	// the trace marks it "Pointed to", not as a tool call.
	const linked =
		!outage && !pageCalled && !historyRange
			? (linkedPage(text, pageSections) ?? namedPage(text))
			: null;
	if (linked && (linked.href !== turn.viewing || linked.section)) {
		writer.write({
			type: "data-page",
			id: `page-${crypto.randomUUID()}`,
			data: linked,
		});
	}

	if (!outage && !sceneCalled && isBannerQuestion(turn.message))
		writeScene(writer);

	// A reply that answers from a passage names its post but never calls
	// read_post, so the route adds the post's card.
	if (!outage) {
		const cited = text.toLowerCase();
		for (const passage of turn.passages) {
			if (!cited.includes(passage.title.toLowerCase())) continue;
			writer.write({
				type: "data-post",
				id: `post-${crypto.randomUUID()}`,
				data: {
					...postRef(passage),
					...(passage.fragmentText
						? { fragmentText: passage.fragmentText }
						: {}),
				},
			});
		}
	}

	if (!outage) {
		writer.write({
			type: "message-metadata",
			messageMetadata: await turnMetadata(result, {
				model: turn.modelId,
				ms: Math.round(performance.now() - started),
			}),
		});
	}

	if (outage) {
		if (!wroteText) {
			writeNotesTurn(writer, turn.message, {
				skipPage: pageCalled,
				skipScene: sceneCalled,
			});
		}
		writer.write({
			type: "data-notice",
			data: { text: OUTAGE_NOTICE[outage] },
		});
	} else if (!wroteText) {
		writeText(writer, "Andrei's notes don't have a good answer for that.");
	}
}

/** The model and token counts for the trace. Usage is best effort: a
 *  provider that reports none leaves those fields out. */
async function turnMetadata(
	result: {
		totalUsage: PromiseLike<LanguageModelUsage>;
		providerMetadata: PromiseLike<unknown>;
	},
	base: { model: string; ms: number },
): Promise<GuideMetadata> {
	const model = base.model.replace(/^[^/]+\//, "");
	try {
		const [usage, providerMetadata] = await Promise.all([
			result.totalUsage,
			result.providerMetadata,
		]);
		const cached = usage.inputTokenDetails.cacheReadTokens;
		const provider = servedBy(providerMetadata);
		return {
			model,
			...(provider ? { provider } : {}),
			ms: base.ms,
			...(usage.inputTokens ? { inputTokens: usage.inputTokens } : {}),
			...(cached ? { cachedTokens: cached } : {}),
			...(usage.outputTokens ? { outputTokens: usage.outputTokens } : {}),
		};
	} catch {
		return { model, ms: base.ms };
	}
}

function writeText(writer: Writer, text: string): void {
	const id = crypto.randomUUID();
	writer.write({ type: "text-start", id });
	writer.write({ type: "text-delta", id, delta: text });
	writer.write({ type: "text-end", id });
}

/** A post's title, URL, and date for a card; the passage text stays out. */
function postRef(hit: SearchHit): {
	title: string;
	url: string;
	date?: string;
} {
	return {
		title: hit.title,
		url: hit.url ?? "",
		...(hit.date ? { date: hit.date } : {}),
	};
}

/** The banner's scene controls, for a reply the model did not give them to. */
function writeScene(writer: Writer): void {
	writer.write({
		type: "data-scene",
		id: `scene-${crypto.randomUUID()}`,
		data: { shown: true },
	});
}

/** The answer without a model: a sentence from the best keyword match,
 *  and a page only when the visitor asked to open one. */
function writeNotesTurn(
	writer: Writer,
	message: string,
	options: { skipPage?: boolean; skipScene?: boolean } = {},
): void {
	const results = isConversational(message)
		? []
		: guideSearch().search(message, 3);
	writeText(writer, notesText(message, results));
	if (!options.skipScene && isBannerQuestion(message)) writeScene(writer);
	if (options.skipPage) return;
	const opened = notesOpenPage(message);
	if (!opened) return;
	const toolCallId = `notes-${crypto.randomUUID()}`;
	writer.write({
		type: "tool-input-available",
		toolCallId,
		toolName: "open_page",
		input: { path: opened.href },
	});
	writer.write({ type: "tool-output-available", toolCallId, output: opened });
}
