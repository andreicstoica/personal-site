<script lang="ts">
  import type { BannerTarget } from "../../lib/weather/interact";

  let {
    weather,
    time,
    connector,
    subject,
    subjectLabel,
    onAdvance,
  }: {
    weather: string;
    time: string;
    connector: string;
    subject: string;
    subjectLabel: string;
    onAdvance: (target: BannerTarget) => void;
  } = $props();
</script>

<p class="banner-caption">
  A <button
    type="button"
    class="banner-caption-word"
    aria-label="{weather}, next weather"
    onclick={() => onAdvance("sky")}>{weather}</button
  >
  <button
    type="button"
    class="banner-caption-word"
    aria-label="{time}, next time of day"
    onclick={() => onAdvance("sun")}>{time}</button
  >
  {connector} <button
    type="button"
    class="banner-caption-word"
    aria-label="{subject}, {subjectLabel}"
    onclick={() => onAdvance("land")}>{subject}</button
  >.
</p>

<style>
  /* The page background covers any sunken placeholder behind the caption slot. */
  .banner-caption {
    margin: 0;
    padding-block: 0.5rem 0.25rem;
    background: var(--color-bg-primary);
    color: var(--color-text-secondary);
    font-size: var(--text-xs);
    font-style: italic;
    line-height: 1.25rem;
    text-align: center;
    user-select: none;
  }

  .banner-caption-word {
    position: relative;
    padding: 0;
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    font-style: italic;
    text-decoration-line: underline;
    text-decoration-style: dotted;
    text-decoration-thickness: 1px;
    text-underline-offset: 0.3em;
    text-decoration-color: color-mix(in oklch, currentColor 50%, transparent);
    touch-action: manipulation;
    transition: color var(--duration-ui) var(--ease-out);
  }

  .banner-caption-word::before {
    content: "";
    position: absolute;
    inset: -0.75rem -0.125rem;
  }

  @media (hover: hover) and (pointer: fine) {
    .banner-caption-word:hover {
      color: var(--color-text-primary);
      text-decoration-style: solid;
      text-decoration-color: currentColor;
    }
  }
</style>
