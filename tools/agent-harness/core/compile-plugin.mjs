#!/usr/bin/env node
// tools/agent-harness/core/compile-plugin.mjs
// Port 7: Emits native Antigravity workspace plugin `.agents/plugins/gnomon-harness/{plugin.json, hooks.json}`
// with root-level hooks.json, strict plugin.json allowlist, and optional `agy plugin validate --strict`.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const AGY_ALLOWED_PLUGIN_KEYS = new Set([
  'name',
  'description',
  'displayName',
  'version',
  'logo',
  'suggestedPrompts',
  'author',
  'homepage',
  'repository',
  'disabled',
]);

export function buildAgyHooksJson() {
  // Paths resolve relative to the plugin directory `.agents/plugins/gnomon-harness/` -> repo root (`../../../`)
  const shim = 'node ../../../tools/agent-harness/adapters/agy/agy-hook-shim.mjs';
  const entry = 'node tools/agent-harness/adapters/claude-code/claude-hook-entry.mjs';

  return {
    'gnomon-harness': {
      enabled: true,
      SessionStart: [
        {
          type: 'command',
          command: `${shim} session-start -- ${entry} task-context-inject`,
          timeout: 10,
        },
      ],
      PreInvocation: [
        {
          type: 'command',
          command: `${shim} pre-invocation-flush`,
          timeout: 5,
        },
        {
          type: 'command',
          command: `${shim} pre-invocation-prompt -- ${entry} task-context-inject`,
          timeout: 10,
        },
      ],
      PreToolUse: [
        {
          matcher: 'run_command',
          hooks: [
            {
              type: 'command',
              command: `${shim} pre-tool-use --fail-closed -- ${entry} ledger-guard`,
              timeout: 10,
            },
            {
              type: 'command',
              command: `${shim} pre-tool-use --fail-closed --if 'Bash(git push*)' --if 'Bash(git checkout *)' --if 'Bash(git switch *)' --if 'Bash(git branch *)' --if 'Bash(git worktree add *)' --if 'Bash(git commit*)' --if 'Bash(git -*)' --if 'Bash(gh pr create*)' -- ${entry} lineage-gate`,
              timeout: 10,
            },
            {
              type: 'command',
              command: `${shim} pre-tool-use --fail-closed --if 'Bash(git commit*)' --if 'Bash(git -* commit*)' -- ${entry} commit-msg-gate`,
              timeout: 10,
            },
            {
              type: 'command',
              command: `${shim} pre-tool-use --if 'Bash(git commit*)' --if 'Bash(git -* commit*)' -- ${entry} format-on-commit`,
              timeout: 30,
            },
            {
              type: 'command',
              command: `${shim} pre-tool-use --fail-closed --if 'Bash(*cf *)' --if 'Bash(*pnpm deploy*)' --if 'Bash(*pnpm lockdown*)' --if 'Bash(*gh pr merge*)' --if 'Bash(*gh api*)' -- ${entry} merge-deploy-gate`,
              timeout: 15,
            },
            {
              type: 'command',
              command: `${shim} pre-tool-use --fail-closed --if 'Bash(*gh pr create*)' --if 'Bash(*gnomon*transition*)' -- ${entry} ship-proof-gate`,
              timeout: 20,
            },
          ],
        },
        {
          matcher: 'edit_file|write_file|replace_file_content|multi_replace_file_content',
          hooks: [
            {
              type: 'command',
              command: `${shim} pre-tool-use --fail-closed -- ${entry} ledger-guard`,
              timeout: 10,
            },
          ],
        },
      ],
      PostToolUse: [
        {
          matcher: 'run_command',
          hooks: [
            {
              type: 'command',
              command: `${shim} post-tool-use --if 'Bash(*gh pr create*)' --if 'Bash(*gh pr merge*)' -- ${entry} pr-release-watch`,
              timeout: 10,
            },
          ],
        },
        {
          matcher: 'edit_file|write_file|replace_file_content|multi_replace_file_content',
          hooks: [
            {
              type: 'command',
              command: `${shim} post-tool-use -- ${entry} marrowstone-audit`,
              timeout: 15,
            },
            {
              type: 'command',
              command: `${shim} post-tool-use -- ${entry} site-integrity`,
              timeout: 15,
            },
          ],
        },
      ],
      Stop: [
        {
          type: 'command',
          command: `${shim} stop -- ${entry} ship-proof-gate`,
          timeout: 20,
        },
      ],
    },
  };
}

export function compilePlugin(
  repoRoot,
  manifestRelPath = 'tools/agent-harness/manifests/plugin.manifest.json',
  checkOnly = false
) {
  const manifest = JSON.parse(readFileSync(path.resolve(repoRoot, manifestRelPath), 'utf8'));
  const pluginJson = {};
  for (const [k, v] of Object.entries(manifest.plugin ?? {})) {
    if (AGY_ALLOWED_PLUGIN_KEYS.has(k) && v !== undefined) pluginJson[k] = v;
  }

  const pluginDir = path.resolve(repoRoot, '.agents/plugins', pluginJson.name);
  const targets = [
    [path.join(pluginDir, 'plugin.json'), `${JSON.stringify(pluginJson, null, 2)}\n`],
    [path.join(pluginDir, 'hooks.json'), `${JSON.stringify(buildAgyHooksJson(), null, 2)}\n`],
  ];

  const errors = [];
  for (const [abs, expected] of targets) {
    if (checkOnly) {
      const current = existsSync(abs) ? readFileSync(abs, 'utf8') : null;
      if (current !== expected) {
        errors.push(
          `Out-of-sync agy plugin file: ${path.relative(repoRoot, abs)} (run pnpm harness:compile).`
        );
      }
    } else {
      mkdirSync(path.dirname(abs), { recursive: true });
      writeFileSync(abs, expected, 'utf8');
    }
  }

  if (errors.length === 0) {
    try {
      execFileSync('agy', ['plugin', 'validate', pluginDir, '--strict', '--json'], {
        stdio: 'pipe',
      });
    } catch (err) {
      if (err && err.code !== 'ENOENT') {
        const out = err.stdout?.toString() || err.stderr?.toString() || err.message;
        errors.push(`agy plugin validate failed: ${out.trim()}`);
      }
    }
  }

  return { ok: errors.length === 0, errors, pluginDir };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const checkOnly = process.argv.includes('--check');
  const res = compilePlugin(process.cwd(), undefined, checkOnly);
  if (!res.ok) {
    for (const err of res.errors) console.error(`ERROR: ${err}`);
    process.exit(1);
  }
  console.log(
    `plugin ok (${checkOnly ? 'verified' : 'written'} · ${path.relative(process.cwd(), res.pluginDir)})`
  );
}
