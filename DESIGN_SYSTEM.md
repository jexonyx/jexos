# MARROWSTONE — Design System Specification (v2.0)

> **Codename:** Marrowstone (Monumental Bio-Industrial)  
> **Ratio:** 80% Soviet Brutalist Architecture / 20% Surgical Biomorphic Rupture  
> **Architecture:** Single-source-of-truth pnpm monorepo (`@marrowstone/tokens`, `@marrowstone/ui`, `@marrowstone/auditor`)  
> **Primary Use:** Technical Monographs, Public Dossier (CV), System Specs, and Interactive Engineering Consoles.

This document is the authoritative contract for human contributors and AI coding agents. Every component, layout, stylesheet, and interactive artifact in this workspace **must** adhere to the principles, tokens, and hard invariants below and clear `pnpm ms-audit` + `pnpm verify:visual` with zero blockers.

---

## 1. Core Design Principles

1. **Monumental Frame, Organic Core (_Containment_)**  
   Structural layout, navigation, data tables, code blocks, and CV ledgers are strictly rectilinear, heavy, and architectural (`border-radius: 0px`, `1px` datum lines, rigid 12-column grid). Biomorphic/fluid forms are **never** used for buttons or generic rounded cards—they are reserved exclusively for living, generative, or focal diagrammatic elements inside a `SpecimenChamber`.
2. **Material Honesty (_Raw over Gloss_)**  
   No glassmorphism, no soft diffused `box-shadow`, no floating elevation tricks. Surfaces behave as physical matter: sun-bleached travertine (`Daylight`) or wet mineral basalt (`Subterranean`). Depth is conveyed through tonal slabs, `1px` structural hairlines, and subtle mineral surface grain.
3. **Asymmetric Tension (_The Rupture_)**  
   Reject polite 50/50 SaaS symmetry. Pair monumental typography (`STIX Two Text`) against dense `IBM Plex Mono` metadata rails, and let 8-column code/equation slabs and 12-column interactive chambers break out of the 6-column prose measure.
4. **Voice of the Archive, Pulse of the Future**  
   Authoritative, technical, unhurried. No hype copy, no exclamation marks, no "Welcome to my digital garden." Every page reads like an artifact from a 2040 research institute built in 1974.
5. **Restraint as Polish (_No Sci-Fi Cosplay_)**  
   75–85% of every viewport remains stark, calm, and high-contrast for effortless reading. The biomorphic diagram is the rare, unmistakable signature.

---

## 2. Hard Invariants (Enforced Deterministically by `pnpm ms-audit`)

Do **not** introduce any of the following without a formal major-version revision:

- **NO** `border-radius` on structural chrome, cards, tables, buttons, badges, or inputs (`--radius-structure: 0px` is locked; sole whitelist: `.ms-status-node` + `@keyframes ms-breathe`). (`MS-AUD-001`)
- **NO** generic SaaS typefaces (`Inter`, `Roboto`, `SF Pro`, `Plus Jakarta Sans`, `Geist`). (`MS-AUD-002`)
- **NO** soft diffused drop shadows (`blur > 0px`), `backdrop-filter: blur(...)`, or purple/cyan accent glows. _(Approved Exception: `0px`-blur hard directional raking shadows on `.ms-cantilever-slab[data-mode="cantilevered"]` — see `CANTILEVERED_SLAB_SPEC.md`.)_ (`MS-AUD-003`)
- **NO** hardcoded `#hex`, `rgb(`, or `rgba(` literals inside UI components or template pages—all colors must resolve from `@marrowstone/tokens` via `var(--*)`. (`MS-AUD-004`)
- **NO** inline `style={{...}}` on structural UI components (`shell/`, `editorial/`, `lab/`) except dynamic CSS custom properties (`--*`) or explicit canvas geometry. (`MS-AUD-005`)
- **NO** raw unstyled `<input type="range">` controls—every range slider must include `.ms-slider`. (`MS-AUD-006`)
- **NO** `SpecimenChamber` without a static `<svg>` fallback plate (`MS-AUD-007`) or with live simulation targets in its `requestAnimationFrame` dependency array (`MS-AUD-008`).
- **NO** duplicated `tokens.css` or `primitives.css` inside workspace templates—templates import `@marrowstone/tokens` and `@marrowstone/ui`. (`MS-AUD-009`)
- **NO** legacy namespace leaks anywhere in the repository. (`MS-AUD-010`)
- **NO** more than 2 `<SpecimenChamber>` instances per page/MDX without section separation (_The Single Rupture Rule_). (`MS-AUD-011`)
- **MANDATORY** `@media print` hygiene hiding `.ms-spine-actions`, `.ms-chamber-deck`, `.ms-cantilever-actions` and stripping `box-shadow` on `.ms-cantilever-slab`. (`MS-AUD-012`)

---

## 3. Dual-Surface Color Contract (`@marrowstone/tokens`)

Light and Dark are treated as two distinct physical materials controlled via `data-surface="daylight"` or `data-surface="subterranean"` on `<html>`. `packages/tokens/src/tokens.json` is the single source of truth generating `tokens.css`, `tailwind-theme.css`, typed TypeScript exports, and dual Shiki syntax themes (`marrowstone-daylight` / `marrowstone-subterranean`).

| Semantic Token            | Daylight (`travertine`)   | Subterranean (`basalt`)    | Semantic Role                                            |
| :------------------------ | :------------------------ | :------------------------- | :------------------------------------------------------- |
| `--surface-canvas`        | `#EAE7E1`                 | `#0E0F0F`                  | Primary page ground                                      |
| `--surface-slab`          | `#E0DDD5`                 | `#171817`                  | Recessed code, equation, & diagram chambers              |
| `--surface-elevated`      | `#F2EFEA`                 | `#1F201E`                  | Command palette & cantilevered proof slabs               |
| `--ink-primary`           | `#141413`                 | `#E8E6E0`                  | Headlines, body prose                                    |
| `--ink-muted`             | `#5A5852`                 | `#86847D`                  | Sidenotes, timestamps, telemetry, axes                   |
| `--border-datum`          | `#C5C1B8`                 | `#2A2B29`                  | Exposed `1px` grid lines and structural seams            |
| `--border-strong`         | `#141413`                 | `#E8E6E0`                  | Active modal & cantilevered slab perimeter               |
| `--accent-organic`        | `#0F3D2E`                 | `#249672`                  | **Phthalo Green** — organic mass, contours, active state |
| `--accent-organic-fill`   | `rgba(15, 61, 46, 0.14)`  | `rgba(36, 150, 114, 0.20)` | Translucent Phthalo field fill                           |
| `--accent-organic-stroke` | `rgba(15, 61, 46, 0.55)`  | `rgba(36, 150, 114, 0.72)` | Secondary contour rings & filaments                      |
| `--accent-signal`         | `#7A1C20`                 | `#CC4B4F`                  | **Oxblood** — deterministic gates, breaches, focus rings |
| `--accent-signal-fill`    | `rgba(122, 28, 32, 0.11)` | `rgba(122, 28, 32, 0.34)`  | Signal wash & inline citation ground                     |
| `--shadow-cantilever`     | `rgba(20, 20, 19, 0.22)`  | `rgba(0, 0, 0, 0.85)`      | Hard `0px`-blur raking shadow (approved exception)       |
| `--backdrop-scrim`        | `rgba(20, 20, 19, 0.45)`  | `rgba(8, 9, 9, 0.72)`      | Command palette modal scrim (zero blur)                  |

### Chromatic Discipline (Avoiding Luminance Collision)

Because Phthalo Green and Oxblood are both naturally low-luminance mineral pigments:

- Reserve **Phthalo Green** for filled organic masses, soft translucent fields (`--accent-organic-fill`), and structural emphasis.
- Reserve **Oxblood** for razor-sharp `1px–2px` vector strokes, deterministic gate boundaries, active focus rings, and alert badges.

---

## 4. Typography, Geometry & Motion

- **Display / Monumental (`--font-display`):** `'STIX Two Text', Georgia, serif` (H1/H2 tracking `-0.025em`).
- **Prose (`--font-sans`):** `'IBM Plex Sans', system-ui, sans-serif` (`17.5px / 1.68`, max measure `66ch`).
- **Code & Telemetry (`--font-mono`):** `'IBM Plex Mono', ui-monospace, monospace`.
- **Geometry:** `--radius-structure: 0px`, `--border-weight: 1px`, `--grid-unit: 8px`, `--diagram-grid-step: 24px`, `--container-max: 1320px`.
- **Motion:** Mechanical controls snap (`--motion-snap: 140ms cubic-bezier(0.2, 0, 0, 1)`). Biomorphic forms deform viscously (`--motion-viscous: 650ms cubic-bezier(0.22, 1, 0.36, 1)`) with zero bouncy overshoot.

---

## 5. Workspace Architecture & Verification Protocol

```text
packages/
  tokens/     @marrowstone/tokens  — Single-source tokens.json -> CSS, Tailwind, TS, Shiki themes
  ui/         @marrowstone/ui      — Scoped CSS + typed React components (shell, editorial, lab, specimen)
  auditor/    @marrowstone/auditor — Deterministic AST/PostCSS contract CLI (`pnpm ms-audit`)
templates/
  astro/      @marrowstone/astro-template      — Monographs, Dossier, Lab, KaTeX, RSS
  react-vite/ @marrowstone/react-vite-template — 4-view Interactive Systems Console
tests/visual/ Playwright Daylight/Subterranean/Mobile/Print parity matrix (`pnpm verify:visual`)
scripts/      Skill syncing (`pnpm sync:skills`) & standalone repo export (`pnpm export:astro|vite`)
skills/       Canonical agent skills synced to templates/*/.claude/skills/
```

### Mandatory Verification Gate

Before merging any UI, token, or template change:

```bash
pnpm --filter @marrowstone/tokens build
pnpm --filter @marrowstone/ui build
pnpm sync:skills
pnpm ms-audit
pnpm -r typecheck
pnpm verify:visual
```
