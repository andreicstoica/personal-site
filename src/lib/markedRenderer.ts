import { marked } from "marked";

const renderer = new marked.Renderer();
renderer.link = ({ href, title, text }) => {
	const isExternal = href?.startsWith("http") ?? false;
	const externalAttrs = isExternal
		? ' target="_blank" rel="noopener noreferrer"'
		: "";
	const label = isExternal
		? text.replace(
				/([^\s<>]+)(?=(?:<\/?[a-zA-Z][^>]*>)*$)/,
				'<span class="markdown-link-tail">$1</span>',
			)
		: text;

	return `<a href="${href}" class="markdown-link"${externalAttrs}${title ? ` title="${title}"` : ""}>${label}</a>`;
};

marked.use({ renderer });

export function renderMarkdown(content: string): string {
	const html = marked.parse(content, { async: false });
	if (typeof html !== "string") {
		throw new Error("Expected synchronous markdown output");
	}
	return html;
}
