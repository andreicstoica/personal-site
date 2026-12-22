---
version: 1
modes: [light, dark]
primitives:
  black-rgb: "0 0 0"
  white-rgb: "255 255 255"
  gray:
    50: "#fefefe"
    100: "#f5f5f5"
    150: "oklch(0.93 0 0)"
    300: "#cccccc"
    350: "#c4c4c4"
    400: "#999999"
    450: "#6f6f6f"
    500: "#666666"
    800: "#272727"
  slate:
    600: "oklch(0.42 0.009 255)"
    800: "oklch(0.321 0.009 255)"
    900: "oklch(0.273 0.009 255)"
    950: "oklch(0.239 0.009 255)"
  blue:
    300: "oklch(0.66 0.18 272)"
    500: "#3848ff"
    600: "#2a37cc"
  yellow:
    300: "#ffe438"
  mint:
    400: "#37ff8b"
  magenta:
    600: "#e00493"
roles:
  light:
    color-bg-primary: "gray.50"
    color-bg-sunken: "gray.100"
    color-bg-secondary: "gray.350"
    color-divider: "gray.350"
    color-text-primary: "gray.800"
    color-text-secondary: "gray.500"
    color-text-muted: "gray.450"
    color-text-on-primary: "rgb(var(--white-rgb))"
    color-scrollbar-thumb: "var(--color-text-muted)"
    color-primary: "blue.500"
    color-primary-hover: "blue.600"
    color-primary-text: "var(--color-primary)"
    tag-work: "blue.500"
    tag-personal: "mint.400"
    tag-school: "yellow.300"
    tag-other: "magenta.600"
    tag-work-text: "gray.50"
    tag-personal-text: "gray.800"
    tag-school-text: "gray.800"
    tag-other-text: "gray.50"
    color-gallery-backdrop: "rgb(var(--black-rgb) / 0.8)"
    color-gallery-control-border: "rgb(var(--white-rgb) / 0.18)"
    color-gallery-control-fill: "rgb(var(--white-rgb) / 0.12)"
    color-gallery-control-fill-hover: "rgb(var(--white-rgb) / 0.24)"
    color-gallery-control-text: "rgb(var(--white-rgb) / 0.9)"
    color-gallery-count: "rgb(var(--white-rgb) / 0.75)"
    color-gallery-control-emphasis: "rgb(var(--white-rgb))"
    blend-on-color: "plus-lighter"
    blend-muted: "normal"
    elevation-button-hover: "0 4px 12px rgb(var(--black-rgb) / 0.15)"
    elevation-guide-launcher: "0 8px 24px rgb(var(--black-rgb) / 16%)"
    elevation-gallery-media: "0 0 50px rgb(var(--black-rgb) / 0.3), 0 25px 50px -12px rgb(var(--black-rgb) / 0.25), 0 20px 25px -5px rgb(var(--black-rgb) / 0.1)"
    elevation-drawer: "inset 1px 0 0 rgb(var(--black-rgb) / 0.06)"
    drawer-shade: "rgb(var(--black-rgb) / 0.1)"
    elevation-sheet: "0 -1px 3px rgb(var(--black-rgb) / 0.08), 0 -10px 28px rgb(var(--black-rgb) / 0.14)"
  dark:
    color-bg-primary: "slate.900"
    color-bg-sunken: "slate.950"
    color-bg-secondary: "slate.800"
    color-divider: "slate.600"
    color-text-primary: "gray.150"
    color-text-secondary: "gray.300"
    color-text-muted: "gray.400"
    color-scrollbar-thumb: "var(--color-text-secondary)"
    color-primary-text: "blue.300"
    blend-muted: "plus-lighter"
    elevation-button-hover: "inset 0 1px 0 rgb(var(--white-rgb) / 0.12), 0 4px 12px rgb(var(--black-rgb) / 0.4)"
    elevation-guide-launcher: "inset 0 1px 0 rgb(var(--white-rgb) / 0.14), 0 8px 24px rgb(var(--black-rgb) / 0.45)"
    elevation-drawer: "inset 1px 0 0 rgb(var(--white-rgb) / 0.1)"
    drawer-shade: "rgb(var(--black-rgb) / 0.4)"
    elevation-sheet: "inset 0 1px 0 rgb(var(--white-rgb) / 0.08), 0 -12px 36px rgb(var(--black-rgb) / 0.55)"
tokens:
  font-sans: '"Site Geist", system-ui, sans-serif'
  font-mono: '"Site Geist Mono", monospace'
  font-serif: '"Site Geist Serif", serif'
  text-xs: "0.75rem"
  text-sm: "0.875rem"
  text-base: "1rem"
  text-lg: "1.0625rem"
  text-xl: "1.25rem"
  text-2xl: "1.5rem"
  leading-tight: "1.25"
  leading-normal: "1.5"
  leading-relaxed: "1.58"
  tracking-tight: "-0.015em"
  spacing-xs: "0.5rem"
  spacing-sm: "1rem"
  spacing-md: "1.5rem"
  spacing-lg: "2rem"
  page-padding-inline: "clamp(1rem, 4vw, 2rem)"
  ease-out: "cubic-bezier(0.23, 1, 0.32, 1)"
  ease-in-out: "cubic-bezier(0.77, 0, 0.175, 1)"
  duration-ui: "180ms"
  duration-drawer: "220ms"
  duration-media: "400ms"
---

# Design System

Single source of truth for tokens. Edit this file and run `bun scripts/ds-theme.ts` to regenerate `src/styles/theme.generated.css`. Components consume CSS custom properties (`var(--...)`) only — never raw palette primitives or `dark:` overrides.

## Surfaces & borders

- **`--color-bg-primary`**: Page canvas and primary reading surface.
  - Use: `html`, modals/skip-link background, cards sitting on `--color-bg-sunken`.
- **`--color-bg-sunken`**: Recessed surface for docked panels and secondary panes.
  - Use: Guide chat drawer, recessed strips and containers.
- **`--color-bg-secondary`**: Neutral chip and pill fill.
  - Use: Experience row tags, disabled/neutral button fills, metadata chips.
  - Avoid: Borders or hairlines. In dark mode `slate.800` is 1.18:1 against `slate.900` — use `--color-divider`.
- **`--color-divider`**: Hairline rules, table borders, and input outlines.
  - Use: Section dividers, experience row rules, input and card borders.

## Text & ink

- **`--color-text-primary`**: Primary reading copy, headings, and active controls.
  - Use: Body paragraphs, titles, links, active nav items.
- **`--color-text-secondary`**: Supporting copy, captions, and inactive controls.
  - Use: Dates, captions, secondary labels, muted descriptions.
- **`--color-text-muted`**: Low-emphasis metadata, subtle icons, and hairline hover accents.
  - Use: Inactive breadcrumbs, subtle indicators, light-mode scrollbar thumb.
  - Avoid: Multi-line body text or readable descriptions. Contrast is too low for reading — use `--color-text-secondary`.
- **`--color-text-on-primary`**: Text and icons placed on `--color-primary` fills.
  - Use: Primary button labels, chat send button icon.
- **`--color-scrollbar-thumb`**: Custom horizontal gallery scrollbar thumb.
  - Use: `.scrollbar-always-visible` thumb only.

## Brand & interactive

- **`--color-primary`**: Filled interactive brand accent.
  - Use: Primary button fills, active launcher/send buttons, selection tint (`color-mix`).
  - Avoid: Text or focus rings. `blue.500` is 2.5:1 on dark surfaces — use `--color-primary-text`.
- **`--color-primary-hover`**: Hover fill for `--color-primary` controls.
  - Use: `:hover` background on primary buttons.
- **`--color-primary-text`**: Accessible brand blue for text, links, and focus outlines.
  - Use: `:focus-visible` outlines, secondary button hover border/text, active accent text.

## Category tags *(fixed across modes)*

- **`--tag-work`** / **`--tag-work-text`**, **`--tag-personal`** / **`--tag-personal-text`**, **`--tag-school`** / **`--tag-school-text`**, **`--tag-other`** / **`--tag-other-text`**: Fixed category fills and paired text colors.
  - Use: Experience table category chips, cursor trail, secondary CTA, and site chips on `/sites` (personal sites use `personal`, studios `work`, companies `school`, everything else `other`).
  - Avoid: Pairing tag backgrounds with `--color-text-primary`. Tag fills never remap in dark mode — always pair with the matching `--tag-*-text`.

## Gallery overlay *(fixed dark scrim)*

- **`--color-gallery-backdrop`**, **`--color-gallery-control-{border,fill,fill-hover,text,emphasis}`**, **`--color-gallery-count`**: Lightbox scrim and controls.
  - Use: Fullscreen image inspect lightbox only.

## Typography

- **`--font-sans`**, **`--font-mono`**, **`--font-serif`**: Subsetted site typefaces (generated by `bun run fonts`).
  - Use: `--font-sans` (weights `400/500/600/700`, italic `400`) for body/UI, `--font-mono` (`400` only) for labels/code, `--font-serif` (`400` only) for editorial chips.
  - Avoid: Bold weights (`500`–`700`) on `--font-mono` or `--font-serif`. Only weight `400` is subsetted and `font-synthesis: none` is set — use color or `--font-sans` for emphasis.
- **`--text-xs`** (`0.75rem`), **`--text-sm`** (`0.875rem`), **`--text-base`** (`1rem`), **`--text-lg`** (`1.0625rem`), **`--text-xl`** (`1.25rem`), **`--text-2xl`** (`1.5rem`): Six-step type scale.
  - Use: `--text-xs` for metadata/micro labels, `--text-sm` for controls/rows, `--text-base` for body, `--text-lg` for lead and h2, `--text-xl` for section headings, `--text-2xl` for page titles.
  - Avoid: A lone `rem` or `px` value in `font-size`. It drifts off the scale, and `ds:validate` rejects new ones, so use the nearest `--text-*` step. Responsive `clamp()` sizes are not checked.
- **`--leading-tight`** (`1.25`), **`--leading-normal`** (`1.5`), **`--leading-relaxed`** (`1.58`), **`--tracking-tight`** (`-0.015em`): Line height and display tracking.
  - Use: Tight for headings, normal for UI/body, relaxed for long-form prose.

## Spacing, shape & elevation

- **`--spacing-xs`** (`0.5rem`), **`--spacing-sm`** (`1rem`), **`--spacing-md`** (`1.5rem`), **`--spacing-lg`** (`2rem`), **`--page-padding-inline`**: Core layout spacing scale and responsive page gutter.
  - Use: Component padding, gaps, and page margins.
- **Scroll fade**: Rows dissolve under a sticky bar instead of being cut off by it.
  - Use: A `--spacing-sm` tall gradient from `--color-bg-primary` to `transparent`, just below the bar.
  - Avoid: Showing it before the bar is pinned. At rest it washes out the first row, so fade it in with `--duration-ui` once content scrolls under the bar.
- **Shape (`0` everywhere)**: Every surface, card, button, tag, input, and overlay uses sharp `0` corners.
  - Avoid: Rounded `border-radius` values on UI controls or cards. Rounded corners clash with the site's sharp editorial grid — use `border-radius: 0`.
- **`--elevation-{button-hover,guide-launcher,gallery-media,drawer,sheet}`**, **`--drawer-shade`**: Layered shadows and docked drawer depth (with lit top/edge hairlines in dark mode).
  - Use: Floating controls and pointer-following previews (`guide-launcher`), lightbox media, docked drawer, mobile sheet.

## Blending & translucency

- **`--blend-muted`** *(light: `normal`, dark: `plus-lighter`)*: Additive blending for dimmed text, icons, and rules on themed surfaces.
  - Use: Always pair fractional `opacity` (`0 < opacity < 1`) on dimmed text, icons, or hairlines with `mix-blend-mode: var(--blend-muted)` so dark mode blends additively instead of dulling to gray.
  - Avoid: Bare fractional `opacity` without `mix-blend-mode: var(--blend-muted)`, or raw `mix-blend-mode: plus-lighter` (which clips to white in light mode — use `var(--blend-muted)` on themed surfaces or `var(--blend-on-color)` on dark/saturated grounds).
- **`--blend-on-color`** *(light/dark: `plus-lighter`)*: Additive blending for translucent light text/icons over always-dark or saturated grounds.
  - Use: Lightbox controls, gallery counters, and translucent white icons over always-dark scrims.

## Motion & timing

- **`--duration-ui`** (`180ms`), **`--duration-drawer`** (`220ms`), **`--duration-media`** (`400ms`), **`--ease-out`**, **`--ease-in-out`**: Standard transition timing.
  - Use: `--duration-ui` + `--ease-out` for interactive state changes; `--duration-drawer` + `--ease-in-out` for panels; `--duration-media` for media reveals.

## Components

Reusable design-system components live in:

- `src/components/ui` — `Icon.svelte`, `Icon.astro`, `Button.astro`, `Tag.astro`, `Select.astro`, `FilterBar.astro`
- `src/components/gallery` — `MediaGallery.astro`, `ImageGallery.svelte`
- `src/components/content` — `CollectionPage.astro`, `MarkdownSections.astro`

Each component carries a sibling `*.meta.ts` file with `whenNotToUse`, `aliases`, and a canonical `example`.
