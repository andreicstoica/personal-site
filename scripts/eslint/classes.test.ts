import { describe, expect, test } from 'bun:test';

import {
	attributeName,
	classTokens,
	formatToken,
	splitVariants,
} from './classes.mjs';

describe('splitVariants', () => {
	test('splits variants from a utility', () => {
		expect(splitVariants('hover:focus:ring-2')).toEqual([
			'hover',
			'focus',
			'ring-2',
		]);
	});

	test('keeps a colon inside an arbitrary value', () => {
		expect(splitVariants('[mask-type:luminance]:block')).toEqual([
			'[mask-type:luminance]',
			'block',
		]);
	});

	test('keeps a colon inside a quoted string', () => {
		expect(splitVariants("before:content-['a:b']:block")).toEqual([
			'before',
			"content-['a:b']",
			'block',
		]);
	});

	test('has one part when there is no variant', () => {
		expect(splitVariants('p-2')).toEqual(['p-2']);
	});
});

describe('classTokens', () => {
	test('keeps the utility and its variants', () => {
		const [token] = classTokens('md:hover:mt-2');
		expect(token?.variants).toEqual(['md', 'hover']);
		expect(token?.utility).toBe('mt-2');
	});

	test('reads a negative value with a prefix marker', () => {
		const [token] = classTokens('md:hover:!-mt-2');
		expect(token?.important).toBe('prefix');
		expect(token?.negative).toBe(true);
		expect(token?.utility).toBe('mt-2');
	});

	test('reads a suffix marker', () => {
		const [token] = classTokens('h-screen!');
		expect(token?.important).toBe('suffix');
		expect(token?.utility).toBe('h-screen');
	});

	test('keeps offsets inside the class string', () => {
		const [first, second] = classTokens('mt-2  p-4');
		expect(first?.start).toBe(0);
		expect(first?.end).toBe(4);
		expect(second?.start).toBe(6);
		expect(second?.end).toBe(9);
	});

	test('ignores whitespace and newlines', () => {
		expect(classTokens('  \n mt-2\t p-4 ').map((token) => token.raw)).toEqual([
			'mt-2',
			'p-4',
		]);
	});
});

describe('formatToken', () => {
	test('writes variants, a prefix marker and a negative value back', () => {
		const [token] = classTokens('md:hover:!-mt-2');
		expect(token && formatToken(token, 'mt-4')).toBe('md:hover:!-mt-4');
	});

	test('keeps a suffix marker at the end', () => {
		const [token] = classTokens('h-screen!');
		expect(token && formatToken(token, 'h-dvh')).toBe('h-dvh!');
	});

	test('takes a negative override', () => {
		const [token] = classTokens('mt-[8px]');
		expect(token && formatToken(token, 'mt-2', { negative: true })).toBe(
			'-mt-2',
		);
	});
});

describe('attributeName', () => {
	test('names a Svelte class directive as written', () => {
		expect(
			attributeName({
				type: 'SvelteDirective',
				kind: 'Class',
				key: { name: { name: 'active' } },
			}),
		).toBe('class:active');
	});

	test('names a Svelte event directive as written', () => {
		expect(
			attributeName({
				type: 'SvelteDirective',
				kind: 'EventHandler',
				key: { name: { name: 'click' } },
			}),
		).toBe('on:click');
	});

	test('ignores a directive it does not know', () => {
		expect(
			attributeName({
				type: 'SvelteDirective',
				kind: 'Animation',
				key: { name: { name: 'fly' } },
			}),
		).toBeNull();
	});
});
