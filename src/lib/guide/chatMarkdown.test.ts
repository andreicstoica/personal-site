import { describe, expect, test } from "bun:test";
import {
	completeStreamingMarkdown,
	renderChatMarkdown,
	renderStreamingChatMarkdown,
} from "./chatMarkdown";

describe("chat markdown", () => {
	test("formats bold, italic, strike, code, and fences before closing markers arrive", () => {
		expect(renderStreamingChatMarkdown("- **Ursula Le Guin")).toMatch(
			/<strong(?: [^>]*)?>Ursula Le Guin<\/strong>/,
		);
		expect(renderStreamingChatMarkdown("- **Ursula Le Guin ")).toContain(
			"<strong>Ursula Le Guin</strong>",
		);
		expect(renderStreamingChatMarkdown("*italic")).toContain("<em>italic</em>");
		expect(renderStreamingChatMarkdown("~~gone")).toContain("<del>gone</del>");
		expect(renderStreamingChatMarkdown("Run `bun verify")).toContain(
			"<code>bun verify</code>",
		);
		expect(renderStreamingChatMarkdown("```ts\nconst x = 1")).toContain(
			'<pre><code class="language-ts">const x = 1',
		);
	});

	test("keeps snake_case, list bullets, and links clean while streaming", () => {
		expect(completeStreamingMarkdown("use snake_case_name")).toBe(
			"use snake_case_name",
		);
		expect(completeStreamingMarkdown("* first item")).toBe("* first item");
		const withLink = renderStreamingChatMarkdown(
			"**Read [Canon](https://andrei.bio/canon)",
		);
		expect(withLink).toContain("<strong>Read ");
		expect(withLink).toContain('href="/canon" class="markdown-link"');
		expect(completeStreamingMarkdown("See [x](https://ex")).toBe(
			"See [x](https://ex",
		);
	});

	test("keeps the guide's link, image, and HTML rules during streaming", () => {
		expect(
			renderStreamingChatMarkdown("[Canon](https://andrei.bio/canon)"),
		).toContain('href="/canon" class="markdown-link"');
		expect(renderStreamingChatMarkdown("Go to https://example.com")).toContain(
			'class="markdown-link" target="_blank" rel="noopener noreferrer"',
		);
		const image = renderStreamingChatMarkdown(
			"![a cat](https://example.com/cat.png)",
		);
		expect(image).toContain("a cat");
		expect(image).not.toContain("<img");
		expect(renderStreamingChatMarkdown("<b>text</b>")).toContain(
			"&lt;b&gt;text&lt;/b&gt;",
		);
	});

	test("renders emphasis, lists, and line breaks", () => {
		const html = renderChatMarkdown("**Writers**: *Demian*\n\n- one\n- two");
		expect(html).toContain("<strong>Writers</strong>");
		expect(html).toContain("<em>Demian</em>");
		expect(html).toContain("<li>one</li>");
	});

	test("PR references use a visible space without changing code or URLs", () => {
		const html = renderChatMarkdown(
			"Open\u202fGraph tags\u202f#53,\u2009#64. `tags\u202f#53` [source](https://example.com/a%20b)",
		);
		expect(html).toContain("Open\u202fGraph tags #53, #64.");
		expect(html).toContain("<code>tags\u202f#53</code>");
		expect(html).toContain('href="https://example.com/a%20b"');
	});

	test("raw HTML from the model renders as text", () => {
		const html = renderChatMarkdown('<img src=x onerror="alert(1)"> hi');
		expect(html).not.toContain("<img");
		expect(html).toContain("&lt;img");
	});

	test("keeps site, https, and mailto links and drops the rest", () => {
		expect(renderChatMarkdown("[canon](/canon)")).toContain('href="/canon"');
		expect(renderChatMarkdown("[x](https://blog.andrei.bio)")).toContain(
			'target="_blank"',
		);
		const scripted = renderChatMarkdown("[x](javascript:alert(1))");
		expect(scripted).not.toContain("href");
		expect(scripted).toContain("x");
		expect(renderChatMarkdown("[x](//evil.test)")).not.toContain("href");
		const own = renderChatMarkdown(
			"[canon](https://www.andrei.bio/canon#movies)",
		);
		expect(own).toContain('href="/canon#movies"');
		expect(own).not.toContain("_blank");
		expect(renderChatMarkdown("[x](https://andrei.bio.evil.test/)")).toContain(
			"_blank",
		);
	});

	test("images render as their alt text", () => {
		const html = renderChatMarkdown("![a cat](https://evil.test/x.png)");
		expect(html).not.toContain("<img");
		expect(html).toContain("a cat");
	});
});
