import { describe, expect, test } from 'bun:test';

import {
	hasHitArea,
	measureStyle,
	measureTokens,
	slopClasses,
	tooSmall,
} from './hit-slop.mjs';
import { classTokens } from './classes.mjs';

const measure = (text: string) => measureTokens(classTokens(text));

describe('measureTokens', () => {
	test('reads a size utility on both axes', () => {
		expect(measure('size-4')).toEqual({
			width: 16,
			height: 16,
			positioned: false,
		});
	});

	test('reads a single axis', () => {
		expect(measure('w-3 h-1').width).toBe(12);
		expect(measure('w-3 h-1').height).toBe(4);
	});

	test('reads an arbitrary length', () => {
		expect(measure('size-[18px]').width).toBe(18);
		expect(measure('size-[1.5rem]').width).toBe(24);
	});

	test('reads 1px', () => {
		expect(measure('size-px').width).toBe(1);
	});

	test('notices a position', () => {
		expect(measure('relative size-4').positioned).toBe(true);
	});

	test('ignores a variant, a percentage and a keyword', () => {
		expect(measure('hover:size-4').width).toBeNull();
		expect(measure('w-1/2').width).toBeNull();
		expect(measure('w-full').width).toBeNull();
	});
});

describe('measureStyle', () => {
	test('reads a size in px', () => {
		expect(measureStyle('width: 18px; height: 1.5rem')).toEqual({
			width: 18,
			height: 24,
			positioned: false,
		});
	});

	test('notices a position', () => {
		expect(measureStyle('position: relative').positioned).toBe(true);
	});

	test('leaves a percentage without a size', () => {
		expect(measureStyle('width: 100%').width).toBeNull();
	});
});

describe('tooSmall', () => {
	test('flags a width or height under the minimum', () => {
		expect(tooSmall({ width: 23, height: 23 })).toEqual({
			width: 23,
			height: 23,
		});
		expect(tooSmall({ width: null, height: 20 })).toEqual({
			width: null,
			height: 20,
		});
	});

	test('accepts exactly 24px', () => {
		expect(tooSmall({ width: 24, height: 24 })).toBeNull();
	});

	test('accepts a size it cannot read', () => {
		expect(tooSmall({ width: null, height: null })).toBeNull();
	});
});

describe('hasHitArea', () => {
	test('accepts an outward inset on a pseudo-element', () => {
		expect(hasHitArea(classTokens('after:absolute after:-inset-1'))).toBe(true);
		expect(hasHitArea(classTokens('before:-inset-px before:absolute'))).toBe(
			true,
		);
	});

	test('rejects a pseudo-element that does not grow the target', () => {
		expect(hasHitArea(classTokens('after:absolute'))).toBe(false);
		expect(hasHitArea(classTokens('after:-inset-1'))).toBe(false);
		expect(hasHitArea(classTokens('before:inset-0 before:absolute'))).toBe(
			false,
		);
		expect(hasHitArea(classTokens('after:content-[""] after:bg-black'))).toBe(
			false,
		);
	});
});

describe('slopClasses', () => {
	test('grows a 16px target by 4px a side', () => {
		expect(slopClasses(16, true)).toBe('after:absolute after:-inset-1');
	});

	test('adds a position the element does not have', () => {
		expect(slopClasses(16, false)).toBe(
			'relative after:absolute after:-inset-1',
		);
	});

	test('uses the px step for a 22px target', () => {
		expect(slopClasses(22, true)).toBe('after:absolute after:-inset-px');
	});
});
