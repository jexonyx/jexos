---
name: ms-dossier-lab-builder
description: >
  Build or update Public Dossier (CV) ledger entries, SystemSpecCards, and
  LabIndexTable project rows in strict Marrowstone architectural format.
---

# Marrowstone — Dossier & Lab Builder (`ms-dossier-lab-builder`)

## Purpose

Keep career history, system case studies, and coding project indices stark, scannable, and print-ready—eliminating corporate resume fluff while preserving technical authority.

---

## Component Rules

### 1. `LedgerRow` (Public Dossier / CV)

- **Left Rail (`220px`, `IBM Plex Mono`):** Strict 3-line stack:
  1. `YYYY — YYYY` (or `YYYY — PRESENT`)
  2. `ORGANIZATION` (uppercase)
  3. `CITY, REGION` (uppercase)
- **Right Slab (`STIX Two Text` + `IBM Plex Sans`):**
  - Role title in `STIX Two Text` (`ms-h2`, `margin-top: 0`).
  - Concrete, metric-backed impact statements. Name the system, state the architectural mechanism, state the measurable outcome.

### 2. `SystemSpecCard` (Major Builds)

Every featured system (e.g., _AI Fabric_, _AI Shaping_, _Skills Marketplace_) includes:

- Monospace domain tag + ID (`SYS-01 // ORCHESTRATION`).
- Single-sentence architectural thesis.
- Compact key-metrics strip (`6 PHASES`, `4 GATES`, `BYTE-STABLE LOCK`).
- Direct link to deep-dive monograph or repo.

### 3. `LabIndexTable` (Coding Projects)

- Columns: `ID | PROJECT | STACK | STATUS | YEAR`.
- Status badges strictly use `.ms-badge`:
  - `ACTIVE` → `data-tone="organic"` (Phthalo)
  - `EXPERIMENTAL` → `data-tone="signal"` (Oxblood)
  - `ARCHIVED` → neutral datum border
- Default surface for `/lab` is **Subterranean**; default surface for `/dossier` is **Daylight** (with `@media print` verified).
