// `focus:` styles mouse focus too; `focus-visible:` keeps the ring for keyboards.
// Between fields a ring on click is noise, so the variant is the fix.

import {
	classTokens,
	elementName,
	formatToken,
	isClassAttribute,
	reportInAttribute,
} from './classes.mjs';

/** Elements where a ring on click is expected even for a mouse. */
const IGNORED_ELEMENTS = new Set(['input', 'textarea', 'select']);

const MOUSE_FOCUS = /^(?:group-|peer-)?focus$/;

/**
 * @param {string} variant `focus`, `group-focus`, `focus/item`, `focus-visible`
 * @returns {boolean}
 */
export function isMouseFocusVariant(variant) {
	const slash = variant.indexOf('/');
	const base = slash === -1 ? variant : variant.slice(0, slash);
	return MOUSE_FOCUS.test(base);
}

/**
 * Classes that style mouse focus.
 * @param {string} text a class string
 * @returns {{ start: number, end: number, messageId: string, data: Record<string, string>, replacement: string | null }[]}
 */
export function focusTokens(text) {
	const found = [];
	for (const token of classTokens(text)) {
		if (!token.variants.some(isMouseFocusVariant)) {
			continue;
		}
		const variants = token.variants.map((variant) =>
			isMouseFocusVariant(variant)
				? variant.replace(/^((?:group|peer)-)?focus/, '$1focus-visible')
				: variant,
		);
		const replacement = formatToken({ ...token, variants }, token.utility);
		found.push({
			start: token.start,
			end: token.end,
			messageId: 'useFocusVisible',
			data: { found: token.raw, replacement },
			replacement,
		});
	}
	return found;
}

/** @type {import('eslint').Rule.RuleModule} */
export const focusVisible = {
	meta: {
		type: 'problem',
		fixable: 'code',
		docs: {
			description: 'Use `focus-visible:` so focus styles only show for keyboards.',
		},
		messages: {
			useFocusVisible:
				'`{{ found }}` styles mouse focus too. Use `{{ replacement }}`.',
		},
		schema: [],
	},
	/**
	 * @param {any} context
	 */
	create(context) {
		/**
		 * @param {any} attribute
		 */
		const check = (attribute) => {
			if (!isClassAttribute(attribute)) {
				return;
			}
			const element = elementName(attribute);
			if (element && IGNORED_ELEMENTS.has(element)) {
				return;
			}
			reportInAttribute(context, attribute, focusTokens);
		};
		return { JSXAttribute: check, SvelteAttribute: check };
	},
};
