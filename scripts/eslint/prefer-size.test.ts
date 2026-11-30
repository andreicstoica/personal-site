import { describe, expect, test } from 'bun:test';

import { preserveQuotes, rewriteSizePairs } from './prefer-size.mjs';

describe('rewriteSizePairs', () => {
	test('rewrites a pair to size-*', () => {
		expect(rewriteSizePairs('w-4 h-4')).toBe('size-4');
	});

	test('finds the pair in either order', () => {
		expect(rewriteSizePairs('h-4 w-4')).toBe('size-4');
	});

	test('keeps the surrounding classes', () => {
		expect(rewriteSizePairs('shrink-0 w-3 h-3 text-muted')).toBe(
			'shrink-0 size-3 text-muted',
		);
	});

	test('keeps a variant prefix', () => {
		expect(rewriteSizePairs('hover:w-4 hover:h-4')).toBe('hover:size-4');
		expect(rewriteSizePairs('sm:hover:w-4 sm:hover:h-4')).toBe(
			'sm:hover:size-4',
		);
	});

	test('leaves a mismatched pair alone', () => {
		expect(rewriteSizePairs('w-4 h-5')).toBe('w-4 h-5');
	});

	test('leaves values size-* does not take alone', () => {
		expect(rewriteSizePairs('w-1/2 h-1/2')).toBe('w-1/2 h-1/2');
		expect(rewriteSizePairs('w-[3px] h-[3px]')).toBe('w-[3px] h-[3px]');
		expect(rewriteSizePairs('w-screen h-screen')).toBe(
			'w-screen h-screen',
		);
	});

	test('pairs a duplicate width once', () => {
		expect(rewriteSizePairs('w-4 h-4 w-4')).toBe('size-4 w-4');
	});

	test('leaves text with no pair alone', () => {
		expect(rewriteSizePairs('mt-2 p-3')).toBe('mt-2 p-3');
	});

	test('drops the whitespace the removed class leaves behind', () => {
		expect(rewriteSizePairs('w-4  h-4')).toBe('size-4');
		expect(rewriteSizePairs('w-4 h-4 ')).toBe('size-4');
	});
});

describe('preserveQuotes', () => {
	test('keeps the quotes an Astro literal includes', () => {
		expect(preserveQuotes('"w-4 h-4"', 'size-4')).toBe('"size-4"');
		expect(preserveQuotes("'w-4 h-4'", 'size-4')).toBe("'size-4'");
	});

	test('leaves an unquoted literal alone', () => {
		expect(preserveQuotes('w-4 h-4', 'size-4')).toBe('size-4');
	});
});
