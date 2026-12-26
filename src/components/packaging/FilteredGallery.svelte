<script lang="ts">
  import {
    ANY_BAG,
    FACETS,
    facetOptions,
    matches,
    type BagFacts,
  } from "../../lib/packagingFilters";
  import type { GalleryMedia } from "../../lib/types";
  import ImageGallery from "../gallery/ImageGallery.svelte";
  import Icon from "../ui/Icon.svelte";

  interface Props {
    bags: { media: GalleryMedia; facts: BagFacts }[];
    label: string;
  }

  const { bags, label }: Props = $props();

  let selection = $state({ ...ANY_BAG });
  const facts = $derived(bags.map((bag) => bag.facts));
  const shown = $derived(
    bags.filter((bag) => matches(bag.facts, selection)).map((bag) => bag.media),
  );
  const isFiltered = $derived(FACETS.some(({ key }) => selection[key]));
</script>

<div class="filters" role="group" aria-label={`Filter ${label.toLowerCase()}`}>
  {#each FACETS as { key, label: facetLabel, any } (key)}
    <div class="filter">
      <select bind:value={selection[key]} aria-label={facetLabel}>
        <option value="">{any}</option>
        {#each facetOptions(facts, selection, key) as { value, count } (value)}
          <option {value}>{value} ({count})</option>
        {/each}
      </select>
      <span class="chevron" aria-hidden="true">
        <Icon name="chevron-down" class="size-4" />
      </span>
    </div>
  {/each}
</div>
<div class="result" class:sr-only={!isFiltered}>
  <p role="status">{shown.length} {shown.length === 1 ? "bag" : "bags"}</p>
  {#if isFiltered}
    <button type="button" onclick={() => (selection = { ...ANY_BAG })}>Clear</button>
  {/if}
</div>

<ImageGallery images={shown} experienceName={label} variant="grid" />

<style>
  .filters {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--spacing-xs) var(--spacing-sm);
    margin-block-end: var(--spacing-md);
  }

  .filter {
    position: relative;
  }

  .chevron {
    position: absolute;
    inset-block: 0;
    inset-inline-end: var(--spacing-xs);
    display: flex;
    align-items: center;
    color: var(--color-text-secondary);
    pointer-events: none;
  }

  /* The native arrow ignores padding, so the chevron above replaces it. */
  select {
    appearance: none;
    width: 100%;
    min-height: 2.75rem;
    padding-inline: var(--spacing-xs) calc(var(--spacing-xs) * 2 + 1rem);
    border: 1px solid var(--color-divider);
    border-radius: 0;
    background: var(--color-bg-primary);
    color: var(--color-text-primary);
    /* Under 16px, iOS zooms the page when a field takes focus. */
    font-size: var(--text-base);
    text-overflow: ellipsis;
    transition: border-color var(--duration-ui) var(--ease-out);
  }

  .result {
    display: flex;
    align-items: center;
    gap: var(--spacing-sm);
    margin-block: calc(var(--spacing-xs) * -1) var(--spacing-xs);
    font-size: var(--text-sm);
    font-variant-numeric: tabular-nums;
    color: var(--color-text-secondary);
  }

  .result button {
    min-height: 2.75rem;
    color: var(--color-text-primary);
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }

  @media (width >= 48rem) {
    .filters {
      grid-template-columns: repeat(4, minmax(0, 1fr));
      column-gap: var(--spacing-md);
    }
  }

  @media (hover: hover) and (pointer: fine) {
    select {
      min-height: 2rem;
      font-size: var(--text-sm);
    }

    select:hover {
      border-color: var(--color-primary-text);
    }
  }
</style>
