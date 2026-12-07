// WCAG 2.5.8 asks for a 24px target. A small control keeps its look and grows
// the area that catches the pointer with an absolutely positioned `::after`.

import {
	attributeName,
	attributeText,
	classTexts,
	classTokens,
	elementName,
	isClassAttribute,
	isHandlerAttribute,
} from './classes.mjs';
import { lengthToPx, spacingToPx } from './scale.mjs';
import { styleDeclarations } from './styles.mjs';

/** WCAG 2.5.8 (Target Size, Minimum): 24×24 CSS px. */
const MIN_SIZE = 24;

const INTERACTIVE_TAGS = new Set([
	'button',
	'a',
	'input',
	'select',
	'summary',
	'textarea',
]);

const INTERACTIVE_ROLES = new Set([
	'button',
	'link',
	'checkbox',
	'radio',
	'switch',
	'slider',
	'tab',
	'menuitem',
	'menuitemcheckbox',
	'menuitemradio',
	'option',
]);

const POSITIONED = new Set(['relative', 'absolute', 'fixed', 'sticky']);

/**
 * Width and height a class string sets, in px.
 * @param {{ variants: string[], utility: string, negative: boolean }[]} tokens
 * @returns {{ width: number | null, height: number | null, positioned: boolean }}
 */
export function measureTokens(tokens) {
	const measured = { width: null, height: null, positioned: false };
	for (const token of tokens) {
		if (token.variants.length > 0) {
			continue;
		}
		if (POSITIONED.has(token.utility)) {
			measured.positioned = true;
			continue;
		}
		if (token.utility === 'static') {
			measured.positioned = false;
			continue;
		}
		const sized = /^(size|w|h)-(.+)$/.exec(token.utility);
		if (!sized || token.negative) {
			continue;
		}
		const px = spacingToPx(sized[2]);
		if (px === null) {
			continue;
		}
		if (sized[1] === 'size') {
			measured.width = px;
			measured.height = px;
		} else if (sized[1] === 'w') {
			measured.width = px;
		} else {
			measured.height = px;
		}
	}
	return measured;
}

/**
 * @param {string} text a style attribute value
 * @returns {{ width: number | null, height: number | null, positioned: boolean }}
 */
export function measureStyle(text) {
	const declarations = styleDeclarations(text);
	const px = (name) => {
		const declaration = declarations.find(
			(candidate) => candidate.property === name,
		);
		return declaration ? lengthToPx(declaration.value) : null;
	};
	const position = declarations.find(
		(candidate) => candidate.property === 'position',
	);
	return {
		width: px('width'),
		height: px('height'),
		positioned: position !== undefined && position.value !== 'static',
	};
}

/**
 * Whether the class string grows the hit area with a pseudo-element. Only an
 * outward inset does: `after:absolute` alone and `after:inset-0` stay the same
 * size.
 * @param {{ variants: string[], utility: string, negative: boolean }[]} tokens
 * @returns {boolean}
 */
export function hasHitArea(tokens) {
	const grown = { after: false, before: false };
	for (const token of tokens) {
		const pseudo = token.variants.find(
			(variant) => variant === 'after' || variant === 'before',
		);
		if (!pseudo || !token.negative) {
			continue;
		}
		const positioned = tokens.some(
			(candidate) =>
				candidate.variants.includes(pseudo) &&
				(candidate.utility === 'absolute' || candidate.utility === 'fixed'),
		);
		if (positioned && /^(inset|top|right|bottom|left|start|end)(-|$)/.test(token.utility)) {
			grown[pseudo] = true;
		}
	}
	return grown.after || grown.before;
}

/**
 * The dimensions under the minimum, if any.
 * @param {{ width: number | null, height: number | null }} measured
 * @returns {{ width: number | null, height: number | null } | null}
 */
export function tooSmall(measured) {
	const width =
		measured.width !== null && measured.width < MIN_SIZE ? measured.width : null;
	const height =
		measured.height !== null && measured.height < MIN_SIZE
			? measured.height
			: null;
	return width === null && height === null ? null : { width, height };
}

/**
 * The classes that grow a `size` element to the minimum.
 * @param {number} size
 * @param {boolean} positioned
 * @returns {string}
 */
export function slopClasses(size, positioned) {
	const needed = Math.ceil((MIN_SIZE - size) / 2);
	const inset = needed <= 1 ? 'px' : `${Math.ceil(needed / 4)}`;
	const classes = `after:absolute after:-inset-${inset}`;
	return positioned ? classes : `relative ${classes}`;
}

/** @type {import('eslint').Rule.RuleModule} */
export const hitSlop = {
	meta: {
		type: 'suggestion',
		hasSuggestions: true,
		docs: {
			description:
				'Interactive elements under 24px get a hit area through a pseudo-element.',
		},
		messages: {
			missing:
				'`<{{ name }}>` is {{ size }}: too small to hit reliably. Extend its hit area without changing how it looks: `{{ replacement }}`.',
			add: 'Add `{{ replacement }}`',
		},
		schema: [],
	},
	/**
	 * @param {any} context
	 */
	create(context) {
		/**
		 * @param {{ type: string, attributes?: any[] }} node
		 */
		const check = (node) => {
			const attributes = node.attributes ?? [];
			const classAttributes = attributes.filter(isClassAttribute);
			const styleAttributes = attributes.filter(
				(attribute) => attributeName(attribute) === 'style',
			);
			if (classAttributes.length === 0 && styleAttributes.length === 0) {
				return;
			}

			const name = elementName(attributes[0]) ?? '';
			const interactive =
				INTERACTIVE_TAGS.has(name) ||
				attributes.some(
					(attribute) =>
						attributeName(attribute) === 'role' &&
						INTERACTIVE_ROLES.has(
							attributeText(attribute, context.sourceCode) ?? '',
						),
				) ||
				attributes.some(
					(attribute) =>
						isHandlerAttribute(attribute) ||
						(attribute.type === 'SvelteDirective' &&
							attribute.kind === 'EventHandler'),
				);
			if (!interactive) {
				return;
			}

			const ariaHidden = attributes.find(
				(attribute) => attributeName(attribute) === 'aria-hidden',
			);
			if (
				ariaHidden &&
				attributeText(ariaHidden, context.sourceCode) === 'true'
			) {
				return;
			}

			const texts = classAttributes.flatMap((attribute) =>
				classTexts(attribute, context.sourceCode),
			);
			const tokens = texts.flatMap((entry) => classTokens(entry.text));
			const styleText = styleAttributes
				.map((attribute) => attributeText(attribute, context.sourceCode))
				.join(';');
			const fromClasses = measureTokens(tokens);
			const fromStyle = measureStyle(styleText);
			const measured = {
				width: fromStyle.width ?? fromClasses.width,
				height: fromStyle.height ?? fromClasses.height,
				positioned: fromClasses.positioned || fromStyle.positioned,
			};
			const small = tooSmall(measured);
			if (!small || hasHitArea(tokens)) {
				return;
			}

			const size = [small.width, small.height]
				.filter((value) => value !== null)
				.map((value) => `${value}px`)
				.join(' × ');
			const smallest = Math.min(
				...[small.width, small.height].filter((value) => value !== null),
			);
			const replacement = slopClasses(smallest, measured.positioned);
			const anchor = classAttributes.at(0) ?? styleAttributes.at(0);

			context.report({
				messageId: 'missing',
				data: { name: name || 'element', size, replacement },
				loc: anchor.loc,
				suggest: suggestion(context, classAttributes.at(0), replacement),
			});
		};

		return { JSXOpeningElement: check, SvelteStartTag: check };
	},
};

/**
 * An edit only when the class value is one readable string inside quotes, so
 * the added classes stay classes.
 * @param {any} context
 * @param {any} attribute
 * @param {string} replacement
 * @returns {any[]}
 */
function suggestion(context, attribute, replacement) {
	if (!attribute || attributeName(attribute) === 'class:list') {
		return [];
	}
	const text = attributeText(attribute, context.sourceCode);
	const end = attribute.range?.[1] ?? 0;
	const closing = context.sourceCode.text[end - 1];
	if (text === null || (closing !== '"' && closing !== "'")) {
		return [];
	}
	return [
		{
			messageId: 'add',
			data: { replacement },
			fix: (fixer) =>
				fixer.insertTextBeforeRange([end - 1, end - 1], ` ${replacement}`),
		},
	];
}
