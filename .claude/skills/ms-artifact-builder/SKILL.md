---
name: ms-artifact-builder
description: >
  Build production-grade, interactive, animated diagrammatic artifacts inside a
  Marrowstone SpecimenChamber. Use whenever the user asks to visualize,
  simulate, or explain an abstract or technical concept interactively.
---

# Marrowstone — Interactive Artifact Builder (`ms-artifact-builder`)

## Purpose

Translate an abstract, esoteric, or technical concept into a **high-craft, interactive diagrammatic artifact** that obeys **Marrowstone** design system (80% Soviet Brutalist containment / 20% Biomorphic fluid dynamics).

The user should only need to describe _the concept_. You are responsible for all visual craft, damped physics, token parity, mechanical controls, and RSS/Print degradation.

---

## Mandatory 4-Step Build Protocol

### Step 1: Conceptual Mapping (Before Writing Code)

Decompose the user's concept into two opposing visual forces:

- **The Biomorphic Core (Phthalo Green — `--accent-organic`):** What is probabilistic, fluid, organic, adaptive, or evolving? (e.g., latent distributions, context drift, token probability mass, agent trajectories).
- **The Brutalist Frame (Oxblood — `--accent-signal`):** What is deterministic, rigid, load-bearing, or bounding? (e.g., policy gates, schema validators, blast-radius limits, lock files, thresholds).

### Step 2: Control Deck & Telemetry Design

Design **2 to 3 meaningful mechanical controls** (never decorative sliders) that directly perturb the simulation:

- Use custom `0px`-radius mechanical sliders (`.ms-slider`), `0px` snap toggle buttons (`.ms-btn`), and live numeric readouts in `IBM Plex Mono`.
- **NEVER** use unstyled browser `<input type="range">` elements.
- Pin live telemetry (state, key metrics, coordinates) to the bottom-left and top-right corners of the chamber.

### Step 3: Five-Layer Canvas / SVG Architecture

Every `SpecimenChamber` visualization must composite **five distinct layers** in order, scaled by `window.devicePixelRatio`:

1. **Layer 0 (Datum Plane):** Subtle `24px` coordinate grid + corner registration marks (`+`).
2. **Layer 1 (Organic Field):** Translucent Phthalo fill (`--accent-organic-fill`) representing the primary probabilistic mass.
3. **Layer 2 (Internal Contours):** 2–3 nested contour rings, field lines, or vector arrows (`--accent-organic-stroke` / `--accent-organic`) showing internal tension or flow.
4. **Layer 3 (Deterministic Constraints):** Razor-sharp `1.5px` Oxblood (`--accent-signal`) gates, bounding boxes, or breach indicators.
5. **Layer 4 (Telemetry Overlay):** Crisp `11px IBM Plex Mono` status readouts (`--ink-muted`).

### Step 4: Viscous Physics & Live Surface Parity

- **Damped Interpolation (MANDATORY):** Never bind slider or pointer values directly to rendered geometry. Smooth every target value every frame:
  ```ts
  state.current += (state.target - state.current) * 0.08;
  ```
- **Zero Hardcoded Hexes:** Read colors dynamically from CSS custom properties (`getComputedStyle(document.documentElement)`) or `useSurface()` so toggling **Daylight ↔ Subterranean** updates the canvas on the very next frame.
- **Static SVG Fallback (MANDATORY):** Every artifact must include a clean, lightweight `<svg>` schematic rendered when `[STATIC FALLBACK]` is toggled (and for RSS/Print degradation). Never leave a text-only placeholder.

---

## Good vs. Bad Patterns

### BAD (Scaffold / Reject)

- Single flat polygon with raw `Math.sin` jitter.
- Direct slider-to-radius binding (jerky movement).
- Hardcoded `#0F3D2E` inside `ctx.strokeStyle`.
- Default browser range slider.
- Text-only `[Fallback goes here]` box.

### GOOD (Production Standard)

- Multi-contour damped field with pointer attraction/repulsion and visible deformation against Oxblood gates.
- Smooth `lerp` (`0.08`) on all parameters and gate transitions.
- Live CSS variable resolution on every frame (or surface-change listener).
- Custom `0px` `.ms-slider` with square detented thumb and live monospace value.
- Vector `<svg>` schematic fallback using `var(--accent-organic)` and `var(--accent-signal)`.

---

## Pre-Flight Verification Checklist

- [ ] Zero `border-radius > 0` on any structural chrome, button, or slider.
- [ ] Crisp HiDPI (`devicePixelRatio`) rendering with `ResizeObserver` or responsive sizing.
- [ ] Verified in both **Daylight** (`#EAE7E1`) and **Subterranean** (`#0E0F0F`) surfaces.
- [ ] Damped viscous interpolation on all interactive parameters.
- [ ] Static `<svg>` fallback renders cleanly and communicates the concept without JS.
