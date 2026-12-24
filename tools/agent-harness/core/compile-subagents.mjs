#!/usr/bin/env node
// tools/agent-harness/core/compile-subagents.mjs
// Port 6: Compiles subagents.manifest.json into .claude/agents/*.md and .agents/agents/*.md.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const MODEL_MAP = {
  fast: { claude: 'haiku', agy: 'flash' },
  balanced: { claude: 'sonnet', agy: 'pro' },
  deep: { claude: 'opus', agy: 'pro' },
};

const CAPABILITY_MAP = {
  'readonly-files': {
    claude: ['Read', 'Grep', 'Glob'],
    agy: ['read_file'],
  },
  'readonly-git': {
    claude: ['Read', 'Grep', 'Glob', 'Bash'],
    agy: ['read_file', 'run_command', 'manage_task'],
  },
  'workspace-author': {
    claude: ['Read', 'Grep', 'Glob', 'Edit', 'Write', 'Bash'],
    agy: ['read_file', 'edit_file', 'write_file', 'run_command', 'manage_task'],
  },
};

export function renderClaudeSubagent(spec, body) {
  const model = MODEL_MAP[spec.modelTier]?.claude;
  const tools = CAPABILITY_MAP[spec.capabilityProfile]?.claude;
  if (!model || !tools) {
    throw new Error(
      `Unknown modelTier "${spec.modelTier}" or capabilityProfile "${spec.capabilityProfile}"`
    );
  }
  const lines = [
    '---',
    `name: ${spec.name}`,
    `description: ${JSON.stringify(spec.description)}`,
    `tools: ${tools.join(', ')}`,
    `model: ${model}`,
  ];
  if (spec.claudeColor) lines.push(`color: ${spec.claudeColor}`);
  lines.push('---', '', body.trim(), '');
  return lines.join('\n');
}

export function renderAgySubagent(spec, body) {
  const model = MODEL_MAP[spec.modelTier]?.agy;
  const tools = CAPABILITY_MAP[spec.capabilityProfile]?.agy;
  if (!model || !tools) {
    throw new Error(
      `Unknown modelTier "${spec.modelTier}" or capabilityProfile "${spec.capabilityProfile}"`
    );
  }
  const lines = [
    '---',
    `name: ${spec.name}`,
    `description: ${JSON.stringify(spec.description)}`,
    'subagent: true',
    'mainAgent: false',
    `model: ${model}`,
    `tools: [${tools.join(', ')}]`,
    '---',
    '',
    body.trim(),
    '',
  ];
  return lines.join('\n');
}

export function compileSubagents(
  repoRoot,
  manifestRelPath = 'tools/agent-harness/manifests/subagents.manifest.json',
  checkOnly = false
) {
  const manifest = JSON.parse(readFileSync(path.resolve(repoRoot, manifestRelPath), 'utf8'));
  const errors = [];
  const written = [];

  for (const spec of manifest.subagents ?? []) {
    const body = readFileSync(path.resolve(repoRoot, spec.promptFile), 'utf8');
    const targets = [
      [`.claude/agents/${spec.name}.md`, renderClaudeSubagent(spec, body)],
      [`.agents/agents/${spec.name}.md`, renderAgySubagent(spec, body)],
    ];
    for (const [rel, expected] of targets) {
      const abs = path.resolve(repoRoot, rel);
      if (checkOnly) {
        const current = existsSync(abs) ? readFileSync(abs, 'utf8') : null;
        if (current !== expected) {
          errors.push(`Out-of-sync subagent definition: ${rel} (run pnpm harness:compile).`);
        }
      } else {
        mkdirSync(path.dirname(abs), { recursive: true });
        writeFileSync(abs, expected, 'utf8');
      }
      written.push(rel);
    }
  }

  return { ok: errors.length === 0, errors, written };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const checkOnly = process.argv.includes('--check');
  const res = compileSubagents(process.cwd(), undefined, checkOnly);
  if (!res.ok) {
    for (const err of res.errors) console.error(`ERROR: ${err}`);
    process.exit(1);
  }
  console.log(`subagents ok (${checkOnly ? 'verified' : 'written'} · ${res.written.length} files)`);
}
