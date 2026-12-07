// The unit tests cover each rule's logic; these run the rules through ESLint
// with the Svelte and Astro parsers, where the class strings actually live.

import { describe, expect, test } from 'bun:test';
import tsParser from '@typescript-eslint/parser';
import * as astroParser from 'astro-eslint-parser';
import { ESLint, Linter } from 'eslint';
import svelteParser from 'svelte-eslint-parser';

import { local } from './index.mjs';

const linter = new Linter();

type Syntax = 'astro' | 'svelte';

const parserFor = (syntax: Syntax) =>
	syntax === 'astro' ? astroParser : svelteParser;

const filenameFor = (syntax: Syntax) =>
	syntax === 'astro' ? 'probe.astro' : 'probe.svelte';

function config(syntax: Syntax, rule: string, options: unknown[] = []) {
	return {
		files: ['**/*.{astro,svelte}'],
		plugins: { local },
		languageOptions: {
			parser: parserFor(syntax),
			parserOptions: { parser: tsParser },
		},
		rules: {
			[`local/${rule}`]: ['error', ...options],
		} as unknown as Linter.RulesRecord,
	};
}

function run(
	rule: string,
	code: string,
	syntax: Syntax,
	options: unknown[] = [],
): Linter.LintMessage[] {
	return linter.verify(
		code,
		config(syntax, rule, options),
		filenameFor(syntax),
	);
}

function fix(rule: string, code: string, syntax: Syntax): Linter.FixReport {
	return linter.verifyAndFix(
		code,
		config(syntax, rule),
		filenameFor(syntax),
	);
}

function applySuggestion(
	message: Linter.LintMessage,
	code: string,
): string {
	const fixRange = message.suggestions?.[0]?.fix;
	if (!fixRange) {
		return code;
	}
	return (
		code.slice(0, fixRange.range[0]) +
		fixRange.text +
		code.slice(fixRange.range[1])
	);
}

describe('focus-visible through the parsers', () => {
	test('reports and fixes an Astro class attribute', () => {
		const code = '<button class="focus:ring-2">x</button>';
		expect(run('focus-visible', code, 'astro')).toHaveLength(1);
		expect(fix('focus-visible', code, 'astro').output).toBe(
			'<button class="focus-visible:ring-2">x</button>',
		);
	});

	test('fixes a class inside a Svelte expression', () => {
		const code = '<button class={cn("p-2 focus:outline-none")}>x</button>';
		expect(fix('focus-visible', code, 'svelte').output).toBe(
			'<button class={cn("p-2 focus-visible:outline-none")}>x</button>',
		);
	});

	test('leaves a text field alone', () => {
		const code = '<input class="focus:ring-2" />';
		expect(run('focus-visible', code, 'astro')).toEqual([]);
	});
});

describe('prefer-dvh through the parsers', () => {
	test('fixes a key in an Astro class:list object', () => {
		const code = '<div class:list={["keep", { "md:h-screen": active }]}></div>';
		expect(run('prefer-dvh', code, 'astro')).toHaveLength(1);
		expect(fix('prefer-dvh', code, 'astro').output).toBe(
			'<div class:list={["keep", { "md:h-dvh": active }]}></div>',
		);
	});

	test('fixes an arbitrary viewport height in Svelte', () => {
		const code = '<div class="h-[100vh]"></div>';
		expect(fix('prefer-dvh', code, 'svelte').output).toBe(
			'<div class="h-[100dvh]"></div>',
		);
	});

	test('fixes a 100vh height and leaves the width alone', () => {
		const code = '<div style="height: 100vh; width: 100vh"></div>';
		const result = fix('prefer-dvh', code, 'svelte');
		expect(result.output).toBe(
			'<div style="height: 100dvh; width: 100vh"></div>',
		);
	});

	test('does not touch a class string with an escape', () => {
		const code = '<div class={`p-2\\th-screen`}></div>';
		expect(run('prefer-dvh', code, 'svelte')).toEqual([]);
		expect(fix('prefer-dvh', code, 'svelte').output).toBe(code);
	});

	test('does not touch an entity-encoded class value', () => {
		const code = '<div class="&#32;h-screen"></div>';
		expect(run('prefer-dvh', code, 'svelte')).toEqual([]);
	});

	test('does not read a lookup key as a class', () => {
		const code = '<div class={lookup("h-screen")}></div>';
		expect(run('prefer-dvh', code, 'svelte')).toEqual([]);
	});

	test('reads a class run next to a Svelte interpolation', () => {
		const code = '<div class="h-screen {fading ? \'closing\' : \'\'}"></div>';
		expect(fix('prefer-dvh', code, 'svelte').output).toBe(
			'<div class="h-dvh {fading ? \'closing\' : \'\'}"></div>',
		);
	});

	test('reads a run after a template interpolation', () => {
		const code = '<div class={`${extra} h-screen`}></div>';
		expect(fix('prefer-dvh', code, 'svelte').output).toBe(
			'<div class={`${extra} h-dvh`}></div>',
		);
	});

	test('reads a run after an Astro template interpolation', () => {
		const code = '<div class={`${extra} h-screen`}></div>';
		expect(fix('prefer-dvh', code, 'astro').output).toBe(
			'<div class={`${extra} h-dvh`}></div>',
		);
	});

	test('leaves a run glued to an interpolation alone', () => {
		const code = '<div class={`w-${size}h-screen`}></div>';
		expect(run('prefer-dvh', code, 'svelte')).toEqual([]);
	});
});

describe('no-hardcoded-values through the parsers', () => {
	test('reports a color and an arbitrary length in Astro', () => {
		expect(
			run('no-hardcoded-values', '<div class="bg-[#3b3b3b] p-[13px]"></div>', 'astro'),
		).toHaveLength(2);
	});

	test('reports only the unlisted class', () => {
		const messages = run(
			'no-hardcoded-values',
			'<div class="max-w-[46rem] p-[13px]"></div>',
			'astro',
			[{ allow: ['max-w-[46rem]'] }],
		);
		expect(messages).toHaveLength(1);
		expect(messages[0]?.message).toContain('p-[13px]');
	});

	test('fixes a class helper argument and leaves the color reported', () => {
		const code = '<div class={cn("p-[16px]", active && "bg-[#f00]")}></div>';
		const report = fix('no-hardcoded-values', code, 'svelte');
		expect(report.output).toBe(
			'<div class={cn("p-4", active && "bg-[#f00]")}></div>',
		);
		expect(report.messages).toHaveLength(1);
		expect(report.messages[0]?.suggestions ?? []).toEqual([]);
	});
});

describe('hit-slop through the parsers', () => {
	test('reports a small button', () => {
		const messages = run(
			'hit-slop',
			'<button class="size-4" onclick={go}>x</button>',
			'astro',
		);
		expect(messages).toHaveLength(1);
		expect(messages[0]?.message).toContain('16px × 16px');
	});

	test('accepts a button at the minimum', () => {
		expect(
			run('hit-slop', '<button class="size-6" onclick={go}>x</button>', 'astro'),
		).toEqual([]);
	});

	test('accepts a button with an outward hit area', () => {
		const code =
			'<button class="relative size-4 after:absolute after:-inset-1" onclick={go}>x</button>';
		expect(run('hit-slop', code, 'astro')).toEqual([]);
	});

	test('reports a button sized only by an inline style', () => {
		const code = '<button style="width: 16px; height: 16px">x</button>';
		expect(run('hit-slop', code, 'astro')).toHaveLength(1);
		expect(run("hit-slop", code, "astro")[0]?.suggestions ?? []).toEqual([]);
	});

	test('offers a suggestion that stays inside the class quotes', () => {
		const code = '<button class="size-4" onclick={go}>x</button>';
		const [message] = run('hit-slop', code, 'astro');
		if (!message) throw new Error('hit-slop reported nothing');
		expect(message.suggestions?.[0]?.desc).toBe(
			'Add `relative after:absolute after:-inset-1`',
		);
		expect(applySuggestion(message, code)).toBe(
			'<button class="size-4 relative after:absolute after:-inset-1" onclick={go}>x</button>',
		);
	});

	test('reports without a suggestion when the class is an expression', () => {
		const code = '<button class={cond ? "size-4" : "p-2"}>x</button>';
		const [message] = run('hit-slop', code, 'astro');
		expect(message).toBeDefined();
		expect(message?.suggestions ?? []).toEqual([]);
	});

	test('reports in a class:list without a suggestion', () => {
		const code = '<button class:list={["size-4", { active: on }]}>x</button>';
		const [message] = run('hit-slop', code, 'astro');
		expect(message).toBeDefined();
		expect(message?.suggestions ?? []).toEqual([]);
	});

	test('reads an event directive and a role in Svelte', () => {
		expect(
			run('hit-slop', '<div class="size-3" on:click={go}>x</div>', 'svelte'),
		).toHaveLength(1);
		expect(
			run('hit-slop', '<div class="size-3" role="button">x</div>', 'svelte'),
		).toHaveLength(1);
	});

	test('leaves a decorative element alone', () => {
		const code = '<button class="size-3" aria-hidden="true">x</button>';
		expect(run('hit-slop', code, 'astro')).toEqual([]);
	});

	test('leaves a button sized in a stylesheet alone', () => {
		const code = '<button class="guide-prompt" onclick={go}>x</button>';
		expect(run('hit-slop', code, 'astro')).toEqual([]);
	});
});

describe('the project config', () => {
	test('enables the rules for Svelte and Astro files', async () => {
		const eslint = new ESLint({ cwd: process.cwd() });
		const svelte = await eslint.calculateConfigForFile(
			'src/components/Probe.svelte',
		);
		const astro = await eslint.calculateConfigForFile('src/pages/probe.astro');
		for (const rules of [svelte.rules, astro.rules]) {
			expect(rules?.['local/focus-visible']?.[0]).toBe(2);
			expect(rules?.['local/hit-slop']?.[0]).toBe(1);
			expect(rules?.['local/prefer-dvh']?.[0]).toBe(1);
			expect(rules?.['local/prefer-size']?.[0]).toBe(2);
			expect(rules?.['local/no-hardcoded-values']).toEqual([
				1,
				{ allow: ['max-w-[46rem]'] },
			]);
		}
	});
});
