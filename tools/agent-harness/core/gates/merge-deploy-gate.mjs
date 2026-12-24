// tools/agent-harness/core/gates/merge-deploy-gate.mjs
// Control Archetype 5: Fail-closed blast-radius gate for Cloudflare releases, lockdown mutations,
// and GitHub PR merges.
// - Hard-denies local `cf deploy` / `pnpm deploy` (production deploys run strictly on merge to main).
// - Hard-denies `gh pr merge --admin`, GraphQL mergePullRequest, and direct REST /pulls/:id/merge.
// - Forces structured 4-line `ask` confirmation on `cf bot-management`, `cf rulesets`, and `pnpm lockdown:*`.

export function stripHeredocBodies(command) {
  const lines = String(command || '').split('\n');
  const kept = [];
  let delimiter = null;
  for (const line of lines) {
    if (delimiter !== null) {
      if (line.trim() === delimiter) delimiter = null;
      continue;
    }
    const m = /<<-?\s*['"]?([A-Za-z_][A-Za-z0-9_]*)['"]?/.exec(line);
    kept.push(line);
    if (m) delimiter = m[1];
  }
  return kept.join('\n');
}

function splitShellSegments(cmd) {
  return cmd
    .split(/(?:&&|\|\||;|\||\n)/g)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function evaluateMergeDeployGate(ctx) {
  if (
    ctx.tool?.kind === 'mcp' &&
    /(merge_pull_request|mergePullRequest)$/i.test(ctx.tool.canonicalOp)
  ) {
    return {
      decision: 'ask',
      reason:
        'Action: Merge Pull Request via MCP\nTarget: GitHub repository PR\nBlast Radius: Triggers production Cloudflare release on merge to main\nChecked: Verify pr-gate CI is green before approving',
    };
  }

  if (ctx.tool?.kind !== 'shell' || !ctx.tool.command) return { decision: 'allow' };
  const stripped = stripHeredocBodies(ctx.tool.command);

  // 1. Block GraphQL / direct REST merge bypasses
  if (
    /\bgh\s+api\s+graphql\b/i.test(stripped) &&
    /(mergePullRequest|enablePullRequestAutoMerge)/i.test(stripped)
  ) {
    return {
      decision: 'deny',
      reason:
        'Merge gate: GraphQL merge mutations are blocked; use `gh pr merge` so required checks apply.',
    };
  }
  if (/\bgh\s+api\b/i.test(stripped) && /\/pulls\/\d+\/merge\b/i.test(stripped)) {
    return {
      decision: 'deny',
      reason: 'Merge gate: Direct REST `/pulls/:id/merge` is blocked; use `gh pr merge`.',
    };
  }

  for (const seg of splitShellSegments(stripped)) {
    // 2. Hard-deny local production deploys (releases happen exclusively via .github/workflows/release.yml)
    if (/\b(?:pnpm(?:\s+run)?\s+deploy|cf\s+deploy|wrangler\s+deploy)\b/.test(seg)) {
      return {
        decision: 'deny',
        reason:
          'Release gate: Local production deploys (`cf deploy` / `pnpm deploy`) are prohibited. Merge a green PR into `main` so `.github/workflows/release.yml` builds, deploys, runs `pnpm verify:live`, and records deploy proof on `gnomon-ledger`.',
      };
    }

    // 3. Hard-deny --admin branch-protection bypasses
    if (/\bgh\s+pr\s+merge\b/.test(seg) && /(?:^|\s)--admin(?:\s|$|=)/.test(seg)) {
      return {
        decision: 'deny',
        reason:
          'Merge gate: `gh pr merge --admin` is strictly prohibited; never bypass required CI gates.',
      };
    }

    // 4. Structured 4-line `ask` confirmation for live Cloudflare bot-management / WAF ruleset lockdown mutations
    if (
      /\b(?:pnpm(?:\s+run)?\s+lockdown:(?:bots|previews)|cf\s+(?:bot-management|rulesets))\b/.test(
        seg
      )
    ) {
      const target = /previews|rulesets/.test(seg)
        ? 'jexos.io custom WAF entrypoint (http_request_firewall_custom)'
        : 'jexos.io Cloudflare Bot Management settings';
      return {
        decision: 'ask',
        reason: [
          `Action: Mutate live Cloudflare zone security rules (${seg.slice(0, 80)})`,
          `Target: ${target}`,
          'Blast Radius: Immediately alters live crawler blocking & link-preview unfurling on jexos.io',
          'Checked: Confirm `pnpm verify:integrity` passed 3-way robots.txt/_headers/waf-preview-allowlist.json parity',
        ].join('\n'),
      };
    }
  }

  return { decision: 'allow' };
}

export default {
  id: 'merge-deploy-gate',
  failClosed: true,
  handle: (ctx) => evaluateMergeDeployGate(ctx),
};
