<script lang="ts">
  import { untrack } from "svelte";
  import { BANNER_WIDTH } from "../../lib/weather/buffer";
  import { playClick } from "../../lib/weather/clickSound";
  import type { BannerTarget } from "../../lib/weather/interact";
  import type { ColorMode } from "../../lib/weather/scene";
  import {
    advanceTrailhead,
    DEFAULT_TRAILHEAD_PARTS,
    renderTrailhead,
    TRAILHEAD_HEIGHT,
    type TrailheadParts,
    type TrailheadScene,
    trailheadHitTarget,
    trailheadSummary,
  } from "../../lib/weather/trailhead404";
  import SceneCaption from "./SceneCaption.svelte";

  let colorMode = $state<ColorMode>("light");
  let parts = $state<TrailheadParts>(DEFAULT_TRAILHEAD_PARTS);
  let canvasEl = $state<HTMLCanvasElement | null>(null);
  let slotEl = $state<HTMLDivElement | null>(null);

  const activeScene = $derived<TrailheadScene>({
    ...parts,
    colorMode,
  });
  const summary = $derived(trailheadSummary(activeScene));

  $effect(() => {
    const colorQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      colorMode = colorQuery.matches ? "dark" : "light";
    };
    apply();
    colorQuery.addEventListener("change", apply);
    return () => {
      colorQuery.removeEventListener("change", apply);
    };
  });

  $effect(() => {
    const canvas = canvasEl;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;

    const imageData = ctx.createImageData(BANNER_WIDTH, TRAILHEAD_HEIGHT);
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let rafId = 0;
    let elapsed = 0;
    let previous = 0;
    let visible = true;
    let paintedScene: TrailheadScene | null = null;
    let lastMotionFrame = -1;

    const paint = (current: TrailheadScene): boolean => {
      const still = motionQuery.matches;
      const motionFrame = still ? 0 : Math.floor(elapsed * 24);
      if (paintedScene !== current || lastMotionFrame !== motionFrame) {
        renderTrailhead(current, motionFrame / 24, imageData.data);
        ctx.putImageData(imageData, 0, 0);
        paintedScene = current;
        lastMotionFrame = motionFrame;
      }
      return still;
    };

    const draw = (now: number) => {
      if (document.hidden || !visible) {
        previous = 0;
        return;
      }
      if (previous) elapsed += (now - previous) / 1000;
      previous = now;
      if (paint(untrack(() => activeScene))) return;
      rafId = requestAnimationFrame(draw);
    };

    const resume = () => {
      cancelAnimationFrame(rafId);
      previous = 0;
      if (document.hidden || !visible) return;
      if (!paint(untrack(() => activeScene))) {
        rafId = requestAnimationFrame(draw);
      }
    };

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? false;
      resume();
    });
    observer.observe(canvas.parentElement ?? canvas);
    motionQuery.addEventListener("change", resume);
    document.addEventListener("visibilitychange", resume);

    // Repaint immediately when scene or theme changes, including under reduced motion.
    const stopSceneWatch = $effect.root(() => {
      $effect(() => {
        const current = activeScene;
        if (visible && !document.hidden) {
          paint(current);
        }
      });
    });

    paint(untrack(() => activeScene));
    if (!motionQuery.matches && !document.hidden) {
      rafId = requestAnimationFrame(draw);
    }

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
      motionQuery.removeEventListener("change", resume);
      document.removeEventListener("visibilitychange", resume);
      stopSceneWatch();
    };
  });

  function advance(target: BannerTarget): void {
    parts = advanceTrailhead(untrack(() => parts), target);
    playClick(target);
  }

  $effect(() => {
    const slot = slotEl;
    if (!slot) return;
    const onClick = (event: MouseEvent) => {
      const rect = slot.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) return;
      const cssPerPixel = rect.width / BANNER_WIDTH;
      const target = trailheadHitTarget(
        untrack(() => activeScene),
        ((event.clientX - rect.left) / rect.width) * BANNER_WIDTH,
        ((event.clientY - rect.top) / rect.height) * TRAILHEAD_HEIGHT,
        Math.max(10, 22 / cssPerPixel),
      );
      advance(target);
    };
    slot.addEventListener("click", onClick);
    return () => slot.removeEventListener("click", onClick);
  });
</script>

<figure class="trailhead">
  <div
    bind:this={slotEl}
    class="trailhead-slot"
    role="img"
    aria-label={summary.label}
  >
    <canvas
      bind:this={canvasEl}
      class="trailhead-canvas"
      width={BANNER_WIDTH}
      height={TRAILHEAD_HEIGHT}
      aria-hidden="true"
    ></canvas>
  </div>
  <figcaption>
    <SceneCaption
      weather={summary.weather}
      time={summary.time}
      connector="somewhere off the trail, with"
      subject={summary.visitor}
      subjectLabel="switch visitor"
      onAdvance={advance}
    />
  </figcaption>
</figure>

<style>
  .trailhead {
    margin: 0;
    width: 100%;
  }

  .trailhead-slot {
    width: 100%;
    aspect-ratio: 160 / 64;
    background: var(--color-bg-sunken);
    touch-action: manipulation;
    -webkit-tap-highlight-color: transparent;
    user-select: none;
    cursor: pointer;
  }

  .trailhead-canvas {
    display: block;
    width: 100%;
    height: 100%;
    aspect-ratio: 160 / 64;
    image-rendering: pixelated;
    image-rendering: crisp-edges;
    outline: 1px solid color-mix(in oklch, var(--color-text-primary) 10%, transparent);
    outline-offset: -1px;
  }
</style>
