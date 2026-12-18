import { Marked } from "marked";

const ESCAPES: Record<string, string> = {
	"&": "&amp;",
	"<": "&lt;",
	">": "&gt;",
	'"': "&quot;",
	"'": "&#39;",
};

function escapeHtml(text: string): string {
	return text.replace(/[&<>"']/g, (char) => ESCAPES[char] ?? char);
}

const SITE_ORIGIN = /^https:\/\/(?:www\.)?andrei\.bio(?=\/|$)/i;
const PR_NUMBER_SPACE = /[\u2007\u2009\u202f](?=#\d)/g;

/** Site paths, https, and mailto only; `//host` is protocol-relative and counts as external. */
function safeHref(href: string): string | null {
	if (SITE_ORIGIN.test(href)) return href.replace(SITE_ORIGIN, "") || "/";
	if (href.startsWith("/") && !href.startsWith("//")) return href;
	if (/^(https:|mailto:)/i.test(href)) return href;
	return null;
}

// Model output is untrusted: raw HTML renders as text, images render as alt text,
// and links allow only safe targets in a separate Marked instance.
const chatMarked = new Marked({
	gfm: true,
	breaks: true,
	walkTokens(token) {
		if (token.type === "text") {
			token.text = token.text.replace(PR_NUMBER_SPACE, " ");
		}
	},
	renderer: {
		html({ text }) {
			return escapeHtml(text);
		},
		image({ text }) {
			return escapeHtml(text);
		},
		link({ href, tokens }) {
			const label = this.parser.parseInline(tokens);
			const safe = safeHref(href);
			if (!safe) return label;
			const external = !safe.startsWith("/");
			const attrs = external
				? ' target="_blank" rel="noopener noreferrer"'
				: "";
			return `<a href="${escapeHtml(safe)}" class="markdown-link"${attrs}>${label}</a>`;
		},
	},
});

const WORD_CHAR = /[\p{L}\p{N}]/u;
const LIST_MARKER = /^[ \t]*(?:[*+-]|\d+[.)])[ \t]+/;

/** Closes unclosed fences, inline code, and emphasis markers in the active paragraph. */
export function completeStreamingMarkdown(markdown: string): string {
	let fenceChar = "";
	let fenceLen = 0;
	let lastParagraphStart = 0;
	let offset = 0;

	while (offset <= markdown.length) {
		const nl = markdown.indexOf("\n", offset);
		const lineEnd = nl === -1 ? markdown.length : nl;
		const line = markdown.slice(offset, lineEnd);

		if (fenceLen === 0) {
			const open = line.match(/^[ ]{0,3}(`{3,}|~{3,})/);
			if (open?.[1]) {
				fenceChar = open[1][0] ?? "`";
				fenceLen = open[1].length;
			} else if (line.trim() === "" && nl !== -1) {
				lastParagraphStart = nl + 1;
			}
		} else {
			const close = line.match(/^[ ]{0,3}(`{3,}|~{3,})[ \t]*$/);
			if (
				close?.[1] &&
				close[1][0] === fenceChar &&
				close[1].length >= fenceLen
			) {
				fenceChar = "";
				fenceLen = 0;
			}
		}

		if (nl === -1) break;
		offset = nl + 1;
	}

	if (fenceLen > 0) {
		const sep = markdown.endsWith("\n") ? "" : "\n";
		return `${markdown}${sep}${fenceChar.repeat(fenceLen)}`;
	}

	const tail = markdown.slice(lastParagraphStart);
	const stack: Array<{ marker: string; hasContent: boolean }> = [];
	let inCodeTicks = 0;
	let inLinkDest = false;
	let parenDepth = 0;
	let atLineStart = true;

	for (let i = 0; i < tail.length; ) {
		if (atLineStart && inCodeTicks === 0 && !inLinkDest) {
			const markerMatch = tail.slice(i).match(LIST_MARKER);
			if (markerMatch) {
				i += markerMatch[0].length;
				atLineStart = false;
				continue;
			}
			atLineStart = false;
		}

		const ch = tail[i];
		if (ch === "\n") {
			atLineStart = true;
			if (inLinkDest) {
				inLinkDest = false;
				parenDepth = 0;
			}
			i += 1;
			continue;
		}

		if (ch === "`") {
			let run = 1;
			while (tail[i + run] === "`") run += 1;
			if (inCodeTicks === 0) {
				inCodeTicks = run;
				for (const item of stack) item.hasContent = true;
			} else if (run === inCodeTicks) {
				inCodeTicks = 0;
			}
			i += run;
			continue;
		}

		if (inCodeTicks > 0) {
			i += 1;
			continue;
		}

		if (ch === "\\" && i + 1 < tail.length) {
			for (const item of stack) item.hasContent = true;
			i += 2;
			continue;
		}

		if (inLinkDest) {
			if (ch === "(") parenDepth += 1;
			else if (ch === ")") {
				parenDepth -= 1;
				if (parenDepth === 0) inLinkDest = false;
			}
			i += 1;
			continue;
		}

		if (ch === "]" && tail[i + 1] === "(") {
			inLinkDest = true;
			parenDepth = 1;
			i += 2;
			continue;
		}

		const two = tail.slice(i, i + 2);
		const isDouble = two === "**" || two === "__" || two === "~~";
		const marker = isDouble ? two : ch === "*" || ch === "_" ? ch : null;

		if (marker) {
			const prev = tail[i - 1] ?? "";
			const next = tail[i + marker.length] ?? "";
			const isUnderscore = ch === "_";
			const canOpen =
				next !== "" &&
				!/\s/.test(next) &&
				(!isUnderscore || !WORD_CHAR.test(prev));
			const canClose =
				prev !== "" &&
				!/\s/.test(prev) &&
				(!isUnderscore || !WORD_CHAR.test(next));

			let matchIdx = -1;
			for (let s = stack.length - 1; s >= 0; s -= 1) {
				if (stack[s]?.marker === marker) {
					matchIdx = s;
					break;
				}
			}

			if (matchIdx !== -1 && canClose && stack[matchIdx]?.hasContent) {
				stack.length = matchIdx;
				i += marker.length;
				continue;
			}
			if (canOpen) {
				stack.push({ marker, hasContent: false });
				i += marker.length;
				continue;
			}
		}

		if (ch && !/\s/.test(ch)) {
			for (const item of stack) item.hasContent = true;
		}
		i += 1;
	}

	if (inLinkDest) return markdown;

	const closers = stack
		.filter((item) => item.hasContent)
		.reverse()
		.map((item) => item.marker)
		.join("");
	const codeCloser = inCodeTicks > 0 ? "`".repeat(inCodeTicks) : "";
	if (!codeCloser && !closers) return markdown;

	if (!codeCloser) {
		const trimmedEnd = markdown.replace(/[ \t]+$/, "");
		const trailing = markdown.slice(trimmedEnd.length);
		return `${trimmedEnd}${closers}${trailing}`;
	}
	return `${markdown}${codeCloser}${closers}`;
}

export function renderChatMarkdown(markdown: string): string {
	const html = chatMarked.parse(markdown, { async: false });
	if (typeof html !== "string")
		throw new Error("Expected synchronous markdown");
	return html;
}

export function renderStreamingChatMarkdown(markdown: string): string {
	return renderChatMarkdown(completeStreamingMarkdown(markdown));
}
