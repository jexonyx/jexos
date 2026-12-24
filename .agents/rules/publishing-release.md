---
trigger: model_decision
description: "Activate when planning GNM tasks, opening pull requests, publishing monographs, or running Cloudflare lockdown or release verification workflows."
---

# Planning, Publishing & Release Runbook

## 1. Planning Session (`/jexos-task`)

1. Inspect active work (`pnpm gnomon list` and `pnpm gnomon next`).
2. Author structured JSON task spec(s) with bounded `scope`, explicit `nonGoals`, and typed `doneWhen` assertions (`cmd:`, `file:`, `subagent:`, `live:`).
3. Create via `pnpm gnomon create --stdin` and link dependencies (`pnpm gnomon link`).
4. Invoke the **`task-reviewer`** subagent on every created task, fix any findings, and record approval (`pnpm gnomon review GNM-NNN --verdict APPROVED`).
5. Sync ledger (`pnpm gnomon sync`).

## 2. Implementation & PR Session (`/jexos-next` -> `/jexos-pr`)

1. Pick the top unblocked task (`pnpm gnomon next`), transition it (`pnpm gnomon transition GNM-NNN in_progress`), and branch `gnm-<n>/<kebab-slug>` from `origin/main`.
2. Implement strictly within `scope`. Run `pnpm generate:brand` if published monographs, tokens, or brand SVGs changed.
3. Run deterministic verification suite: `pnpm format:check`, `pnpm ms-audit`, `pnpm verify:integrity`, `pnpm typecheck`, `pnpm build`, `pnpm verify:visual`, `pnpm harness:check`.
4. Run applicable semantic reviewers (`editorial-red-pen`, `surface-critic`).
5. Record satisfied `before_merge` proofs (`pnpm gnomon prove GNM-NNN --dw DW-n --evidence "..."`).
6. Commit with `GNM-NNN: <imperative summary>` (Prettier formats staged files automatically), push branch, open PR with title `GNM-NNN: <summary>`, a filled `## Proof` table, and `Closes GNM-NNN` (or `Refs GNM-NNN` if any `after_deploy` row exists), and queue auto-merge (`gh pr merge --auto --squash`).
7. Transition task to `in_review` and sync ledger (`pnpm gnomon sync`). Once `PR Gate` passes, GitHub automatically squash-merges into `main` and triggers `.github/workflows/release.yml`.

## 3. Post-Merge Release & Phase B Closeout

- Merging to `main` triggers `.github/workflows/release.yml`: deploys `jexos.io`, runs `pnpm verify:live`, and stamps deploy evidence on `gnomon-ledger`.
- For `Refs GNM-NNN` tasks, verify remaining `after_deploy` `DW-n` rows live, record proof (`pnpm gnomon prove`), then transition to `done`.
