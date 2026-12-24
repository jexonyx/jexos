---
name: ms-surface-auditor
description: >
  Audit any component, page, or interactive diagram against Marrowstone
  design system contract. Use before shipping or when refactoring UI to catch
  SaaS drift, contrast collisions, or invariant violations.
---

# Marrowstone — Surface & Contract Auditor (`ms-surface-auditor`)

## Purpose

Act as a strict, deterministic reviewer against `DESIGN_SYSTEM.md` (v2.0). Identify every violation of **Marrowstone** invariants and provide exact, minimal diffs to fix them.

---

## Mandatory Deterministic Gate (Required Before Issuing `PASS`)

A `PASS` verdict is **FORBIDDEN** until all automated verification suites below are executed and return exit code `0`:

```bash
pnpm ms-audit
pnpm verify:integrity
pnpm verify:visual
```

1. **`pnpm ms-audit`** (`tools/agent-harness/core/gates/marrowstone-audit.mjs`) — Enforces all 12 deterministic Marrowstone contract rules (`MS-AUD-001` through `MS-AUD-012`). Use `pnpm ms-audit --json` for structured CI output. Zero `BLOCKER` findings are required.
2. **`pnpm verify:integrity`** (`tools/agent-harness/core/gates/site-integrity.mjs`) — Verifies token parity, OG card freshness, RSS draft exclusion, and 3-way bot/unfurler policy alignment.
3. **`pnpm verify:visual`** (`tests/visual/parity.spec.ts`) — Runs the headless Chromium Playwright parity matrix across Daylight, Subterranean, Mobile (`390×844`), Desktop (`1440×900`), and `@media print`, asserting zero console errors, zero uncaught page errors, zero horizontal overflow, and all 7 behavioral invariants.

Do not issue a `PASS` verdict based on static visual inspection alone.

---

## Audit Checklist (Run in Order)

### 1. Hard Invariant Violations (Blocker)

- **Border Radius Drift (`MS-AUD-001`):** No `border-radius` values other than `0` / `0px` / `var(--radius-structure)`, and no Tailwind `rounded-*` classes (except `rounded-none`). Sole whitelist: `.ms-status-node` + `@keyframes ms-breathe`.
- **Forbidden Fonts (`MS-AUD-002`):** Flag any occurrence of `Inter`, `Roboto`, `SF Pro`, `Plus Jakarta Sans`, or `Geist`. Display must be `STIX Two Text`, prose `IBM Plex Sans`, code/telemetry `IBM Plex Mono`.
- **Forbidden Elevation (`MS-AUD-003`):** Flag any soft diffused `box-shadow` (`blur > 0px`), `backdrop-filter: blur(...)` glassmorphism, or accent gradients. Whitelisted only: `.ms-cantilever-slab` (`0px` blur), `body::after` mineral dot grain, and `.ms-chamber-canvas-wrap` / `.ms-chamber-plate` `1px` grid lines.
- **No Inline Structural Styles (`MS-AUD-005`):** Zero inline `style={{...}}` on structural UI components (`shell/`, `editorial/`, `lab/`) except dynamic CSS custom properties (`--*`) or explicit canvas `width`/`height`/`cursor`.
- **Mechanical Controls (`MS-AUD-006`):** Every `<input type="range">` must include class `ms-slider` (zero unstyled native sliders).
- **Single Rupture Rule (`MS-AUD-011`):** Warn if any single page or MDX file mounts more than 2 `<SpecimenChamber>` instances without section separation.

### 2. Dual-Surface & Chromatic Parity (Blocker)

- **Hardcoded Colors (`MS-AUD-004`):** Flag any raw `#hex`, `rgb(`, or `rgba(` literals inside UI components or template pages. Everything must resolve from Tier 2 semantic tokens (`var(--*)`) or `@marrowstone/tokens`.
- **Luminance Collision Check:** Verify that Phthalo Green (`--accent-organic`) carries filled masses/fields while Oxblood (`--accent-signal`) carries sharp `1px–2px` vector strokes, gates, and alerts—never competing as adjacent `1px` lines in Daylight mode.
- **Subterranean Lift:** Confirm dark mode uses lifted Phthalo (`#249672`) and lifted Oxblood (`#CC4B4F`) rather than raw Daylight pigments.

### 3. Simulation, Workspace Hygiene & Namespace Integrity (Blocker)

- **Static Fallback Plate (`MS-AUD-007`):** Every `SpecimenChamber` must render a static `<svg>` fallback plate when fallback mode is active.
- **RAF Loop Continuity (`MS-AUD-008`):** `requestAnimationFrame` `useEffect` in `SpecimenChamber` must NOT include live numeric simulation targets (`entropy`, `gateScale`, `viscosity`, `gateLocked`) in its dependency array.
- **Single Source of Truth (`MS-AUD-009`):** Workspace templates must consume `@marrowstone/tokens` and `@marrowstone/ui` with zero duplicated `tokens.css` or `primitives.css`.
- **Clean Namespace (`MS-AUD-010`):** Zero legacy namespace prefixes or codenames anywhere in the repository.

### 4. Print & RSS Degradation (Blocker)

- **Print Hygiene (`MS-AUD-012`):** Confirm `@media print` hides `.ms-spine-actions`, `.ms-chamber-deck`, and `.ms-cantilever-actions`, and strips `box-shadow` on `.ms-cantilever-slab`.
- Confirm `/rss.xml` returns HTTP `200`, valid XML, per-monograph links, and static diagram fallback notes.

---

## Approved Elevation Exception — Cantilevered Margin Slab

The following is explicitly **PERMITTED** and must NOT be flagged as a shadow/elevation violation:

- `.ms-cantilever-slab[data-mode="cantilevered"]` using a **0px-blur hard directional raking shadow** (`box-shadow: 10px 10px 0px 0px var(--shadow-cantilever)`).
- Still **BLOCK** if:
  1. Any Gaussian blur (`blur > 0px`) is introduced on the shadow.
  2. A modal backdrop dim/blur overlay is added behind the slab.
  3. More than one cantilevered slab is rendered open simultaneously.
  4. The slab fails to degrade cleanly to flat inline below `960px` and in `@media print`.

---

## Output Format

Return a crisp, tabular audit report:

1. **Command Results:** Exit codes and summaries for `pnpm ms-audit` and `pnpm verify:visual`.
2. **Verdict:** `PASS` | `FAIL (N Blockers, M Warnings)`
3. **Findings Table:** `SEVERITY | RULE | FILE:LINE | VIOLATION | EXACT FIX`
4. **Patch:** Ready-to-apply code fixes for all blockers.
