# Repository Guidelines

## Project Structure & Module Organization

- `src/pages`: thin route entrypoints. Collection routes compose `CollectionPage`; others wrap `SiteLayout` and a page component.
- Layout layers: `RootLayout` (document + `ClientRouter` + idle cursor island) → `SiteLayout` (weather banner, static nav, page scroll region with footer, guide island) → `ContentDocument` (markdown page chrome).
- `src/components`: Astro owns static composition; Svelte islands own client state (`WeatherBanner`, `CursorTrail`, `ImageGallery`, `FloatingChat`). Hydrate with `client:load` / `client:idle` / `client:visible` only where interaction needs JS; `WeatherBanner` is `client:only`, sits in a static `.banner-frame` that starts collapsed and slides open once, pushing the page down, after the first frame and the weather lookup settle (1.2 s cap; a cached reading opens at once). `SiteLayout` owns the open attribute and the slide; later `ClientRouter` pages open without replaying it. A centered italic caption under the banner names the scene ("A rainy night at Smith Rock, OR."); its words cycle weather, time, and place, the same as clicks on the sky, sun, and land, and are the keyboard path to them. `SiteLayout` measures `[data-banner-body]`, the canvas slot plus that caption, to open the frame. The weather lab is dev-only and toggles from the chat launcher's context menu. Its WebGL terrain layers use a shared 30-second sine oscillation (back ±0.75, middle ±1.5, front ±3 logical pixels; Mount Hood at 35% so its orchard gust leads) in a wider clamped atlas with no wrapping, pause off-screen or in hidden tabs, and hold centered time zero for reduced motion. Place-specific material motion updates bounded atlas regions at 24 samples per elapsed second and shares the same pause, seek, and time-zero rules. Moving patches repaint their underlying material, and visible loop resets use smooth fades or off-screen reversals. Smith Rock is traced from a photo of the massif seen from Misery Ridge: a low jagged buttress on the left, two narrow spires of equal height with a wide recessed cleft under a flat notch between them, a stepped descent to a talus slope, and a separate knobby pillar to its right, with low shrubs beside a riverbank trail. Haystack Rock is traced from a silhouette photo: a near-vertical left face that meets the summit ridge at a jutting corner about 12% across and 82% up, a narrow summit about a third across, and one straight right slope down to a steep foot with a detached spike; the two-peaked Needles touch its left foot, with a separate stack farther left. The dense Mount Hood orchard is centered on its lanes, with 14, 10, and 8 trees from back to front so each depth spans the front row's width, seeded spacing jitter, per-tree gust phase and rate, and seeded gusts (one per 12-second slot, each with its own start, length, strength, sway rate, and flutter, about one slot in six calm) that travel across the rows and reverse their lead over time, with a downwind lean, depth-based amplitude (front crowns up to about 1.2 logical pixels at peak), crowns carried as one mass on planted trunks, layered canopy motion, and clustered apples. Painted Hills has a hazy back range over contour-following banded strata with downhill rills and a straw foreground. Horizontal rivers have rock-local rapids flowing left to right; coastal waves advance toward shore. The night moon has a stepped disc and dark maria. Night stars scatter on golden-ratio offsets inside a coarse two-pixel lattice, with varied sizes and gentle twinkle. Final composite colors use 24-level screen-space Bayer quantization with 2 CSS-pixel cells. Weather states are clear, cloudy, rainy, and fog. Rain is fully overcast: gray billowed cloud with no blue gaps, sun, moon, or stars; cloudy keeps gaps. Rain excludes birds. Day and golden-hour storms dim the lit scene about 20 to 25% with a slight cool desaturation, shadows least, so a strike has contrast; night is not dimmed. Lightning lifts the scene above that baseline with a cool palette flash and a fractal bolt with a white-hot core, with a halo and bloom that follow the bolt path and pulse. Every strike lasts 253 ms: full brightness on the first frame, a 12 ms hold, then a steep exponential decay to exactly zero with one or two return-stroke flickers; the scene lift falls with the square of the pulse. About one in seven strikes is a double: the first channel keeps a dim, fast afterglow, and 0.45 to 0.75 s after the first strike, a blue strike at half to two thirds brightness branches off that channel at vertex 3 to 5 of 10 on a new path to a new ground point. Only the afterglow overlaps the second strike; the two bright flashes never overlap. Lighting states are day, golden hour, and night. Dark-mode night lifts sky and land light (1.35 in place of 0.88) so the banner is not a dark hole in the lighter dark page; light-mode night is unchanged. WebGL failure uses a still CPU plate. `Nav.astro` and `SiteFooter.astro` are static markup, not islands.
- `src/layouts`: page shells; `src/lib`: helpers; `src/styles`: Tailwind tokens/extracted class groups.
- Content lives in `src/content`; what the guide knows lives in `src/content/knowledge`, a small library in the Open Knowledge Format (`notes/`, `posts/`, `posts/archive/`; one markdown file per note or post, YAML frontmatter with `type`, `title`, `description`, `resource`, `timestamp`, `tags`; see its `index.md`), read at build time with no index to rebuild; acceptance references in `specs`; public assets in `public` (e.g., `public/images`). Never edit `dist`.
- Stay on Astro islands rather than a React/Next rewrite unless a page needs shared client state across the whole tree. Swap an island to React later without changing the layout hierarchy.

## Build, Test, and Development Commands

- `bun run verify`: Biome on `src/`, `bun run lint:ui`, `astro check`, `svelte-check`, `bun test`, then production build and output checks. The required `verify` job also runs `bun run fonts --check` and `bun run test:smoke` on that build (`/.github/workflows/check.yml`).
- `bun run lint:ui`: `@shadcn/lint` via ESLint on Svelte components and on every Astro file, plus a local `prefer-size` rule that rewrites a matching `w-*`/`h-*` pair to `size-*`. On Svelte it also checks raw Tailwind palette colors and unknown class names; Astro's scoped `<style>` blocks are invisible to those two, so Astro gets the class-shape and import rules only. Both passes reject an import from `src/pages`, which stays a leaf.
- Biome's `noRestrictedImports` keeps `src/lib` below `components`, `layouts` and `pages` (see the overrides in `biome.json`). Astro layouts may compose each other and components may compose layouts; only routes are one-way.
- `bun run guide:eval <url>`: score the guide against `specs/guide-eval.json` on a running server or a preview (protected previews go through `vercel curl`). It calls the model, so it costs credit and is not in CI. It needs `GUIDE_EVAL_TOKEN` in `.env` to pass BotID on a deployment. Run it before and after any prompt, tool, or provider change.
- `bun run dev`: start Astro locally at `http://localhost:4321` with hot reload.
- `bun run fonts`: subset the self-hosted fonts (`scripts/fonts/subset.py`, run through `uv`; never part of the build). Run `bun run build` first; it reads `dist/client` for the characters the site renders and writes `public/fonts/*.woff2`, `src/styles/fonts.generated.css`, and `src/lib/fonts.generated.ts`. Commit all three. `bun run fonts --check` exits 1 when they are stale: rerun after content adds a character outside the core, when CSS adds a weight, style, OpenType feature, or `hyphens: auto`, or when a pinned source changes. Each face is a preloaded core plus an extended file behind `unicode-range`. The Geist subsets preserve the pinned upstream files' rendering (glyph names, `.notdef`, `head` bounds and flags, outlines, and pair shaping); `scripts/fonts/subset.py` explains each pin.
- `bun run og`: render the link card (`public/og.png` and the looping `public/og.mp4`) from the banner code on a running `bun run dev`. Flags `--place`, `--weather`, `--time` pick the scene (default the Gorge at Multnomah Falls, clear, golden hour); `--focus` (0 left to 1 right, default 0, which keeps the falls in frame) places the card's 1200 px window across the 2100 px banner. The card is the scene alone: unfurlers print the title and description beside it, and X draws its title chip in the bottom-left. Rerun after a banner change that should show in unfurls and commit both files.
- `bun run build`: production build to `dist`.
- `bun run preview`: serve the built output for final verification.
- Lapse (motion inspector) mounts in `bun run dev` only. `@aiforui/lapse` is an optional dependency from a private registry (`.npmrc`), so installs without the token in `~/.npmrc` skip it, and CI and Vercel stay green. Keep it optional.

Use Bun for every script. `npm run <script>` happens to execute the same commands, but it resolves dependencies against `package-lock.json` instead of `bun.lock` — which silently installs a different Biome/TypeScript and produces lint results CI will not reproduce. `package-lock.json` is gitignored for this reason.

## Coding Style & Naming Conventions

- Two-space indentation; prefer single quotes in JS/TS.
- Components in PascalCase (`WeatherBanner.svelte`, `ImageGallery.svelte`); utilities camelCase in `src/lib`.
- Keep Tailwind classes inline unless reused, then extract to `src/styles`.
- Format with `bun run lint:fix` (Biome; ignores Svelte/CSS). Types and islands are gated by `bun run check`.

## Testing Guidelines

- `bun test` runs the unit suite (`*.test.ts`, Bun's built-in runner — no extra config). It is part of `bun run verify`, so CI gates on it.
- `bun run test:smoke` runs the Chromium smoke tests on the Vercel build output. Run `bun run build` first. Install the browser once with `bunx --no-install playwright install --only-shell chromium`.
- Existing coverage: `src/lib/guide.test.ts` covers memory note parsing, route matching, guide reply/mode/action decisions, and the model setting. `src/lib/weather/scene.test.ts` covers golden-hour boundaries, terrain ground coverage, and CPU fallback lighting.
- Add co-located `*.test.ts` files next to the module under test. For UI specs, prefer `src/components/__tests__/` (Vitest/Playwright welcome) and document run steps in the PR.

## Commit & Pull Request Guidelines

- Commits: short, present tense (e.g., `feat: Add Refract project details`).
- PRs: concise description, linked issue when available, screenshots/GIFs for UI changes, and notes on content/config migrations.
- Before requesting review, run `bun run verify` and record manual checks performed.

## Configuration & Environment Tips

- Run everything through Bun; avoid destructive git commands unless explicitly requested.
- The guide's model is one variable: `MODEL_ID`, an AI Gateway model id (`openai/gpt-oss-120b` in Production, Preview, and Development). Unset, the guide answers from notes. The gateway signs in with the deployment's Vercel OIDC token, so no API key is stored; locally, `vercel env pull .env.local --environment development` writes `MODEL_ID` and a 12-hour `VERCEL_OIDC_TOKEN` (pull again when it expires; `.env*.local` is gitignored), and `bun run dev` loads it. `AI_GATEWAY_API_KEY`, when set, takes precedence over OIDC. The free tier routes each call to whichever host is available (Baseten, Fireworks, Bedrock, and others), and the trace names the host ("gpt-oss-120b on baseten"). The guide does not pin a host. A Vercel WAF rule, "Rate limit guide chat", caps `POST /api/chat` at 40 requests per 10 minutes per IP (`vercel firewall rules inspect "Rate limit guide chat"`); an eval run from one IP uses about 27 of them. The rate limit counts every caller alike; Vercel BotID (Basic, free) is what turns away scripts: the guide island runs its challenge in production (`initBotId` for `POST /api/chat`), `vercel.json` proxies the challenge, and the route answers 403 when `checkBotId` reports a bot (`src/lib/botGuard.ts`). `bun run guide:eval` gets through with the `x-guide-eval` header set to `GUIDE_EVAL_TOKEN`, a secret in Vercel and in the gitignored `.env`. Do not buy gateway credits on this team: a purchase ends the monthly free credit. A greeting ("hi", "thanks") gets a fixed reply with no model call. The guide's notes live in `src/content/knowledge/notes`; they, the site map, and the blog post list from `src/content/knowledge/posts` ride in its system prompt, followed per turn by the page, the banner's scene, and any post passages the route matched by a rare word, and its three tools (`read_post`, `open_page`, `show_scene_controls`) run through the Vercel AI SDK (`docs/components.md`, FloatingChat). The guide speaks about Andrei in the third person, never as him: no "I", "me", or "my" in the prompt or any copy it shows. `GET /api/health` checks configuration and does not call the model unless `?probe=1`.
- Stage large assets or acceptance docs under `public/` and `specs/` to keep diffs focused.

# User Instructions
## btca
Trigger: user says "use btca" (for codebase/docs questions).

Run:
- btca ask -t <tech> -q "<question>"

Available <tech>: svelte, tailwindcss, Effect, FastAPI, NextJS, opencode

## Cursor Cloud specific instructions

### Package manager and dependencies

- Lockfile is `bun.lock`; run **`bun install`** from the repo root (see VM update script). Do not use `npm install` — it resolves against `package.json` and writes `package-lock.json`, which drifts from `bun.lock` (e.g. a newer Biome that flags code CI never flagged). `package-lock.json` is gitignored.
- Bun may not be on `PATH` on a fresh VM. If `bun` is missing, install once: `curl -fsSL https://bun.sh/install | bash` (adds `~/.bun/bin` to `~/.bashrc`).

### Services

| Service | Command | URL |
| --- | --- | --- |
| Astro dev | `bun run dev` | http://localhost:4321 |
| Production preview | `bun run build` then `bun run preview` | http://localhost:4321 |
| Guide model (optional locally) | Vercel AI Gateway free tier, signed in with Vercel OIDC | `MODEL_ID` via `vercel env pull .env.local --environment development` |

Only the Astro dev server is required for browsing the portfolio, project pages, and static content. The floating guide answers from `src/content/knowledge/notes` when no model is reachable. Model replies need `MODEL_ID` and a gateway credential (the pulled OIDC token, or `AI_GATEWAY_API_KEY`). `GET /api/health` reports `off` without `MODEL_ID`, and returns **503** only when `?probe=1` reaches the model and the call fails.

### Lint / format / build

- Lint: `bun run lint` (Biome on `src/`; Svelte/CSS excluded). Typecheck: `bun run check` (`astro check` + `svelte-check`). Tests: `bun test`. Full gate: `bun run verify`.
- Production build: `bun run build` (also runs at the end of `verify`).

### Dev server process

- Use a persistent session (e.g. tmux) for `bun run dev`; it does not exit on its own. Hot reload may not pick up all dependency installs—restart dev if packages change.
