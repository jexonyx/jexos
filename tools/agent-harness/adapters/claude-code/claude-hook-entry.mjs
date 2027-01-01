#!/usr/bin/env node
// tools/agent-harness/adapters/claude-code/claude-hook-entry.mjs
// Unified CLI dispatcher for .claude/settings.json hooks (also invoked via agy-hook-shim.mjs).
// Usage: node tools/agent-harness/adapters/claude-code/claude-hook-entry.mjs <gate-id>

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { claudeCodeHookAdapter } from './claude-adapter.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const GATES_DIR = path.resolve(HERE, '../../core/gates');

const GATE_FILES = {
  'lineage-gate': 'lineage-gate.mjs',
  'commit-msg-gate': 'commit-msg-gate.mjs',
  'format-on-commit': 'format-on-commit.mjs',
  'merge-deploy-gate': 'merge-deploy-gate.mjs',
  'ledger-guard': 'ledger-guard.mjs',
  'marrowstone-audit': 'marrowstone-audit.mjs',
  'site-integrity': 'site-integrity.mjs',
  'task-context-inject': 'task-context-inject.mjs',
  'ship-proof-gate': 'ship-proof-gate.mjs',
  'pr-release-watch': 'pr-release-watch.mjs',
};

async function main() {
  const gateId = process.argv[2];
  const file = GATE_FILES[gateId];
  if (!file) {
    process.stderr.write(`claude-hook-entry: unknown gate "${gateId}"\n`);
    process.exit(2);
  }

  const rawStdin = readFileSync(0, 'utf8');
  const ctx = claudeCodeHookAdapter.decodeStdin(rawStdin, process.env);
  if (!ctx) process.exit(0);

  const mod = await import(pathToFileURL(path.join(GATES_DIR, file)).href);
  const handler = mod.default ?? mod.gate ?? mod.handleHook;
  if (!handler || typeof (handler.handle ?? handler) !== 'function') {
    process.stderr.write(`claude-hook-entry: gate "${gateId}" exports no handle function\n`);
    process.exit(2);
  }

  const failClosed = Boolean(handler.failClosed);
  try {
    const verdict = await (typeof handler === 'function' ? handler(ctx) : handler.handle(ctx));
    const encoded = claudeCodeHookAdapter.encodeStdout(ctx, verdict ?? { decision: 'allow' });
    if (encoded.stdout) process.stdout.write(`${encoded.stdout}\n`);
    process.exit(encoded.exitCode);
  } catch (err) {
    if (failClosed && ctx.event === 'pre_tool_use') {
      const encoded = claudeCodeHookAdapter.encodeStdout(ctx, {
        decision: 'deny',
        reason: `Fail-closed gate "${gateId}" crashed: ${err instanceof Error ? err.message : String(err)}`,
      });
      process.stdout.write(`${encoded.stdout}\n`);
      process.exit(0);
    }
    process.stderr.write(
      `claude-hook-entry [${gateId}]: ${err instanceof Error ? err.message : String(err)}\n`
    );
    process.exit(0);
  }
}

main();
