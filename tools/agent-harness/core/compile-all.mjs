#!/usr/bin/env node
// tools/agent-harness/core/compile-all.mjs
// Master compiler / drift checker across Ports 3, 4, 5, 6, and 7.
// Usage: node tools/agent-harness/core/compile-all.mjs [--write | --check]

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { compileInstructions } from './compile-instructions.mjs';
import { syncPermissionsFiles } from './compile-permissions.mjs';
import { validateAndCompileSkills } from './compile-skills.mjs';
import { compileSubagents } from './compile-subagents.mjs';
import { compilePlugin } from './compile-plugin.mjs';

export function runAllCompilers(repoRoot, checkOnly = false) {
  const errors = [];

  const instrManifest = JSON.parse(
    readFileSync(
      path.resolve(repoRoot, 'tools/agent-harness/manifests/instructions.manifest.json'),
      'utf8'
    )
  );
  const instrRes = compileInstructions(repoRoot, instrManifest, checkOnly);
  if (!instrRes.ok) errors.push(...instrRes.errors);

  const permPolicy = JSON.parse(
    readFileSync(
      path.resolve(repoRoot, 'tools/agent-harness/manifests/permissions.policy.json'),
      'utf8'
    )
  );
  const permRes = syncPermissionsFiles(repoRoot, permPolicy, checkOnly);
  if (!permRes.ok) errors.push(...permRes.errors);

  const skillRes = validateAndCompileSkills(repoRoot, checkOnly);
  if (!skillRes.ok) errors.push(...skillRes.errors);

  const subRes = compileSubagents(repoRoot, undefined, checkOnly);
  if (!subRes.ok) errors.push(...subRes.errors);

  const pluginRes = compilePlugin(repoRoot, undefined, checkOnly);
  if (!pluginRes.ok) errors.push(...pluginRes.errors);

  return {
    ok: errors.length === 0,
    errors,
    summary: {
      alwaysOnTokens: instrRes.estimatedAlwaysOnTokens,
      skills: skillRes.discovered.length,
      subagents: subRes.written.length / 2,
    },
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const checkOnly = process.argv.includes('--check');
  const res = runAllCompilers(process.cwd(), checkOnly);
  if (!res.ok) {
    for (const err of res.errors) console.error(`ERROR: ${err}`);
    process.exit(1);
  }
  console.log(
    `gnomon harness ${checkOnly ? 'verified' : 'compiled'} (~${res.summary.alwaysOnTokens} always_on tokens · ${res.summary.skills} skills · ${res.summary.subagents} subagents)`
  );
}
