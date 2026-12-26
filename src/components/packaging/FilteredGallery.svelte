<script lang="ts">
  import {
    ANY_BAG,
    FACETS,
    facetOptions,
    matches,
    type BagFacts,
    type FacetKey,
    type Selection,
  } from "../../lib/packagingFilters";
  import type { GalleryMedia } from "../../lib/types";
  import ImageGallery from "../gallery/ImageGallery.svelte";
  import Icon from "../ui/Icon.svelte";

  interface Props {
    bags: { media: GalleryMedia; facts: BagFacts }[];
    label: string;
  }

  const { bags, label }: Props = $props();

  let selection = $state<Selection>({ ...ANY_BAG });
  const facts = $derived(bags.map((bag) => bag.facts));
  const shown = $derived(
    bags.filter((bag) => matches(bag.facts, selection)).map((bag) => bag.media),
  );
  const isFiltered = $derived(FACETS.some(({ key }) => selection[key]));

  const selects = $state<Partial<Record<FacetKey, HTMLSelectElement>>>({});

  /* The pressed button disappears, so a keyboard press hands its focus on.
     After a tap, focusing a select could open its menu on a phone. */
  function clear(next: Selection, focusKey: FacetKey, event: MouseEvent) {
    selection = next;
    if (event.detail === 0) selects[focusKey]?.focus();
  }
</script>

<div class="heading">
  <h2 class="text-xl font-medium">{label}</h2>
  <p role="status" class:sr-only={!isFiltered}>
    {shown.length} {shown.length === 1 ? "bag" : "bags"}
  </p>
  {#if isFiltered}
    <button
      type="button"
      class="clear-all"
      onclick={(event) => clear({ ...ANY_BAG }, FACETS[0].key, event)}
    >Clear</button>
  {/if}
</div>
<div class="filters" role="group" aria-label={`Filter ${label.toLowerCase()}`}>
  {#each FACETS as { key, label: facetLabel, any } (key)}
    <div class="filter">
      <select
        bind:this={selects[key]}
        bind:value={selection[key]}
        aria-label={facetLabel}
      >
        <option value="">{any}</option>
        {#each facetOptions(facts, selection, key) as { value, count } (value)}
          <option {value}>{value} ({count})</option>
        {/each}
      </select>
      {#if selection[key]}
        <button
          type="button"
          class="select-icon"
          aria-label={`Clear ${facetLabel.toLowerCase()}`}
          onclick={(event) => clear({ ...selection, [key]: "" }, key, event)}
        >
          <Icon name="close" class="size-4" />
        </button>
      {:else}
        <span class="select-icon" aria-hidden="true">
          <Icon name="chevron-down" class="size-4" />
        </span>
      {/if}
    </div>
  {/each}
</div>

<ImageGallery images={shown} experienceName={label} variant="grid" />

<style>
  .heading {
    display: flex;
    align-items: baseline;
    gap: var(--spacing-sm);
    margin-block-end: var(--spacing-sm);
    font-size: var(--text-sm);
    font-variant-numeric: tabular-nums;
    color: var(--color-text-secondary);
  }

  h2 {
    margin-inline-end: auto;
    color: var(--color-text-primary);
  }

  .clear-all {
    position: relative;
    color: var(--color-text-primary);
    text-decoration: underline dotted 1px;
    text-underline-offset: 0.3em;
    touch-action: manipulation;
  }

  /* A 44px target that does not make the heading row taller. */
  .clear-all::before {
    content: "";
    position: absolute;
    inset: -0.75rem -0.5rem;
  }

  .filters {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--spacing-xs) var(--spacing-sm);
    margin-block-end: var(--spacing-md);
  }

  .filter {
    position: relative;
  }

  .select-icon {
    position: absolute;
    inset-block: 0;
    inset-inline-end: 0;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    width: 2.75rem;
    padding-inline-end: var(--spacing-xs);
    color: var(--color-text-secondary);
  }

  span.select-icon {
    pointer-events: none;
  }

  /* The native arrow ignores padding, so .select-icon replaces it. */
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

    .select-icon {
      width: 2rem;
    }

    .select-icon:hover {
      color: var(--color-text-primary);
    }

    .clear-all:hover {
      text-decoration-style: solid;
    }
  }
</style>
