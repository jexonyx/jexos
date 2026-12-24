# MARROWSTONE — v1.2 Addendum: The Cantilevered Margin Slab

> **Status:** Approved Exception to Strictly Planar 2D Layout  
> **Scope:** Monograph Citations, Architectural Proofs, Lock-File Excerpts, and Technical Marginalia  
> **Visual Ancestor:** Soviet Brutalist Precast Concrete Cantilever (4 PM Raking Sunlight)

---

## 1. Purpose

Long-form technical essays frequently require supporting proof—a JSON lock file, an OPA Rego policy rule, a benchmark table, or a formal caveat—that is too dense for a 3-line `MarginNote` yet too disruptive to dump inline into a 66ch reading column.

The **Cantilevered Margin Slab** solves this by remaining completely flat and invisible at rest, then projecting a heavy, opaque concrete slab out over the margin when the reader clicks an Oxblood citation marker.

---

## 2. Hard Invariants (Non-Negotiable)

1. **Flat 2D at Rest:** No elevation, no shadow, and no Z-axis displacement until explicitly triggered by a citation click.
2. **Hard Raking Shadow Only (`0px` Blur):** Depth is rendered strictly as a crisp, directional architectural shadow (`10px 10px 0px var(--shadow-cantilever)`). **NEVER** apply Gaussian blur (`blur-radius > 0`), soft ambient drop shadows, or translucent glassmorphism.
3. **Zero Backdrop Dimming:** Opening a cantilevered slab must **never** darken or blur the reading column behind it. The reader must be able to compare the essay prose and the cantilevered proof simultaneously.
4. **Single Active Slab Rule:** At most **one** cantilevered slab may be extended per viewport at any time. Invoking a second citation replaces the active slab cleanly; pressing `Escape` or clicking `[CLOSE]` retracts it back to the 2D plane.
5. **Dual-Mode & Print Degradation:**
   - Desktop supports toggling between **Cantilevered Slab** (projected over the right rail) and **Flat Inline** (flush architectural insertion directly below the referencing paragraph).
   - Viewports `< 960px` and `@media print` automatically degrade to **Flat Inline** with zero horizontal overflow and zero shadow ink.

---

## 3. Chromatic & Structural Anatomy

| Element                     | Token / Rule                                         | Behavior                                                                                               |
| :-------------------------- | :--------------------------------------------------- | :----------------------------------------------------------------------------------------------------- |
| **Inline Citation Trigger** | `--accent-signal` (Oxblood)                          | Monospace bracketed index (`[01]`), hairline bottom rule; inverts to solid Oxblood fill when active    |
| **Slab Ground**             | `--surface-elevated`                                 | Solid, opaque travertine (`#F2EFEA`) or basalt (`#1F201E`) — never translucent                         |
| **Slab Perimeter**          | `1px solid var(--border-strong)`                     | Crisp `0px` corner frame with a `3px` top structural beam in Oxblood (`signal`) or Phthalo (`organic`) |
| **Raking Shadow**           | `10px 10px 0px var(--shadow-cantilever)`             | Solid mineral offset shadow simulating directional sunlight across cast concrete                       |
| **Motion**                  | `--motion-snap` (`140ms cubic-bezier(0.2, 0, 0, 1)`) | Mechanical architectural extension—zero bounce, zero elastic overshoot                                 |
