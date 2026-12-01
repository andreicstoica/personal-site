<script lang="ts">
  import type { Snippet } from "svelte";
  import { CAPTION_LABELS } from "../../lib/weather/scene";

  let { part, suffix = "", children }: {
    part: keyof typeof CAPTION_LABELS;
    suffix?: string;
    children: Snippet;
  } = $props();
</script>

<span class="scene-label">
  {#each CAPTION_LABELS[part] as label}
    <span class="scene-label-measure" aria-hidden="true">{label}{suffix}</span>
  {/each}
  <span>{@render children()}</span>
</span>

<style>
  .scene-label {
    display: inline-grid;
    white-space: nowrap;
  }

  .scene-label > span {
    grid-area: 1 / 1;
  }

  /* Every label contributes to the width so its replacement keeps the same hit area. */
  .scene-label-measure {
    visibility: hidden;
  }
</style>
