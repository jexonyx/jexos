---
trigger: glob
globs: "src/marrowstone/**, src/components/**, src/layouts/**, src/styles/**"
---

# Marrowstone UI & Specimen Chamber Rules

Applies to `src/marrowstone/**`, `src/components/**`, `src/layouts/**`, and `src/styles/**`.

## Surface & Token Discipline

- Single source of truth: `src/marrowstone/tokens/tokens.json`. Never hardcode `#hex`, `rgb(`, or `rgba(` in components, pages, or stylesheets outside `src/marrowstone/tokens/`.
- Dual surfaces (`data-surface="daylight"` travertine `#EAE7E1`, `data-surface="subterranean"` basalt `#0E0F0F`) must stay in full chromatic parity.
- **Luminance Discipline:** Reserve **Phthalo Green** (`--accent-organic`, `--accent-organic-fill`) for filled organic masses, fields, and contours; reserve **Oxblood** (`--accent-signal`) for sharp `1px–2px` deterministic gates, breaches, and focus rings. Never collide both as adjacent `1px` lines in Daylight mode.

## Cantilevered Margin Slab (`CANTILEVERED_SLAB_SPEC.md`)

- Completely flat 2D at rest; zero elevation until triggered by citation click.
- **Hard `0px`-blur raking shadow only** (`10px 10px 0px var(--shadow-cantilever)`). Never add Gaussian blur or modal backdrop dimming.
- **Single Active Slab Rule:** At most one cantilevered slab open per viewport; `Escape` or `[CLOSE]` retracts cleanly.
- Viewports `< 960px` and `@media print` degrade cleanly to flat inline with zero shadow ink.

## Interactive `SpecimenChamber` Craft

- Composite 5 layers in order scaled by `devicePixelRatio`: Datum Plane (`24px` grid + `+` ticks) -> Organic Field -> Internal Contours -> Oxblood Constraints -> Monospace Telemetry.
- Use viscous damped interpolation (`current += (target - current) * 0.08`); never bind sliders directly to rendered geometry and never put live numeric targets into the `requestAnimationFrame` `useEffect` dependency array (`MS-AUD-008`).
- Always ship a meaningful static `<svg>` fallback plate (`MS-AUD-007`) and use `.ms-slider` on every range control (`MS-AUD-006`).
- Run **`surface-critic`** subagent + `pnpm ms-audit` + `pnpm verify:visual` before shipping UI or specimen changes.
