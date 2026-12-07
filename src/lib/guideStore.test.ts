import { expect, test } from "bun:test";
import type { GuideUIMessage } from "./chatTypes";
import {
	KEEP_MESSAGES,
	readStoredThread,
	writeStoredThread,
} from "./guideStore";

function memory() {
	const items = new Map<string, string>();
	return {
		getItem: (key: string) => items.get(key) ?? null,
		setItem: (key: string, value: string) => void items.set(key, value),
	};
}

const message = (id: number): GuideUIMessage => ({
	id: `m${id}`,
	role: "user",
	parts: [{ type: "text", text: `q${id}`, state: "done" }],
});

test("a saved thread comes back with its open state, scroll and moves", () => {
	const storage = memory();
	writeStoredThread(storage, "k", {
		open: true,
		messages: [message(1)],
		moved: { a: "opened" },
		scroll: 120,
	});
	expect(readStoredThread(storage, "k")).toEqual({
		open: true,
		messages: [message(1)],
		moved: { a: "opened" },
		scroll: 120,
	});
});

test("only the last messages are kept", () => {
	const storage = memory();
	writeStoredThread(storage, "k", {
		open: false,
		messages: Array.from({ length: KEEP_MESSAGES + 5 }, (_, i) => message(i)),
		moved: {},
		scroll: null,
	});
	const read = readStoredThread(storage, "k");
	expect(read?.messages).toHaveLength(KEEP_MESSAGES);
	expect(read?.messages[0]?.id).toBe("m5");
	expect(read?.scroll).toBeNull();
});

test("malformed or missing storage reads as no thread", () => {
	const storage = memory();
	expect(readStoredThread(storage, "k")).toBeNull();
	storage.setItem("k", "{not json");
	expect(readStoredThread(storage, "k")).toBeNull();
	storage.setItem("k", JSON.stringify({ open: "yes", messages: [] }));
	expect(readStoredThread(storage, "k")).toBeNull();
	storage.setItem(
		"k",
		JSON.stringify({ open: true, messages: [], moved: { x: "bogus" } }),
	);
	expect(readStoredThread(storage, "k")?.moved).toEqual({});
});
