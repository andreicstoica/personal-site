import { existsSync } from "node:fs";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { extname, isAbsolute, join, relative } from "node:path";
import type { ComponentMeta } from "../src/lib/componentMeta";
import {
	DESIGN_MD_PATH,
	type DesignSpec,
	flattenPrimitives,
	GENERATED_THEME_PATH,
	generateThemeCss,
	parseDesignMd,
} from "./ds-theme";

const ROOT = join(import.meta.dir, "..");
const BASELINE_PATH = join(ROOT, "ds-baseline.json");

type Finding = {
	file: string;
	line: number;
	rule: string;
	source: string;
	message: string;
	unbaselineable?: boolean;
};

type Baseline = Record<string, Record<string, Record<string, number>>>;

type LoadedMeta = {
	file: string;
	dir: string;
	ext: string;
	meta: ComponentMeta;
};

type RoleColor = { role: string; lch: [number, number, number] };

type TextSize = { token: string; rem: number };

type ValidationContext = {
	primitiveNames: Set<string>;
	validTokens: Set<string>;
	deprecatedTokens: Map<string, string>;
	roleColors: RoleColor[];
	textSizes: TextSize[];
	metasByComponent: Map<string, LoadedMeta[]>;
};

// A token reference: CSS `var(--x)` and Tailwind v4 `bg-(--x)`.
export const TOKEN_REF_RE = /(?:var|[a-z0-9]-)\(\s*(--[a-z0-9-]+)\s*[,)]/g;

const DESIGN_TOKEN_PREFIXES = [
	"--color-",
	"--tag-",
	"--text-",
	"--leading-",
	"--tracking-",
	"--spacing-",
	"--radius-",
	"--elevation-",
	"--duration-",
	"--ease-",
	"--font-",
	"--blend-",
	"--drawer-",
	"--page-padding-",
];

const LAYOUT_CLASS_RE =
	/^(?:(?:sm|md|lg|xl|2xl):)?(?:-?(?:m|mx|my|mt|mr|mb|ml|ms|me)-|(?:w|min-w|max-w|h|min-h|max-h|size)-|(?:flex|grow|shrink|basis|self|justify-self|place-self|col|row|order)-|(?:inset|top|right|bottom|left|z)-|(?:flex|grid|block|inline|inline-block|inline-flex|hidden|relative|absolute|fixed|sticky|grow|shrink|shrink-0|contents)$)/;

function srgbToLinear(c: number): number {
	return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function parseColorToOklch(raw: string): [number, number, number] | null {
	const trimmed = raw.trim();
	const hexMatch = trimmed.match(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/);
	if (hexMatch?.[1]) {
		const h = hexMatch[1];
		const full =
			h.length === 3
				? h
						.split("")
						.map((c) => c + c)
						.join("")
				: h;
		const r = srgbToLinear(Number.parseInt(full.slice(0, 2), 16) / 255);
		const g = srgbToLinear(Number.parseInt(full.slice(2, 4), 16) / 255);
		const b = srgbToLinear(Number.parseInt(full.slice(4, 6), 16) / 255);
		const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
		const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
		const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
		const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
		const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
		const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
		const C = Math.sqrt(a * a + B * B);
		let H = (Math.atan2(B, a) * 180) / Math.PI;
		if (H < 0) H += 360;
		return [L, C, H];
	}
	const oklchMatch = trimmed.match(
		/^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\)$/,
	);
	if (oklchMatch?.[1] && oklchMatch[2] && oklchMatch[3]) {
		return [
			Number.parseFloat(oklchMatch[1]),
			Number.parseFloat(oklchMatch[2]),
			Number.parseFloat(oklchMatch[3]),
		];
	}
	return null;
}

function oklchMatches(
	a: [number, number, number],
	b: [number, number, number],
): boolean {
	const dL = Math.abs(a[0] - b[0]);
	const dC = Math.abs(a[1] - b[1]);
	let dH = Math.abs(a[2] - b[2]);
	if (dH > 180) dH = 360 - dH;
	const hueOk = (a[1] < 0.02 && b[1] < 0.02) || dH <= 10;
	return dL <= 0.02 && dC <= 0.02 && hueOk;
}

function buildContext(spec: DesignSpec, metas: LoadedMeta[]): ValidationContext {
	const primitives = flattenPrimitives(spec.primitives);
	const primitiveMap = new Map(primitives);
	const primitiveNames = new Set(primitives.map(([k]) => `--${k}`));

	const validTokens = new Set<string>([
		...Object.keys(spec.roles.light).map((k) => `--${k}`),
		...Object.keys(spec.roles.dark).map((k) => `--${k}`),
		...Object.keys(spec.tokens).map((k) => `--${k}`),
	]);
	const deprecatedTokens = new Map<string, string>(
		Object.entries(spec.deprecated ?? {}).map(([k, v]) => [`--${k}`, `--${v}`]),
	);

	const roleColors: RoleColor[] = [];
	const seen = new Set<string>();
	for (const mode of [spec.roles.light, spec.roles.dark]) {
		for (const [role, val] of Object.entries(mode)) {
			const resolved = primitiveMap.get(val.replaceAll(".", "-")) ?? val;
			const lch = parseColorToOklch(resolved);
			if (!lch) continue;
			const dedupe = `${role}:${lch.map((n) => n.toFixed(3)).join(",")}`;
			if (seen.has(dedupe)) continue;
			seen.add(dedupe);
			roleColors.push({ role: `--${role}`, lch });
		}
	}

	const textSizes = Object.entries(spec.tokens)
		.filter(([name]) => name.startsWith("text-"))
		.map(([name, value]) => ({
			token: `--${name}`,
			rem: Number.parseFloat(value),
		}));

	const metasByComponent = new Map<string, LoadedMeta[]>();
	for (const loaded of metas) {
		const list = metasByComponent.get(loaded.meta.component) ?? [];
		list.push(loaded);
		metasByComponent.set(loaded.meta.component, list);
	}

	return {
		primitiveNames,
		validTokens,
		deprecatedTokens,
		roleColors,
		textSizes,
		metasByComponent,
	};
}

async function walkUiFiles(dir: string): Promise<string[]> {
	const out: string[] = [];
	for (const entry of await readdir(dir, { withFileTypes: true })) {
		const full = join(dir, entry.name);
		if (entry.isDirectory()) {
			out.push(...(await walkUiFiles(full)));
		} else if (
			/\.(astro|svelte|css)$/.test(entry.name) &&
			!entry.name.endsWith(".generated.css")
		) {
			out.push(full);
		}
	}
	return out;
}

async function loadComponentMetas(dir: string): Promise<LoadedMeta[]> {
	const metas: LoadedMeta[] = [];
	async function scan(current: string) {
		for (const entry of await readdir(current, { withFileTypes: true })) {
			const full = join(current, entry.name);
			if (entry.isDirectory()) {
				await scan(full);
			} else if (entry.name.endsWith(".meta.ts")) {
				const mod = (await import(full)) as Record<string, unknown>;
				const componentExt = extname(entry.name.replace(/\.meta\.ts$/, ""));
				for (const value of Object.values(mod)) {
					if (
						value &&
						typeof value === "object" &&
						"component" in value &&
						"whenNotToUse" in value
					) {
						metas.push({
							file: relative(ROOT, full),
							dir: relative(ROOT, current),
							ext: componentExt,
							meta: value as ComponentMeta,
						});
					}
				}
			}
		}
	}
	if (existsSync(dir)) await scan(dir);
	return metas;
}

function lineNumberAt(text: string, index: number): number {
	let line = 1;
	for (let i = 0; i < index; i++) {
		if (text.charCodeAt(i) === 10) line++;
	}
	return line;
}

function extractCssRegions(
	relPath: string,
	content: string,
): Array<{ text: string; offset: number }> {
	if (relPath.endsWith(".css")) {
		return [{ text: content, offset: 0 }];
	}
	const regions: Array<{ text: string; offset: number }> = [];
	for (const match of content.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) {
		if (match[1] !== undefined && match.index !== undefined) {
			const start = content.indexOf(match[1], match.index);
			regions.push({ text: match[1], offset: start });
		}
	}
	return regions;
}

function stripCssCommentsPreserveLines(css: string): string {
	return css.replace(/\/\*[\s\S]*?\*\//g, (block) =>
		block.replace(/[^\n]/g, " "),
	);
}

function suggestColorRole(raw: string, roleColors: RoleColor[]): string {
	const parsed = parseColorToOklch(raw);
	if (!parsed) {
		return "Replace with a semantic CSS variable from DESIGN.md.";
	}
	const matches = [
		...new Set(
			roleColors
				.filter((r) => oklchMatches(parsed, r.lch))
				.map((r) => r.role),
		),
	];
	if (matches.length === 1) {
		return `${raw} matches ${matches[0]}: use var(${matches[0]}).`;
	}
	if (matches.length > 1) {
		return `${raw} matches multiple roles (${matches.join(", ")}): choose by job in DESIGN.md.`;
	}
	return "Replace with a semantic CSS variable from DESIGN.md.";
}

export function findRawFontSizes(
	css: string,
	textSizes: TextSize[],
): { index: number; source: string; message: string }[] {
	return [
		...css.matchAll(/(?<![\w-])font-size\s*:\s*((\d*\.?\d+)(rem|px))(?![\w.%])/g),
	].map((m) => {
		const raw = m[1] ?? "";
		const rem = Number.parseFloat(m[2] ?? "") / (m[3] === "px" ? 16 : 1);
		const nearest = textSizes.reduce((best, size) =>
			Math.abs(size.rem - rem) < Math.abs(best.rem - rem) ? size : best,
		);
		const fix =
			nearest.rem === rem
				? `It equals ${nearest.token}: use var(${nearest.token}).`
				: `The nearest step is var(${nearest.token}) (${nearest.rem}rem).`;
		return {
			index: m.index,
			source: `font-size: ${raw}`,
			message: `Raw \`font-size: ${raw}\` bypasses the type scale in DESIGN.md. ${fix}`,
		};
	});
}

function validateFile(
	relPath: string,
	content: string,
	ctx: ValidationContext,
): Finding[] {
	const findings: Finding[] = [];
	const fileExt = extname(relPath);

	const localDefs = new Set<string>();
	for (const m of content.matchAll(/^\s*(--[a-z0-9-]+)\s*:/gm)) {
		if (m[1]) localDefs.add(m[1]);
	}

	// 1. CSS regions: raw colors, blend-mode/opacity, non-zero border-radius
	const cssRegions = extractCssRegions(relPath, content);
	for (const region of cssRegions) {
		const cleaned = stripCssCommentsPreserveLines(region.text);
		for (const m of cleaned.matchAll(
			/#[0-9a-fA-F]{3,8}\b|oklch\([^)]+\)|rgba?\([^)]+\)|hsla?\([^)]+\)/g,
		)) {
			const raw = m[0];
			if (raw.includes("var(--")) continue;
			const line = lineNumberAt(content, region.offset + (m.index ?? 0));
			findings.push({
				file: relPath,
				line,
				rule: "ds/raw-color",
				source: raw,
				message: `Raw color "${raw}" in CSS. ${suggestColorRole(raw, ctx.roleColors)}`,
			});
		}

		for (const found of findRawFontSizes(cleaned, ctx.textSizes)) {
			findings.push({
				file: relPath,
				line: lineNumberAt(content, region.offset + found.index),
				rule: "ds/raw-font-size",
				source: found.source,
				message: found.message,
			});
		}

		for (const m of cleaned.matchAll(/mix-blend-mode\s*:\s*plus-lighter\b/g)) {
			const line = lineNumberAt(content, region.offset + (m.index ?? 0));
			findings.push({
				file: relPath,
				line,
				rule: "ds/blend-mode-opacity",
				source: m[0],
				message:
					"Raw `mix-blend-mode: plus-lighter` clips to white in light mode. Use `var(--blend-muted)` on themed surfaces or `var(--blend-on-color)` on dark/saturated grounds (DESIGN.md).",
			});
		}

		for (const m of cleaned.matchAll(/\bborder-radius\s*:\s*([^;]+);/g)) {
			const val = (m[1] ?? "").trim();
			if (val === "0" || val === "0px" || val === "0rem") continue;
			const line = lineNumberAt(content, region.offset + (m.index ?? 0));
			findings.push({
				file: relPath,
				line,
				rule: "ds/no-rounded",
				source: `border-radius: ${val}`,
				message: `Rounded \`border-radius: ${val}\` conflicts with DESIGN.md sharp 0 geometry. Use \`border-radius: 0\`.`,
			});
		}

		const withoutKeyframes = cleaned.replace(
			/@keyframes\s+[^{]+\{(?:[^{}]|\{[^{}]*\})*\}/g,
			(block) => block.replace(/[^\n]/g, " "),
		);
		for (const block of withoutKeyframes.matchAll(
			/([^{}@]+)\{([^{}]+)\}/g,
		)) {
			const selector = (block[1] ?? "").trim();
			const body = block[2] ?? "";
			if (
				/:disabled\b|aria-disabled="true"|\.closing\b|\.cursor-pixel\b/.test(
					selector,
				)
			) {
				continue;
			}
			const opMatch = body.match(/\bopacity\s*:\s*(0?\.\d+)\b/);
			if (!opMatch?.[1]) continue;
			if (Number.parseFloat(opMatch[1]) <= 0) continue;
			if (/mix-blend-mode\s*:\s*var\(--blend-(?:muted|on-color)\)/.test(body)) {
				continue;
			}
			const bodyOffset = (block.index ?? 0) + (block[1]?.length ?? 0) + 1;
			const line = lineNumberAt(
				content,
				region.offset + bodyOffset + (opMatch.index ?? 0),
			);
			findings.push({
				file: relPath,
				line,
				rule: "ds/blend-mode-opacity",
				source: `${selector} { opacity: ${opMatch[1]} }`,
				message: `Fractional opacity (${opMatch[1]}) without blend mode dulls to gray in dark mode. Pair with \`mix-blend-mode: var(--blend-muted)\` (or \`var(--blend-on-color)\` on dark/saturated grounds).`,
			});
		}
	}

	// 2. var(--...) and Tailwind v4 -(--...) token references across the whole file
	for (const m of content.matchAll(TOKEN_REF_RE)) {
		const token = m[1];
		if (!token) continue;
		const line = lineNumberAt(content, m.index ?? 0);

		const deprecatedTarget = ctx.deprecatedTokens.get(token);
		if (deprecatedTarget) {
			findings.push({
				file: relPath,
				line,
				rule: "ds/deprecated-token",
				source: token,
				message: `Token "${token}" is deprecated in DESIGN.md. Use var(${deprecatedTarget}) instead.`,
			});
			continue;
		}

		if (ctx.primitiveNames.has(token)) {
			findings.push({
				file: relPath,
				line,
				rule: "ds/primitive-token",
				source: token,
				message: `Raw palette primitive "${token}" used directly. Use a semantic role from DESIGN.md so dark mode remaps automatically.`,
			});
			continue;
		}

		const hasDesignPrefix = DESIGN_TOKEN_PREFIXES.some((p) =>
			token.startsWith(p),
		);
		if (
			hasDesignPrefix &&
			!ctx.validTokens.has(token) &&
			!localDefs.has(token)
		) {
			findings.push({
				file: relPath,
				line,
				rule: "ds/unknown-token",
				source: token,
				message: `Token "${token}" is not defined in DESIGN.md. Use an existing token or add it to DESIGN.md and run bun run ds:theme.`,
			});
		}
	}

	if (relPath.endsWith(".css")) return findings;

	const template = content
		.replace(/<script[\s\S]*?<\/script>/g, (b) => b.replace(/[^\n]/g, " "))
		.replace(/<style[\s\S]*?<\/style>/g, (b) => b.replace(/[^\n]/g, " "));

	// 3. Template-level DESIGN.md rules: no dark: overrides, no rounded-* utilities
	for (const attr of template.matchAll(/\b(?:class|innerClass)\s*=\s*"([^"]*)"/g)) {
		const classText = attr[1] ?? "";
		const line = lineNumberAt(content, attr.index ?? 0);
		for (const cls of classText.split(/\s+/).filter(Boolean)) {
			if (cls.startsWith("dark:")) {
				findings.push({
					file: relPath,
					line,
					rule: "ds/no-dark-prefix",
					source: cls,
					message: `Tailwind dark override "${cls}" bypasses DESIGN.md roles. Use a semantic CSS variable that remaps in dark mode instead.`,
				});
			}
			if (/^(?:[a-z0-9-]+:)*rounded(?:-(?!none\b)[a-z0-9-]+)?$/.test(cls)) {
				findings.push({
					file: relPath,
					line,
					rule: "ds/no-rounded",
					source: cls,
					message: `Rounded class "${cls}" conflicts with DESIGN.md sharp 0 geometry. Remove it or use rounded-none.`,
				});
			}
		}
	}

	// 4. Component metadata checks
	for (const [componentName, group] of ctx.metasByComponent) {
		const inOwnDir = group.some((g) => relPath.startsWith(`${g.dir}/`));
		if (inOwnDir) continue;

		const matched = group.find((g) => g.ext === fileExt) ?? group[0];
		if (!matched) continue;
		const { meta, file: metaFile } = matched;

		if (meta.replaces) {
			for (const tag of meta.replaces) {
				const tagRe = new RegExp(`<${tag}(?=[\\s/>])`, "g");
				for (const m of template.matchAll(tagRe)) {
					const line = lineNumberAt(content, m.index ?? 0);
					findings.push({
						file: relPath,
						line,
						rule: "ds/replace-element",
						source: `<${tag}>`,
						message: `Raw <${tag}> used instead of <${componentName}>. See ${metaFile} (example: ${meta.example}).`,
					});
				}
			}
		}

		const callRe = new RegExp(
			`<${componentName}\\b([^>]*?)(?:/>|>([\\s\\S]*?)</${componentName}>)`,
			"g",
		);
		let maxPerViewCount = 0;
		let firstMaxPerViewLine = 1;

		for (const m of template.matchAll(callRe)) {
			const attrs = m[1] ?? "";
			const inner = m[2] ?? "";
			const line = lineNumberAt(content, m.index ?? 0);

			if (meta.allowedClasses) {
				const allowLayout = meta.allowedClasses.includes("layout");
				const explicitAllowed = new Set(
					meta.allowedClasses.filter((c) => c !== "layout"),
				);
				for (const attrMatch of attrs.matchAll(
					/\b(?:class|innerClass)\s*=\s*"([^"]*)"/g,
				)) {
					const classList = (attrMatch[1] ?? "").split(/\s+/).filter(Boolean);
					for (const cls of classList) {
						const ok =
							explicitAllowed.has(cls) ||
							(allowLayout && LAYOUT_CLASS_RE.test(cls));
						if (!ok) {
							findings.push({
								file: relPath,
								line,
								rule: "ds/allowed-classes",
								source: `<${componentName} ${cls}>`,
								message:
									meta.allowedClasses.length > 0
										? `Class "${cls}" is not allowed on <${componentName}>. Only ${meta.allowedClasses.join(", ")} classes are permitted; see ${metaFile}.`
										: `Class "${cls}" is not allowed on <${componentName}>, which takes no classes. For space around it, use gap or padding on the parent; for its look, use a prop from ${metaFile}.`,
							});
						}
					}
				}
			}

			if (meta.allowedStyles) {
				const allowedSet = new Set(meta.allowedStyles);
				for (const styleMatch of attrs.matchAll(/\bstyle\s*=\s*"([^"]*)"/g)) {
					const decls = (styleMatch[1] ?? "").split(";").filter(Boolean);
					for (const decl of decls) {
						const prop = decl.split(":")[0]?.trim();
						if (prop && !allowedSet.has(prop)) {
							findings.push({
								file: relPath,
								line,
								rule: "ds/allowed-styles",
								source: `<${componentName} style="${prop}">`,
								message:
									meta.allowedStyles.length > 0
										? `Inline style "${prop}" is not allowed on <${componentName}>. Allowed: ${meta.allowedStyles.join(", ")} (${metaFile}).`
										: `Inline style "${prop}" is not allowed on <${componentName}>, which takes no inline styles. For space around it, use gap or padding on the parent; for its look, use a prop from ${metaFile}.`,
							});
						}
					}
				}
			}

			if (meta.limits?.maxLabelChars !== undefined) {
				const literalText = inner.replace(/<[^>]+>/g, "").trim();
				if (
					literalText &&
					!literalText.includes("{") &&
					literalText.length > meta.limits.maxLabelChars
				) {
					findings.push({
						file: relPath,
						line,
						rule: "ds/limit-label-chars",
						source: `<${componentName}>${literalText}`,
						message: `<${componentName}> label is ${literalText.length} chars (max ${meta.limits.maxLabelChars}). Shorten the label to ${meta.limits.maxLabelChars} characters.`,
					});
				}
			}

			if (meta.limits?.maxPerView) {
				const { prop, value } = meta.limits.maxPerView;
				const propRe = new RegExp(`\\b${prop}\\s*=\\s*["']${value}["']`);
				if (propRe.test(attrs)) {
					if (maxPerViewCount === 0) firstMaxPerViewLine = line;
					maxPerViewCount++;
				}
			}
		}

		if (
			meta.limits?.maxPerView &&
			maxPerViewCount > meta.limits.maxPerView.max
		) {
			const { prop, value, max } = meta.limits.maxPerView;
			findings.push({
				file: relPath,
				line: firstMaxPerViewLine,
				rule: "ds/limit-max-per-view",
				source: `<${componentName} ${prop}="${value}">`,
				message: `Found ${maxPerViewCount} <${componentName} ${prop}="${value}"> in one file (max ${max}). Keep at most ${max} per view.`,
			});
		}
	}

	return findings;
}

async function checkKitchenSinkCoverage(
	metas: LoadedMeta[],
): Promise<Finding[]> {
	const ksPage = join(ROOT, "src/pages/kitchen-sink.astro");
	if (!existsSync(ksPage)) return [];
	const ksDir = join(ROOT, "src/components/kitchen-sink");
	const ksFiles = [
		ksPage,
		...(existsSync(ksDir) ? await walkUiFiles(ksDir) : []),
	];
	const combined = (
		await Promise.all(ksFiles.map((f) => readFile(f, "utf8")))
	).join("\n");

	const findings: Finding[] = [];
	for (const loaded of metas) {
		const componentFile = loaded.file.replace(/\.meta\.ts$/, "");
		const baseName = componentFile.split("/").pop() ?? loaded.meta.component;
		if (
			!combined.includes(baseName) &&
			!combined.includes(loaded.meta.component)
		) {
			findings.push({
				file: relative(ROOT, ksPage),
				line: 1,
				rule: "ds/kitchen-sink-coverage",
				source: componentFile,
				message: `Reusable component "${componentFile}" is not shown in /kitchen-sink. Import or document it in src/components/kitchen-sink/.`,
			});
		}
	}
	return findings;
}

async function checkThemeSync(spec: DesignSpec): Promise<Finding | null> {
	const expected = generateThemeCss(spec);
	const actual = existsSync(GENERATED_THEME_PATH)
		? await readFile(GENERATED_THEME_PATH, "utf8")
		: "";
	if (actual !== expected) {
		return {
			file: relative(ROOT, GENERATED_THEME_PATH),
			line: 1,
			rule: "ds/theme-sync",
			source: "theme.generated.css",
			message:
				"src/styles/theme.generated.css is out of sync with DESIGN.md. Run `bun run ds:theme` to regenerate it.",
			unbaselineable: true,
		};
	}
	return null;
}

async function readBaseline(): Promise<Baseline> {
	if (!existsSync(BASELINE_PATH)) return {};
	return JSON.parse(await readFile(BASELINE_PATH, "utf8")) as Baseline;
}

async function writeBaselineIfChanged(
	prev: Baseline,
	next: Baseline,
): Promise<boolean> {
	const prevStr = JSON.stringify(prev, null, 2);
	const nextStr = JSON.stringify(next, null, 2);
	if (prevStr === nextStr) return false;
	await writeFile(BASELINE_PATH, `${nextStr}\n`, "utf8");
	return true;
}

function findingsToBaseline(findings: Finding[]): Baseline {
	const out: Baseline = {};
	for (const f of findings) {
		if (f.unbaselineable) continue;
		const byFile = (out[f.file] ??= {});
		const byRule = (byFile[f.rule] ??= {});
		byRule[f.source] = (byRule[f.source] ?? 0) + 1;
	}
	return sortBaseline(out);
}

function sortBaseline(baseline: Baseline): Baseline {
	const sorted: Baseline = {};
	for (const file of Object.keys(baseline).sort()) {
		const rules = baseline[file];
		if (!rules) continue;
		const sortedRules: Record<string, Record<string, number>> = {};
		for (const rule of Object.keys(rules).sort()) {
			const sources = rules[rule];
			if (!sources) continue;
			const sortedSources: Record<string, number> = {};
			for (const src of Object.keys(sources).sort()) {
				const count = sources[src];
				if (count && count > 0) sortedSources[src] = count;
			}
			if (Object.keys(sortedSources).length > 0) {
				sortedRules[rule] = sortedSources;
			}
		}
		if (Object.keys(sortedRules).length > 0) {
			sorted[file] = sortedRules;
		}
	}
	return sorted;
}

function compareAgainstBaseline(
	findings: Finding[],
	baseline: Baseline,
	checkedFiles: Set<string>,
): {
	newFindings: Finding[];
	staleEntries: string[];
	prunedBaseline: Baseline;
} {
	const counts = new Map<string, number>();
	const newFindings: Finding[] = [];

	for (const f of findings) {
		if (f.unbaselineable) {
			newFindings.push(f);
			continue;
		}
		const key = `${f.file}\0${f.rule}\0${f.source}`;
		const seen = (counts.get(key) ?? 0) + 1;
		counts.set(key, seen);
		const allowed = baseline[f.file]?.[f.rule]?.[f.source] ?? 0;
		if (seen > allowed) {
			newFindings.push(f);
		}
	}

	const pruned: Baseline = structuredClone(baseline);
	const staleEntries: string[] = [];

	for (const file of checkedFiles) {
		const fileRules = pruned[file];
		if (!fileRules) continue;
		for (const rule of Object.keys(fileRules)) {
			const sources = fileRules[rule];
			if (!sources) continue;
			for (const src of Object.keys(sources)) {
				const allowed = sources[src] ?? 0;
				const present = counts.get(`${file}\0${rule}\0${src}`) ?? 0;
				if (present < allowed) {
					staleEntries.push(
						`${file}:1 ${rule} Baseline holds ${allowed} for "${src}" but only ${present} remain. Run \`bun run ds:validate\` locally and commit the updated ds-baseline.json.`,
					);
					if (present === 0) delete sources[src];
					else sources[src] = present;
				}
			}
			if (Object.keys(sources).length === 0) delete fileRules[rule];
		}
		if (Object.keys(fileRules).length === 0) delete pruned[file];
	}

	return {
		newFindings,
		staleEntries,
		prunedBaseline: sortBaseline(pruned),
	};
}

function isUiFile(relPath: string): boolean {
	if (relPath === "DESIGN.md") return true;
	if (!relPath.startsWith("src/")) return false;
	if (relPath.endsWith(".generated.css")) return false;
	const ext = extname(relPath);
	return ext === ".astro" || ext === ".svelte" || ext === ".css";
}

function isEslintUiFile(relPath: string): boolean {
	return (
		(relPath.startsWith("src/components/") && relPath.endsWith(".svelte")) ||
		(relPath.startsWith("src/") && relPath.endsWith(".astro"))
	);
}

async function runHookMode(spec: DesignSpec, ctx: ValidationContext) {
	const rawStdin = await new Response(Bun.stdin.stream()).text();
	if (!rawStdin.trim()) process.exit(0);

	let filePath: string | undefined;
	try {
		const payload = JSON.parse(rawStdin) as {
			tool_input?: { file_path?: string };
		};
		filePath = payload.tool_input?.file_path;
	} catch (error) {
		console.error(
			`ds-validate --hook: invalid JSON on stdin (${error instanceof Error ? error.message : String(error)})`,
		);
		process.exit(1);
	}
	if (!filePath) process.exit(0);

	const relPath = isAbsolute(filePath) ? relative(ROOT, filePath) : filePath;
	if (!isUiFile(relPath)) process.exit(0);

	const findings: Finding[] = [];
	const themeDrift = await checkThemeSync(spec);
	if (themeDrift) findings.push(themeDrift);

	const checkedFiles = new Set<string>();
	if (relPath !== "DESIGN.md" && existsSync(join(ROOT, relPath))) {
		checkedFiles.add(relPath);
		const content = await readFile(join(ROOT, relPath), "utf8");
		findings.push(...validateFile(relPath, content, ctx));
	}

	const baseline = await readBaseline();
	const { newFindings, prunedBaseline } = compareAgainstBaseline(
		findings,
		baseline,
		checkedFiles,
	);

	let eslintFailed = false;
	let eslintOutput = "";
	if (isEslintUiFile(relPath) && existsSync(join(ROOT, relPath))) {
		const proc = Bun.spawnSync(["npx", "eslint", relPath], {
			cwd: ROOT,
			stdout: "pipe",
			stderr: "pipe",
		});
		if (proc.exitCode !== 0) {
			eslintFailed = true;
			eslintOutput =
				new TextDecoder().decode(proc.stdout) +
				new TextDecoder().decode(proc.stderr);
		}
	}

	if (newFindings.length > 0 || eslintFailed) {
		for (const f of newFindings) {
			console.error(`${f.file}:${f.line} ${f.rule} ${f.message}`);
		}
		if (eslintOutput.trim()) {
			console.error(eslintOutput.trim());
		}
		process.exit(2);
	}

	await writeBaselineIfChanged(baseline, prunedBaseline);
	process.exit(0);
}

async function main() {
	const args = new Set(process.argv.slice(2));
	const isHook = args.has("--hook");
	const isCi = args.has("--ci");
	const writeBaseline = args.has("--write-baseline");

	const markdown = await readFile(DESIGN_MD_PATH, "utf8");
	const spec = parseDesignMd(markdown);
	const metas = await loadComponentMetas(join(ROOT, "src/components"));
	const ctx = buildContext(spec, metas);

	if (isHook) {
		await runHookMode(spec, ctx);
		return;
	}

	const uiFiles = await walkUiFiles(join(ROOT, "src"));
	const findings: Finding[] = [];
	const themeDrift = await checkThemeSync(spec);
	if (themeDrift) findings.push(themeDrift);
	findings.push(...(await checkKitchenSinkCoverage(metas)));

	const checkedFiles = new Set<string>();
	for (const fullPath of uiFiles) {
		const relPath = relative(ROOT, fullPath);
		checkedFiles.add(relPath);
		const content = await readFile(fullPath, "utf8");
		findings.push(...validateFile(relPath, content, ctx));
	}

	if (writeBaseline) {
		if (themeDrift) {
			console.error(
				`${themeDrift.file}:${themeDrift.line} ${themeDrift.rule} ${themeDrift.message}`,
			);
			process.exit(1);
		}
		const base = findingsToBaseline(findings);
		await writeFile(BASELINE_PATH, `${JSON.stringify(base, null, 2)}\n`, "utf8");
		console.log(
			`Wrote ds-baseline.json with ${findings.length} baseline finding(s).`,
		);
		return;
	}

	const baseline = await readBaseline();
	const { newFindings, staleEntries, prunedBaseline } = compareAgainstBaseline(
		findings,
		baseline,
		checkedFiles,
	);

	if (newFindings.length > 0) {
		for (const f of newFindings) {
			console.error(`${f.file}:${f.line} ${f.rule} ${f.message}`);
		}
		process.exit(1);
	}

	if (isCi) {
		if (staleEntries.length > 0) {
			for (const msg of staleEntries) console.error(msg);
			process.exit(1);
		}
		console.log("ds-validate: OK (CI)");
		return;
	}

	const pruned = await writeBaselineIfChanged(baseline, prunedBaseline);
	console.log(pruned ? "ds-validate: OK (pruned ds-baseline.json)" : "ds-validate: OK");
}

if (import.meta.main) await main();
