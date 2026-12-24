// tools/agent-harness/core/gates/task-context-inject.mjs
// SessionStart & PromptSubmit (PreInvocation#0) hook:
// Detects current branch's GNM-NNN task ID, reads its sharded JSON from `gnomon-ledger` in <10ms,
// and injects Scope, Non-goals, and open DW-n acceptance criteria into forward-pressure context.

import { execFileSync } from 'node:child_process';
import { GitLedgerStore } from '../tasks/git-ledger-store.ts';
import { formatForwardPressureContext } from '../tasks/schema.ts';
import { extractTaskIdFromBranch } from './lineage-gate.mjs';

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

export function buildTaskContextMessage(projectDir, cwd) {
  const branch = currentBranch(cwd || projectDir);
  const taskId = extractTaskIdFromBranch(branch);
  if (!taskId) return null;

  const store = new GitLedgerStore(projectDir);
  if (!store.isInitialized()) return null;
  const task = store.getTask(taskId);
  if (!task) {
    return `[GNOMON WARNING] Current branch "${branch}" references ${taskId}, which does not exist in gnomon-ledger. Verify with \`pnpm gnomon list\`.`;
  }
  return formatForwardPressureContext(task, store.listAllTasks());
}

export default {
  id: 'task-context-inject',
  failClosed: false,
  handle: (ctx) => {
    const msg = buildTaskContextMessage(ctx.projectDir || ctx.cwd, ctx.cwd || ctx.projectDir);
    if (!msg) return { decision: 'allow' };
    return {
      decision: 'allow',
      injectSystemMessage: msg,
    };
  },
};
