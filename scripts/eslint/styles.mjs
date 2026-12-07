// A style attribute is declarations, not free text: a fix has to know which
// property it belongs to and where its value starts.

/**
 * @param {string} text
 * @param {number} start
 * @param {number} end
 * @returns {number} the first `:` outside quotes and parens, or -1
 */
function colonAt(text, start, end) {
	let depth = 0;
	let quote = '';
	for (let index = start; index < end; index += 1) {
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
		} else if (character === '(') {
			depth += 1;
		} else if (character === ')') {
			depth = Math.max(0, depth - 1);
		} else if (character === ':' && depth === 0) {
			return index;
		}
	}
	return -1;
}

/**
 * @param {string} text
 * @param {[number, number]} span
 * @returns {[number, number]} the span without leading and trailing whitespace
 */
function trimSpan(text, [start, end]) {
	let from = start;
	let to = end;
	while (from < to && /\s/.test(text[from])) {
		from += 1;
	}
	while (to > from && /\s/.test(text[to - 1])) {
		to -= 1;
	}
	return [from, to];
}

/**
 * Declarations of a style attribute, in source order.
 * @param {string} text
 * @returns {{ property: string, value: string, valueStart: number }[]}
 */
export function styleDeclarations(text) {
	/** @type {{ property: string, value: string, valueStart: number }[]} */
	const declarations = [];
	let at = 0;
	let depth = 0;
	let quote = '';
	const ends = [];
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
		} else if (character === '(') {
			depth += 1;
		} else if (character === ')') {
			depth = Math.max(0, depth - 1);
		} else if (character === ';' && depth === 0) {
			ends.push([at, index]);
			at = index + 1;
		}
	}
	ends.push([at, text.length]);

	for (const raw of ends) {
		const [start, end] = trimSpan(text, raw);
		const colon = colonAt(text, start, end);
		if (colon === -1) {
			continue;
		}
		const [valueStart, valueEnd] = trimSpan(text, [colon + 1, end]);
		if (valueStart === valueEnd) {
			continue;
		}
		declarations.push({
			property: text.slice(start, colon).trim().toLowerCase(),
			value: text.slice(valueStart, valueEnd),
			valueStart,
		});
	}
	return declarations;
}

/**
 * A single quoted string, such as a `content:` value or a Tailwind text utility.
 * @param {string} value
 * @returns {boolean}
 */
export function isQuoted(value) {
	const trimmed = value.trim();
	return (
		(trimmed.startsWith("'") && trimmed.endsWith("'")) ||
		(trimmed.startsWith('"') && trimmed.endsWith('"'))
	);
}
