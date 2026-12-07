import { describe, expect, test } from 'bun:test';

import { dvhInStyle, dvhTokens } from './prefer-dvh.mjs';

describe('dvhTokens', () => {
	test('moves screen heights to the dynamic viewport', () => {
		expect(dvhTokens('h-screen')[0]?.replacement).toBe('h-dvh');
		expect(dvhTokens('min-h-screen')[0]?.replacement).toBe('min-h-dvh');
		expect(dvhTokens('max-h-screen')[0]?.replacement).toBe('max-h-dvh');
	});

	test('keeps the variants and the suffix marker', () => {
		expect(dvhTokens('md:min-h-screen bg-black')[0]?.replacement).toBe(
			'md:min-h-dvh',
		);
		expect(dvhTokens('h-screen!')[0]?.replacement).toBe('h-dvh!');
	});

	test('rewrites an arbitrary viewport height', () => {
		expect(dvhTokens('h-[100vh]')[0]?.replacement).toBe('h-[100dvh]');
		expect(dvhTokens('min-h-[calc(100vh-4rem)]')[0]?.replacement).toBe(
			'min-h-[calc(100dvh-4rem)]',
		);
	});

	test('leaves a width and a value already in dvh alone', () => {
		expect(dvhTokens('w-screen')).toEqual([]);
		expect(dvhTokens('h-[100dvh]')).toEqual([]);
		expect(dvhTokens('h-[50vh]')).toEqual([]);
		expect(dvhTokens('p-4')).toEqual([]);
	});
});

describe('dvhInStyle', () => {
	test('finds 100vh in a height declaration', () => {
		const [finding] = dvhInStyle('height: 100vh;');
		expect(finding).toMatchObject({
			start: 8,
			end: 13,
			data: { found: '100vh', replacement: '100dvh' },
		});
	});

	test('reads min-height and max-height', () => {
		expect(dvhInStyle('min-height: 100vh')[0]?.replacement).toBe('100dvh');
		expect(dvhInStyle('max-height: 100vh')[0]?.replacement).toBe('100dvh');
	});

	test('leaves the fallback pair alone', () => {
		expect(dvhInStyle('height: 100vh; height: 100dvh;')).toEqual([]);
	});

	test('fixes a fallback on a different property', () => {
		expect(dvhInStyle('height: 100vh; max-height: 100dvh;')).toHaveLength(1);
	});

	test('leaves a width, a custom property and a share of the viewport alone', () => {
		expect(dvhInStyle('width: 100vh;')).toEqual([]);
		expect(dvhInStyle('--size: 100vh;')).toEqual([]);
		expect(dvhInStyle('height: 50vh;')).toEqual([]);
	});
});
