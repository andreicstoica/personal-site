import {
	type GuideDataParts,
	type GuideMetadata,
	type GuidePart,
	type GuideUIMessage,
	isRecord,
} from "./chatTypes";

export class ChatHttpError extends Error {
	readonly statusCode: number;

	constructor(statusCode: number, message: string) {
		super(message);
		this.name = "ChatHttpError";
		this.statusCode = statusCode;
	}
}

export type StreamState = {
	textParts: Map<string, number>;
	reasoningParts: Map<string, number>;
	toolParts: Map<string, number>;
	toolNames: Map<string, string>;
};

export function createStreamState(): StreamState {
	return {
		textParts: new Map(),
		reasoningParts: new Map(),
		toolParts: new Map(),
		toolNames: new Map(),
	};
}

const DATA_PART_TYPES = new Set<`data-${keyof GuideDataParts}`>([
	"data-notice",
	"data-context",
	"data-page",
	"data-scene",
	"data-passages",
	"data-post",
]);

function mergeMetadata(message: GuideUIMessage, incoming: unknown): boolean {
	if (!isRecord(incoming)) return false;
	message.metadata = {
		...(message.metadata ?? {}),
		...(incoming as GuideMetadata),
	};
	return true;
}

function ensureToolPart(
	message: GuideUIMessage,
	state: StreamState,
	toolCallId: string,
	toolName: string,
): Record<string, unknown> {
	state.toolNames.set(toolCallId, toolName);
	const existingIndex = state.toolParts.get(toolCallId);
	if (existingIndex !== undefined) {
		const existing = message.parts[existingIndex];
		if (existing) return existing as unknown as Record<string, unknown>;
	}
	const part: Record<string, unknown> = {
		type: `tool-${toolName}`,
		toolCallId,
		state: "input-streaming",
	};
	state.toolParts.set(toolCallId, message.parts.length);
	message.parts.push(part as unknown as GuidePart);
	return part;
}

export function finalizeStreamingParts(message: GuideUIMessage): boolean {
	let changed = false;
	for (const part of message.parts) {
		if (
			(part.type === "text" || part.type === "reasoning") &&
			part.state === "streaming"
		) {
			part.state = "done";
			changed = true;
		}
	}
	return changed;
}

export function applyUIMessageChunk(
	message: GuideUIMessage,
	chunk: unknown,
	state: StreamState,
): { changed: boolean; errorText?: string; aborted?: boolean } {
	if (!isRecord(chunk) || typeof chunk.type !== "string") {
		return { changed: false };
	}

	switch (chunk.type) {
		case "start": {
			let changed = false;
			if (typeof chunk.messageId === "string") {
				message.id = chunk.messageId;
				changed = true;
			}
			if (mergeMetadata(message, chunk.messageMetadata)) changed = true;
			return { changed };
		}
		case "start-step":
			message.parts.push({ type: "step-start" });
			return { changed: true };
		case "text-start": {
			if (typeof chunk.id !== "string") return { changed: false };
			state.textParts.set(chunk.id, message.parts.length);
			message.parts.push({ type: "text", text: "", state: "streaming" });
			return { changed: true };
		}
		case "text-delta": {
			if (typeof chunk.id !== "string" || typeof chunk.delta !== "string") {
				return { changed: false };
			}
			let index = state.textParts.get(chunk.id);
			if (index === undefined) {
				index = message.parts.length;
				state.textParts.set(chunk.id, index);
				message.parts.push({ type: "text", text: "", state: "streaming" });
			}
			const part = message.parts[index];
			if (part?.type !== "text") return { changed: false };
			part.text += chunk.delta;
			part.state = "streaming";
			return { changed: true };
		}
		case "text-end": {
			if (typeof chunk.id !== "string") return { changed: false };
			const index = state.textParts.get(chunk.id);
			if (index === undefined) return { changed: false };
			const part = message.parts[index];
			if (part?.type !== "text") return { changed: false };
			part.state = "done";
			return { changed: true };
		}
		case "reasoning-start": {
			if (typeof chunk.id !== "string") return { changed: false };
			state.reasoningParts.set(chunk.id, message.parts.length);
			message.parts.push({
				type: "reasoning",
				id: chunk.id,
				text: "",
				state: "streaming",
			} as GuidePart);
			return { changed: true };
		}
		case "reasoning-delta": {
			if (typeof chunk.id !== "string" || typeof chunk.delta !== "string") {
				return { changed: false };
			}
			let index = state.reasoningParts.get(chunk.id);
			if (index === undefined) {
				index = message.parts.length;
				state.reasoningParts.set(chunk.id, index);
				message.parts.push({
					type: "reasoning",
					id: chunk.id,
					text: "",
					state: "streaming",
				} as GuidePart);
			}
			const part = message.parts[index];
			if (part?.type !== "reasoning") return { changed: false };
			part.text += chunk.delta;
			part.state = "streaming";
			return { changed: true };
		}
		case "reasoning-end": {
			if (typeof chunk.id !== "string") return { changed: false };
			const index = state.reasoningParts.get(chunk.id);
			if (index === undefined) return { changed: false };
			const part = message.parts[index];
			if (part?.type !== "reasoning") return { changed: false };
			part.state = "done";
			return { changed: true };
		}
		case "tool-input-start": {
			if (
				typeof chunk.toolCallId !== "string" ||
				typeof chunk.toolName !== "string"
			) {
				return { changed: false };
			}
			const part = ensureToolPart(
				message,
				state,
				chunk.toolCallId,
				chunk.toolName,
			);
			part.state = "input-streaming";
			return { changed: true };
		}
		case "tool-input-available": {
			if (
				typeof chunk.toolCallId !== "string" ||
				typeof chunk.toolName !== "string"
			) {
				return { changed: false };
			}
			const part = ensureToolPart(
				message,
				state,
				chunk.toolCallId,
				chunk.toolName,
			);
			part.state = "input-available";
			part.input = chunk.input;
			return { changed: true };
		}
		case "tool-input-error": {
			if (
				typeof chunk.toolCallId !== "string" ||
				typeof chunk.toolName !== "string"
			) {
				return { changed: false };
			}
			const part = ensureToolPart(
				message,
				state,
				chunk.toolCallId,
				chunk.toolName,
			);
			part.state = "output-error";
			part.input = chunk.input;
			part.errorText =
				typeof chunk.errorText === "string" ? chunk.errorText : "Tool error";
			return { changed: true };
		}
		case "tool-output-available": {
			if (typeof chunk.toolCallId !== "string") return { changed: false };
			const existingIndex = state.toolParts.get(chunk.toolCallId);
			const toolName = state.toolNames.get(chunk.toolCallId);
			if (existingIndex === undefined && !toolName) return { changed: false };
			const part =
				existingIndex !== undefined
					? (message.parts[existingIndex] as unknown as Record<string, unknown>)
					: ensureToolPart(
							message,
							state,
							chunk.toolCallId,
							toolName ?? "unknown",
						);
			part.state = "output-available";
			part.output = chunk.output;
			return { changed: true };
		}
		case "tool-output-error": {
			if (typeof chunk.toolCallId !== "string") return { changed: false };
			const existingIndex = state.toolParts.get(chunk.toolCallId);
			const toolName = state.toolNames.get(chunk.toolCallId);
			if (existingIndex === undefined && !toolName) return { changed: false };
			const part =
				existingIndex !== undefined
					? (message.parts[existingIndex] as unknown as Record<string, unknown>)
					: ensureToolPart(
							message,
							state,
							chunk.toolCallId,
							toolName ?? "unknown",
						);
			part.state = "output-error";
			part.errorText =
				typeof chunk.errorText === "string" ? chunk.errorText : "Tool error";
			return { changed: true };
		}
		case "message-metadata":
			return { changed: mergeMetadata(message, chunk.messageMetadata) };
		case "finish": {
			const metaChanged = mergeMetadata(message, chunk.messageMetadata);
			const doneChanged = finalizeStreamingParts(message);
			return { changed: metaChanged || doneChanged };
		}
		case "abort": {
			const doneChanged = finalizeStreamingParts(message);
			return { changed: doneChanged, aborted: true };
		}
		case "error":
			return {
				changed: false,
				errorText:
					typeof chunk.errorText === "string"
						? chunk.errorText
						: "Stream error",
			};
		default: {
			if (
				chunk.transient === true ||
				!DATA_PART_TYPES.has(chunk.type as `data-${keyof GuideDataParts}`)
			) {
				return { changed: false };
			}
			const id = typeof chunk.id === "string" ? chunk.id : undefined;
			if (id !== undefined) {
				const existing = message.parts.find(
					(part) => part.type === chunk.type && "id" in part && part.id === id,
				);
				if (existing) {
					(existing as unknown as Record<string, unknown>).data = chunk.data;
					return { changed: true };
				}
			}
			message.parts.push({
				type: chunk.type,
				...(id !== undefined ? { id } : {}),
				data: chunk.data,
			} as GuidePart);
			return { changed: true };
		}
	}
}

export async function* parseSseEvents(
	stream: ReadableStream<Uint8Array>,
): AsyncGenerator<unknown> {
	const reader = stream.getReader();
	const decoder = new TextDecoder("utf-8");
	let buffer = "";

	const drain = (): unknown[] => {
		const events: unknown[] = [];
		for (;;) {
			const match = buffer.match(/\r?\n\r?\n/);
			if (!match || match.index === undefined) break;
			const rawEvent = buffer.slice(0, match.index);
			buffer = buffer.slice(match.index + match[0].length);
			const dataLines: string[] = [];
			for (const line of rawEvent.split(/\r?\n/)) {
				if (line.startsWith(":") || !line.startsWith("data:")) continue;
				const value = line.slice(5);
				dataLines.push(value.startsWith(" ") ? value.slice(1) : value);
			}
			if (dataLines.length === 0) continue;
			const payload = dataLines.join("\n");
			if (payload === "[DONE]") continue;
			try {
				events.push(JSON.parse(payload));
			} catch {
				// Skip malformed SSE frames rather than dropping the whole stream.
			}
		}
		return events;
	};

	try {
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			buffer += decoder.decode(value, { stream: true });
			for (const event of drain()) yield event;
		}
		buffer += decoder.decode();
		if (buffer.trim()) {
			buffer += "\n\n";
			for (const event of drain()) yield event;
		}
	} finally {
		reader.releaseLock();
	}
}
