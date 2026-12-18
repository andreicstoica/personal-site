import type { PixelarticonName } from "../../icons/pixelarticons";
import type {
	ContextSummary,
	GuideMetadata,
	GuidePart,
	GuideUIMessage,
	OpenPageOutput,
	ReadPostOutput,
} from "./chatTypes";
import { statusCodeOf } from "./guideModel";

export type GuideStep = {
	icon: PixelarticonName;
	label: string;
	status: "active" | "complete" | "error" | "interrupted";
	/** Makes the label a link, for a step the visitor can repeat. */
	href?: string;
	/** The tool behind the step, shown as code in the trace. */
	tool?: string;
	/** Secondary prose under the label, such as the model's reasoning. */
	detail?: string;
	/** A line of figures under the label, set in mono: model and tokens. */
	data?: string;
};

export type PageCall = { toolCallId: string; output: OpenPageOutput };

/** One assistant message, split into what the panel draws: the trace of how
 *  the answer was made, the reply text, notices, and its sources: the page
 *  it opens and the posts it read. */
export type ReplyView = {
	trace: GuideStep[];
	text: string;
	notices: string[];
	page: PageCall | null;
	/** Posts the reply read, once each, in the order it read them. */
	posts: ReadPostOutput[];
	changes: ReadPostOutput[];
	/** Whether the reply carries the banner's scene controls. */
	scene: boolean;
};

const count = new Intl.NumberFormat("en", {
	notation: "compact",
	maximumFractionDigits: 1,
});

function usageDetail(metadata: GuideMetadata | undefined): string | undefined {
	if (!metadata?.model) return undefined;
	const parts = [
		metadata.provider
			? `${metadata.model} on ${metadata.provider}`
			: metadata.model,
	];
	if (metadata.inputTokens) {
		const cached = metadata.cachedTokens
			? ` (${count.format(metadata.cachedTokens)} cached)`
			: "";
		parts.push(`${count.format(metadata.inputTokens)} tokens in${cached}`);
	}
	if (metadata.outputTokens)
		parts.push(`${count.format(metadata.outputTokens)} out`);
	return parts.join(" · ");
}

function contextStep(data: ContextSummary): GuideStep {
	return {
		icon: "files",
		label: `Loaded ${data.notes} notes, ${data.posts} posts, and the site map`,
		status: "complete",
	};
}

function pageLabel(
	output: OpenPageOutput,
	move: PageMove | undefined,
	fallback: string,
): string {
	const action =
		move === "opened"
			? "Opened"
			: move === "scrolled"
				? "Scrolled to"
				: fallback;
	return `${action} ${output.label}${output.section ? ` at ${output.section.label}` : ""}`;
}

function toolStep(
	part: GuidePart,
	moves: Readonly<Record<string, PageMove>>,
): GuideStep | null {
	if (part.type === "tool-query_site_history") {
		const done = part.state === "output-available";
		const error = part.state === "output-error";
		return {
			icon: "files",
			label: error
				? "Couldn't read the site history"
				: done
					? `Read ${part.output.totalMerged} merged site changes`
					: "Reading the site history",
			status: error ? "error" : done ? "complete" : "active",
			tool: "query_site_history",
			...(done
				? {
						detail: `Merged from ${part.output.from} to ${part.output.through}`,
					}
				: {}),
		};
	}
	if (part.type === "tool-read_post") {
		if (part.state === "output-available")
			return {
				icon: "book-open",
				label: `Read ${part.output.title}`,
				status: "complete",
				tool: "read_post",
				href: part.output.url,
			};
		if (part.state === "output-error")
			return {
				icon: "book-open",
				label: "Couldn't read that post",
				status: "error",
				tool: "read_post",
			};
		return {
			icon: "book-open",
			label: "Reading a post",
			status: "active",
			tool: "read_post",
		};
	}
	if (part.type === "tool-show_scene_controls") {
		if (part.state === "output-error")
			return {
				icon: "cloud",
				label: "Couldn't add the banner controls",
				status: "error",
				tool: "show_scene_controls",
			};
		const done = part.state === "output-available";
		return {
			icon: "cloud",
			label: done ? "Added the banner controls" : "Adding the banner controls",
			status: done ? "complete" : "active",
			tool: "show_scene_controls",
		};
	}
	if (part.type === "tool-open_page") {
		if (part.state === "output-error")
			return {
				icon: "directions",
				label: "Couldn't choose a page",
				status: "error",
				tool: "open_page",
			};
		if (part.state !== "output-available")
			return {
				icon: "directions",
				label: "Choosing a page",
				status: "active",
				tool: "open_page",
			};
		return {
			icon: "directions",
			label: pageLabel(part.output, moves[part.toolCallId], "Chose"),
			status: "complete",
			tool: "open_page",
		};
	}
	return null;
}

/** The trace, in the order the turn ran. Consecutive reasoning parts merge
 *  into one row; the reply is one row that carries the model and tokens. */
function traceSteps(
	message: GuideUIMessage,
	moves: Readonly<Record<string, PageMove>>,
): GuideStep[] {
	const steps: GuideStep[] = [];
	let reply: GuideStep | null = null;
	let textStreaming = false;
	for (const part of message.parts) {
		if (part.type === "data-context") {
			steps.push(contextStep(part.data));
		} else if (part.type === "data-page") {
			steps.push({
				icon: "directions",
				label: pageLabel(
					part.data,
					part.id ? moves[part.id] : undefined,
					"Pointed to",
				),
				status: "complete",
			});
		} else if (part.type === "data-passages" && part.data.posts.length > 0) {
			const { posts } = part.data;
			const only = posts.length === 1 ? posts[0] : undefined;
			steps.push({
				icon: "search",
				label: only
					? `Found a passage in ${only.title}`
					: `Found passages in ${posts.length} posts`,
				status: "complete",
				...(only
					? { href: only.url }
					: { detail: posts.map((post) => post.title).join("\n") }),
			});
		} else if (part.type === "data-scene") {
			steps.push({
				icon: "cloud",
				label: "Added the banner controls",
				status: "complete",
			});
		} else if (part.type === "reasoning") {
			const text = part.text.trim();
			const thinking = part.state === "streaming";
			const last = steps.at(-1);
			let row = last?.icon === "lightbulb" ? last : undefined;
			if (!row && (text || thinking)) {
				row = { icon: "lightbulb", label: "Thinking", status: "active" };
				steps.push(row);
			}
			if (row) {
				if (text) row.detail = row.detail ? `${row.detail}\n\n${text}` : text;
				row.status = thinking ? "active" : "complete";
				row.label = thinking ? "Thinking" : "Thought";
			}
		} else if (part.type === "text") {
			if (!reply && part.text.trim()) {
				reply = {
					icon: "cpu",
					label: "Writing the reply",
					status: "active",
				};
				steps.push(reply);
			}
			if (part.state === "streaming") textStreaming = true;
		} else {
			const step = toolStep(part, moves);
			if (step) steps.push(step);
		}
	}
	if (reply) {
		reply.label = textStreaming ? "Writing the reply" : "Wrote the reply";
		reply.status = textStreaming ? "active" : "complete";
	}
	const usage = usageDetail(message.metadata);
	if (reply && usage) reply.data = usage;
	return steps;
}

export function replyView(
	message: GuideUIMessage,
	live = false,
	moves: Readonly<Record<string, PageMove>> = {},
): ReplyView {
	const trace = traceSteps(message, moves);
	if (!live) {
		for (const step of trace) {
			if (step.status !== "active") continue;
			step.status = "interrupted";
			step.label += " (interrupted)";
		}
	}
	const hasModelPart = message.parts.some(
		(part) =>
			part.type === "data-context" ||
			part.type === "reasoning" ||
			part.type === "data-passages" ||
			part.type === "tool-read_post" ||
			part.type === "tool-query_site_history" ||
			part.type === "tool-show_scene_controls",
	);
	const withoutModel = !live && !message.metadata && !hasModelPart;
	const view: ReplyView = {
		// A reply with no model call (a greeting, or the notes answer) says so,
		// rather than claim the model wrote it.
		trace: withoutModel
			? trace.map((step) =>
					step.icon === "cpu" && step.status === "complete"
						? {
								icon: "files",
								label: "Answered without the model",
								status: "complete",
							}
						: step,
				)
			: trace,
		text: "",
		notices: [],
		page: null,
		posts: [],
		changes: [],
		scene: false,
	};
	for (const part of message.parts) {
		if (
			part.type === "tool-query_site_history" &&
			part.state === "output-available"
		) {
			view.changes.push(
				...part.output.changes.map(({ title, url, date }) => ({
					title,
					url,
					date,
				})),
			);
		}
		if (part.type === "text") view.text += part.text;
		else if (part.type === "data-notice") view.notices.push(part.data.text);
		else if (
			part.type === "data-scene" ||
			(part.type === "tool-show_scene_controls" &&
				part.state === "output-available")
		)
			view.scene = true;
		else if (
			part.type === "tool-open_page" &&
			part.state === "output-available"
		) {
			view.page = { toolCallId: part.toolCallId, output: part.output };
		} else if (part.type === "data-page" && part.id && !view.page) {
			view.page = { toolCallId: part.id, output: part.data };
		} else if (
			part.type === "tool-read_post" &&
			part.state === "output-available" &&
			!view.posts.some((post) => post.url === part.output.url)
		) {
			view.posts.push(part.output);
		} else if (
			part.type === "data-post" &&
			!view.posts.some((post) => post.url === part.data.url)
		) {
			view.posts.push(part.data);
		}
	}
	view.text = view.text.trim();
	const citedPRs = new Set(
		[...view.text.matchAll(/#(\d+)\b|【(\d+)】/g)].map(
			(match) => match[1] ?? match[2],
		),
	);
	view.changes = view.changes
		.filter(
			(change) =>
				citedPRs.size === 0 || citedPRs.has(change.url.split("/").pop() ?? ""),
		)
		.slice(0, 3);
	return view;
}

/** Keep the current phase through gaps between stream parts. */
export function currentStep(
	steps: readonly GuideStep[],
): GuideStep | undefined {
	const active = [...steps].reverse().find((step) => step.status === "active");
	if (active) return active;
	const last = steps.at(-1);
	if (!last || last.status !== "complete") return undefined;
	const label =
		last.tool === "query_site_history"
			? "Reading the site history"
			: last.tool === "read_post"
				? "Reading a post"
				: last.tool === "open_page"
					? "Choosing a page"
					: last.tool === "show_scene_controls"
						? "Adding the banner controls"
						: last.icon === "lightbulb"
							? "Thinking"
							: last.icon === "cpu"
								? "Writing the reply"
								: undefined;
	return label ? { ...last, label } : undefined;
}

/** The trace's one-line header: the step in progress while live, then how
 *  long the turn took. */
export function traceSummary(
	message: GuideUIMessage | null,
	trace: readonly GuideStep[],
	live: boolean,
): string {
	if (live) return currentStep(trace)?.label ?? "Thinking";
	const ms = message?.metadata?.ms;
	const failed = trace.filter((step) => step.status === "error").length;
	const outcomes = [
		...(failed ? [`${failed} step${failed === 1 ? "" : "s"} failed`] : []),
		...(trace.some((step) => step.status === "interrupted")
			? ["Interrupted"]
			: []),
	];
	return (
		[ms ? `Worked for ${(ms / 1000).toFixed(1)}s` : "", ...outcomes]
			.filter(Boolean)
			.join(" · ") || "How this was made"
	);
}

/** How a page call ended: the page changed, or the current page scrolled. */
export type PageMove = "opened" | "scrolled";

/** A source the reply used, drawn as a card under it: a page of this site
 *  the guide opened, or a blog post it read. */
export type SourceCard = {
	href: string;
	title: string;
	meta: string;
	/** The page move is in progress. */
	active: boolean;
	/** Opens in a new tab: the blog lives off this site. */
	external: boolean;
};

const postDate = new Intl.DateTimeFormat("en-US", {
	month: "short",
	day: "numeric",
	year: "numeric",
	timeZone: "UTC",
});

export function postCard(post: ReadPostOutput): SourceCard {
	const parsedDate = post.date ? new Date(`${post.date}T00:00:00Z`) : null;
	const date =
		parsedDate && !Number.isNaN(parsedDate.getTime())
			? postDate.format(parsedDate)
			: undefined;
	let url: URL | null = null;
	try {
		url = new URL(post.url);
	} catch {
		url = null;
	}
	// Hyphens delimit context in text fragments, even inside encoded phrases.
	const fragment = post.fragmentText
		? encodeURIComponent(post.fragmentText).replaceAll("-", "%2D")
		: null;
	return {
		href:
			fragment && url && !url.hash
				? `${post.url}#:~:text=${fragment}`
				: post.url,
		title: post.title,
		meta: [url?.host, date].filter(Boolean).join(" · "),
		active: false,
		external: true,
	};
}

/** The page call as a card: in progress while the reply streams and the
 *  follow waits, then what happened, or where it goes when the visitor's own
 *  action cancelled it. Nothing when it would point at where they are. */
export function pageCard(
	output: OpenPageOutput,
	state: { pending: boolean; moved: PageMove | undefined; pagePath: string },
): SourceCard | null {
	const { href, label, section } = output;
	const samePage = state.pagePath === href;
	if (samePage && !section && !state.moved) return null;
	const card = {
		href: section ? `${href}#${section.id}` : href,
		title: label,
		active: false,
		external: false,
	};
	if (state.pending) {
		const meta =
			samePage && section
				? `Scrolling to ${section.label}`
				: section
					? `Opening at ${section.label}`
					: "Opening";
		return { ...card, meta, active: true };
	}
	if (state.moved === "scrolled" && section)
		return { ...card, meta: `Scrolled to ${section.label}` };
	if (state.moved === "opened")
		return {
			...card,
			meta: section ? `Opened at ${section.label}` : "Opened",
		};
	const path = `andrei.bio${href}`;
	return { ...card, meta: section ? `${section.label} · ${path}` : path };
}

export type Turn = {
	id: string;
	question: GuideUIMessage | null;
	reply: GuideUIMessage | null;
};

/** A turn is one question and the reply under it, the unit the thread
 *  anchors to. A reply with no question before it gets its own turn. */
export function groupTurns(messages: readonly GuideUIMessage[]): Turn[] {
	const turns: Turn[] = [];
	for (const message of messages) {
		const current = turns.at(-1);
		if (message.role === "assistant" && current && !current.reply) {
			current.reply = message;
		} else if (message.role === "user") {
			turns.push({ id: message.id, question: message, reply: null });
		} else {
			turns.push({ id: message.id, question: null, reply: message });
		}
	}
	return turns;
}

/** What the panel says when a request fails before any reply: the route's
 *  bot check (403) and the firewall's rate limit (429) each get advice that
 *  fits; anything else gets a retry. */
export function failureNotice(error: unknown): string {
	const status = statusCodeOf(error);
	if (status === 429)
		return "Lots of questions from this connection. Try again in a few minutes.";
	if (status === 403)
		return "The guide couldn't confirm this is a browser. Reload the page and try again.";
	return "The guide couldn't answer. Try again.";
}
