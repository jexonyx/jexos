// tools/agent-harness/core/gates/lineage-gate.mjs
// Control Archetype 1: Enforces GNM-NNN branch naming (`gnm-014/kebab-slug`),
// protects `main` from direct commits/pushes, and allows local `worktree-*` grace until `gh pr create`.

import { execFileSync } from 'node:child_process';

const DEFAULT_BRANCH = process.env.DEFAULT_BRANCH || 'main';
export const BRANCH_RE = /^gnm-\d{3,}\/[a-z0-9]+(?:-[a-z0-9]+)*$/;
const GNM_PREFIX_RE = /^(?:gnm|GNM)-/;

function splitShellCommands(cmd) {
  return String(cmd || '')
    .split(/(?:&&|\|\||;|\||\n)/g)
    .map((s) => s.trim().replace(/^\(+/, '').trim())
    .filter(Boolean);
}

function tokenize(segment) {
  const out = [];
  const re = /'([^']*)'|"([^"]*)"|(\S+)/g;
  let m;
  while ((m = re.exec(segment)) !== null) out.push(m[1] ?? m[2] ?? m[3]);
  return out;
}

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

export function extractTaskIdFromBranch(branchName) {
  const m = /^(?:gnm|GNM)-(\d{3,})\//i.exec(branchName || '');
  return m ? `GNM-${m[1]}` : null;
}

export function evaluateLineageGate(ctx, getBranch = currentBranch) {
  if (process.env.GNOMON_ALLOW_MAIN === '1') return { decision: 'allow' };
  if (ctx.tool?.kind !== 'shell' || !ctx.tool.command) return { decision: 'allow' };

  for (const seg of splitShellCommands(ctx.tool.command)) {
    const toks = tokenize(seg);
    while (toks.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(toks[0])) toks.shift();
    const bin = toks.shift();
    if (bin !== 'git' && bin !== 'gh') continue;

    let effectiveCwd = ctx.cwd || ctx.projectDir || process.cwd();
    while (bin === 'git' && toks[0]?.startsWith('-')) {
      const flag = toks.shift();
      if (flag === '-C' && toks[0]) effectiveCwd = toks.shift();
      else if (flag === '-c') toks.shift();
    }

    const sub = toks.shift() ?? '';
    let candidate = '';
    let checkCurrent = false;
    const isPrCreate = bin === 'gh' && sub === 'pr' && toks[0] === 'create';

    if (bin === 'git' && (sub === 'checkout' || sub === 'switch')) {
      const idx = toks.findIndex((t) => ['-b', '-B', '-c', '-C'].includes(t));
      if (idx >= 0) candidate = toks[idx + 1] ?? '';
    } else if (bin === 'git' && sub === 'branch') {
      const moveIdx = toks.findIndex((t) => t === '-m' || t === '-M');
      const readFlags = [
        '-d',
        '-D',
        '-l',
        '-a',
        '-r',
        '--list',
        '--show-current',
        '-v',
        '-vv',
        '--delete',
      ];
      if (moveIdx >= 0) candidate = toks[toks.length - 1] ?? '';
      else if (!toks.some((t) => readFlags.includes(t))) {
        candidate = toks.find((t) => !t.startsWith('-')) ?? '';
      }
    } else if (bin === 'git' && sub === 'worktree' && toks[0] === 'add') {
      const idx = toks.findIndex((t) => t === '-b' || t === '-B');
      if (idx >= 0) candidate = toks[idx + 1] ?? '';
    } else if (bin === 'git' && sub === 'commit') {
      const cur = getBranch(effectiveCwd);
      if (cur === DEFAULT_BRANCH) {
        return {
          decision: 'deny',
          reason: `Lineage gate: direct commits on "${DEFAULT_BRANCH}" are prohibited. Branch "gnm-NNN/kebab-slug" from origin/${DEFAULT_BRANCH} first (or set GNOMON_ALLOW_MAIN=1 for break-glass bootstrap).`,
        };
      }
    } else if (bin === 'git' && sub === 'push') {
      if (toks.some((t) => t === '--force' || t === '-f' || t === '--force-with-lease')) {
        const cur = getBranch(effectiveCwd);
        if (
          cur === DEFAULT_BRANCH ||
          toks.some((t) => t === DEFAULT_BRANCH || t.endsWith(`:${DEFAULT_BRANCH}`))
        ) {
          return {
            decision: 'deny',
            reason: `Lineage gate: force-pushing "${DEFAULT_BRANCH}" is strictly prohibited.`,
          };
        }
      }
      const cur = getBranch(effectiveCwd);
      const pushesMain =
        toks.some((t) => t === DEFAULT_BRANCH || t.endsWith(`:${DEFAULT_BRANCH}`)) ||
        (cur === DEFAULT_BRANCH && !toks.some((t) => t.includes('gnomon-ledger')));
      if (pushesMain) {
        return {
          decision: 'deny',
          reason: `Lineage gate: direct push to "${DEFAULT_BRANCH}" is prohibited. Open a PR from a "gnm-NNN/kebab-slug" branch so CI and merge-driven release run cleanly.`,
        };
      }
      checkCurrent = true;
    } else if (isPrCreate) {
      checkCurrent = true;
      for (let i = 0; i < toks.length; i++) {
        if ((toks[i] === '--head' || toks[i] === '-H') && toks[i + 1]) {
          candidate = toks[i + 1].split(':').pop();
          checkCurrent = false;
        } else if (toks[i].startsWith('--head=')) {
          candidate = toks[i].slice('--head='.length).split(':').pop();
          checkCurrent = false;
        }
      }
    }

    const fail = (branchName) => ({
      decision: 'deny',
      reason: `Lineage gate: branch "${branchName}" violates "gnm-NNN/kebab-slug" (lowercase kebab-case, e.g. gnm-014/specimen-parity). Rename the branch before pushing or creating a PR.`,
    });

    if (
      candidate &&
      candidate !== DEFAULT_BRANCH &&
      candidate !== 'HEAD' &&
      !candidate.startsWith('-')
    ) {
      if (candidate.startsWith('worktree-') && !isPrCreate) continue;
      if (GNM_PREFIX_RE.test(candidate) && !BRANCH_RE.test(candidate)) return fail(candidate);
      if (isPrCreate && !BRANCH_RE.test(candidate)) return fail(candidate);
    }

    if (checkCurrent) {
      const cur = getBranch(effectiveCwd);
      if (!cur || cur === DEFAULT_BRANCH) continue;
      if (cur.startsWith('worktree-') && !isPrCreate) continue;
      if (isPrCreate && !BRANCH_RE.test(cur)) return fail(cur);
      if (GNM_PREFIX_RE.test(cur) && !BRANCH_RE.test(cur)) return fail(cur);
    }
  }

  return { decision: 'allow' };
}

export default {
  id: 'lineage-gate',
  failClosed: true,
  handle: (ctx) => evaluateLineageGate(ctx),
};
