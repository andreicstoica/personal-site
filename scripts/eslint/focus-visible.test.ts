import { describe, expect, test } from 'bun:test';

import { focusTokens, isMouseFocusVariant } from './focus-visible.mjs';

describe('isMouseFocusVariant', () => {
	test('matches `focus` and its group and peer forms', () => {
		expect(isMouseFocusVariant('focus')).toBe(true);
		expect(isMouseFocusVariant('group-focus')).toBe(true);
		expect(isMouseFocusVariant('peer-focus')).toBe(true);
	});

	test('keeps a variant modifier', () => {
		expect(isMouseFocusVariant('focus/nav')).toBe(true);
	});

	test('leaves the keyboard variants alone', () => {
		expect(isMouseFocusVariant('focus-visible')).toBe(false);
		expect(isMouseFocusVariant('focus-within')).toBe(false);
		expect(isMouseFocusVariant('group-focus-within')).toBe(false);
		expect(isMouseFocusVariant('hover')).toBe(false);
	});

	test('leaves a focus selector inside an arbitrary variant alone', () => {
		expect(isMouseFocusVariant('has-[:focus]')).toBe(false);
	});
});

describe('focusTokens', () => {
	test('rewrites the variant and keeps the utility', () => {
		const [finding] = focusTokens('focus:ring-2');
		expect(finding).toMatchObject({
			start: 0,
			end: 12,
			data: { found: 'focus:ring-2', replacement: 'focus-visible:ring-2' },
			replacement: 'focus-visible:ring-2',
		});
	});

	test('keeps the other variants and their order', () => {
		expect(focusTokens('md:hover:focus:outline-none')[0]?.replacement).toBe(
			'md:hover:focus-visible:outline-none',
		);
	});

	test('rewrites a named group focus', () => {
		expect(focusTokens('group-focus/nav:opacity-100')[0]?.replacement).toBe(
			'group-focus-visible/nav:opacity-100',
		);
	});

	test('rewrites every match in the string', () => {
		expect(focusTokens('focus:ring-2 focus:ring-black')).toHaveLength(2);
	});

	test('leaves a class that already uses focus-visible alone', () => {
		expect(focusTokens('focus-visible:ring-2')).toEqual([]);
		expect(focusTokens('p-4 text-sm')).toEqual([]);
	});
});
