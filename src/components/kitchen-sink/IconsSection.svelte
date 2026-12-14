<script lang="ts">
	import {
		type PixelarticonName,
		pixelarticons,
	} from "../../icons/pixelarticons";
	import Icon from "../ui/Icon.svelte";

	const names = Object.keys(pixelarticons) as PixelarticonName[];
</script>

<section class="ks-section" aria-labelledby="ks-icons">
	<h2 id="ks-icons" class="ks-heading">5. Icons ({names.length} pixelarticons)</h2>

	<div class="ks-icon-grid">
		{#each names as name (name)}
			<div class="ks-icon-cell">
				<Icon {name} class="size-4 shrink-0" />
				<span class="ks-icon-name">{name}</span>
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

	.ks-icon-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(7.5rem, 1fr));
		border-top: 1px solid var(--color-divider);
		border-left: 1px solid var(--color-divider);
	}

	.ks-icon-cell {
		display: flex;
		align-items: center;
		gap: var(--spacing-xs);
		padding: var(--spacing-xs);
		border-right: 1px solid var(--color-divider);
		border-bottom: 1px solid var(--color-divider);
		min-width: 0;
	}

	.ks-icon-name {
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--color-text-secondary);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
