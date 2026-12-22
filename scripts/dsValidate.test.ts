import { expect, test } from "bun:test";
import { findRawFontSizes, TOKEN_REF_RE } from "./ds-validate";

const refs = (source: string) =>
	[...source.matchAll(TOKEN_REF_RE)].map((match) => match[1]);

test("finds token references in CSS and Tailwind syntax", () => {
	expect(refs("color: var(--gray-50);")).toEqual(["--gray-50"]);
	expect(refs("background: rgb(var( --white-rgb ) / 0.5);")).toEqual([
		"--white-rgb",
	]);
	expect(refs("color: var(--color-text-muted, gray);")).toEqual([
		"--color-text-muted",
	]);
	expect(refs('class="bg-(--color-bg-secondary)"')).toEqual([
		"--color-bg-secondary",
	]);
});

test("ignores custom property declarations", () => {
	expect(refs("--inspect-max-w: 95vw;")).toEqual([]);
});

const textSizes = [
	{ token: "--text-xs", rem: 0.75 },
	{ token: "--text-sm", rem: 0.875 },
];

test("flags raw font sizes and names the token to use", () => {
	const [exact, off] = findRawFontSizes(
		"a { font-size: 12px; } b { font-size: 0.9rem }",
		textSizes,
	);
	expect(exact?.message).toContain("use var(--text-xs)");
	expect(off?.message).toContain("nearest step is var(--text-sm)");
});

test("allows tokens, inherited and relative font sizes", () => {
	const css =
		"a { font-size: var(--text-xs); } b { font-size: inherit; } c { font-size: 0.9em; } d { --x-font-size: 12px; }";
	expect(findRawFontSizes(css, textSizes)).toEqual([]);
});
