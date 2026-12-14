<script lang="ts">
	type TextPair = {
		surface: string;
		surfaceVar: string;
		text: string;
		textVar: string;
		sample: string;
	};

	const SURFACE_TEXT_PAIRS: readonly TextPair[] = [
		{
			surface: "--color-bg-primary",
			surfaceVar: "var(--color-bg-primary)",
			text: "--color-text-primary",
			textVar: "var(--color-text-primary)",
			sample: "I build software and hardware tools for people who care about craft.",
		},
		{
			surface: "--color-bg-primary",
			surfaceVar: "var(--color-bg-primary)",
			text: "--color-text-secondary",
			textVar: "var(--color-text-secondary)",
			sample: "New York, NY · Software Engineer · 2024–2026",
		},
		{
			surface: "--color-bg-primary",
			surfaceVar: "var(--color-bg-primary)",
			text: "--color-text-muted",
			textVar: "var(--color-text-muted)",
			sample: "Metadata · Step 2 of 4 · 13.4K cached",
		},
		{
			surface: "--color-bg-primary",
			surfaceVar: "var(--color-bg-primary)",
			text: "--color-primary-text",
			textVar: "var(--color-primary-text)",
			sample: "Focus rings, secondary button hovers, and active brand accents.",
		},
		{
			surface: "--color-bg-sunken",
			surfaceVar: "var(--color-bg-sunken)",
			text: "--color-text-primary",
			textVar: "var(--color-text-primary)",
			sample: "Guide drawer copy and assistant replies on sunken ground.",
		},
		{
			surface: "--color-bg-sunken",
			surfaceVar: "var(--color-bg-sunken)",
			text: "--color-text-secondary",
			textVar: "var(--color-text-secondary)",
			sample: "Worked for 1.8s · Viewing About",
		},
		{
			surface: "--color-bg-sunken",
			surfaceVar: "var(--color-bg-sunken)",
			text: "--color-text-muted",
			textVar: "var(--color-text-muted)",
			sample: "Low-emphasis indicator on sunken surface",
		},
		{
			surface: "--color-bg-sunken",
			surfaceVar: "var(--color-bg-sunken)",
			text: "--color-primary-text",
			textVar: "var(--color-primary-text)",
			sample: "Brand accent text inside docked panels.",
		},
		{
			surface: "--color-bg-secondary",
			surfaceVar: "var(--color-bg-secondary)",
			text: "--color-text-primary",
			textVar: "var(--color-text-primary)",
			sample: "TypeScript, Svelte, WebGL, Hardware",
		},
		{
			surface: "--color-primary",
			surfaceVar: "var(--color-primary)",
			text: "--color-text-on-primary",
			textVar: "var(--color-text-on-primary)",
			sample: "Primary action fill with on-primary label",
		},
		{
			surface: "--color-primary-hover",
			surfaceVar: "var(--color-primary-hover)",
			text: "--color-text-on-primary",
			textVar: "var(--color-text-on-primary)",
			sample: "Primary hover fill with on-primary label",
		},
		{
			surface: "--tag-work",
			surfaceVar: "var(--tag-work)",
			text: "--tag-work-text",
			textVar: "var(--tag-work-text)",
			sample: "NBCUniversal · work tag",
		},
		{
			surface: "--tag-personal",
			surfaceVar: "var(--tag-personal)",
			text: "--tag-personal-text",
			textVar: "var(--tag-personal-text)",
			sample: "Sfânt Coffee · personal tag",
		},
		{
			surface: "--tag-school",
			surfaceVar: "var(--tag-school)",
			text: "--tag-school-text",
			textVar: "var(--tag-school-text)",
			sample: "Algos Visualized · school tag",
		},
		{
			surface: "--tag-other",
			surfaceVar: "var(--tag-other)",
			text: "--tag-other-text",
			textVar: "var(--tag-other-text)",
			sample: "RunChuck · other tag",
		},
	];

	const SCALE_SWATCHES = [
		{ name: "--gray-50", used: true },
		{ name: "--gray-100", used: true },
		{ name: "--gray-150", used: true },
		{ name: "--gray-300", used: true },
		{ name: "--gray-350", used: true },
		{ name: "--gray-400", used: true },
		{ name: "--gray-450", used: true },
		{ name: "--gray-500", used: true },
		{ name: "--gray-800", used: true },
		{ name: "--slate-600", used: true },
		{ name: "--slate-800", used: true },
		{ name: "--slate-900", used: true },
		{ name: "--slate-950", used: true },
		{ name: "--blue-300", used: true },
		{ name: "--blue-500", used: true },
		{ name: "--blue-600", used: true },
		{ name: "--yellow-300", used: true },
		{ name: "--mint-400", used: true },
		{ name: "--magenta-600", used: true },
	] as const;

	let sectionEl = $state<HTMLElement | null>(null);
	let ratios = $state<Record<number, { ratio: number; pass: boolean }>>({});
	let swatchValues = $state<Record<string, string>>({});

	function parseRgb(color: string): [number, number, number] | null {
		const canvas = document.createElement("canvas");
		canvas.width = 1;
		canvas.height = 1;
		const ctx = canvas.getContext("2d");
		if (!ctx) return null;
		ctx.fillStyle = color;
		ctx.fillRect(0, 0, 1, 1);
		const d = ctx.getImageData(0, 0, 1, 1).data;
		return [d[0] ?? 0, d[1] ?? 0, d[2] ?? 0];
	}

	function luminance([r, g, b]: [number, number, number]): number {
		const lin = (c: number) => {
			const s = c / 255;
			return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
		};
		return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
	}

	function contrast(
		a: [number, number, number],
		b: [number, number, number],
	): number {
		const l1 = luminance(a);
		const l2 = luminance(b);
		const lighter = Math.max(l1, l2);
		const darker = Math.min(l1, l2);
		return (lighter + 0.05) / (darker + 0.05);
	}

	function measure() {
		if (!sectionEl) return;
		const next: Record<number, { ratio: number; pass: boolean }> = {};
		const rows = sectionEl.querySelectorAll<HTMLElement>("[data-pair-index]");
		for (const row of rows) {
			const idx = Number(row.dataset.pairIndex);
			const textEl = row.querySelector<HTMLElement>("[data-sample-text]");
			if (!textEl) continue;
			const bg = parseRgb(getComputedStyle(row).backgroundColor);
			const fg = parseRgb(getComputedStyle(textEl).color);
			if (bg && fg) {
				const r = contrast(fg, bg);
				next[idx] = { ratio: r, pass: r >= 4.5 };
			}
		}
		ratios = next;

		const rootStyle = getComputedStyle(document.documentElement);
		const vals: Record<string, string> = {};
		for (const s of SCALE_SWATCHES) {
			vals[s.name] = rootStyle.getPropertyValue(s.name).trim();
		}
		swatchValues = vals;
	}

	$effect(() => {
		measure();
		const observer = new MutationObserver(() => measure());
		observer.observe(document.documentElement, {
			attributes: true,
			attributeFilter: ["data-theme"],
		});
		const mq = window.matchMedia("(prefers-color-scheme: dark)");
		mq.addEventListener("change", measure);
		return () => {
			observer.disconnect();
			mq.removeEventListener("change", measure);
		};
	});
</script>

<section class="ks-section" bind:this={sectionEl} aria-labelledby="ks-color">
	<h2 id="ks-color" class="ks-heading">1. Color, by job</h2>

	<div class="ks-list">
		{#each SURFACE_TEXT_PAIRS as pair, idx (pair.surface + pair.text)}
			{@const measured = ratios[idx]}
			<div
				class="ks-contrast-row"
				data-pair-index={idx}
				style:background={pair.surfaceVar}
			>
				<div class="ks-pair-meta" style:color={pair.textVar}>
					<span class="ks-token">{pair.text} on {pair.surface}</span>
					{#if measured}
						<span class="ks-ratio" data-pass={measured.pass}>
							{measured.ratio.toFixed(2)}:1 {measured.pass ? "AA" : "LOW"}
						</span>
					{/if}
				</div>
				<p class="ks-sample" data-sample-text style:color={pair.textVar}>
					{pair.sample}
				</p>
			</div>
		{/each}
	</div>

	<h3 class="ks-subheading">Nested surfaces &amp; borders</h3>
	<div class="ks-nest-page">
		<span class="ks-token">--color-bg-primary (page)</span>
		<div class="ks-nest-sunken">
			<span class="ks-token">--color-bg-sunken (drawer / pane)</span>
			<div class="ks-nest-secondary">
				<span class="ks-token">--color-bg-secondary (chip / fill)</span>
			</div>
		</div>
	</div>

	<h3 class="ks-subheading">Primitive scale (read from CSS)</h3>
	<div class="ks-scale-grid">
		{#each SCALE_SWATCHES as swatch (swatch.name)}
			<div class="ks-swatch">
				<div class="ks-swatch-chip" style:background={`var(${swatch.name})`}></div>
				<span class="ks-token">{swatch.name}</span>
				<span class="ks-swatch-val">{swatchValues[swatch.name] ?? ""}</span>
			</div>
		{/each}
	</div>
</section>

<style>
	.ks-section {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
		padding-block: var(--spacing-md);
		border-top: 1px solid var(--color-divider);
	}

	.ks-heading {
		font-size: var(--text-lg);
		font-weight: 600;
		margin: 0;
	}

	.ks-subheading {
		font-size: var(--text-sm);
		font-weight: 500;
		color: var(--color-text-secondary);
		margin: var(--spacing-xs) 0 0;
	}

	.ks-list {
		display: grid;
		border: 1px solid var(--color-divider);
	}

	.ks-contrast-row {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-xs);
		padding: var(--spacing-xs) var(--spacing-sm);
		border-bottom: 1px solid var(--color-divider);
	}

	.ks-contrast-row:last-child {
		border-bottom: 0;
	}

	.ks-pair-meta {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: var(--spacing-xs);
		flex-wrap: wrap;
	}

	.ks-token {
		font-family: var(--font-mono);
		font-size: var(--text-xs);
	}

	.ks-ratio {
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		font-variant-numeric: tabular-nums;
	}

	.ks-ratio[data-pass="false"] {
		text-decoration: underline;
		font-weight: 700;
	}

	.ks-sample {
		margin: 0;
		font-size: var(--text-sm);
		line-height: var(--leading-normal);
	}

	.ks-nest-page {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-xs);
		padding: var(--spacing-sm);
		background: var(--color-bg-primary);
		border: 1px solid var(--color-divider);
	}

	.ks-nest-sunken {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-xs);
		padding: var(--spacing-sm);
		background: var(--color-bg-sunken);
		border: 1px solid var(--color-divider);
	}

	.ks-nest-secondary {
		padding: var(--spacing-xs) var(--spacing-sm);
		background: var(--color-bg-secondary);
		border: 1px solid var(--color-divider);
	}

	.ks-scale-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(8rem, 1fr));
		gap: var(--spacing-xs);
	}

	.ks-swatch {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		padding: var(--spacing-xs);
		border: 1px solid var(--color-divider);
	}

	.ks-swatch-chip {
		height: 2rem;
		border: 1px solid var(--color-divider);
	}

	.ks-swatch-val {
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--color-text-secondary);
		word-break: break-all;
	}
</style>
