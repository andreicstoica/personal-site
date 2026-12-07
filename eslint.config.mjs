// @ts-check

import { plugin as shadcn } from '@shadcn/lint';
import tsParser from '@typescript-eslint/parser';
import * as astroParser from 'astro-eslint-parser';
import { defineConfig } from 'eslint/config';
import svelteParser from 'svelte-eslint-parser';

import { local } from './scripts/eslint/index.mjs';

const noPageImports = {
	group: ['**/pages/**'],
	message:
		'Pages compose components and layouts, never the reverse. Move the shared code down a layer.',
};

/** @type {import('eslint').Linter.RulesRecord} */
const typeDiscipline = {
	'no-restricted-syntax': [
		'error',
		{
			selector: 'TSAnyKeyword',
			message: 'Use unknown and narrow it before use.',
		},
	],
};

// The rules that read class strings the way this project writes them. A rule
// that cannot see a call site is worse than no rule, so these run on the
// template, not only on the `<script>` block.
/** @type {import('eslint').Linter.RulesRecord} */
const craft = {
	'local/focus-visible': 'error',
	'local/hit-slop': 'warn',
	// 46rem is the reading measure: the site's line-length cap, with no scale step.
	'local/no-hardcoded-values': ['warn', { allow: ['max-w-[46rem]'] }],
	'local/prefer-dvh': 'warn',
};

export default defineConfig([
	{
		ignores: ['dist/**', 'node_modules/**', '.astro/**'],
	},
	{
		files: ['src/components/**/*.svelte'],
		plugins: {
			shadcn,
			local,
		},
		rules: {
			'shadcn/no-raw-colors': 'error',
			'shadcn/no-unknown-classes': 'error',
			'local/prefer-size': 'error',
			'no-restricted-imports': ['error', { patterns: [noPageImports] }],
			...typeDiscipline,
			...craft,
		},
		languageOptions: {
			parser: svelteParser,
			parserOptions: { parser: tsParser },
		},
	},
	{
		// Astro keeps component styles in a scoped <style> block the shadcn
		// rules cannot read, so no-unknown-classes and no-raw-colors report
		// every local class. Only the class-shape and import rules run here.
		files: ['src/**/*.astro'],
		plugins: { local },
		rules: {
			'local/prefer-size': 'error',
			'no-restricted-imports': [
				'error',
				{
					patterns: [
						noPageImports,
						{
							group: ['**/Icon.svelte'],
							message: 'Use Icon.astro in Astro templates.',
						},
					],
				},
			],
			...typeDiscipline,
			...craft,
		},
		languageOptions: {
			parser: astroParser,
			parserOptions: { parser: tsParser },
		},
	},
]);
