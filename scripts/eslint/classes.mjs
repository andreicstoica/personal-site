// The local rules read class strings the way Svelte, Astro and JSX write them:
// `class="a b"`, `class={cn("a", "b")}`, Astro's `class:list={["a", cond && "b"]}`.
// Text is taken from the source, never from a decoded value, so a fix replaces
// the characters the reader sees.

const CLASS_ATTRIBUTES = new Set(['class', 'className', 'class:list']);

/** Class composition helpers. Only their arguments are classes. */
const CLASS_HELPERS = new Set([
	'cn',
	'clsx',
	'cx',
	'classnames',
	'twMerge',
	'twJoin',
	'cva',
	'tv',
]);

/**
 * @param {any} attribute
 * @returns {string | null}
 */
export function attributeName(attribute) {
	if (attribute.type === 'JSXAttribute') {
		const { name } = attribute;
		if (name.type === 'JSXIdentifier') {
			return name.name;
		}
		if (name.type === 'JSXNamespacedName') {
			return `${name.namespace.name}:${name.name.name}`;
		}
		return null;
	}
	if (attribute.type === 'SvelteDirective') {
		const local = attribute.key?.name?.name ?? attribute.key?.name;
		const prefix = { Class: 'class', EventHandler: 'on', StyleDirective: 'style' }[
			attribute.kind
		];
		return prefix && typeof local === 'string' ? `${prefix}:${local}` : null;
	}
	const key = attribute.key?.name;
	return typeof key === 'string' ? key : (key?.name ?? null);
}

/**
 * @param {any} attribute
 * @returns {boolean}
 */
export function isClassAttribute(attribute) {
	const name = attributeName(attribute);
	return name !== null && CLASS_ATTRIBUTES.has(name);
}

/**
 * @param {any} attribute
 * @returns {boolean}
 */
export function isHandlerAttribute(attribute) {
	const name = attributeName(attribute);
	return name !== null && /^on/.test(name);
}

/**
 * The tag an attribute sits on: `div`, `Icon`, `Dialog.Close`.
 * @param {any} attribute
 * @returns {string | null}
 */
export function elementName(attribute) {
	let node = attribute.parent;
	for (let depth = 0; node && depth < 3; depth += 1) {
		if (node.type === 'JSXOpeningElement') {
			return jsxName(node.name);
		}
		if (node.type === 'SvelteElement') {
			return svelteName(node.name);
		}
		node = node.parent;
	}
	return null;
}

/**
 * @param {any} name
 * @returns {string | null}
 */
function jsxName(name) {
	switch (name?.type) {
		case 'JSXIdentifier':
			return name.name;
		case 'JSXMemberExpression':
			return `${jsxName(name.object)}.${name.property.name}`;
		case 'JSXNamespacedName':
			return `${name.namespace.name}:${name.name.name}`;
		default:
			return null;
	}
}

/**
 * @param {any} name
 * @returns {string | null}
 */
function svelteName(name) {
	switch (name?.type) {
		case 'SvelteName':
			return name.name;
		case 'Identifier':
			return name.name;
		case 'SvelteMemberExpressionName':
			return `${svelteName(name.object)}.${svelteName(name.property)}`;
		default:
			return null;
	}
}

/**
 * String literals inside an expression, in source order. Only class composition
 * is followed: `lookup("h-screen")` is a lookup key, not a class.
 * @param {any} node
 * @returns {any[]}
 */
function literalsOf(node) {
	if (!node) {
		return [];
	}
	switch (node.type) {
		case 'Literal':
			return typeof node.value === 'string' ? [node] : [];
		case 'TemplateLiteral':
			return [node];
		case 'ArrayExpression':
			return node.elements.flatMap((element) => literalsOf(element));
		case 'ObjectExpression':
			// `{ "mt-4": cond }`: the class applies when the value is truthy, which
			// only the browser knows. Check it rather than miss a real call site.
			return node.properties.flatMap((property) =>
				property.type === 'Property' ? literalsOf(property.key) : [],
			);
		case 'LogicalExpression':
			return literalsOf(node.right);
		case 'ConditionalExpression':
			return [...literalsOf(node.consequent), ...literalsOf(node.alternate)];
		case 'CallExpression':
			return node.callee.type === 'Identifier' &&
				CLASS_HELPERS.has(node.callee.name)
				? node.arguments.flatMap((argument) => literalsOf(argument))
				: [];
		case 'JSXExpressionContainer':
		case 'SvelteMustacheTag':
		case 'SvelteExpressionTag':
			return literalsOf(node.expression);
		default:
			return [];
	}
}

/**
 * The literal's text as written, without the delimiters that belong to the
 * syntax. `node.value` is not used: the parser decodes entities and escapes,
 * and a decoded string no longer lines up with the source.
 * @param {any} node
 * @param {any} sourceCode
 * @returns {{ text: string, offset: number }}
 */
function sourceText(node, sourceCode) {
	const start = node.range?.[0] ?? 0;
	const raw = sourceCode.getText(node);
	if (node.type === 'SvelteLiteral') {
		return { text: raw, offset: start };
	}
	const quote = raw[0];
	if ((quote === '"' || quote === "'") && raw.endsWith(quote)) {
		return { text: raw.slice(1, -1), offset: start + 1 };
	}
	return { text: raw, offset: start };
}

/**
 * Runs of a template literal, split at its interpolations. A run is a whole
 * class only when whitespace separates it from the interpolation next to it.
 * The template is scanned in the source: the parsers report template element
 * ranges differently, and a decoded run no longer lines up with the file.
 * @param {any} node
 * @param {any} sourceCode
 * @returns {{ text: string, offset: number }[]}
 */
function templateRuns(node, sourceCode) {
	const start = node.range?.[0] ?? 0;
	const source = sourceCode.getText(node);
	const quote = source[0];
	const inner = quote === '`' && source.endsWith('`') ? 1 : 0;
	const end = source.length - (inner ? 1 : 0);
	/** @type {{ start: number, end: number }[]} */
	const spans = [];
	let at = inner;
	let index = inner;
	while (index < end) {
		if (source[index] === '\\') {
			index += 2;
			continue;
		}
		if (source[index] !== '$' || source[index + 1] !== '{') {
			index += 1;
			continue;
		}
		spans.push({ start: at, end: index });
		let depth = 1;
		let cursor = index + 2;
		while (cursor < end && depth > 0) {
			const character = source[cursor];
			if (character === '\\') {
				cursor += 2;
				continue;
			}
			if (character === "'" || character === '"' || character === '`') {
				cursor += 1;
				while (cursor < end && source[cursor] !== character) {
					cursor += source[cursor] === '\\' ? 2 : 1;
				}
			} else if (character === '{') {
				depth += 1;
			} else if (character === '}') {
				depth -= 1;
			}
			cursor += 1;
		}
		at = cursor;
		index = cursor;
	}
	spans.push({ start: at, end });

	return spans
		.map((span) => ({
			text: source.slice(span.start, span.end),
			offset: start + span.start,
		}))
		.filter(({ text, offset }) => {
			const leftSafe = offset === start + inner || /^\s/.test(text);
			const rightSafe = offset + text.length === start + end || /\s$/.test(text);
			return leftSafe && rightSafe && text.trim() !== '';
		});
}

/**
 * @param {any} node
 * @param {{ text: string, offset: number }[]} texts
 * @param {any} sourceCode
 */
function pushLiteral(node, texts, sourceCode) {
	if (node.type === 'TemplateLiteral') {
		texts.push(...templateRuns(node, sourceCode));
		return;
	}
	texts.push(sourceText(node, sourceCode));
}

/**
 * The class strings in an attribute, with where each one starts in the file.
 * @param {any} attribute
 * @param {any} sourceCode
 * @returns {{ text: string, offset: number }[]}
 */
export function classTexts(attribute, sourceCode) {
	const value = attribute.value;
	/** @type {{ text: string, offset: number }[]} */
	const texts = [];

	if (Array.isArray(value)) {
		// Svelte: `class="a {b}"` and `class={"a"}` arrive as parts.
		value.forEach((part, index) => {
			if (part.type !== 'SvelteLiteral') {
				for (const literal of literalsOf(part)) {
					pushLiteral(literal, texts, sourceCode);
				}
				return;
			}
			const raw = sourceText(part, sourceCode).text;
			const before =
				index === 0 ||
				/^\s/.test(raw) ||
				/\s$/.test(sourceText(value[index - 1], sourceCode).text);
			const after =
				index === value.length - 1 ||
				/\s$/.test(raw) ||
				/^\s/.test(sourceText(value[index + 1], sourceCode).text);
			if (!before || !after || raw.trim() === '') {
				return;
			}
			texts.push(sourceText(part, sourceCode));
		});
		return texts;
	}

	for (const node of literalsOf(value)) {
		pushLiteral(node, texts, sourceCode);
	}
	return texts;
}

/**
 * The text of a value that is known exactly: one literal, with no escape or
 * entity to decode. Expressions and fragments return null.
 * @param {any} attribute
 * @param {any} sourceCode
 * @returns {string | null}
 */
export function attributeText(attribute, sourceCode) {
	const value = attribute.value;
	const parts = Array.isArray(value) ? value : [value];
	if (parts.length !== 1 || parts[0]?.type !== 'Literal' && parts[0]?.type !== 'SvelteLiteral') {
		return null;
	}
	const [node] = parts;
	const { text } = sourceText(node, sourceCode);
	if (text.includes('&') || text.includes('\\')) {
		return null;
	}
	return text.trim() === '' ? null : text;
}

/**
 * Split `hover:focus:ring-2` into variants and utility, ignoring `:` inside
 * `[...]` or quotes.
 * @param {string} text
 * @returns {string[]}
 */
export function splitVariants(text) {
	const parts = [];
	let depth = 0;
	let quote = '';
	let at = 0;
	for (let index = 0; index < text.length; index += 1) {
		const character = text[index];
		if (character === '\\') {
			index += 1;
			continue;
		}
		if (quote) {
			if (character === quote) {
				quote = '';
			}
			continue;
		}
		if (character === "'" || character === '"') {
			quote = character;
		} else if (character === '[' || character === '(') {
			depth += 1;
		} else if (character === ']' || character === ')') {
			depth = Math.max(0, depth - 1);
		} else if (character === ':' && depth === 0) {
			parts.push(text.slice(at, index));
			at = index + 1;
		}
	}
	parts.push(text.slice(at));
	return parts;
}

/**
 * @typedef {object} ClassToken
 * @property {string} raw the class as written, `md:hover:!-mt-2`
 * @property {number} start offset in the class string
 * @property {number} end offset in the class string
 * @property {string[]} variants `hover`, `data-[open]`
 * @property {string} utility the class without variants or `-`, `mt-2`
 * @property {boolean} negative
 * @property {'none' | 'prefix' | 'suffix'} important where `!` sits
 */

/**
 * Split a class string into tokens, keeping offsets for fixes.
 * @param {string} text
 * @returns {ClassToken[]}
 */
export function classTokens(text) {
	/** @type {ClassToken[]} */
	const tokens = [];
	for (const match of text.matchAll(/\S+/g)) {
		const raw = match[0];
		const start = match.index ?? 0;
		let rest = raw;
		/** @type {'none' | 'prefix' | 'suffix'} */
		let important = 'none';
		if (rest.startsWith('!')) {
			important = 'prefix';
			rest = rest.slice(1);
		}
		const segments = splitVariants(rest);
		let utility = segments.pop() ?? '';
		if (utility.startsWith('!')) {
			important = 'prefix';
			utility = utility.slice(1);
		}
		if (utility.endsWith('!')) {
			important = 'suffix';
			utility = utility.slice(0, -1);
		}
		let negative = false;
		if (utility.startsWith('-')) {
			negative = true;
			utility = utility.slice(1);
		}
		tokens.push({
			raw,
			start,
			end: start + raw.length,
			variants: segments,
			utility,
			negative,
			important,
		});
	}
	return tokens;
}

/**
 * Write a token back, keeping its variants, `!` and `-`.
 * @param {ClassToken} token
 * @param {string} utility
 * @param {{ negative?: boolean }} [options]
 * @returns {string}
 */
export function formatToken(token, utility, options) {
	const negative = options?.negative ?? token.negative;
	const body = `${negative ? '-' : ''}${utility}`;
	const variants = token.variants.map((variant) => `${variant}:`).join('');
	if (token.important === 'suffix') {
		return `${variants}${body}!`;
	}
	if (token.important === 'prefix') {
		return `${variants}!${body}`;
	}
	return `${variants}${body}`;
}

/**
 * Report a scan's findings at their real source ranges.
 * @param {any} context
 * @param {any} attribute
 * @param {(text: string) => { start: number, end: number, messageId: string, data: Record<string, string>, replacement: string | null }[]} scan
 */
export function reportInAttribute(context, attribute, scan) {
	for (const { text, offset } of classTexts(attribute, context.sourceCode)) {
		for (const finding of scan(text)) {
			const start = offset + finding.start;
			const end = offset + finding.end;
			context.report({
				messageId: finding.messageId,
				data: finding.data,
				loc: {
					start: context.sourceCode.getLocFromIndex(start),
					end: context.sourceCode.getLocFromIndex(end),
				},
				fix: finding.replacement
					? (fixer) => fixer.replaceTextRange([start, end], finding.replacement)
					: undefined,
			});
		}
	}
}
