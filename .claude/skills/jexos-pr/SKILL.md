---
name: jexos-pr
description: >
  Verify all before-merge DW-n assertions, run semantic reviewer subagents,
  record proofs on gnomon-ledger, and open a lineage-compliant pull request
  that triggers GitHub CI and merge-driven Cloudflare release.
---

# Gnomon PR & Proof Submission (`jexos-pr`)

## Purpose

Ensure every pull request landing on `main` carries complete deterministic proofs, passes fresh-context semantic review, and cleanly hands off release to `.github/workflows/release.yml`.

---

## Pre-PR Verification Protocol

1. **Confirm Worktree, Branch & Task Context:**
   Verify the session is running inside the task's dedicated worktree (`../jexos-wt/gnm-NNN`) on a branch matching `gnm-<n>/<kebab-slug>` and inspect `pnpm gnomon show <GNM-NNN> --context`.
2. **Regenerate Derived Assets (if needed):**
   If tokens, brand SVGs, or published monograph frontmatter changed, run `pnpm generate:brand`.
3. **Run Full Deterministic Verification Suite:**
   ```bash
   pnpm format:check
   pnpm ms-audit
   pnpm verify:integrity
   pnpm typecheck
   pnpm build
   pnpm verify:visual
   pnpm harness:check
   pnpm gnomon verify
   ```
4. **Run Required Semantic Reviewer Subagents:**
   - Prose / monograph / dossier / lab changes → invoke **`editorial-red-pen`** until `APPROVED`.
   - `SpecimenChamber` / UI layout changes → invoke **`surface-critic`** until `APPROVED`.
5. **Record Proofs on `gnomon-ledger`:**
   For every satisfied `before_merge` `DW-n` row:
   ```bash
   pnpm gnomon prove <GNM-NNN> --dw DW-1 --evidence "pnpm ms-audit exited 0 (0 blockers)"
   ```
6. **Commit & Open PR:**
   - Commit with `GNM-NNN: <imperative summary>` (Prettier formats staged files automatically via pre-commit hook).
   - Push branch (`git push -u origin <branch>`).
   - Determine directive:
     - Use **`Closes GNM-NNN`** only if **zero** `DW-n` rows have `when: "after_deploy"`.
     - Use **`Refs GNM-NNN`** if **any** `DW-n` row has `when: "after_deploy"`.
   - Open PR with title `GNM-NNN: <summary>`, the single directive line, and a filled `## Proof` Markdown table (`| ID | Check | Proof |`).
   - Queue squash auto-merge immediately (`gh pr merge --auto --squash`) so GitHub merges automatically as soon as `PR Gate` passes.
   - Transition task (`pnpm gnomon transition <GNM-NNN> in_review`) and sync (`pnpm gnomon sync`).
7. **Watch Release & Run Local Live Verification:**
   - Never run local `cf deploy`. Merging to `main` triggers `.github/workflows/release.yml`, which deploys `jexos.io` and stamps `deployed` onto `gnomon-ledger` (`--live-ok false` for `Refs` tasks).
   - Immediately launch the background watcher (`node tools/agent-harness/bin/gnomon-watch-release.mjs <pr-number>`) prompted by `pr-release-watch`. It polls PR CI/merge, waits for `release.yml`, and runs `pnpm verify:live --url https://jexos.io` locally.
   - When the watcher exits `0` (`LIVE_VERIFIED`), run `pnpm gnomon sync --no-push`, record the `after_deploy` `DW-n` proof (`pnpm gnomon prove`), transition `<GNM-NNN>` to `done`, and `pnpm gnomon sync`. If the watcher exits non-zero, diagnose and fix directly in this session.
8. **Remove Finished Worktree:**
   - Once the PR is merged (and after Phase B live verification completes for `Refs` tasks), switch back to the primary checkout (parked on `main`) and remove the task worktree:
     ```bash
     git worktree remove ../jexos-wt/gnm-NNN
     git worktree prune
     ```
