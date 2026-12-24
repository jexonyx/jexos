// tools/agent-harness/core/gates/ship-proof-gate.mjs
// Control Archetypes 3 & 4 (Trajectory-Backed Verifiable Completion & Focused Forward-Pressure):
//  - On PreToolUse (`gh pr create` / `gnomon transition <id> done`): verifies typed DW-n assertions
//    (`cmd:`, `file:`, `subagent:`) via Port 2 (TranscriptReaderPort) and disk checks.
//  - On Stop:
//      1. Band 1 sacred allows: stopAlreadyContinued, user permission denial, or explicit escalation box.
//      2. Planning check: if `gnomon create` ran in this session, requires `task-reviewer` subagent after creation.
//      3. Implementation check: if `src/` or `public/` was edited, verifies `ms-audit` and `typecheck`
//         ran cleanly after the last edit, plus branch task's `before_merge` DW-n assertions.

import { execFileSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { readTranscript } from '../transcript-reader.ts';
import { GitLedgerStore } from '../tasks/git-ledger-store.ts';
import { checkDoneReadiness } from '../tasks/schema.ts';
import { extractTaskIdFromBranch } from './lineage-gate.mjs';

const ESCALATION_BOX_RE = /▶\s+(?:APPROVE|DECIDE|RUN|UNBLOCK)\b/;

function currentBranch(cwd) {
  try {
    return execFileSync('git', ['--no-optional-locks', '-C', cwd, 'branch', '--show-current'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return '';
  }
}

export function evaluateTaskAssertionsFromTranscript(task, summary, projectDir) {
  const missing = [];
  const lastEditSeq = summary.allToolCalls
    .filter((c) => {
      if (c.canonicalOp !== 'edit' && c.canonicalOp !== 'write') return false;
      const fp = String(c.filePath ?? '');
      if (!fp) return true;
      const rel = path.isAbsolute(fp) ? path.relative(projectDir, fp) : fp;
      // Ignore writes outside the repository (e.g. agent scratch/artifact files)
      return !rel.startsWith('..') && !path.isAbsolute(rel);
    })
    .reduce((max, c) => Math.max(max, c.seq), 0);

  for (const row of task.doneWhen ?? []) {
    if (row.when !== 'before_merge') continue;
    const { kind, target } = row.assert;

    if (kind === 'cmd') {
      const normalizedTarget = target.trim().replace(/\s+/g, ' ');
      const passed = summary.allToolCalls.some(
        (c) =>
          c.canonicalOp === 'shell' &&
          c.seq >= lastEditSeq &&
          !c.isError &&
          (c.exitCode === undefined || c.exitCode === 0) &&
          String(c.command ?? '')
            .replace(/\s+/g, ' ')
            .includes(normalizedTarget)
      );
      if (!passed) {
        missing.push(`${row.id}: command "${target}" has not exited 0 after the latest edit`);
      }
    } else if (kind === 'file') {
      const abs = path.resolve(projectDir, target);
      if (!existsSync(abs) || statSync(abs).size === 0) {
        missing.push(`${row.id}: required file "${target}" does not exist or is empty`);
      }
    } else if (kind === 'subagent') {
      const ran = summary.allSubagentCalls.some(
        (s) => s.subagentName === target && s.seq >= lastEditSeq
      );
      if (!ran) {
        missing.push(
          `${row.id}: required reviewer subagent "${target}" has not run after the latest edit`
        );
      }
    }
  }
  return missing;
}

export function evaluateShipProof(ctx, getBranch = currentBranch) {
  const projectDir = ctx.projectDir || ctx.cwd || process.cwd();
  const summary = ctx.transcriptPath ? readTranscript(ctx.transcriptPath) : null;

  // --- PreToolUse mode: guard `gh pr create` and `gnomon transition <id> done` ---
  if (ctx.event === 'pre_tool_use' && ctx.tool?.kind === 'shell' && ctx.tool.command) {
    const cmd = ctx.tool.command;

    // 1. `gnomon transition GNM-NNN done` — verify ledger readiness + live proof
    const transMatch = /\bgnomon(?:\.mjs)?\s+transition\s+(GNM-\d{3,})\s+done\b/.exec(cmd);
    if (transMatch && !/--override-reason\b/.test(cmd)) {
      const taskId = transMatch[1];
      const store = new GitLedgerStore(projectDir);
      const task = store.getTask(taskId);
      if (task) {
        const readiness = checkDoneReadiness(task, store.listAllTasks());
        if (!readiness.ok) {
          return {
            decision: 'deny',
            reason: `Ship-proof gate blocked closing ${taskId}:\n${readiness.errors.map((e) => `- ${e}`).join('\n')}`,
          };
        }
      }
    }

    // 2. `gh pr create` — verify task exists, is not epic/done, and before_merge DW-n assertions passed
    if (/\bgh\s+pr\s+create\b/.test(cmd)) {
      const branch = getBranch(ctx.cwd || projectDir);
      const taskId = extractTaskIdFromBranch(branch);
      if (taskId) {
        const store = new GitLedgerStore(projectDir);
        if (store.isInitialized()) {
          const task = store.getTask(taskId);
          if (!task) {
            return {
              decision: 'deny',
              reason: `Ship-proof gate: branch "${branch}" references ${taskId}, which does not exist in gnomon-ledger.`,
            };
          }
          if (task.type === 'epic') {
            return {
              decision: 'deny',
              reason: `Ship-proof gate: ${taskId} is an Epic; PRs must bind to an executable child task.`,
            };
          }
          if (task.status === 'done' || task.status === 'canceled') {
            return {
              decision: 'deny',
              reason: `Ship-proof gate: ${taskId} is already "${task.status}".`,
            };
          }
          const hasPostDeploy = task.doneWhen.some((r) => r.when === 'after_deploy');
          if (hasPostDeploy && new RegExp(`Closes\\s+${taskId}\\b`, 'i').test(cmd)) {
            return {
              decision: 'deny',
              reason: `Ship-proof gate: ${taskId} has after_deploy DW-n checks; use "Refs ${taskId}" instead of "Closes ${taskId}".`,
            };
          }
          if (summary) {
            const missing = evaluateTaskAssertionsFromTranscript(task, summary, projectDir);
            if (missing.length > 0) {
              return {
                decision: 'deny',
                reason: `Ship-proof gate: unsatisfied before_merge assertions for ${taskId}:\n${missing.map((m) => `- ${m}`).join('\n')}`,
              };
            }
          }
        }
      }
    }

    return { decision: 'allow' };
  }

  // --- Stop mode: Band 1 safety allows + planning/implementation verification ---
  if (ctx.event === 'stop') {
    if (ctx.stopAlreadyContinued) return { decision: 'allow' };
    if (!summary) return { decision: 'allow' };
    if (summary.lastTurnUserDenied) return { decision: 'allow' };
    if (ESCALATION_BOX_RE.test(summary.lastAssistantText)) return { decision: 'allow' };

    // Check A: Planning session created GNM-NNN tasks without invoking `task-reviewer`
    const createCalls = summary.allToolCalls.filter(
      (c) =>
        c.canonicalOp === 'shell' &&
        !c.isError &&
        /\bgnomon(?:\.mjs)?\s+create\b/.test(c.command ?? '')
    );
    if (createCalls.length > 0) {
      const createdIds = [];
      for (const c of createCalls) {
        const m = /\b(GNM-\d{3,})\b/.exec(c.output);
        if (m) createdIds.push({ id: m[1], seq: c.seq });
      }
      const unreviewed = createdIds.filter(
        ({ id, seq }) =>
          !summary.allSubagentCalls.some(
            (s) =>
              s.subagentName === 'task-reviewer' &&
              s.seq > seq &&
              new RegExp(`\\b${id}\\b`).test(s.prompt)
          )
      );
      if (unreviewed.length > 0) {
        return {
          decision: 'block_stop',
          reason: `Planning gate: newly created task(s) ${unreviewed.map((u) => u.id).join(', ')} have not been reviewed by the read-only \`task-reviewer\` subagent. Invoke \`task-reviewer\` and record the review before finishing.`,
        };
      }
    }

    // Check B: Implementation session edited site source files without running ms-audit / typecheck afterward
    const siteEdits = summary.allToolCalls.filter((c) => {
      if (c.canonicalOp !== 'edit' && c.canonicalOp !== 'write') return false;
      const fp = String(c.filePath ?? '');
      const rel = path.isAbsolute(fp) ? path.relative(projectDir, fp).replaceAll('\\', '/') : fp;
      return rel.startsWith('src/') || rel.startsWith('public/') || rel === 'astro.config.mjs';
    });

    if (siteEdits.length > 0) {
      const lastEditSeq = siteEdits.at(-1).seq;
      const ranAfter = (needle) =>
        summary.allToolCalls.some(
          (c) =>
            c.canonicalOp === 'shell' &&
            c.seq > lastEditSeq &&
            !c.isError &&
            (c.exitCode === undefined || c.exitCode === 0) &&
            String(c.command ?? '').includes(needle)
        );

      const missingChecks = [];
      if (!ranAfter('ms-audit')) missingChecks.push('pnpm ms-audit');
      if (!ranAfter('typecheck')) missingChecks.push('pnpm typecheck');

      if (missingChecks.length > 0) {
        return {
          decision: 'block_stop',
          reason: `Ship-proof gate: site files were edited without running ${missingChecks.join(' and ')} after the final edit. Run the missing check(s) before stopping.`,
        };
      }
    }
  }

  return { decision: 'allow' };
}

export default {
  id: 'ship-proof-gate',
  failClosed: true,
  handle: (ctx) => evaluateShipProof(ctx),
};
