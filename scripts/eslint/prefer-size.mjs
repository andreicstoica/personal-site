// `size-*` sets width and height together. A matching w/h pair says the
// same thing twice and drifts the moment one side changes.

const TOKEN = /^((?:[a-z0-9-]+:)*)(w|h)-([a-z0-9.]+)$/;
// `size-screen` is not a utility; `w-screen h-screen` stays a pair.
const UNSUPPORTED = new Set(['screen']);

/**
 * @param {string} text a class attribute value
 * @returns {string} the text with matching w/h pairs rewritten to size-*
 */
export function rewriteSizePairs(text) {
	const tokens = [...text.matchAll(/\S+/g)];
	const parts = [];
	let at = 0;

	for (const match of tokens) {
		parts.push({
			leading: text.slice(at, match.index),
			token: match[0],
			replace: /** @type {string | null} */ (null),
			drop: false,
		});
		at = match.index + match[0].length;
	}

	const widths = new Map();
	for (const [index, part] of parts.entries()) {
		const found = TOKEN.exec(part.token);
		if (found?.[2] !== 'w' || UNSUPPORTED.has(found[3])) {
			continue;
		}
		const key = `${found[1]}|${found[3]}`;
		if (!widths.has(key)) {
			widths.set(key, index);
		}
	}

	const used = new Set();
	for (const part of parts) {
		const found = TOKEN.exec(part.token);
		if (found?.[2] !== 'h') {
			continue;
		}
		const key = `${found[1]}|${found[3]}`;
		const width = widths.get(key);
		if (width === undefined || used.has(width)) {
			continue;
		}
		used.add(width);
		parts[width].replace = `${found[1]}size-${found[3]}`;
		part.drop = true;
	}

	if (!used.size) {
		return text;
	}

	let next = '';
	for (const part of parts) {
		if (part.drop) {
			continue;
		}
		next += part.leading + (part.replace ?? part.token);
	}

	return next.trim();
}

/**
 * Astro's literals include their quotes in the node range; Svelte's do not.
 * @param {string} source the node's source text
 * @param {string} next the rewritten class text
 * @returns {string}
 */
export function preserveQuotes(source, next) {
	const quote = source[0];
	return quote === '"' || quote === "'" ? `${quote}${next}${quote}` : next;
}

const CLASS_ATTRIBUTES = new Set(['class', 'className']);

/**
 * @param {any} attribute
 * @returns {{ node: any, text: string } | null}
 */
function classText(attribute) {
	if (attribute.type === 'JSXAttribute') {
		const name = attribute.name?.name;
		if (!CLASS_ATTRIBUTES.has(name)) {
			return null;
		}
		const value = attribute.value;
		if (value?.type === 'Literal' && typeof value.value === 'string') {
			return { node: value, text: value.value };
		}		return null;
	}

	if (attribute.key?.name !== 'class') {
		return null;
	}
	const parts = attribute.value ?? [];
	if (parts.length === 1 && parts[0].type === 'SvelteLiteral') {
		return { node: parts[0], text: parts[0].value };
	}
	return null;
}

/** @type {import('eslint').Rule.RuleModule} */
export const preferSize = {
	meta: {
		type: 'suggestion',
		fixable: 'code',
		docs: {
			description: 'Rewrite a matching w/h pair to size-*.',
		},
		schema: [],
		messages: {
			useSize: 'A matching w/h pair sets the same size twice. Use size-*.',
		},
	},
	/**
	 * @param {any} context
	 */
	create(context) {
		/**
		 * @param {any} attribute
		 */
		const check = (attribute) => {
			const found = classText(attribute);
			if (!found) {
				return;
			}
			const next = rewriteSizePairs(found.text);
			if (next === found.text) {
				return;
			}
			const source = context.sourceCode.getText(found.node);
			context.report({
				node: found.node,
				messageId: 'useSize',
				fix: (fixer) =>
					fixer.replaceText(found.node, preserveQuotes(source, next)),
			});
		};

		return {
			JSXAttribute: check,
			SvelteAttribute: check,
		};
	},
};
