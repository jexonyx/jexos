---
name: ms-monograph-composer
description: >
  Draft, structure, or format long-form technical monographs and short-form
  dispatches in Marrowstone editorial grammar (interleaved prose,
  MarginNotes, CodeSlabs, EquationSlabs, and SpecimenChambers).
---

# Marrowstone — Monograph & Dispatch Composer (`ms-monograph-composer`)

## Purpose

Format natural language, code, LaTeX math, and interactive diagram hooks into clean MDX/HTML that embodies **The Voice of the Archive, Pulse of the Future**.

---

## Editorial Voice Rules

- **Tone:** High-conviction, unhurried, precise, systems-engineered. Think _1974 technical institute publishing from 2040_.
- **Banned Copy:** No exclamation marks, no hype buzzwords ("game-changing", "revolutionary", "dive in"), no "Welcome to my digital garden", no meta-announcements ("In this post, I will explain...").
- **Openings:** Lead directly with the thesis or architectural tension in sentence one.

---

## Structural Rhythm (Interleaved Content Grammar)

1. **Specimen Frontmatter (Required):**
   Every monograph must declare `idCode` (e.g., `MONO-004`), `title`, `subtitle`, `pubDate`, `status` (`PUBLISHED | DRAFT | WORKING_SPEC`), and `readTime`.
2. **Prose (`6 cols / ~66ch`):**
   Keep paragraphs tight (3–5 lines). Use `STIX Two Text` H2s for major conceptual shifts.
3. **Sidenotes (`MarginNote`):**
   Move tangential caveats, citations, and implementation footnotes out of the main flow into numbered right-rail `MarginNote` blocks (`NOTE // 01`).
4. **Invariants (`AxiomCallout`):**
   Extract core engineering laws or hard warnings into `.ms-axiom` (Phthalo left border) or `.ms-axiom[data-tone="signal"]` (Oxblood left border).
5. **Code & Math (`8 cols`):**
   - Wrap code in `CodeSlab` with explicit `LANG` and `FILE PATH` headers.
   - Use standard KaTeX display math (`$$ ... $$`) for formal relationships, paired with a brief plain-language intuition immediately below.
6. **Interactive Diagrams (`10–12 cols`):**
   Insert at most **one** `<SpecimenChamber client:visible ... />` per major section to anchor the most abstract concept. Always pair it with a 1-sentence prompt telling the reader what to perturb (e.g., _"Unlock the gate and raise entropy above 0.70 to observe boundary breach."_).

### Deep Proofs & Citations (`CantileveredSlab`)

- Use flat `MarginNote` for brief 1–3 sentence editorial remarks.
- Use `SlabCitation` (`[REF-01]`) + `CantileveredMarginRail` whenever a citation requires dense supporting evidence (lock-file snippets, policy rules, evaluation JSON, or formal lemmas) that would clutter the 66ch prose column.
- Always pair every `SlabCitation` with an `<InlineSlabSlot />` beneath its paragraph so `FLAT INLINE` mode degrades seamlessly.
