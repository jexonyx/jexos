---
name: jexos-next
description: >
  Select the highest-priority unblocked GNM-NNN task from gnomon-ledger, create
  its gnm-N/kebab-slug feature branch off origin/main, and hydrate forward-pressure
  context before implementation begins.
---

# Gnomon Next Task Launcher (`jexos-next`)

## Purpose

Start a clean, single-task implementation session hydrated directly from the verified `gnomon-ledger` specification.

---

## Execution Steps

1. **Rank Unblocked Ready Tasks:**
   Run `pnpm gnomon next` to list unblocked `ready` tasks ordered by priority, blocking chain depth, and ID.
2. **Inspect the Selected Task:**
   Run `pnpm gnomon show <GNM-NNN> --context` to load `Scope`, `Non-goals`, `Why`, `What`, and every `DW-n` assertion into working memory.
3. **Transition & Branch Cleanly:**
   - Run `pnpm gnomon transition <GNM-NNN> in_progress`
   - Fetch latest trunk and branch off `origin/main` using lowercase kebab-case:
     ```bash
     git fetch origin main
     git checkout -b gnm-014/short-kebab-slug origin/main
     ```
4. **Execute Strictly Within Scope:**
   - Respect `scope` and `nonGoals`.
   - Fix any immediate `PostToolUse` `MS-AUD-*` or `site-integrity` diagnostics.
   - When finished, hand off to the `jexos-pr` skill to prove `DW-n` rows and raise the PR.
