import { afterEach, describe, expect, mock, test } from "bun:test";
import { EVAL_HEADER } from "./botGuard";

const chat = (headers: Record<string, string> = {}) =>
	new Request("https://www.andrei.bio/api/chat", { method: "POST", headers });

describe("bot guard", () => {
	afterEach(() => {
		mock.restore();
	});

	test("the eval's secret header passes, and only with the right value", async () => {
		mock.module("botid/server", () => ({
			checkBotId: async () => ({ isBot: true }),
		}));
		const { isAutomated: guarded } = await import("./botGuard");
		expect(await guarded(chat({ [EVAL_HEADER]: "s3cret" }), "s3cret")).toBe(
			false,
		);
		expect(await guarded(chat({ [EVAL_HEADER]: "nope" }), "s3cret")).toBe(true);
		// No header at all goes to the challenge.
		expect(await guarded(chat(), "s3cret")).toBe(true);
	});
});
