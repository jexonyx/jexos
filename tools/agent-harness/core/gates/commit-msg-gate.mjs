// tools/agent-harness/core/gates/commit-msg-gate.mjs
// Enforces `GNM-NNN: <imperative summary>` commit format and hard-denies `--no-verify`.

export const COMMIT_SUBJECT_RE =
  /^(?:GNM-\d{3,}:\s+\S.{4,}|Merge\s|Revert\s|fixup!\s|squash!\s|amend!\s)/;

function splitShellSegments(cmd) {
  return String(cmd || '')
    .split(/(?:&&|\|\||;|\n)/g)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function extractCommitMessageFromCommand(segment) {
  const m = /(?:^|\s)(?:-m|--message)(?:=|\s+)(?:'([^']*)'|"([^"]*)"|(\S+))/.exec(segment);
  return m ? (m[1] ?? m[2] ?? m[3] ?? '').split('\n')[0].trim() : null;
}

export function evaluateCommitMsgGate(ctx) {
  if (ctx.tool?.kind !== 'shell' || !ctx.tool.command) return { decision: 'allow' };

  for (const seg of splitShellSegments(ctx.tool.command)) {
    if (!/\bgit\b(?:\s+-\S+(?:\s+\S+)?)*\s+commit\b/.test(seg)) continue;

    if (/(?:^|\s)(?:--no-verify|-n)(?:\s|$)/.test(seg)) {
      return {
        decision: 'deny',
        reason:
          'Commit gate: `--no-verify` is prohibited so formatting and commit contracts cannot be bypassed.',
      };
    }

    if (process.env.GNOMON_ALLOW_ANY_COMMIT === '1') continue;

    const subject = extractCommitMessageFromCommand(seg);
    if (subject !== null && !COMMIT_SUBJECT_RE.test(subject)) {
      return {
        decision: 'deny',
        reason: `Commit gate: commit subject "${subject}" must match "GNM-NNN: <imperative summary>" (at least 5 chars after colon).`,
      };
    }
  }

  return { decision: 'allow' };
}

export default {
  id: 'commit-msg-gate',
  failClosed: true,
  handle: (ctx) => evaluateCommitMsgGate(ctx),
};
