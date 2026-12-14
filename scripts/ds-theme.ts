import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

export type PrimitiveTree = Record<string, string | Record<string, string>>;

export type DesignSpec = {
	version: number;
	modes: string[];
	primitives: PrimitiveTree;
	roles: {
		light: Record<string, string>;
		dark: Record<string, string>;
	};
	tokens: Record<string, string>;
	deprecated?: Record<string, string>;
};

const ROOT = join(import.meta.dir, "..");
export const DESIGN_MD_PATH = join(ROOT, "DESIGN.md");
export const GENERATED_THEME_PATH = join(
	ROOT,
	"src/styles/theme.generated.css",
);

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

export function parseDesignMd(markdown: string): DesignSpec {
	const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---/);
	const frontMatter = match?.[1];
	if (!frontMatter) {
		throw new Error("DESIGN.md is missing YAML front matter.");
	}
	const raw: unknown = Bun.YAML.parse(frontMatter);
	if (
		!isRecord(raw) ||
		!isRecord(raw.primitives) ||
		!isRecord(raw.roles) ||
		!isRecord(raw.roles.light) ||
		!isRecord(raw.roles.dark) ||
		!isRecord(raw.tokens)
	) {
		throw new Error(
			"DESIGN.md front matter must define primitives, roles.light, roles.dark, and tokens.",
		);
	}
	return raw as DesignSpec;
}

export function flattenPrimitives(
	tree: PrimitiveTree,
): Array<[string, string]> {
	const entries: Array<[string, string]> = [];
	for (const [group, value] of Object.entries(tree)) {
		if (typeof value === "string") {
			entries.push([group, value]);
		} else {
			for (const [step, raw] of Object.entries(value)) {
				entries.push([`${group}-${step}`, raw]);
			}
		}
	}
	return entries;
}

function resolveRoleValue(value: string, primitiveKeys: Set<string>): string {
	const asPrimitive = value.replaceAll(".", "-");
	if (primitiveKeys.has(asPrimitive)) {
		return `var(--${asPrimitive})`;
	}
	return value;
}

export function generateThemeCss(spec: DesignSpec): string {
	const primitives = flattenPrimitives(spec.primitives);
	const primitiveKeys = new Set(primitives.map(([k]) => k));

	const lines: string[] = [
		"/* Generated from DESIGN.md by scripts/ds-theme.ts — do not edit by hand. */",
		"",
		":root {",
		"\tcolor-scheme: light dark;",
	];

	for (const [name, value] of primitives) {
		lines.push(`\t--${name}: ${value};`);
	}

	lines.push("");
	for (const [role, value] of Object.entries(spec.roles.light)) {
		lines.push(`\t--${role}: ${resolveRoleValue(value, primitiveKeys)};`);
	}

	lines.push("");
	for (const [token, value] of Object.entries(spec.tokens)) {
		lines.push(`\t--${token}: ${value};`);
	}

	if (spec.deprecated && Object.keys(spec.deprecated).length > 0) {
		lines.push("");
		for (const [oldName, target] of Object.entries(spec.deprecated)) {
			lines.push(`\t--${oldName}: var(--${target});`);
		}
	}

	lines.push("}");
	lines.push("");
	lines.push("@media (prefers-color-scheme: dark) {");
	lines.push('\t:root:not([data-theme="light"]) {');
	for (const [role, value] of Object.entries(spec.roles.dark)) {
		lines.push(`\t\t--${role}: ${resolveRoleValue(value, primitiveKeys)};`);
	}
	lines.push("\t}");
	lines.push("}");
	lines.push("");
	lines.push('[data-theme="light"] {');
	lines.push("\tcolor-scheme: light;");
	for (const [role, value] of Object.entries(spec.roles.light)) {
		lines.push(`\t--${role}: ${resolveRoleValue(value, primitiveKeys)};`);
	}
	lines.push("}");
	lines.push("");
	lines.push('[data-theme="dark"] {');
	lines.push("\tcolor-scheme: dark;");
	for (const [role, value] of Object.entries(spec.roles.dark)) {
		lines.push(`\t--${role}: ${resolveRoleValue(value, primitiveKeys)};`);
	}
	lines.push("}");
	lines.push("");

	return lines.join("\n");
}

if (import.meta.main) {
	const markdown = await readFile(DESIGN_MD_PATH, "utf8");
	const spec = parseDesignMd(markdown);
	const css = generateThemeCss(spec);
	await writeFile(GENERATED_THEME_PATH, css, "utf8");
	console.log("Wrote src/styles/theme.generated.css from DESIGN.md");
}
