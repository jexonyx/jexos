// tools/agent-harness/core/gates/format-on-commit.mjs
// Control Archetype 5: Worktree-aware pre-commit Prettier formatter (including prettier-plugin-astro).
// Resolves Prettier from active worktree or main repo via `--git-common-dir` and re-stages formatted files.

import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

export function formatStagedBeforeCommit(command, defaultCwd = process.cwd()) {
  if (!/\bgit\b(?:\s+-\S+(?:\s+\S+)?)*\s+commit\b/.test(command)) return { formatted: 0 };
  if (/(?:^|\s)--no-verify(?:\s|$)/.test(command)) return { formatted: 0 };

  const dashC = /\bgit\s+-C\s+([^\s]+)\s+commit\b/.exec(command);
  const worktreeDir = dashC
    ? path.resolve(defaultCwd, dashC[1].replace(/^['"]|['"]$/g, ''))
    : defaultCwd;

  const staged = execFileSync(
    'git',
    [
      '--no-optional-locks',
      '-C',
      worktreeDir,
      'diff',
      '--cached',
      '--name-only',
      '--diff-filter=ACMR',
    ],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
  )
    .split('\n')
    .map((f) => f.trim())
    .filter(Boolean);

  if (staged.length === 0) return { formatted: 0 };

  let prettierBin = path.resolve(worktreeDir, 'node_modules/.bin/prettier');
  if (!existsSync(prettierBin)) {
    const commonGitDir = execFileSync(
      'git',
      ['--no-optional-locks', '-C', worktreeDir, 'rev-parse', '--git-common-dir'],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
    ).trim();
    const mainWorktreeRoot = path.dirname(path.resolve(worktreeDir, commonGitDir));
    prettierBin = path.resolve(mainWorktreeRoot, 'node_modules/.bin/prettier');
  }
  if (!existsSync(prettierBin)) return { formatted: 0 };

  execFileSync(prettierBin, ['--write', '--ignore-unknown', ...staged], {
    cwd: worktreeDir,
    stdio: 'pipe',
  });
  execFileSync('git', ['-C', worktreeDir, 'add', '--', ...staged], { stdio: 'pipe' });
  return { formatted: staged.length };
}

export default {
  id: 'format-on-commit',
  failClosed: false,
  handle: (ctx) => {
    if (ctx.tool?.kind !== 'shell' || !ctx.tool.command) return { decision: 'allow' };
    try {
      const res = formatStagedBeforeCommit(ctx.tool.command, ctx.cwd || ctx.projectDir);
      if (res.formatted > 0) {
        return {
          decision: 'allow',
          injectSystemMessage: `format-on-commit: formatted and re-staged ${res.formatted} file(s) with Prettier.`,
        };
      }
    } catch {
      // Never block commit on formatter miss; format:check still enforces in CI
    }
    return { decision: 'allow' };
  },
};
