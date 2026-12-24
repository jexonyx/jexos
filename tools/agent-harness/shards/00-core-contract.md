# JEXOS — Engineering & Marrowstone Contract

> **Generated file:** Compiled from `tools/agent-harness/shards/`. Edit the source shards and run `pnpm harness:compile` — never hand-edit generated instruction outputs.

## 1. Repository Overview

`jexos` (`https://jexos.io`) is a static Astro 7 + React 19 + MDX + KaTeX + RSS publication built on the **Marrowstone v2.0** design system (_80% Soviet Brutalist Architecture / 20% Surgical Biomorphic Rupture_) and deployed to Cloudflare Workers Static Assets exclusively on merge to `main`.

### Authoritative Surfaces

- `src/marrowstone/tokens/` — Canonical tokens (`tokens.json` -> `tokens.css`, `tailwind-theme.css`, `shiki-themes.json`, `index.ts`).
- `src/marrowstone/ui/` — Scoped stylesheets and React primitives (`shell/`, `editorial/`, `lab/`, `specimen/`, `hooks/`).
- `src/content/monographs/` — MDX technical monographs (`MONO-NNN`).
- `src/data/` — Structured Dossier, Lab, Architecture, and Dispatch ledgers.
- `scripts/generate-brand-assets.mjs` — Headless Chromium + `sips` generator for light/dark favicons and `public/og/**/*.png`.
- `tools/agent-harness/` — Single canonical Hexagonal Engineering Harness projected identically into `.claude/` (`CLAUDE.md`) and `.agents/` (`GEMINI.md`).

## 2. Hard Invariants (Non-Negotiable)

Every UI, content, and harness change must clear these deterministic checks before PR creation or stop:

- **Zero `border-radius > 0`** on structural chrome, cards, tables, buttons, badges, or inputs (`MS-AUD-001`; sole whitelist: `.ms-status-node` + `@keyframes ms-breathe`).
- **Zero SaaS fonts** (`Inter`, `Roboto`, `SF Pro`, `Plus Jakarta Sans`, `Geist`). Use `STIX Two Text`, `IBM Plex Sans`, `IBM Plex Mono` (`MS-AUD-002`).
- **Zero soft blur shadows or glassmorphism** (`MS-AUD-003`; approved exception: `0px`-blur raking shadow on `.ms-cantilever-slab[data-mode="cantilevered"]` per `CANTILEVERED_SLAB_SPEC.md`).
- **Zero hardcoded `#hex`/`rgb(`/`rgba(`** in components or pages (`MS-AUD-004`). Resolve via `var(--*)`.
- **Zero inline structural `style={{...}}`** except `--*` CSS custom properties or canvas dimensions (`MS-AUD-005`).
- **Mechanical sliders only** (`.ms-slider` on every `<input type="range">`, `MS-AUD-006`).
- **Static `<svg>` fallback plate** & stable `requestAnimationFrame` deps on every `SpecimenChamber` (`MS-AUD-007`, `MS-AUD-008`, `MS-AUD-011`).
- **`@media print` hygiene** hiding interactive controls and stripping cantilever shadows (`MS-AUD-012`).

## 3. Canonical Verification Commands

```bash
pnpm format:check       # Prettier (+ prettier-plugin-astro) formatting check
pnpm ms-audit           # Deterministic MS-AUD-001..012 Marrowstone auditor
pnpm verify:integrity   # OG freshness, token parity, RSS draft filter, 3-way bot policy
pnpm typecheck          # astro sync && tsc --noEmit
pnpm build              # Static Astro production build
pnpm verify:visual      # Playwright Daylight/Subterranean/Mobile/Print matrix
pnpm harness:check      # Dual-driver instruction/permission/skill/subagent/wire parity
pnpm gnomon verify      # Sharded gnomon-ledger DAG, schema, and proof audit
```
