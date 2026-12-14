# Working here

Run `bun run verify` before handoff. Keep the existing Vercel free-credit arrangement.

## Design system

`DESIGN.md` is the single source of truth for tokens and reusable component folders. After editing `DESIGN.md`, run `bun run ds:theme` to regenerate `src/styles/theme.generated.css`. After editing UI files (`.astro`, `.svelte`, `.css`), run `bun run ds:validate` and `bun run lint:ui`.
