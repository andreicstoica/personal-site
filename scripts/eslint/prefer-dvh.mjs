// `100vh` is the viewport without the browser's toolbars: on a phone it cuts
// content off. `dvh` follows the visible area, so heights use it.

import {
	attributeName,
	classTokens,
	formatToken,
	isClassAttribute,
	reportInAttribute,
} from './classes.mjs';
import { styleDeclarations } from './styles.mjs';

const SCREEN = new Map([
	['h-screen', 'h-dvh'],
	['min-h-screen', 'min-h-dvh'],
	['max-h-screen', 'max-h-dvh'],
]);

const HEIGHT_PROPERTIES = new Set(['height', 'min-height', 'max-height']);

/** A `100vh` dimension, not part of an identifier such as `--100vh`. */
const VH = /(?<![\w.-])100vh\b/g;

/**
 * Height classes that use the static viewport.
 * @param {string} text a class string
 * @returns {{ start: number, end: number, messageId: string, data: Record<string, string>, replacement: string | null }[]}
 */
export function dvhTokens(text) {
	const found = [];
	for (const token of classTokens(text)) {
		const screen = SCREEN.get(token.utility);
		if (screen && !token.negative) {
			found.push({
				start: token.start,
				end: token.end,
				messageId: 'preferDvh',
				data: { found: token.raw, replacement: formatToken(token, screen) },
				replacement: formatToken(token, screen),
			});
			continue;
		}

		const arbitrary = /^(h|min-h|max-h)-\[(.+)\]$/.exec(token.utility);
		if (!arbitrary || token.negative || !arbitrary[2].match(VH)) {
			continue;
		}
		const replacement = formatToken(
			token,
			`${arbitrary[1]}-[${arbitrary[2].replace(VH, '100dvh')}]`,
		);
		found.push({
			start: token.start,
			end: token.end,
			messageId: 'preferDvh',
			data: { found: token.raw, replacement },
			replacement,
		});
	}
	return found;
}

/**
 * `100vh` in a height declaration. A later declaration of the same property
 * that sets `100dvh` is the fallback pair, and left alone.
 * @param {string} text a style attribute value
 * @returns {{ start: number, end: number, messageId: string, data: Record<string, string>, replacement: string | null }[]}
 */
export function dvhInStyle(text) {
	const declarations = styleDeclarations(text);
	const found = [];
	declarations.forEach((declaration, index) => {
		if (!HEIGHT_PROPERTIES.has(declaration.property)) {
			return;
		}
		const fallback = declarations
			.slice(index + 1)
			.some(
				(later) =>
					later.property === declaration.property &&
					later.value.includes('100dvh'),
			);
		if (fallback) {
			return;
		}
		for (const match of declaration.value.matchAll(VH)) {
			const start = declaration.valueStart + (match.index ?? 0);
			found.push({
				start,
				end: start + match[0].length,
				messageId: 'preferDvh',
				data: { found: match[0], replacement: '100dvh' },
				replacement: '100dvh',
			});
		}
	});
	return found;
}

/** @type {import('eslint').Rule.RuleModule} */
export const preferDvh = {
	meta: {
		type: 'suggestion',
		fixable: 'code',
		docs: {
			description:
				'Use `dvh` instead of `screen` / `100vh`: it follows the visible area on mobile.',
		},
		messages: {
			preferDvh:
				'`{{ found }}` is taller than the visible area on mobile. Use `{{ replacement }}`.',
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
			if (isClassAttribute(attribute)) {
				reportInAttribute(context, attribute, dvhTokens);
			} else if (attributeName(attribute) === 'style') {
				reportInAttribute(context, attribute, dvhInStyle);
			}
		};
		return { JSXAttribute: check, SvelteAttribute: check };
	},
};
