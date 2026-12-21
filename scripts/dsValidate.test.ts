import { expect, test } from "bun:test";
import { TOKEN_REF_RE } from "./ds-validate";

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
