// tools/agent-harness/core/gates/ledger-guard.mjs
// Protects the sharded `gnomon-ledger` orphan branch against raw Git manipulation and
// protects compiled dual-driver harness outputs against direct hand-edits without explicit override.

import path from 'node:path';

const LEDGER_BRANCH = process.env.GNOMON_LEDGER_BRANCH || 'gnomon-ledger';

const GENERATED_HARNESS_PATHS = new Set([
  'CLAUDE.md',
  'GEMINI.md',
  '.claude/settings.json',
  '.agents/skills.json',
  '.agents/permissions.json',
  '.agents/plugins/gnomon-harness/plugin.json',
  '.agents/plugins/gnomon-harness/hooks.json',
]);

const GENERATED_PREFIXES = ['.agents/rules/', '.agents/agents/', '.claude/agents/'];

function isGeneratedHarnessPath(relPath) {
  const norm = relPath.replaceAll('\\', '/').replace(/^\.\//, '');
  if (GENERATED_HARNESS_PATHS.has(norm)) return true;
  return GENERATED_PREFIXES.some((p) => norm.startsWith(p));
}

export function evaluateLedgerGuard(ctx) {
  // 1. Protect compiled harness surfaces from direct Write/Edit
  if ((ctx.tool?.kind === 'write' || ctx.tool?.kind === 'edit') && ctx.tool.filePath) {
    const projectDir = ctx.projectDir || ctx.cwd || process.cwd();
    const rel = path.isAbsolute(ctx.tool.filePath)
      ? path.relative(projectDir, ctx.tool.filePath)
      : ctx.tool.filePath;
    if (isGeneratedHarnessPath(rel) && process.env.GNOMON_ALLOW_DIRECT_EDIT !== '1') {
      return {
        decision: 'deny',
        reason: `Ledger/Harness guard: "${rel}" is a compiled artifact. Edit the canonical source under tools/agent-harness/{shards,manifests,prompts}/ and run \`pnpm harness:compile\` (or set GNOMON_ALLOW_DIRECT_EDIT=1).`,
      };
    }
    return { decision: 'allow' };
  }

  // 2. Protect the orphan `gnomon-ledger` ref from raw Git commands and gate --override-reason
  if (ctx.tool?.kind === 'shell' && ctx.tool.command) {
    const cmd = ctx.tool.command;
    const isGnomonCli = /\b(?:pnpm\s+gnomon|gnomon\.mjs)\b/.test(cmd);

    if (isGnomonCli) {
      // Escalate explicit proof-gate overrides to interactive human `ask`
      if (/\btransition\b/.test(cmd) && /--override-reason\b/.test(cmd)) {
        return {
          decision: 'ask',
          reason: [
            'Action: Override gnomon task transition proof gate',
            `Target: ${cmd.slice(0, 120)}`,
            'Blast Radius: Transitions a GNM task without automated DW-n proof verification (recorded permanently in task history[])',
            'Checked: Confirm override rationale is justified before approving',
          ].join('\n'),
        };
      }
      return { decision: 'allow' };
    }

    const escaped = LEDGER_BRANCH.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const mentionsLedger = new RegExp(`\\b${escaped}\\b`).test(cmd);
    if (!mentionsLedger) return { decision: 'allow' };

    // Allow read-only inspection via `git show` / `git log` / `git ls-tree` / `git rev-parse` / `git fetch`
    const isReadOnlyGit = new RegExp(
      `^\\s*git\\b(?:\\s+--no-optional-locks|\\s+-C\\s+\\S+)*\\s+(?:show|log|ls-tree|rev-parse|fetch)\\b`
    ).test(cmd);

    if (isReadOnlyGit) return { decision: 'allow' };

    // Any mutating raw git operation mentioning gnomon-ledger (checkout, switch, worktree, update-ref, commit-tree, push, branch -D/-f, reset)
    const isMutatingGit =
      /\bgit\b[\s\S]*\b(?:checkout|switch|worktree|update-ref|commit-tree|fast-import|branch\s+-[dDfFmM]|push|reset|rebase|merge|cherry-pick)\b/.test(
        cmd
      );
    if (isMutatingGit) {
      return {
        decision: 'deny',
        reason: `Ledger guard: Direct raw Git mutation of "${LEDGER_BRANCH}" is prohibited. Use the programmatic CLI (\`pnpm gnomon create|link|prove|transition|sync\`) so schema, sharding, DAG acyclicity, and proof invariants are preserved.`,
      };
    }
  }

  return { decision: 'allow' };
}

export default {
  id: 'ledger-guard',
  failClosed: true,
  handle: (ctx) => evaluateLedgerGuard(ctx),
};
