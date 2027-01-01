// tools/agent-harness/core/gates/pr-release-watch.mjs
// PostToolUse hook triggered after `gh pr create` or `gh pr merge --auto`:
// Extracts the PR number from stdout or command args and instructs the agent session to
// spawn `node tools/agent-harness/bin/gnomon-watch-release.mjs <pr>` in the background so
// release.yml completion and local `pnpm verify:live` happen automatically in this session.

export function extractPrNumberFromHook(command, toolOutput) {
  const outMatch = /https:\/\/github\.com\/[^/\s]+\/[^/\s]+\/pull\/(\d+)\b/.exec(
    String(toolOutput || '')
  );
  if (outMatch) return outMatch[1];

  const mergeMatch = /\bgh\s+pr\s+merge\s+#?(\d+)\b/.exec(String(command || ''));
  if (mergeMatch) return mergeMatch[1];

  return null;
}

export function evaluatePrReleaseWatch(ctx) {
  if (ctx.event !== 'post_tool_use') return { decision: 'allow' };
  if (ctx.tool?.kind !== 'shell' || !ctx.tool.command) return { decision: 'allow' };
  if (ctx.toolError) return { decision: 'allow' };

  const cmd = ctx.tool.command;
  const isPrCreate = /\bgh\s+pr\s+create\b/.test(cmd);
  const isPrAutoMerge = /\bgh\s+pr\s+merge\b/.test(cmd) && /\B--auto\b/.test(cmd);
  if (!isPrCreate && !isPrAutoMerge) return { decision: 'allow' };

  const prNum = extractPrNumberFromHook(cmd, ctx.toolOutput);
  const targetArg = prNum || '<pr-number>';

  return {
    decision: 'allow',
    injectSystemMessage: [
      `[PR RELEASE WATCHER] PR ${prNum ? `#${prNum}` : ''} detected.`,
      `Immediately launch the background release watcher (zero LLM tokens while polling):`,
      `  node tools/agent-harness/bin/gnomon-watch-release.mjs ${targetArg}`,
      `When it exits 0 (LIVE_VERIFIED), run \`pnpm gnomon sync --no-push\`, record the after_deploy DW-n proof (\`pnpm gnomon prove\`), transition the task to \`done\`, and \`pnpm gnomon sync\`. If it exits non-zero (CI_FAILED / PR_CONFLICT / RELEASE_FAILED / LIVE_VERIFY_FAILED), diagnose and fix directly in this session.`,
    ].join('\n'),
  };
}

export default {
  id: 'pr-release-watch',
  failClosed: false,
  handle: (ctx) => evaluatePrReleaseWatch(ctx),
};
