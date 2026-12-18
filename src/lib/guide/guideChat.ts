import { createSubscriber } from "svelte/reactivity";
import type { SceneParts } from "../weather/scene";
import {
	applyUIMessageChunk,
	ChatHttpError,
	createStreamState,
	finalizeStreamingParts,
	parseSseEvents,
} from "./chatStream";
import type { ChatTurn, GuideUIMessage } from "./chatTypes";

export type GuideChatStatus = "ready" | "submitted" | "streaming" | "error";

export type GuideChat = {
	messages: GuideUIMessage[];
	readonly status: GuideChatStatus;
	readonly error: Error | undefined;
	sendMessage(input: { text: string }): Promise<void>;
	stop(): Promise<void>;
	clearError(): void;
};

type GuideChatOptions = {
	messages: GuideUIMessage[];
	body: (messages: GuideUIMessage[]) => {
		messages: ChatTurn[];
		page: string;
		scene?: SceneParts;
	};
	onFinish: (message: GuideUIMessage, completed: boolean) => void;
};

class NativeGuideChat implements GuideChat {
	#messages: GuideUIMessage[];
	#status: GuideChatStatus = "ready";
	#error: Error | undefined;
	#controller: AbortController | null = null;
	#options: GuideChatOptions;
	#subscribe: () => void;
	#notify: () => void = () => {};

	constructor(options: GuideChatOptions) {
		this.#options = options;
		this.#messages = [...options.messages];
		this.#subscribe = createSubscriber((update) => {
			this.#notify = update;
			return () => {
				this.#notify = () => {};
			};
		});
	}

	get messages(): GuideUIMessage[] {
		this.#subscribe();
		return this.#messages;
	}

	set messages(next: GuideUIMessage[]) {
		this.#messages = next;
		this.#notify();
	}

	get status(): GuideChatStatus {
		this.#subscribe();
		return this.#status;
	}

	get error(): Error | undefined {
		this.#subscribe();
		return this.#error;
	}

	clearError(): void {
		this.#error = undefined;
		if (this.#status === "error") this.#status = "ready";
		this.#notify();
	}

	async stop(): Promise<void> {
		const controller = this.#controller;
		if (!controller) return;
		this.#controller = null;
		controller.abort();
		const last = this.#messages.at(-1);
		if (last?.role === "assistant" && finalizeStreamingParts(last)) {
			this.#messages = [
				...this.#messages.slice(0, -1),
				{ ...last, parts: [...last.parts] },
			];
		}
		if (this.#status === "submitted" || this.#status === "streaming") {
			this.#status = "ready";
		}
		this.#notify();
	}

	async sendMessage({ text }: { text: string }): Promise<void> {
		this.#controller?.abort();
		const controller = new AbortController();
		this.#controller = controller;
		this.#error = undefined;

		const userMessage: GuideUIMessage = {
			id: crypto.randomUUID(),
			role: "user",
			parts: [{ type: "text", text }],
		};
		this.#messages = [...this.#messages, userMessage];
		this.#status = "submitted";
		this.#notify();

		let assistant: GuideUIMessage | null = null;
		try {
			const response = await fetch("/api/chat", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(this.#options.body(this.#messages)),
				signal: controller.signal,
			});
			if (!response.ok) {
				let message = `Request failed (${response.status})`;
				try {
					const payload: unknown = await response.json();
					if (
						typeof payload === "object" &&
						payload !== null &&
						"error" in payload &&
						typeof payload.error === "string"
					) {
						message = payload.error;
					}
				} catch {
					// Keep the status-based fallback message.
				}
				throw new ChatHttpError(response.status, message);
			}
			if (!response.body) throw new Error("Empty response body");

			assistant = {
				id: crypto.randomUUID(),
				role: "assistant",
				parts: [],
			};
			this.#messages = [...this.#messages, assistant];
			this.#status = "streaming";
			this.#notify();

			const state = createStreamState();
			let finishedCleanly = true;

			for await (const event of parseSseEvents(response.body)) {
				if (this.#controller !== controller) {
					finishedCleanly = false;
					break;
				}
				const result = applyUIMessageChunk(assistant, event, state);
				if (result.changed) {
					this.#messages = [
						...this.#messages.slice(0, -1),
						{ ...assistant, parts: [...assistant.parts] },
					];
					this.#notify();
				}
				if (result.errorText !== undefined) {
					finalizeStreamingParts(assistant);
					this.#error = new Error(result.errorText);
					this.#status = "error";
					this.#messages = [
						...this.#messages.slice(0, -1),
						{ ...assistant, parts: [...assistant.parts] },
					];
					this.#notify();
					this.#controller = null;
					this.#options.onFinish(
						{ ...assistant, parts: [...assistant.parts] },
						false,
					);
					return;
				}
				if (result.aborted) {
					finishedCleanly = false;
					break;
				}
			}

			if (this.#controller !== controller) return;
			finalizeStreamingParts(assistant);
			const snapshot = { ...assistant, parts: [...assistant.parts] };
			this.#messages = [...this.#messages.slice(0, -1), snapshot];
			this.#status = "ready";
			this.#controller = null;
			this.#notify();
			this.#options.onFinish(snapshot, finishedCleanly);
		} catch (error) {
			if (this.#controller !== controller) return;
			this.#controller = null;
			const isAbort =
				controller.signal.aborted ||
				(error instanceof DOMException && error.name === "AbortError");
			if (assistant) {
				finalizeStreamingParts(assistant);
				const snapshot = { ...assistant, parts: [...assistant.parts] };
				this.#messages = [...this.#messages.slice(0, -1), snapshot];
				if (isAbort) {
					this.#status = "ready";
					this.#notify();
					this.#options.onFinish(snapshot, false);
					return;
				}
				this.#error =
					error instanceof Error ? error : new Error("Request failed");
				this.#status = "error";
				this.#notify();
				this.#options.onFinish(snapshot, false);
				return;
			}
			if (isAbort) {
				this.#status = "ready";
				this.#notify();
				return;
			}
			this.#error =
				error instanceof Error ? error : new Error("Request failed");
			this.#status = "error";
			this.#notify();
		}
	}
}

export function createGuideChat(options: GuideChatOptions): GuideChat {
	return new NativeGuideChat(options);
}
