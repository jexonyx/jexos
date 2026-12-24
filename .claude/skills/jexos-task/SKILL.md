---
name: jexos-task
description: >
  Plan, specify, validate, and file schema-enforced GNM-NNN tasks on the sharded
  gnomon-ledger branch with assertable DW-n acceptance criteria and task-reviewer
  sign-off. Use during planning or architecture sessions before writing code.
---

# Gnomon Task Planner (`jexos-task`)

## Purpose

Decouple architecture and planning sessions from implementation sessions by producing atomic, self-contained `GNM-NNN` task specifications on `gnomon-ledger`.

---

## Mandatory 5-Step Planning Protocol

1. **Survey Existing Work:**
   Run `pnpm gnomon list` and `pnpm gnomon next` so you never duplicate an active task or miss an upstream dependency.
2. **Design Bounded, Assertable Specs:**
   Every executable task must declare:
   - `title`, `type` (`task | monograph | artifact | ui | infra | harness`), `surface` (`editorial | marrowstone-ui | specimen | cloudflare | harness | core`), `priority` (`1..5`)
   - `scope`: exact file/directory globs this task is authorized to touch
   - `nonGoals`: explicit negative constraints
   - `why` & `what`: clear architectural rationale and bounded implementation spec
   - `doneWhen`: typed, machine-assertable `DW-n` rows:
     - `cmd: pnpm ms-audit` / `cmd: pnpm verify:integrity` / `cmd: pnpm typecheck` / `cmd: pnpm build` / `cmd: pnpm verify:visual`
     - `file: public/og/monographs/<slug>.png`
     - `subagent: editorial-red-pen` / `subagent: surface-critic`
     - `live: https://jexos.io/...` with `when: "after_deploy"` whenever live routes, headers, robots, or published monographs change
     - `manual: ...` only when automation is impossible
3. **Create & Link via CLI Only:**
   - Never touch `gnomon-ledger` with raw Git commands.
   - Pipe JSON into `pnpm gnomon create --stdin` (or `--file`).
   - Add dependency edges via `pnpm gnomon link <GNM-A> blocks|dependent|relates <GNM-B> --reason "..."`.
4. **Mandatory Semantic Review (`task-reviewer`):**
   - Invoke the **`task-reviewer`** subagent on every created `GNM-NNN` task.
   - Fix any `FINDINGS` before ending the session, then record approval via `pnpm gnomon review <GNM-NNN> --verdict APPROVED`.
5. **Verify & Sync:**
   Run `pnpm gnomon verify` (and `pnpm gnomon sync` when connected to `origin`).
