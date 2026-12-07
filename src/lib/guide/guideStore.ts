import {
	type GuideUIMessage,
	isRecord,
	parseStoredMessages,
} from "./chatTypes";
import type { PageMove } from "./guideTurn";

/** sessionStorage keeps the last 30 messages; the route gets the last 9,
 *  four exchanges and the new question. */
export const KEEP_MESSAGES = 30;

export type StoredThread = {
	open: boolean;
	messages: GuideUIMessage[];
	moved: Record<string, PageMove>;
	/** Where the thread was scrolled. Absent in threads saved before this. */
	scroll: number | null;
};

function parseMoved(value: unknown): Record<string, PageMove> {
	if (!isRecord(value)) return {};
	const out: Record<string, PageMove> = {};
	for (const [id, how] of Object.entries(value)) {
		if (how === "opened" || how === "scrolled") out[id] = how;
	}
	return out;
}

export function readStoredThread(
	storage: Pick<Storage, "getItem">,
	key: string,
): StoredThread | null {
	try {
		const raw = storage.getItem(key);
		if (!raw) return null;
		const parsed: unknown = JSON.parse(raw);
		if (!isRecord(parsed) || typeof parsed.open !== "boolean") return null;
		const messages = parseStoredMessages(parsed.messages);
		if (!messages) return null;
		const scroll =
			typeof parsed.scroll === "number" && parsed.scroll >= 0
				? parsed.scroll
				: null;
		return {
			open: parsed.open,
			messages,
			moved: parseMoved(parsed.moved),
			scroll,
		};
	} catch {
		return null;
	}
}

/** Private-mode and quota failures are not worth breaking the guide over; it
 *  just stops surviving a reload. */
export function writeStoredThread(
	storage: Pick<Storage, "setItem">,
	key: string,
	thread: StoredThread,
): void {
	try {
		storage.setItem(
			key,
			JSON.stringify({
				open: thread.open,
				messages: thread.messages.slice(-KEEP_MESSAGES),
				moved: thread.moved,
				...(thread.scroll !== null ? { scroll: thread.scroll } : {}),
			}),
		);
	} catch {
		// Storage unavailable.
	}
}
