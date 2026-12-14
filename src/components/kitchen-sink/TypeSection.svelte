<script lang="ts">
	type TypeRow = {
		label: string;
		token: string;
		familyVar: string;
		sizeVar: string;
		leadingVar: string;
		weight: number;
		sample: string;
	};

	const TYPE_ROWS: readonly TypeRow[] = [
		{
			label: "Page title (--text-2xl)",
			token: "--text-2xl / --leading-tight",
			familyVar: "var(--font-sans)",
			sizeVar: "var(--text-2xl)",
			leadingVar: "var(--leading-tight)",
			weight: 700,
			sample:
				"Designing interfaces that stay fast, calm, and legible across modes",
		},
		{
			label: "Section heading (--text-xl)",
			token: "--text-xl / --leading-tight",
			familyVar: "var(--font-sans)",
			sizeVar: "var(--text-xl)",
			leadingVar: "var(--leading-tight)",
			weight: 500,
			sample: "Selected work and engineering notes",
		},
		{
			label: "Lead / h2 (--text-lg)",
			token: "--text-lg / --leading-relaxed",
			familyVar: "var(--font-sans)",
			sizeVar: "var(--text-lg)",
			leadingVar: "var(--leading-relaxed)",
			weight: 400,
			sample:
				"I'm Andrei, a software engineer in New York building interactive systems, hardware prototypes, and small tools for the web.",
		},
		{
			label: "Body (--text-base)",
			token: "--text-base / --leading-normal",
			familyVar: "var(--font-sans)",
			sizeVar: "var(--text-base)",
			leadingVar: "var(--leading-normal)",
			weight: 400,
			sample:
				"Every surface and text role resolves from DESIGN.md so dark mode remaps without per-component overrides.",
		},
		{
			label: "Control / table (--text-sm)",
			token: "--text-sm / --leading-normal",
			familyVar: "var(--font-sans)",
			sizeVar: "var(--text-sm)",
			leadingVar: "var(--leading-normal)",
			weight: 400,
			sample: "NBCUniversal · Software Engineer · TypeScript, Astro, Svelte",
		},
		{
			label: "Label / mono (--text-xs)",
			token: "--text-xs / --font-mono",
			familyVar: "var(--font-mono)",
			sizeVar: "var(--text-xs)",
			leadingVar: "var(--leading-normal)",
			weight: 400,
			sample: "2024-2026 · 13.4K CACHED · 44PX TARGET",
		},
		{
			label: "Editorial chip (--font-serif)",
			token: "--text-sm / --font-serif",
			familyVar: "var(--font-serif)",
			sizeVar: "var(--text-sm)",
			leadingVar: "var(--leading-normal)",
			weight: 400,
			sample: "Coffee, hardware, typography, outdoors",
		},
	];

	let sectionEl = $state<HTMLElement | null>(null);
	let metrics = $state<Record<number, string>>({});
	let loadedFonts = $state<string[]>([]);

	function measure() {
		if (!sectionEl) return;
		const next: Record<number, string> = {};
		const samples = sectionEl.querySelectorAll<HTMLElement>("[data-type-idx]");
		for (const el of samples) {
			const idx = Number(el.dataset.typeIdx);
			const cs = getComputedStyle(el);
			const family = cs.fontFamily.split(",")[0]?.trim() ?? cs.fontFamily;
			next[idx] = `${family} · ${cs.fontSize} / ${cs.lineHeight} · w${cs.fontWeight}`;
		}
		metrics = next;

		if ("fonts" in document) {
			const loaded = new Set<string>();
			for (const face of document.fonts) {
				if (face.status === "loaded") {
					loaded.add(face.family.replaceAll('"', ""));
				}
			}
			loadedFonts = [...loaded];
		}
	}

	$effect(() => {
		measure();
		if ("fonts" in document) {
			void document.fonts.ready.then(measure);
		}
	});
</script>

<section class="ks-section" bind:this={sectionEl} aria-labelledby="ks-type">
	<div class="ks-type-head">
		<h2 id="ks-type" class="ks-heading">2. Type</h2>
		<span class="ks-fonts-loaded">
			Loaded faces: {loadedFonts.length > 0 ? loadedFonts.join(", ") : "checking…"}
		</span>
	</div>

	<div class="ks-type-list">
		{#each TYPE_ROWS as row, idx (row.label)}
			<div class="ks-type-row">
				<div class="ks-type-meta">
					<span>{row.label}</span>
					<span class="ks-computed">{metrics[idx] ?? ""}</span>
				</div>
				<p
					class="ks-type-sample"
					data-type-idx={idx}
					style:font-family={row.familyVar}
					style:font-size={row.sizeVar}
					style:line-height={row.leadingVar}
					style:font-weight={row.weight}
				>
					{row.sample}
				</p>
			</div>
		{/each}
	</div>

	<div class="ks-tabular">
		<span class="ks-token">Tabular numerals (experience dates)</span>
		<div class="ks-num-col">
			<span>2024-now</span>
			<span>2023-2024</span>
			<span>2021-2023</span>
			<span>2019-2021</span>
		</div>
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

	.ks-type-head {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: var(--spacing-xs);
		flex-wrap: wrap;
	}

	.ks-heading {
		font-size: var(--text-lg);
		font-weight: 600;
		margin: 0;
	}

	.ks-fonts-loaded,
	.ks-computed,
	.ks-token {
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--color-text-secondary);
	}

	.ks-type-list {
		display: grid;
		border: 1px solid var(--color-divider);
	}

	.ks-type-row {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-xs);
		padding: var(--spacing-xs) var(--spacing-sm);
		border-bottom: 1px solid var(--color-divider);
	}

	.ks-type-row:last-child {
		border-bottom: 0;
	}

	.ks-type-meta {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: var(--spacing-xs);
		flex-wrap: wrap;
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--color-text-secondary);
	}

	.ks-type-sample {
		margin: 0;
		max-width: 46rem;
	}

	.ks-tabular {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-xs);
		padding: var(--spacing-xs) var(--spacing-sm);
		border: 1px solid var(--color-divider);
	}

	.ks-num-col {
		display: flex;
		flex-direction: column;
		font-family: var(--font-mono);
		font-size: var(--text-sm);
		font-variant-numeric: tabular-nums;
	}
</style>
