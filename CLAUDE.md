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

## 4. `gnomon` Task Lifecycle & Contribution Controls

Planning and implementation sessions are explicitly decoupled through the sharded orphan Git ledger branch **`gnomon-ledger`** accessed strictly via **`pnpm gnomon <command>`**:

- **Never touch `gnomon-ledger` with raw Git commands** (`git checkout gnomon-ledger`, `git update-ref`, etc. are hard-denied by `ledger-guard`). All task reads and mutations go through `pnpm gnomon`.
- **Planning Sessions (`/jexos-task`):** Break work into atomic `GNM-NNN` tasks with concrete `why`, `what`, `scope[]`, `nonGoals[]`, and typed, machine-assertable `doneWhen` rows (`cmd:`, `file:`, `subagent:`, `live:`, `manual:`). Every newly created task must pass the read-only **`task-reviewer`** subagent before ending the turn.
- **Implementation Sessions (`/jexos-next` → `/jexos-pr`):**
  1. Keep the primary checkout parked on `main`. Claim an unblocked `ready` task (`pnpm gnomon next`), transition it (`pnpm gnomon transition GNM-<n> in_progress`), create an isolated sibling worktree (`git worktree add -b gnm-<n>/<kebab-slug> ../jexos-wt/gnm-<n> origin/main`), bootstrap dependencies (`pnpm install --frozen-lockfile`), and open/run the implementation session inside that worktree so hooks bind to its `projectDir`.
  2. Never commit or push directly to `main`, and never edit a sibling worktree from the primary checkout.
  3. Commit messages must begin with `GNM-<n>: <imperative summary>` (e.g., `GNM-014: add standalone auditor`). Never use `--no-verify`.
  4. Record proofs for satisfied `DW-n` rows (`pnpm gnomon prove GNM-<n> --dw DW-1 --evidence "..."`).
  5. Open PRs with title `GNM-<n>: <summary>`, a filled `## Proof` table, and a single directive:
     - `Closes GNM-<n>` when **all** `DW-n` rows are `before_merge`
     - `Refs GNM-<n>` when **any** `DW-n` row is `after_deploy` (`live:` check)
  6. After merge (and Phase B closeout for `Refs` tasks), clean up from the primary checkout via `git worktree remove ../jexos-wt/gnm-<n>`.
- **Merge-Driven Releases & Local Live Verification:** Local `cf deploy` and `pnpm deploy` are **hard-denied**. Merging a green PR into `main` triggers `.github/workflows/release.yml`, which deploys `jexos.io` and stamps `deployed` onto `gnomon-ledger`. Immediately after raising/queuing a PR, launch the background watcher (`node tools/agent-harness/bin/gnomon-watch-release.mjs <pr>`) prompted by the `pr-release-watch` hook so the local session tracks merge + `release.yml`, runs `pnpm verify:live --url https://jexos.io` locally, and records Phase B `DW-n` proofs (or fixes any failure directly).
- **Cloudflare Lockdown Operations:** `pnpm lockdown:bots` and `pnpm lockdown:previews` require interactive human confirmation (`ask`) and 3-way policy alignment across `public/robots.txt`, `public/_headers`, and `scripts/waf-preview-allowlist.json`.
- **Semantic Reviewer Subagents:** Invoke `editorial-red-pen` after prose edits (`src/content/`, `src/data/`), `surface-critic` after `SpecimenChamber` / layout edits, and `task-reviewer` after creating `GNM-NNN` tasks.

# Planning, Publishing & Release Runbook

## 1. Planning Session (`/jexos-task`)

1. Inspect active work (`pnpm gnomon list` and `pnpm gnomon next`).
2. Author structured JSON task spec(s) with bounded `scope`, explicit `nonGoals`, and typed `doneWhen` assertions (`cmd:`, `file:`, `subagent:`, `live:`).
3. Create via `pnpm gnomon create --stdin` and link dependencies (`pnpm gnomon link`).
4. Invoke the **`task-reviewer`** subagent on every created task, fix any findings, and record approval (`pnpm gnomon review GNM-NNN --verdict APPROVED`).
5. Sync ledger (`pnpm gnomon sync`).

## 2. Implementation & PR Session (`/jexos-next` -> `/jexos-pr`)

1. Keep the primary checkout parked on `main`. Pick the top unblocked task (`pnpm gnomon next`), transition it (`pnpm gnomon transition GNM-NNN in_progress`), create an isolated sibling worktree (`git worktree add -b gnm-<n>/<kebab-slug> ../jexos-wt/gnm-<n> origin/main`), bootstrap dependencies (`pnpm install --frozen-lockfile`), and open/run the implementation session inside that worktree.
2. Implement strictly within `scope`. Run `pnpm generate:brand` if published monographs, tokens, or brand SVGs changed.
3. Run deterministic verification suite: `pnpm format:check`, `pnpm ms-audit`, `pnpm verify:integrity`, `pnpm typecheck`, `pnpm build`, `pnpm verify:visual`, `pnpm harness:check`.
4. Run applicable semantic reviewers (`editorial-red-pen`, `surface-critic`).
5. Record satisfied `before_merge` proofs (`pnpm gnomon prove GNM-NNN --dw DW-n --evidence "..."`).
6. Commit with `GNM-NNN: <imperative summary>` (Prettier formats staged files automatically), push branch, open PR with title `GNM-NNN: <summary>`, a filled `## Proof` table, and `Closes GNM-NNN` (or `Refs GNM-NNN` if any `after_deploy` row exists), and queue auto-merge (`gh pr merge --auto --squash`).
7. Transition task to `in_review`, sync ledger (`pnpm gnomon sync`), and launch the background release watcher (`node tools/agent-harness/bin/gnomon-watch-release.mjs <pr>`).

## 3. Post-Merge Release & Phase B Closeout

- Once `PR Gate` passes, GitHub squash-merges into `main` and `.github/workflows/release.yml` deploys `jexos.io` and stamps `deployed` onto `gnomon-ledger` (`--live-ok false` for `Refs` tasks; `Closes` tasks auto-close to `done`).
- The local background watcher automatically executes `pnpm verify:live --url https://jexos.io` from the local network once `release.yml` succeeds (waking the session immediately on any PR/release/live failure).
- On `LIVE_VERIFIED`, sync the ledger (`pnpm gnomon sync --no-push`), record `after_deploy` `DW-n` proof (`pnpm gnomon prove`), transition `GNM-NNN` to `done`, and `pnpm gnomon sync`.
- Once merged (and closed out for `Refs` tasks), return to the primary checkout on `main` and remove the task worktree (`git worktree remove ../jexos-wt/gnm-<n>`).
