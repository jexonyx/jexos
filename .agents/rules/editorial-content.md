---
trigger: glob
globs: "src/content/**, src/data/**, src/pages/rss.xml.ts, src/pages/monographs/**"
---

# Editorial Voice, Monographs & Syndication Rules

Applies to `src/content/**`, `src/data/**`, `src/pages/rss.xml.ts`, and `src/pages/monographs/**`.

## Voice of the Archive

- High-conviction, unhurried, precise, systems-engineered (_1974 research institute publishing from 2040_).
- **Banned:** Exclamation marks, hype buzzwords (_"game-changing"_, _"revolutionary"_, _"dive in"_, _"unlock"_), _"Welcome to my digital garden"_, and meta-announcements (_"In this post, I will explain..."_).
- Open directly with the architectural thesis or structural tension in sentence one. Keep prose paragraphs tight (3–5 lines, `66ch` measure).

## Monograph Frontmatter & Assets

- Required schema (`src/content.config.ts`): `idCode` (`MONO-NNN`, sequential and unique), `title`, `subtitle`, `pubDate`, `status` (`PUBLISHED | DRAFT | WORKING_SPEC`), `readTime`, `domain`, `tags`, `interactiveFallbackNote`.
- Every non-`DRAFT` monograph must have a generated OG card at `public/og/monographs/<slug>.png` produced via `pnpm generate:brand`.
- `DRAFT` monographs must never syndicate into `/rss.xml` (verified by `pnpm verify:integrity`).
- Pair every `SpecimenChamber` with a 1-sentence perturbation prompt and a descriptive `interactiveFallbackNote`.
- Pair every `SlabCitation` with an `<InlineSlabSlot />` beneath its paragraph for flat-inline and print degradation.

## Dossier & Lab Ledgers

- `LedgerRow` impact statements must name the system, state the architectural mechanism, and state a measurable outcome — zero generic resume fluff.
- Always run the **`editorial-red-pen`** subagent on prose diffs before opening a PR.
