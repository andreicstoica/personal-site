import { describe, expect, test } from "bun:test";
import { renderMarkdown } from "./markedRenderer";

describe("renderMarkdown", () => {
	test("wraps the last word of external links for the up-arrow mark", () => {
		const html = renderMarkdown(
			"Building at [Liftoff](https://onliftoff.com) and [our team](https://example.com/team).",
		);
		expect(html).toContain(
			'<a href="https://onliftoff.com" class="markdown-link" target="_blank" rel="noopener noreferrer"><span class="markdown-link-tail">Liftoff</span></a>',
		);
		expect(html).toContain(
			'our <span class="markdown-link-tail">team</span></a>',
		);
	});

	test("leaves internal links unmarked and on the same tab", () => {
		const html = renderMarkdown("Read [about](/about).");
		expect(html).toContain('<a href="/about" class="markdown-link">about</a>');
	});
});
