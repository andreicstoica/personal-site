import { describe, expect, test } from 'bun:test';

import {
	hardcodedTokens,
	parseArbitrary,
} from './no-hardcoded-values.mjs';

describe('parseArbitrary', () => {
	test('splits a utility from its arbitrary value', () => {
		expect(parseArbitrary('p-[12px]')).toEqual({ prefix: 'p', value: '12px' });
	});

	test('reads an arbitrary property as having no prefix', () => {
		expect(parseArbitrary('[height:12px]')).toEqual({
			prefix: null,
			value: '12px',
		});
	});

	test('drops a type hint', () => {
		expect(parseArbitrary('text-[length:14px]')).toEqual({
			prefix: 'text',
			value: '14px',
		});
	});

	test('turns underscores back into spaces', () => {
		expect(parseArbitrary('shadow-[0_1px_2px_#0003]')).toEqual({
			prefix: 'shadow',
			value: '0 1px 2px #0003',
		});
	});

	test('ignores a class with no arbitrary value', () => {
		expect(parseArbitrary('p-4')).toBeNull();
		expect(parseArbitrary('rounded-full')).toBeNull();
	});
});

describe('hardcodedTokens', () => {
	test('flags a hardcoded color', () => {
		const [finding] = hardcodedTokens('bg-[#3b3b3b]');
		expect(finding?.messageId).toBe('color');
		expect(finding?.replacement).toBeNull();
	});

	test('flags a color function', () => {
		expect(hardcodedTokens('text-[rgb(20_20_20)]')[0]?.messageId).toBe(
			'color',
		);
	});

	test('leaves a token reference alone', () => {
		expect(hardcodedTokens('bg-[var(--color-bg-primary)]')).toEqual([]);
		expect(hardcodedTokens('text-[theme(--color-ink)]')).toEqual([]);
		expect(hardcodedTokens('w-[calc(var(--x)+1px)]')).toEqual([]);
	});

	test('leaves a quoted content string alone', () => {
		expect(hardcodedTokens("before:content-['#fff']")).toEqual([]);
		expect(hardcodedTokens("before:content-['16px']")).toEqual([]);
	});

	test('fixes a length that sits on the spacing scale', () => {
		const [finding] = hardcodedTokens('p-[16px]');
		expect(finding?.replacement).toBe('p-4');
		expect(finding?.messageId).toBe('lengthOnScale');
	});

	test('turns 1px into the px step', () => {
		expect(hardcodedTokens('p-[1px]')[0]?.replacement).toBe('p-px');
	});

	test('keeps a negative value negative', () => {
		expect(hardcodedTokens('-mt-[8px]')[0]?.replacement).toBe('-mt-2');
	});

	test('reports a type or radius length without a fix', () => {
		// A 4px step would fix a spacing prefix; text keeps its length.
		expect(hardcodedTokens('text-[16px]')[0]?.replacement).toBeNull();
		expect(hardcodedTokens('rounded-[8px]')[0]?.replacement).toBeNull();
	});

	test('reports a length with no scale step without a fix', () => {
		const [finding] = hardcodedTokens('p-[13px]');
		expect(finding?.messageId).toBe('length');
		expect(finding?.replacement).toBeNull();
	});

	test('reports an arbitrary property without a fix', () => {
		const [finding] = hardcodedTokens('[height:12px]');
		expect(finding?.messageId).toBe('length');
		expect(finding?.replacement).toBeNull();
	});

	test('leaves a percentage and a unitless value alone', () => {
		expect(hardcodedTokens('max-w-[85%]')).toEqual([]);
		expect(hardcodedTokens('leading-[1.6]')).toEqual([]);
	});

	test('takes a set of allowed classes, matched as written', () => {
		expect(
			hardcodedTokens('max-w-[46rem]', new Set(['max-w-[46rem]'])),
		).toEqual([]);
		expect(
			hardcodedTokens('md:max-w-[46rem]', new Set(['max-w-[46rem]'])),
		).toHaveLength(1);
	});

	test('reads variants without losing them in the fix', () => {
		const [finding] = hardcodedTokens('md:p-[16px]');
		expect(finding?.data.found).toBe('md:p-[16px]');
		expect(finding?.replacement).toBe('md:p-4');
	});
});
