<script lang="ts">
  import { tick } from "svelte";
  import {
    CLOSED_LIGHTBOX,
    IDLE_DRAG,
    currentDragX,
    endDrag,
    finishClosingLightbox,
    isDraggingX,
    isLightboxClosing,
    isLightboxFadingOut,
    lightboxIndex,
    lightboxSlideFrom,
    moveDrag,
    openLightbox,
    setClosingFade,
    startClosingLightbox,
    startDrag,
    stepLightbox,
    type DragState,
    type LightboxState,
  } from "../../lib/gallery/lightboxMachine";
  import { mediaReveal } from "../../lib/mediaReveal";
  import { modalFocus } from "../../lib/modalFocus";
  import { portal } from "../../lib/portal";
  import type { GalleryMedia, GalleryVariant } from "../../lib/types";
  import Icon from "../ui/Icon.svelte";
  import CrossStitch from "./CrossStitch.svelte";

  interface Props {
    images: GalleryMedia[];
    experienceName: string;
    variant?: GalleryVariant;
  }

  const { images, experienceName, variant = "desktop" }: Props = $props();

  const isGrid = $derived(variant === "grid");

  /* One name for the whole site: only one lightbox media morphs at a time. */
  const VT_NAME = "image-inspect-media";
  /* Keep in sync with `.modal-backdrop.closing` so unmount lands with the fade. */
  const modalCloseMs = 140;
  /* The update callback freezes rendering; never hold it long for a slow decode. */
  const mediaReadyTimeoutMs = 250;
  /* The bar needs 44px buttons plus a 12px gap beside the media, inside the dialog padding. */
  const controlsBandPx = 56;
  const stagePaddingPx = 16;
  /* Media may give up this much height to make room for the bar; beyond it the bar moves to the sides. */
  const maxShrinkRatio = 0.08;
  const swipeCommitPx = 60;
  const swipeCommitVelocity = 0.11;

  let lightbox = $state.raw<LightboxState>(CLOSED_LIGHTBOX);
  let dragState = $state.raw<DragState>(IDLE_DRAG);
  const index = $derived(lightboxIndex(lightbox));
  const fadingOut = $derived(isLightboxFadingOut(lightbox));
  const slideFrom = $derived(lightboxSlideFrom(lightbox));
  const dragX = $derived(currentDragX(dragState));
  const dragging = $derived(isDraggingX(dragState));
  let viewportW = $state(0);
  let viewportH = $state(0);
  let dialogRef = $state<HTMLDivElement | null>(null);
  let mediaRef = $state<HTMLElement | null>(null);
  let thumbRefs = $state<HTMLButtonElement[]>([]);
  let reducedMotion = $state(false);

  let pending: Promise<void> | null = null;
  let activeTransition: ViewTransition | null = null;
  let pausedThumb: HTMLVideoElement | null = null;
  let videoStartAt = 0;
  let suppressClick = false;
  let suppressClickTimer: ReturnType<typeof setTimeout> | null = null;

  function clearSuppressClick() {
    if (suppressClickTimer) {
      clearTimeout(suppressClickTimer);
      suppressClickTimer = null;
    }
    suppressClick = false;
  }
  let stripTouch: { id: number; x: number; y: number; scrollLeft: number; moved: boolean } | null =
    null;
  let suppressThumbClick = false;
  let suppressTimer: ReturnType<typeof setTimeout> | null = null;
  const prefetched = new Map<string, HTMLImageElement>();

  const current = $derived(index === null ? null : (images[index] ?? null));
  const currentCaption = $derived(current?.kind === "image" ? current.caption : undefined);
  const hasCarousel = $derived(images.length > 1);

  function ratioAt(i: number): number {
    const media = images[i];
    if (!media) return 16 / 9;
    return media.width && media.height ? media.width / media.height : 16 / 9;
  }

  /* One placement per gallery, from its tallest media. The bar is pinned to the
     bottom edge so it never moves between slides; without room for it there,
     the buttons sit at the sides. */
  const controlsPlacement = $derived.by((): "bottom" | "sides" => {
    if (!viewportW || !viewportH) return "sides";
    const tallest = Math.min(...images.map((_, i) => ratioAt(i)));
    const mediaHeight = Math.min(viewportH * 0.9, (viewportW * 0.95) / tallest);
    const room = viewportH - 2 * stagePaddingPx - controlsBandPx;
    return mediaHeight - room > mediaHeight * maxShrinkRatio ? "sides" : "bottom";
  });

  function prefersReducedMotion(): boolean {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  /* Astro's ClientRouter owns document.startViewTransition during navigation. */
  function canMorph(): boolean {
    return (
      typeof document.startViewTransition === "function" &&
      !prefersReducedMotion() &&
      !document.documentElement.hasAttribute("data-astro-transition")
    );
  }

  function thumbMediaAt(i: number): HTMLImageElement | HTMLVideoElement | null {
    return thumbRefs[i]?.querySelector<HTMLImageElement | HTMLVideoElement>("img, video") ?? null;
  }

  /* Warm the full-size image as soon as a pointer or keyboard focus shows
     intent, so the lightbox does not wait on the network or decode after a
     click. */
  function prefetchImage(media: GalleryMedia | undefined) {
    if (media?.kind !== "image" || prefetched.has(media.src)) return;
    const image = new Image();
    image.decoding = "async";
    image.src = media.src;
    prefetched.set(media.src, image);
    void image.decode().catch(() => {});
  }

  function isOnScreen(el: Element): boolean {
    const rect = el.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return false;
    const strip = el.closest(".gallery-strip")?.getBoundingClientRect();
    const left = Math.max(rect.left, strip?.left ?? 0, 0);
    const right = Math.min(rect.right, strip?.right ?? window.innerWidth, window.innerWidth);
    const top = Math.max(rect.top, 0);
    const bottom = Math.min(rect.bottom, window.innerHeight);
    return right - left >= rect.width / 2 && bottom - top >= rect.height / 2;
  }

  /* Horizontal only: the page is scroll-locked, and scrollIntoView would still move it. */
  function revealInStrip(button: HTMLButtonElement) {
    const item = button.parentElement;
    const strip = button.closest<HTMLElement>(".gallery-strip");
    if (!item || !strip) return;
    const itemRect = item.getBoundingClientRect();
    const stripRect = strip.getBoundingClientRect();
    if (itemRect.left >= stripRect.left && itemRect.right <= stripRect.right) return;
    strip.scrollTo({
      left: strip.scrollLeft + itemRect.left - stripRect.left,
      behavior: "instant",
    });
  }

  function mediaReady(el: HTMLElement): Promise<void> {
    let ready: Promise<unknown>;
    if (el instanceof HTMLImageElement) {
      ready = el.decode().catch(() => {});
    } else if (el instanceof HTMLVideoElement && el.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
      // A seek drops readyState without firing loadeddata again.
      ready = new Promise((resolve) => {
        el.addEventListener("loadeddata", resolve, { once: true });
        el.addEventListener("seeked", resolve, { once: true });
      });
    } else {
      return Promise.resolve();
    }
    return Promise.race([
      ready.then(() => {}),
      new Promise<void>((resolve) => setTimeout(resolve, mediaReadyTimeoutMs)),
    ]);
  }

  /**
   * Same-document view transition between one thumbnail and the lightbox media.
   * `<html>` is renamed to `root` for the duration because Astro names it with
   * animations off, which would make the scrim pop instead of fading.
   */
  async function morph(
    kind: "open" | "close",
    from: HTMLElement,
    update: () => Promise<HTMLElement | null>,
  ): Promise<void> {
    const root = document.documentElement;
    const named: HTMLElement[] = [from];
    try {
      root.dataset.imageInspectVt = kind;
      root.style.viewTransitionName = "root";
      from.style.viewTransitionName = VT_NAME;
      const transition = document.startViewTransition(async () => {
        from.style.viewTransitionName = "";
        const to = await update();
        if (!to) return;
        await mediaReady(to);
        if (to.getBoundingClientRect().width < 1) return;
        named.push(to);
        to.style.viewTransitionName = VT_NAME;
      });
      activeTransition = transition;
      await transition.finished;
    } catch {
      // A rejected or thrown transition still has to clear the names below.
    } finally {
      for (const el of named) el.style.viewTransitionName = "";
      delete root.dataset.imageInspectVt;
      root.style.viewTransitionName = "";
      activeTransition = null;
    }
  }

  function track(work: Promise<void>): Promise<void> {
    const run = work.finally(() => {
      if (pending === run) pending = null;
    });
    pending = run;
    return run;
  }

  function openImage(i: number, instant = false) {
    if (lightbox.kind !== "closed" || pending) return;
    const thumb = thumbMediaAt(i);
    videoStartAt = 0;
    pausedThumb = null;
    if (thumb instanceof HTMLVideoElement) {
      videoStartAt = thumb.currentTime;
      thumb.pause();
      pausedThumb = thumb;
    }
    if (instant || !canMorph() || !thumb) {
      lightbox = openLightbox(lightbox, i, images.length);
      return;
    }
    void track(
      morph("open", thumb, async () => {
        lightbox = openLightbox(lightbox, i, images.length);
        await tick();
        return mediaRef;
      }),
    );
  }

  async function closeModal(instant = false) {
    if (lightbox.kind !== "open") return;
    lightbox = startClosingLightbox(lightbox);
    if (pending) {
      activeTransition?.skipTransition();
      await pending;
    }
    if (lightbox.kind !== "closing") return;
    const i = lightbox.index;
    const trigger = thumbRefs[i] ?? null;
    const thumb = thumbMediaAt(i);
    if (trigger) revealInStrip(trigger);
    if (thumb instanceof HTMLVideoElement && mediaRef instanceof HTMLVideoElement) {
      thumb.currentTime = mediaRef.currentTime;
    }

    const unmount = async () => {
      lightbox = finishClosingLightbox();
      dragState = IDLE_DRAG;
      clearSuppressClick();
      await tick();
      return thumb;
    };

    const from = mediaRef;
    if (!instant && canMorph() && thumb && from && isOnScreen(thumb)) {
      await track(morph("close", from, unmount));
    } else {
      lightbox = setClosingFade(lightbox, !instant);
      const delay = instant || prefersReducedMotion() ? 0 : modalCloseMs;
      await track(new Promise<void>((resolve) => setTimeout(resolve, delay)).then(async () => {
        await unmount();
      }));
    }

    if (pausedThumb && !prefersReducedMotion() && !document.hidden && isOnScreen(pausedThumb)) pausedThumb.play().catch(() => {});
    pausedThumb = null;
    trigger?.focus({ preventScroll: true });
    lightbox = finishClosingLightbox();
  }

  function go(delta: 1 | -1, instant = false) {
    if (pending) return;
    const next = stepLightbox(lightbox, delta, images.length, instant);
    if (next === lightbox) return;
    videoStartAt = 0;
    lightbox = next;
  }

  function onStripPointerDown(event: PointerEvent) {
    suppressThumbClick = false;
    if (suppressTimer) {
      clearTimeout(suppressTimer);
      suppressTimer = null;
    }
    if (event.pointerType === "mouse" || !event.isPrimary) return;
    const strip = event.currentTarget as HTMLElement;
    stripTouch = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      scrollLeft: strip.scrollLeft,
      moved: false,
    };
  }

  function onStripPointerMove(event: PointerEvent) {
    if (!stripTouch || event.pointerId !== stripTouch.id) return;
    const strip = event.currentTarget as HTMLElement;
    if (
      Math.abs(event.clientX - stripTouch.x) > 8 ||
      Math.abs(event.clientY - stripTouch.y) > 8 ||
      Math.abs(strip.scrollLeft - stripTouch.scrollLeft) > 4
    ) {
      stripTouch.moved = true;
    }
  }

  function onStripPointerEnd(event: PointerEvent) {
    if (!stripTouch || event.pointerId !== stripTouch.id) return;
    if (stripTouch.moved) {
      suppressThumbClick = true;
      suppressTimer = setTimeout(() => {
        suppressThumbClick = false;
        suppressTimer = null;
      }, 400);
    }
    stripTouch = null;
  }

  function onStripScroll() {
    if (stripTouch) stripTouch.moved = true;
  }

  function onThumbClick(i: number, event: MouseEvent) {
    if (event.detail !== 0 && suppressThumbClick) {
      suppressThumbClick = false;
      if (suppressTimer) {
        clearTimeout(suppressTimer);
        suppressTimer = null;
      }
      event.preventDefault();
      return;
    }
    openImage(i, event.detail === 0);
  }

  function onStageClick(event: MouseEvent) {
    const target = event.target;
    if (
      target === event.currentTarget ||
      (target instanceof Element &&
        (target.classList.contains("image-inspect-stage") ||
          target.classList.contains("image-inspect-slide")))
    ) {
      void closeModal();
    }
  }

  function onClickCapture(event: MouseEvent) {
    if (!suppressClick) return;
    clearSuppressClick();
    event.stopPropagation();
    event.preventDefault();
  }

  function onPointerDown(event: PointerEvent) {
    clearSuppressClick();
    if (!hasCarousel || event.pointerType === "mouse" || !event.isPrimary) return;
    if (isLightboxClosing(lightbox) || pending) return;
    dragState = startDrag(event.pointerId, event.clientX, event.clientY, performance.now());
  }

  function atEdge(dx: number): boolean {
    if (index === null) return true;
    return (dx > 0 && index === 0) || (dx < 0 && index === images.length - 1);
  }

  function onPointerMove(event: PointerEvent) {
    const result = moveDrag(
      dragState,
      event.pointerId,
      event.clientX,
      event.clientY,
      // Past either end the slide resists instead of hitting a wall.
      (dx) => (atEdge(dx) ? dx / 4 : dx),
    );
    dragState = result.state;
    if (result.lockedXNow) {
      try {
        (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
      } catch {
        // The pointer already ended; the drag still resolves on pointerup.
      }
    }
  }

  function onPointerEnd(event: PointerEvent) {
    const committed = event.type === "pointerup";
    const result = endDrag(
      dragState,
      event.pointerId,
      event.clientX,
      performance.now(),
      committed,
      atEdge,
      swipeCommitPx,
      swipeCommitVelocity,
    );
    dragState = result.state;
    if (!result.wasHorizontal) return;
    if (committed) {
      suppressClick = true;
      suppressClickTimer = setTimeout(() => {
        suppressClick = false;
        suppressClickTimer = null;
      }, 0);
    } else {
      clearSuppressClick();
    }
    if (result.delta !== 0) go(result.delta);
  }

  function onVideoMetadata(event: Event) {
    const video = event.currentTarget;
    if (!(video instanceof HTMLVideoElement)) return;
    if (videoStartAt > 0 && Number.isFinite(video.duration)) {
      video.currentTime = Math.min(videoStartAt, Math.max(0, video.duration - 0.1));
    }
  }

  /** Strip previews only move while visible; hidden duplicates stay parked. */
  function viewportPlay(node: HTMLVideoElement) {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false;
    const play = () => {
      if (!visible || motion.matches || document.hidden || index !== null) {
        node.pause();
        return;
      }
      if (!node.hasAttribute("src") && node.dataset.src) node.src = node.dataset.src;
      node.play().catch(() => {});
    };
    if (typeof IntersectionObserver === `undefined`) {
      visible = true;
      play();
      return {};
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry?.isIntersecting ?? false;
        play();
      },
      { threshold: 0.1 },
    );
    observer.observe(node);
    motion.addEventListener("change", play);
    document.addEventListener("visibilitychange", play);
    return {
      destroy() {
        observer.disconnect();
        motion.removeEventListener("change", play);
        document.removeEventListener("visibilitychange", play);
        node.pause();
      },
    };
  }

  $effect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => { reducedMotion = motion.matches; };
    update();
    motion.addEventListener("change", update);
    return () => motion.removeEventListener("change", update);
  });

  $effect(() => {
    if (index === null) return;
    const onKeydown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        void closeModal(true);
      } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        // Focused video controls use the arrows to seek.
        if (e.target instanceof HTMLVideoElement) return;
        e.preventDefault();
        go(e.key === "ArrowRight" ? 1 : -1, true);
      }
    };
    document.addEventListener("keydown", onKeydown);
    return () => document.removeEventListener("keydown", onKeydown);
  });

  $effect(() => {
    if (index === null) return;
    document.documentElement.classList.add("image-inspect-open");
    return () => {
      document.documentElement.classList.remove("image-inspect-open");
    };
  });

  $effect(() => {
    dialogRef?.focus({ preventScroll: true });
  });

  /* Neighbors load ahead, and their thumbs load too so a close can land on them. */
  $effect(() => {
    if (index === null) return;
    for (const n of [index - 1, index, index + 1]) {
      const media = images[n];
      if (media?.kind !== "image") continue;
      const thumb = thumbMediaAt(n);
      if (thumb instanceof HTMLImageElement) thumb.loading = "eager";
      if (n !== index) new Image().src = media.src;
    }
  });
</script>

<svelte:window bind:innerWidth={viewportW} bind:innerHeight={viewportH} />

<div class="gallery-wrapper col-span-4" class:experience-gallery={variant === "experience"}>
  <div
    role="group"
    aria-label={`${experienceName} media gallery`}
    class={isGrid
      ? "gallery-grid"
      : "flex gap-2 flex-nowrap overflow-x-auto scrollbar-always-visible gallery-strip"}
    class:full-bleed-narrow={variant === "desktop"}
    onpointerdown={onStripPointerDown}
    onpointermove={onStripPointerMove}
    onpointerup={onStripPointerEnd}
    onpointercancel={onStripPointerEnd}
    onscroll={onStripScroll}
  >
    {#each images as image, i (image.src)}
      {@const caption = image.kind === "image" ? image.caption : undefined}
      <div class={isGrid ? "gallery-grid-item" : "shrink-0 min-w-fit"}>
        <button
          bind:this={thumbRefs[i]}
          type="button"
          class={[
            "relative cursor-zoom-in bg-transparent border-0 p-0",
            isGrid ? "block w-full" : "shrink-0 min-w-fit",
          ]}
          aria-label={`Open ${caption ? image.alt : experienceName} image`}
          onpointerenter={(event) => {
            if (event.pointerType !== "touch") prefetchImage(images[i]);
          }}
          onpointerdown={() => prefetchImage(images[i])}
          onfocus={() => prefetchImage(images[i])}
          onclick={(event) => onThumbClick(i, event)}
        >
          {#if image.kind === "video"}
            <video
              data-src={image.src}
              data-poster={image.thumbnailPoster ?? image.poster}
              class="h-50 w-auto object-contain media-reveal"
              use:mediaReveal
              use:viewportPlay
              width={image.width}
              height={image.height}
              loop
              muted
              playsinline
              preload="none"
            ></video>
          {:else}
            <img
              srcset={image.thumbnailSrcset}
              sizes={isGrid ? "(min-width: 48rem) 180px, 50vw" : undefined}
              src={image.thumbnailSrc ?? image.src}
              alt={image.alt}
              class={[
                "media-reveal",
                isGrid ? "w-full h-auto" : "h-50 w-auto object-contain",
              ]}
              use:mediaReveal
              loading="lazy"
              width={image.width}
              height={image.height}
              decoding="async"
            />
            {#if image.stitch}
              <CrossStitch corner={image.stitch} />
            {/if}
          {/if}
        </button>
        {#if caption}
          <p class="gallery-caption">
            <span class="gallery-caption-maker">{caption.maker}</span>
            <span class="gallery-caption-name">{caption.name}</span>
            {#if caption.note}
              <span class="gallery-caption-note">{caption.note}</span>
            {/if}
            {#if caption.added}
              <time class="gallery-caption-note" datetime={caption.added.iso}>
                {caption.added.label}
              </time>
            {/if}
          </p>
        {/if}
      </div>
    {/each}
  </div>
</div>

{#if current && index !== null}
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <div
    bind:this={dialogRef}
    use:portal
    use:modalFocus
    class="image-inspect modal-backdrop {fadingOut ? 'closing' : ''}"
    data-controls={hasCarousel ? controlsPlacement : "none"}
    data-captioned={currentCaption ? "" : undefined}
    role="dialog"
    aria-modal="true"
    aria-label={`${experienceName} image`}
    tabindex="-1"
    onclick={onStageClick}
    onclickcapture={onClickCapture}
  >
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div
      class="image-inspect-stage"
      class:is-swipeable={hasCarousel}
      onpointerdown={onPointerDown}
      onpointermove={onPointerMove}
      onpointerup={onPointerEnd}
      onpointercancel={onPointerEnd}
    >
      {#key index}
        <div
          class="image-inspect-slide"
          class:is-dragging={dragging}
          data-from={slideFrom}
          style:--inspect-ratio={ratioAt(index)}
          style:--inspect-natural-width={current.kind === "image" && current.width
            ? `${current.width}px`
            : undefined}
          style:transform={dragX ? `translateX(${dragX}px)` : undefined}
        >
          {#if current.kind === "video"}
            <video
              bind:this={mediaRef}
              src={current.src}
              poster={current.poster}
              class="image-inspect-media"
              autoplay={!reducedMotion}
              loop
              muted
              playsinline
              controls
              preload="auto"
              draggable={false}
              onloadedmetadata={onVideoMetadata}
              style="box-shadow: var(--elevation-gallery-media);"
            ></video>
          {:else}
            <button
              type="button"
              class="image-inspect-trigger"
              onclick={(event) => void closeModal(event.detail === 0)}
            >
              <img
                bind:this={mediaRef}
                src={current.src}
                alt={current.alt}
                class="image-inspect-media"
                width={current.width}
                height={current.height}
                decoding="async"
                fetchpriority="high"
                draggable={false}
                style="box-shadow: var(--elevation-gallery-media);"
              />
            </button>
          {/if}
          {#if currentCaption}
            <div class="image-inspect-details">
              <div class="image-inspect-heading">
                <p>{currentCaption.maker}</p>
                <p class="image-inspect-name">{currentCaption.name}</p>
                {#if currentCaption.note}
                  <p class="image-inspect-note">{currentCaption.note}</p>
                {/if}
              </div>
              {#if currentCaption.details?.length}
                <dl>
                  {#each currentCaption.details as { label, value } (label)}
                    <div>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  {/each}
                </dl>
              {/if}
            </div>
          {/if}
        </div>
      {/key}
    </div>

    {#if hasCarousel}
      <div class="image-inspect-bar">
        <button
          type="button"
          class="image-inspect-nav"
          data-dir="prev"
          aria-label="Previous image"
          aria-disabled={index === 0}
          onclick={(event) => go(-1, event.detail === 0)}
        >
          <Icon name="chevron-down" class="size-5 rotate-90" />
        </button>
        <p class="image-inspect-count" aria-live="polite" aria-atomic="true">
          <span aria-hidden="true">{index + 1} / {images.length}</span>
          <span class="sr-only">Image {index + 1} of {images.length}</span>
        </p>
        <button
          type="button"
          class="image-inspect-nav"
          data-dir="next"
          aria-label="Next image"
          aria-disabled={index === images.length - 1}
          onclick={(event) => go(1, event.detail === 0)}
        >
          <Icon name="chevron-down" class="size-5 -rotate-90" />
        </button>
      </div>
    {/if}
  </div>
{/if}
