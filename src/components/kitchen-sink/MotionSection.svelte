<script lang="ts">
	const TILES = [
		{
			id: "ui",
			label: "Interactive controls",
			tokens: "--duration-ui + --ease-out",
			duration: "var(--duration-ui)",
			easing: "var(--ease-out)",
		},
		{
			id: "drawer",
			label: "Guide drawer & panels",
			tokens: "--duration-drawer + --ease-in-out",
			duration: "var(--duration-drawer)",
			easing: "var(--ease-in-out)",
		},
		{
			id: "media",
			label: "Media reveal",
			tokens: "--duration-media + --ease-out",
			duration: "var(--duration-media)",
			easing: "var(--ease-out)",
		},
	] as const;

	let toggled = $state<Record<string, boolean>>({});

	function play(id: string) {
		toggled[id] = !toggled[id];
	}
</script>

<section class="ks-section" aria-labelledby="ks-motion">
	<h2 id="ks-motion" class="ks-heading">4. Motion (click to play)</h2>

	<div class="ks-motion-grid">
		{#each TILES as tile (tile.id)}
			{@const active = Boolean(toggled[tile.id])}
			<button
				type="button"
				class="ks-motion-tile"
				aria-pressed={active}
				onclick={() => play(tile.id)}
			>
				<span class="ks-motion-label">{tile.label}</span>
				<span class="ks-token">{tile.tokens}</span>
				<span class="ks-track" aria-hidden="true">
					<span
						class="ks-dot"
						data-active={active}
						style:transition-duration={tile.duration}
						style:transition-timing-function={tile.easing}
					></span>
				</span>
			</button>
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

	.ks-motion-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr));
		gap: var(--spacing-sm);
	}

	.ks-motion-tile {
		display: flex;
		flex-direction: column;
		align-items: stretch;
		gap: var(--spacing-xs);
		padding: var(--spacing-sm);
		text-align: start;
		background: var(--color-bg-primary);
		border: 1px solid var(--color-divider);
		color: var(--color-text-primary);
	}

	.ks-motion-label {
		font-size: var(--text-sm);
		font-weight: 500;
	}

	.ks-token {
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--color-text-secondary);
	}

	.ks-track {
		position: relative;
		height: 1.5rem;
		background: var(--color-bg-sunken);
		border: 1px solid var(--color-divider);
	}

	.ks-dot {
		position: absolute;
		top: 0.25rem;
		left: 0.25rem;
		width: 0.875rem;
		height: 0.875rem;
		background: var(--color-primary);
		transition-property: transform;
		transform: translateX(0);
	}

	.ks-dot[data-active="true"] {
		transform: translateX(6rem);
	}
</style>
