<script lang="ts">
  import { currentStep, type GuideStep } from "../../lib/guide/guideTurn";
  import Icon from "../ui/Icon.svelte";
  import GuideSteps from "./GuideSteps.svelte";

  /** How a reply was made, in one line. While the guide works, the line
   *  shows the step in progress with that step's own icon and shimmering
   *  text; the steps never unfold on their own, so
   *  nothing above the reply grows while it streams. Done, the line reads
   *  "Worked for 2.1s" and the caret opens the steps. */
  let {
    steps,
    summary,
    live = false,
  }: {
    steps: GuideStep[];
    summary: string;
    live?: boolean;
  } = $props();

  let open = $state(false);
  const id = $props.id();
  const active = $derived(live ? currentStep(steps) : undefined);
</script>

<div class="guide-trace" data-open={open}>
  <button
    type="button"
    class="guide-trace-toggle"
    aria-expanded={open}
    aria-controls="{id}-trace"
    onclick={() => (open = !open)}
  >
    {#if live}
      <span class="guide-trace-mark">
        <Icon
          name={active?.icon ?? "lightbulb"}
          class="size-3 shrink-0"
        />
      </span>
    {:else}
      <span class="guide-trace-caret">
        <Icon name="chevron-right" class="size-3 shrink-0" />
      </span>
    {/if}
    <span class="guide-trace-summary" class:guide-shimmer={live}>{summary}</span>
    {#if live && active?.tool}
      <code class="guide-trace-tool">{active.tool}</code>
    {/if}
  </button>
  <!-- inert while closed: the collapsed rows leave the tab order and the
       accessibility tree, not just the screen. -->
  <div id="{id}-trace" class="guide-trace-body" inert={!open}>
    <div class="guide-trace-clip">
      <div class="guide-trace-rows">
        <GuideSteps {steps} {live} />
      </div>
    </div>
  </div>
</div>

<style>
  .guide-trace-toggle {
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    max-width: 100%;
    font-size: 0.75rem;
    line-height: 1.125rem;
    color: var(--color-text-secondary);
    transition: color var(--duration-ui) var(--ease-out);
  }

  /* A 44px tap area on an 18px row. */
  .guide-trace-toggle::before {
    content: "";
    position: absolute;
    inset: -0.8125rem -0.25rem;
  }

  .guide-trace-mark {
    display: inline-flex;
    flex-shrink: 0;
    opacity: 0.8;
    mix-blend-mode: var(--blend-muted);
  }

  .guide-trace-summary {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .guide-trace-tool {
    flex-shrink: 0;
    font-family: var(--font-mono);
    font-size: 0.6875rem;
    opacity: 0.7;
    mix-blend-mode: var(--blend-muted);
  }

  .guide-trace-caret {
    display: inline-flex;
    flex-shrink: 0;
    transition: transform var(--duration-ui) var(--ease-out);
  }

  .guide-trace[data-open="true"] .guide-trace-caret {
    transform: rotate(90deg);
  }

  /* Height follows the rows through the 0fr → 1fr grid track, so nothing is
     measured in script. Open 200ms, close 150ms: the close answers faster. */
  .guide-trace-body {
    display: grid;
    grid-template-rows: 0fr;
    transition: grid-template-rows 150ms var(--ease-out);
  }

  .guide-trace[data-open="true"] .guide-trace-body {
    grid-template-rows: 1fr;
    transition-duration: 200ms;
  }

  .guide-trace-clip {
    min-height: 0;
    overflow: hidden;
    opacity: 0;
    transition: opacity 150ms var(--ease-out);
  }

  .guide-trace[data-open="true"] .guide-trace-clip {
    opacity: 1;
  }

  .guide-trace-rows {
    padding-block: 0.375rem 0.25rem;
  }

  @media (hover: hover) and (pointer: fine) {
    .guide-trace-toggle:hover {
      color: var(--color-text-primary);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .guide-trace-summary,
    .guide-trace-summary.guide-shimmer {
      animation: none;
    }

    .guide-trace-body,
    .guide-trace-clip,
    .guide-trace-toggle,
    .guide-trace-caret {
      transition: none;
    }
  }
</style>
