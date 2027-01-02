---
name: jexos-next
description: >
  Select the highest-priority unblocked GNM-NNN task from gnomon-ledger, isolate
  its gnm-N/kebab-slug branch in a dedicated sibling git worktree off
  origin/main, and hydrate forward-pressure context before implementation begins.
---

# Gnomon Next Task Launcher (`jexos-next`)

## Purpose

Start a clean, isolated single-task implementation session hydrated directly from the verified `gnomon-ledger` specification while keeping the primary checkout parked on `main`.

---

## Execution Steps

1. **Rank Unblocked Ready Tasks:**
   Run `pnpm gnomon next` to list unblocked `ready` tasks ordered by priority, blocking chain depth, and ID.
2. **Inspect the Selected Task:**
   Run `pnpm gnomon show <GNM-NNN> --context` to load `Scope`, `Non-goals`, `Why`, `What`, and every `DW-n` assertion into working memory.
3. **Transition & Isolate in a Dedicated Worktree:**
   - Keep the primary repository checkout parked on `main`.
   - Run `pnpm gnomon transition <GNM-NNN> in_progress`
   - Fetch latest trunk, create a sibling worktree with a lowercase kebab-case branch off `origin/main`, and bootstrap dependencies:
     ```bash
     git fetch origin main
     git worktree add -b gnm-NNN/<slug> ../jexos-wt/gnm-NNN origin/main
     pnpm --dir ../jexos-wt/gnm-NNN install --frozen-lockfile
     ```
   - Open and run the implementation session directly inside `../jexos-wt/gnm-NNN` (never edit a sibling worktree from the primary checkout, so `task-context-inject`, `lineage-gate`, and `ship-proof-gate` bind to the worktree's `projectDir` and branch).
4. **Execute Strictly Within Scope:**
   - Respect `scope` and `nonGoals`.
   - Fix any immediate `PostToolUse` `MS-AUD-*` or `site-integrity` diagnostics.
   - When finished, hand off to the `jexos-pr` skill inside that worktree to prove `DW-n` rows, raise the PR, and clean up the worktree after merge.
