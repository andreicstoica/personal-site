<script lang="ts">
	type Mode = "system" | "light" | "dark";
	let mode = $state<Mode>("system");
	let switchEl = $state<HTMLElement | null>(null);

	function setMode(next: Mode) {
		mode = next;
		const target =
			switchEl?.closest<HTMLElement>(".ks-shell") ?? document.documentElement;
		if (next === "system") {
			delete target.dataset.theme;
		} else {
			target.dataset.theme = next;
		}
	}
</script>

<div class="ks-theme-switch" bind:this={switchEl} role="group" aria-label="Color mode">
	{#each (["system", "light", "dark"] as const) as option (option)}
		<button
			type="button"
			class="ks-mode-btn"
			aria-pressed={mode === option}
			onclick={() => setMode(option)}
		>
			{option}
		</button>
	{/each}
</div>

<style>
	.ks-theme-switch {
		display: inline-grid;
		grid-template-columns: repeat(3, auto);
		border: 1px solid var(--color-divider);
		background: var(--color-bg-sunken);
		flex-shrink: 0;
	}

	.ks-mode-btn {
		min-height: 2rem;
		padding-inline: var(--spacing-xs);
		background: transparent;
		color: var(--color-text-secondary);
		border: 0;
		border-right: 1px solid var(--color-divider);
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		text-transform: uppercase;
		transition:
			background-color var(--duration-ui) var(--ease-out),
			color var(--duration-ui) var(--ease-out);
	}

	.ks-mode-btn:last-child {
		border-right: 0;
	}

	.ks-mode-btn[aria-pressed="true"] {
		background: var(--color-bg-primary);
		color: var(--color-text-primary);
	}

	@media (pointer: coarse) {
		.ks-mode-btn {
			min-height: 2.75rem;
		}
	}
</style>
