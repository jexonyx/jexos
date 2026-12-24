#!/usr/bin/env node
// tools/agent-harness/bin/gnomon.mjs
// Unified CLI for the JEXOS / Marrowstone Hexagonal Engineering Harness (`pnpm gnomon <command>`).

import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runTaskCommand } from '../core/tasks/gnomon-cli.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '../../..');

const TASK_SUBCOMMANDS = new Set([
  'init',
  'create',
  'update',
  'show',
  'list',
  'next',
  'link',
  'prove',
  'review',
  'transition',
  'record-deploy',
  'verify',
  'board',
  'sync',
]);

function usage() {
  process.stdout.write(`gnomon — JEXOS Calibrated Stewardship & Hexagonal Harness CLI

Task Ledger Commands (sharded orphan branch: gnomon-ledger):
  gnomon init                                      Initialize gnomon-ledger orphan branch
  gnomon create --file <spec.json> | --stdin       Create schema-validated GNM-NNN task
  gnomon show <GNM-NNN> [--json|--context]         Inspect task or forward-pressure context
  gnomon list [--status <st>] [--unblocked] [--all] List active (or all) tasks
  gnomon next [--limit N] [--json]                 Rank next unblocked ready tasks
  gnomon link <GNM-A> <blocks|dependent|relates> <GNM-B> --reason "..."
  gnomon prove <GNM-NNN> --dw DW-n --evidence "..." [--defer GNM-MMM]
  gnomon review <GNM-NNN> --verdict APPROVED|FINDINGS [--by task-reviewer]
  gnomon transition <GNM-NNN> <status> [--override-reason "..."]
  gnomon record-deploy <GNM-NNN> --sha <sha> [--directive closes|refs] [--run-url <url>]
  gnomon verify [--json]                           Audit ledger DAG, schema, and done proofs
  gnomon board                                     Print Markdown ledger board
  gnomon sync [--no-push]                          Fetch, merge sharded tasks, rebuild indexes, push

Harness & Site Governance Shortcuts:
  gnomon audit [args...]                           Run Marrowstone contract auditor (MS-AUD-001..012)
  gnomon integrity [args...]                       Run OG, token, RSS, and 3-way lockdown audit
  gnomon harness [--write|--check]                 Compile or verify dual-driver agent surfaces
  gnomon live [--url https://jexos.io]             Run post-deploy live route/header/OG verification
`);
}

function forwardScript(relPath, args) {
  const abs = path.resolve(REPO_ROOT, relPath);
  const res = spawnSync(process.execPath, [abs, ...args], { cwd: REPO_ROOT, stdio: 'inherit' });
  process.exit(res.status ?? 1);
}

const [sub, ...rest] = process.argv.slice(2);
if (!sub || sub === '--help' || sub === '-h') {
  usage();
  process.exit(0);
}

if (TASK_SUBCOMMANDS.has(sub)) {
  const result = runTaskCommand(REPO_ROOT, sub, rest);
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  process.exit(result.exitCode);
}

if (sub === 'audit') forwardScript('tools/agent-harness/core/gates/marrowstone-audit.mjs', rest);
if (sub === 'integrity') forwardScript('tools/agent-harness/core/gates/site-integrity.mjs', rest);
if (sub === 'harness') forwardScript('tools/agent-harness/core/compile-all.mjs', rest);
if (sub === 'live') forwardScript('scripts/verify-live.mjs', rest);

process.stderr.write(`gnomon: unknown command "${sub}". Run "pnpm gnomon --help".\n`);
process.exit(2);
