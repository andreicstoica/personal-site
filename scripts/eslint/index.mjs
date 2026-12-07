// The rules this project applies to its own UI code. They read class strings in
// Svelte, Astro and JSX, which the framework-agnostic linters cannot see.

import { focusVisible } from './focus-visible.mjs';
import { hitSlop } from './hit-slop.mjs';
import { noHardcodedValues } from './no-hardcoded-values.mjs';
import { preferDvh } from './prefer-dvh.mjs';
import { preferSize } from './prefer-size.mjs';

export const local = {
	rules: {
		'focus-visible': focusVisible,
		'hit-slop': hitSlop,
		'no-hardcoded-values': noHardcodedValues,
		'prefer-dvh': preferDvh,
		'prefer-size': preferSize,
	},
};
