// @ts-check

import { plugin as shadcn } from '@shadcn/lint';
import tsParser from '@typescript-eslint/parser';
import * as astroParser from 'astro-eslint-parser';
import { defineConfig } from 'eslint/config';
import svelteParser from 'svelte-eslint-parser';

import { preferSize } from './scripts/eslint/prefer-size.mjs';

/** @type {import('eslint').Linter.RulesRecord} */
const noUpwardImports = {
	'no-restricted-imports': [
		'error',
		{
			patterns: [
				{
					group: ['**/pages/**'],
					message:
						'Pages compose components and layouts, never the reverse. Move the shared code down a layer.',
				},
			],
		},
	],
};

export default defineConfig([
	{
		ignores: ['dist/**', 'node_modules/**', '.astro/**'],
	},
	{
		files: ['src/components/**/*.svelte'],
		plugins: {
			shadcn,
			local: { rules: { 'prefer-size': preferSize } },
		},
		rules: {
			'shadcn/no-raw-colors': 'error',
			'shadcn/no-unknown-classes': 'error',
			'local/prefer-size': 'error',
			...noUpwardImports,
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
		plugins: { local: { rules: { 'prefer-size': preferSize } } },
		rules: {
			'local/prefer-size': 'error',
			...noUpwardImports,
		},
		languageOptions: {
			parser: astroParser,
			parserOptions: { parser: tsParser },
		},
	},
]);
