// Arbitrary values are the escape hatch out of the scale: `p-[13px]`,
// `text-[#3b3b3b]`. They are fine in art (an illustration's colors) and drift
// everywhere else, so this flags them and offers the spacing step when one fits.

import {
	classTokens,
	formatToken,
	isClassAttribute,
	reportInAttribute,
} from './classes.mjs';
import { SPACING_PX, lengthToPx } from './scale.mjs';
import { isQuoted } from './styles.mjs';

/** Utilities whose value is the spacing scale. */
const SPACING = new Set([
	'p',
	'px',
	'py',
	'pt',
	'pr',
	'pb',
	'pl',
	'ps',
	'pe',
	'm',
	'mx',
	'my',
	'mt',
	'mr',
	'mb',
	'ml',
	'ms',
	'me',
	'gap',
	'gap-x',
	'gap-y',
	'space-x',
	'space-y',
	'w',
	'h',
	'size',
	'min-w',
	'min-h',
	'max-w',
	'max-h',
	'inset',
	'inset-x',
	'inset-y',
	'top',
	'right',
	'bottom',
	'left',
	'start',
	'end',
	'translate-x',
	'translate-y',
	'indent',
	'basis',
	'scroll-m',
	'scroll-mx',
	'scroll-my',
	'scroll-mt',
	'scroll-mr',
	'scroll-mb',
	'scroll-ml',
	'scroll-p',
	'scroll-px',
	'scroll-py',
	'scroll-pt',
	'scroll-pr',
	'scroll-pb',
	'scroll-pl',
]);

/** Utilities that take a bare px number (`border-2`, `ring-3`). */
const WIDTHS = /^(border(-[xytrblse])?|ring|ring-offset|outline|outline-offset|divide-[xy]|stroke|underline-offset|decoration)$/;

const COLOR = /#[\da-f]{3,8}\b|\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/i;
const LENGTH = /(?<![\w-])-?\d*\.?\d+(px|rem)\b/;
const TOKEN_REFERENCE = /var\(|theme\(|--|env\(/i;

/**
 * `p-[12px]` to its prefix and value; `[height:12px]` has no prefix.
 * @param {string} utility
 * @returns {{ prefix: string | null, value: string } | null}
 */
export function parseArbitrary(utility) {
	const property = /^\[([a-z-]+):(.+)\]$/.exec(utility);
	if (property) {
		return { prefix: null, value: property[2].replace(/_/g, ' ') };
	}
	const match = /^([a-z][a-z0-9-]*?)-\[(.+)\]$/.exec(utility);
	if (!match) {
		return null;
	}
	return {
		prefix: match[1],
		value: match[2]
			.replace(/^(length|color|size|number|percentage):/, '')
			.replace(/_/g, ' '),
	};
}

/**
 * The scale utility for a length. Only the spacing and width scales are fixed
 * enough to fix automatically: the site overrides `--text-*` and `--radius-*`,
 * so 16px is not necessarily `text-base` or `rounded-lg` here.
 * @param {string} prefix
 * @param {number} px
 * @param {{ negative: boolean }} token
 * @returns {string | null}
 */
function onScale(prefix, px, token) {
	const negative = px < 0 !== token.negative;
	const size = Math.abs(px);

	if (SPACING.has(prefix)) {
		if (size === 1) {
			return formatToken(token, `${prefix}-px`, { negative });
		}
		if (!Number.isInteger(size / SPACING_PX)) {
			return null;
		}
		return formatToken(token, `${prefix}-${size / SPACING_PX}`, { negative });
	}

	if (WIDTHS.test(prefix) && Number.isInteger(size) && !negative) {
		const utility =
			size === 1 && prefix.startsWith('border') ? prefix : `${prefix}-${size}`;
		return formatToken(token, utility, { negative: false });
	}

	return null;
}

/**
 * @param {string} text a class string
 * @param {Set<string>} [allow] classes that are deliberate exceptions
 * @returns {{ start: number, end: number, messageId: string, data: Record<string, string>, replacement: string | null }[]}
 */
export function hardcodedTokens(text, allow = new Set()) {
	const found = [];

	for (const token of classTokens(text)) {
		if (!token.utility.includes('[')) {
			continue;
		}
		const parsed = parseArbitrary(token.utility);
		if (
			!parsed ||
			TOKEN_REFERENCE.test(parsed.value) ||
			/url\(/.test(parsed.value) ||
			isQuoted(parsed.value)
		) {
			continue;
		}
		if (allow.has(token.raw)) {
			continue;
		}

		if (COLOR.test(parsed.value)) {
			found.push({
				start: token.start,
				end: token.end,
				messageId: 'color',
				data: { found: token.raw },
				replacement: null,
			});
			continue;
		}

		if (!LENGTH.test(parsed.value)) {
			continue;
		}
		const px = parsed.prefix ? lengthToPx(parsed.value) : null;
		const replacement =
			px !== null && parsed.prefix ? onScale(parsed.prefix, px, token) : null;
		found.push({
			start: token.start,
			end: token.end,
			messageId: replacement ? 'lengthOnScale' : 'length',
			data: {
				found: token.raw,
				px: String(Math.abs(px ?? 0)),
				replacement: replacement ?? '',
			},
			replacement,
		});
	}
	return found;
}

/** @type {import('eslint').Rule.RuleModule} */
export const noHardcodedValues = {
	meta: {
		type: 'suggestion',
		fixable: 'code',
		docs: {
			description:
				'Hardcoded lengths and colors in arbitrary classes. Fixes to the spacing scale where one fits.',
		},
		messages: {
			color: '`{{ found }}` hardcodes a color. Use a color token.',
			length: '`{{ found }}` hardcodes a length. Use a value from the scale.',
			lengthOnScale:
				'`{{ found }}` hardcodes a length. {{ px }}px is `{{ replacement }}` on the scale.',
		},
		schema: [
			{
				type: 'object',
				properties: {
					allow: { type: 'array', items: { type: 'string' } },
				},
				additionalProperties: false,
			},
		],
	},
	/**
	 * @param {any} context
	 */
	create(context) {
		const allow = new Set(context.options[0]?.allow ?? []);

		/**
		 * @param {any} attribute
		 */
		const check = (attribute) => {
			if (!isClassAttribute(attribute)) {
				return;
			}
			reportInAttribute(context, attribute, (text) =>
				hardcodedTokens(text, allow),
			);
		};
		return { JSXAttribute: check, SvelteAttribute: check };
	},
};
