import { afterEach, describe, expect, test } from "bun:test";
import {
	createUIMessageStream,
	createUIMessageStreamResponse,
	readUIMessageStream,
} from "ai";
import {
	applyUIMessageChunk,
	createStreamState,
	parseSseEvents,
} from "./chatStream";
import type { GuideUIMessage } from "./chatTypes";
import { createGuideChat } from "./guideChat";
import { failureNotice, replyView } from "./guideTurn";

const originalFetch = globalThis.fetch;

afterEach(() => {
	globalThis.fetch = originalFetch;
});

function splitIntoTinyChunks(
	stream: ReadableStream<Uint8Array>,
	chunkSize = 7,
): ReadableStream<Uint8Array> {
	const reader = stream.getReader();
	return new ReadableStream<Uint8Array>({
		async pull(controller) {
			const { done, value } = await reader.read();
			if (done) {
				controller.close();
				return;
			}
			for (let offset = 0; offset < value.length; offset += chunkSize) {
				controller.enqueue(value.slice(offset, offset + chunkSize));
			}
		},
	});
}

describe("native SSE chat stream", () => {
	test("matches AI SDK readUIMessageStream across text, reasoning, tools, data parts, and metadata", async () => {
		const buildStream = () =>
			createUIMessageStream<GuideUIMessage>({
				execute: ({ writer }) => {
					writer.write({ type: "start", messageId: "msg-1" });
					writer.write({
						type: "data-context",
						data: { notes: 12, posts: 18, sections: 9, page: "Canon" },
					});
					writer.write({
						type: "data-passages",
						data: {
							posts: [
								{
									title: "3 Weeks In",
									url: "https://blog.andrei.bio/p/3-weeks-in",
									date: "2025-06-21",
								},
							],
						},
					});
					writer.write({ type: "reasoning-start", id: "r-1" });
					writer.write({
						type: "reasoning-delta",
						id: "r-1",
						delta: "Checking the canon notes — ",
					});
					writer.write({
						type: "reasoning-delta",
						id: "r-1",
						delta: "found Demian.",
					});
					writer.write({ type: "reasoning-end", id: "r-1" });
					writer.write({
						type: "tool-input-available",
						toolCallId: "call-open",
						toolName: "open_page",
						input: { path: "/canon", section: "writers" },
					});
					writer.write({
						type: "tool-output-available",
						toolCallId: "call-open",
						output: {
							href: "/canon",
							label: "Canon",
							section: { id: "writers", label: "Writers" },
						},
					});
					writer.write({
						type: "tool-input-available",
						toolCallId: "call-post",
						toolName: "read_post",
						input: { slug: "3-weeks-in" },
					});
					writer.write({
						type: "tool-output-error",
						toolCallId: "call-post",
						errorText: "Missing post",
					});
					writer.write({
						type: "tool-input-available",
						toolCallId: "call-history",
						toolName: "query_site_history",
						input: { months: 6 },
					});
					writer.write({
						type: "tool-output-available",
						toolCallId: "call-history",
						output: {
							repository: "andreicstoica/personal-site",
							from: "2026-06-18",
							through: "2026-12-18",
							totalMerged: 2,
							matching: 1,
							truncated: false,
							changes: [],
						},
					});
					writer.write({
						type: "tool-input-available",
						toolCallId: "call-scene",
						toolName: "show_scene_controls",
						input: {},
					});
					writer.write({
						type: "tool-output-available",
						toolCallId: "call-scene",
						output: { shown: true },
					});
					writer.write({
						type: "data-page",
						id: "page-1",
						data: { href: "/writing", label: "Writing" },
					});
					writer.write({
						type: "data-post",
						id: "post-1",
						data: {
							title: "3 Weeks In",
							url: "https://blog.andrei.bio/p/3-weeks-in",
						},
					});
					writer.write({
						type: "data-scene",
						id: "scene-1",
						data: { shown: true },
					});
					writer.write({
						type: "data-notice",
						data: { text: "Fallback note" },
					});
					writer.write({ type: "text-start", id: "t-1" });
					writer.write({
						type: "text-delta",
						id: "t-1",
						delta: "Andrei enjoys ",
					});
					writer.write({
						type: "text-delta",
						id: "t-1",
						delta: "Demian — and café notes.",
					});
					writer.write({ type: "text-end", id: "t-1" });
					writer.write({
						type: "message-metadata",
						messageMetadata: {
							model: "gpt-oss-120b",
							provider: "cerebras",
							inputTokens: 400,
							outputTokens: 25,
						},
					});
					writer.write({ type: "finish" });
				},
			});

		let sdkMessage: GuideUIMessage | undefined;
		for await (const message of readUIMessageStream<GuideUIMessage>({
			stream: buildStream(),
		})) {
			sdkMessage = message;
		}
		expect(sdkMessage).toBeDefined();

		const response = createUIMessageStreamResponse({ stream: buildStream() });
		expect(response.body).not.toBeNull();
		const nativeMessage: GuideUIMessage = {
			id: "temp",
			role: "assistant",
			parts: [],
		};
		const state = createStreamState();
		for await (const chunk of parseSseEvents(
			splitIntoTinyChunks(response.body as ReadableStream<Uint8Array>, 7),
		)) {
			applyUIMessageChunk(nativeMessage, chunk, state);
		}

		expect(nativeMessage.id).toBe(sdkMessage?.id ?? "");
		expect(nativeMessage.metadata).toEqual(sdkMessage?.metadata);
		expect(JSON.parse(JSON.stringify(nativeMessage.parts))).toEqual(
			JSON.parse(JSON.stringify(sdkMessage?.parts ?? [])),
		);
		expect(replyView(nativeMessage)).toEqual(
			replyView(sdkMessage as GuideUIMessage),
		);
	});

	test("surfaces error chunks cleanly", async () => {
		const stream = createUIMessageStream<GuideUIMessage>({
			execute: ({ writer }) => {
				writer.write({ type: "start", messageId: "err-1" });
				writer.write({ type: "text-start", id: "t-1" });
				writer.write({ type: "text-delta", id: "t-1", delta: "Partial" });
				writer.write({ type: "error", errorText: "boom" });
			},
		});
		const response = createUIMessageStreamResponse({ stream });
		const message: GuideUIMessage = {
			id: "temp",
			role: "assistant",
			parts: [],
		};
		const state = createStreamState();
		let sawError: string | undefined;
		for await (const chunk of parseSseEvents(
			response.body as ReadableStream<Uint8Array>,
		)) {
			const res = applyUIMessageChunk(message, chunk, state);
			if (res.errorText) sawError = res.errorText;
		}
		expect(sawError).toBe("boom");
	});

	test("createGuideChat maps 429/403 HTTP errors for failureNotice and supports clearError", async () => {
		for (const [status, expected] of [
			[429, "few minutes"],
			[403, "Reload the page"],
		] as const) {
			globalThis.fetch = (async () =>
				Response.json(
					{ error: "blocked" },
					{ status },
				)) as unknown as typeof fetch;
			const chat = createGuideChat({
				messages: [],
				body: () => ({ messages: [], page: "/" }),
				onFinish: () => {},
			});
			await chat.sendMessage({ text: "hello" });
			expect(chat.status).toBe("error");
			expect(failureNotice(chat.error)).toContain(expected);
			chat.clearError();
			expect(chat.status).toBe("ready");
			expect(chat.error).toBeUndefined();
		}
	});

	test("createGuideChat aborts cleanly on stop without setting error", async () => {
		let finished: boolean | undefined;
		globalThis.fetch = (async (_url: string, init?: RequestInit) => {
			return new Response(
				new ReadableStream<Uint8Array>({
					start(controller) {
						controller.enqueue(
							new TextEncoder().encode(
								'data: {"type":"text-start","id":"t-1"}\n\ndata: {"type":"text-delta","id":"t-1","delta":"Hi"}\n\n',
							),
						);
						init?.signal?.addEventListener("abort", () => {
							controller.error(new DOMException("Aborted", "AbortError"));
						});
					},
				}),
				{ headers: { "Content-Type": "text/event-stream" } },
			);
		}) as unknown as typeof fetch;

		const chat = createGuideChat({
			messages: [],
			body: () => ({ messages: [], page: "/" }),
			onFinish: (_message, completed) => {
				finished = completed;
			},
		});
		const pending = chat.sendMessage({ text: "hello" });
		await new Promise((resolve) => setTimeout(resolve, 10));
		await chat.stop();
		await pending;
		expect(chat.status).toBe("ready");
		expect(chat.error).toBeUndefined();
		expect(finished).toBeUndefined();
		const last = chat.messages.at(-1);
		expect(last?.parts[0]).toEqual({
			type: "text",
			text: "Hi",
			state: "done",
		});
	});
});
