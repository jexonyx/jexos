## 4. `gnomon` Task Lifecycle & Contribution Controls

Planning and implementation sessions are explicitly decoupled through the sharded orphan Git ledger branch **`gnomon-ledger`** accessed strictly via **`pnpm gnomon <command>`**:

- **Never touch `gnomon-ledger` with raw Git commands** (`git checkout gnomon-ledger`, `git update-ref`, etc. are hard-denied by `ledger-guard`). All task reads and mutations go through `pnpm gnomon`.
- **Planning Sessions (`/jexos-task`):** Break work into atomic `GNM-NNN` tasks with concrete `why`, `what`, `scope[]`, `nonGoals[]`, and typed, machine-assertable `doneWhen` rows (`cmd:`, `file:`, `subagent:`, `live:`, `manual:`). Every newly created task must pass the read-only **`task-reviewer`** subagent before ending the turn.
- **Implementation Sessions (`/jexos-next` → `/jexos-pr`):**
  1. Keep the primary checkout parked on `main`. Claim an unblocked `ready` task (`pnpm gnomon next`), transition it (`pnpm gnomon transition GNM-<n> in_progress`), create an isolated sibling worktree (`git worktree add -b gnm-<n>/<kebab-slug> ../jexos-wt/gnm-<n> origin/main`), bootstrap dependencies (`pnpm install --frozen-lockfile`), and open/run the implementation session inside that worktree so hooks bind to its `projectDir`.
  2. Never commit or push directly to `main`, and never edit a sibling worktree from the primary checkout.
  3. Commit messages must begin with `GNM-<n>: <imperative summary>` (e.g., `GNM-014: add standalone auditor`). Never use `--no-verify`.
  4. Record proofs for satisfied `DW-n` rows (`pnpm gnomon prove GNM-<n> --dw DW-1 --evidence "..."`).
  5. Open PRs with title `GNM-<n>: <summary>`, a filled `## Proof` table, and a single directive:
     - `Closes GNM-<n>` when **all** `DW-n` rows are `before_merge`
     - `Refs GNM-<n>` when **any** `DW-n` row is `after_deploy` (`live:` check)
  6. After merge (and Phase B closeout for `Refs` tasks), clean up from the primary checkout via `git worktree remove ../jexos-wt/gnm-<n>`.
- **Merge-Driven Releases & Local Live Verification:** Local `cf deploy` and `pnpm deploy` are **hard-denied**. Merging a green PR into `main` triggers `.github/workflows/release.yml`, which deploys `jexos.io` and stamps `deployed` onto `gnomon-ledger`. Immediately after raising/queuing a PR, launch the background watcher (`node tools/agent-harness/bin/gnomon-watch-release.mjs <pr>`) prompted by the `pr-release-watch` hook so the local session tracks merge + `release.yml`, runs `pnpm verify:live --url https://jexos.io` locally, and records Phase B `DW-n` proofs (or fixes any failure directly).
- **Cloudflare Lockdown Operations:** `pnpm lockdown:bots` and `pnpm lockdown:previews` require interactive human confirmation (`ask`) and 3-way policy alignment across `public/robots.txt`, `public/_headers`, and `scripts/waf-preview-allowlist.json`.
- **Semantic Reviewer Subagents:** Invoke `editorial-red-pen` after prose edits (`src/content/`, `src/data/`), `surface-critic` after `SpecimenChamber` / layout edits, and `task-reviewer` after creating `GNM-NNN` tasks.
