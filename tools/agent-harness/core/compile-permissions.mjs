#!/usr/bin/env node
// tools/agent-harness/core/compile-permissions.mjs
// Port 4: Compiles vendor-neutral Deny > Ask > Allow capability rules into
// `.claude/settings.json` (permissions + hooks) and `.agents/permissions.json`.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export function compilePermissions(policy) {
  const claude = { allow: [], ask: [], deny: [] };
  const agy = { allow: [], ask: [], deny: [] };
  const connectors = policy.mcpConnectors ?? {};

  for (const rule of policy.rules ?? []) {
    const bucket = rule.effect;
    if (!claude[bucket]) throw new Error(`Unknown permission effect: ${rule.effect}`);

    if (rule.surface === 'shell_prefix') {
      const p = rule.prefix.trim();
      if (rule.allowBare !== false) claude[bucket].push(`Bash(${p})`);
      claude[bucket].push(`Bash(${p} *)`);
      agy[bucket].push(`command(${p})`);
    } else if (rule.surface === 'shell_wildcard') {
      claude[bucket].push(`Bash(${rule.claudeGlob})`);
      agy[bucket].push(`command(regex:${rule.agyRegex})`);
    } else if (rule.surface === 'file_read') {
      for (const g of rule.globs) {
        claude[bucket].push(`Read(${g})`);
        agy[bucket].push(`read_file(${g})`);
      }
    } else if (rule.surface === 'mcp') {
      const mapping = connectors[rule.connector];
      if (!mapping) throw new Error(`Unknown MCP connector alias: ${rule.connector}`);
      for (const srv of mapping.claudeServers ?? []) {
        for (const tool of rule.tools) claude[bucket].push(`mcp__${srv}__${tool}`);
      }
      for (const srv of mapping.agyServers ?? []) {
        for (const tool of rule.tools) agy[bucket].push(`mcp(${srv}/${tool})`);
      }
    } else if (rule.surface === 'mcp_server') {
      const mapping = connectors[rule.connector];
      if (!mapping) throw new Error(`Unknown MCP connector alias: ${rule.connector}`);
      for (const srv of mapping.claudeServers ?? []) claude[bucket].push(`mcp__${srv}`);
      for (const srv of mapping.agyServers ?? []) agy[bucket].push(`mcp(${srv}/*)`);
    } else {
      throw new Error(`Unsupported capability surface: ${rule.surface}`);
    }
  }

  for (const k of ['allow', 'ask', 'deny']) {
    claude[k] = [...new Set(claude[k])];
    agy[k] = [...new Set(agy[k])];
  }
  return { claude, agy };
}

export function buildClaudeSettings(compiledPermissions) {
  const entry =
    'node "$CLAUDE_PROJECT_DIR/tools/agent-harness/adapters/claude-code/claude-hook-entry.mjs"';
  return {
    attribution: {
      commit: '',
      pr: '',
      sessionUrl: false,
    },
    permissions: compiledPermissions.claude,
    hooks: {
      SessionStart: [
        {
          hooks: [
            {
              type: 'command',
              command: `${entry} task-context-inject`,
              timeout: 10,
            },
          ],
        },
      ],
      UserPromptSubmit: [
        {
          hooks: [
            {
              type: 'command',
              command: `${entry} task-context-inject`,
              timeout: 10,
            },
          ],
        },
      ],
      PreToolUse: [
        {
          matcher: 'Bash',
          hooks: [
            {
              type: 'command',
              command: `${entry} ledger-guard`,
              timeout: 10,
            },
            {
              type: 'command',
              command: `${entry} lineage-gate`,
              timeout: 10,
            },
            {
              type: 'command',
              command: `${entry} commit-msg-gate`,
              timeout: 10,
            },
            {
              type: 'command',
              command: `${entry} format-on-commit`,
              timeout: 30,
            },
            {
              type: 'command',
              command: `${entry} merge-deploy-gate`,
              timeout: 15,
            },
            {
              type: 'command',
              command: `${entry} ship-proof-gate`,
              timeout: 20,
            },
          ],
        },
        {
          matcher: 'Edit|Write|MultiEdit',
          hooks: [
            {
              type: 'command',
              command: `${entry} ledger-guard`,
              timeout: 10,
            },
          ],
        },
      ],
      PostToolUse: [
        {
          matcher: 'Bash',
          hooks: [
            {
              type: 'command',
              command: `${entry} pr-release-watch`,
              timeout: 10,
            },
          ],
        },
        {
          matcher: 'Edit|Write|MultiEdit',
          hooks: [
            {
              type: 'command',
              command: `${entry} marrowstone-audit`,
              timeout: 15,
            },
            {
              type: 'command',
              command: `${entry} site-integrity`,
              timeout: 15,
            },
          ],
        },
      ],
      Stop: [
        {
          hooks: [
            {
              type: 'command',
              command: `${entry} ship-proof-gate`,
              timeout: 20,
            },
          ],
        },
      ],
    },
  };
}

export function syncPermissionsFiles(repoRoot, policy, checkOnly = false) {
  const compiled = compilePermissions(policy);
  const claudeSettings = `${JSON.stringify(buildClaudeSettings(compiled), null, 2)}\n`;
  const agySettings = `${JSON.stringify(
    {
      agentMode: 'accept-edits',
      toolPermission: 'proceed-in-sandbox',
      enableTerminalSandbox: true,
      permissions: compiled.agy,
    },
    null,
    2
  )}\n`;

  const targets = [
    ['.claude/settings.json', claudeSettings],
    ['.agents/permissions.json', agySettings],
  ];

  const errors = [];
  for (const [rel, expected] of targets) {
    const abs = path.resolve(repoRoot, rel);
    if (checkOnly) {
      const current = existsSync(abs) ? readFileSync(abs, 'utf8') : null;
      if (current !== expected) {
        errors.push(`Out-of-sync permission config: ${rel} (run pnpm harness:compile).`);
      }
    } else {
      mkdirSync(path.dirname(abs), { recursive: true });
      writeFileSync(abs, expected, 'utf8');
    }
  }
  return { ok: errors.length === 0, errors, compiled };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const checkOnly = args.includes('--check');
  const pIdx = args.indexOf('--policy');
  const policyPath = path.resolve(
    pIdx >= 0 && args[pIdx + 1]
      ? args[pIdx + 1]
      : 'tools/agent-harness/manifests/permissions.policy.json'
  );
  const policy = JSON.parse(readFileSync(policyPath, 'utf8'));
  const res = syncPermissionsFiles(process.cwd(), policy, checkOnly);
  if (!res.ok) {
    for (const err of res.errors) console.error(`ERROR: ${err}`);
    process.exit(1);
  }
  console.log(`permissions ok (${checkOnly ? 'verified' : 'written'})`);
}
