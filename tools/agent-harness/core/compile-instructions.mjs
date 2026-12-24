#!/usr/bin/env node
// tools/agent-harness/core/compile-instructions.mjs
// Port 3: Compiles & verifies <24,000-byte instruction shards and <20,000-token always_on budgets
// into CLAUDE.md, GEMINI.md, and scoped .agents/rules/*.md files.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const VALID_TRIGGERS = new Set(['always_on', 'model_decision', 'glob', 'manual']);

export function expandAtIncludes(markdown, baseDir, seen = new Set()) {
  return markdown.replace(/@\[[^\]]*\]\(([^)]+)\)/g, (full, relPath) => {
    const target = path.resolve(baseDir, relPath);
    if (seen.has(target) || !existsSync(target)) return full;
    const nextSeen = new Set(seen);
    nextSeen.add(target);
    return expandAtIncludes(readFileSync(target, 'utf8'), path.dirname(target), nextSeen);
  });
}

export function buildYamlFrontmatter(shard) {
  if (!VALID_TRIGGERS.has(shard.trigger)) {
    throw new Error(
      `Shard "${shard.id}": invalid trigger "${shard.trigger}" (must be snake_case always_on|model_decision|glob|manual).`
    );
  }
  const lines = ['---', `trigger: ${shard.trigger}`];
  if (shard.trigger === 'model_decision') {
    if (!shard.description || !shard.description.trim()) {
      throw new Error(
        `Shard "${shard.id}": trigger "model_decision" requires a non-empty description.`
      );
    }
    lines.push(`description: ${JSON.stringify(shard.description.trim())}`);
  }
  if (shard.trigger === 'glob') {
    if (!shard.globs || !shard.globs.trim()) {
      throw new Error(`Shard "${shard.id}": trigger "glob" requires non-empty globs.`);
    }
    lines.push(`globs: ${JSON.stringify(shard.globs.trim())}`);
  }
  if (shard.description && shard.trigger !== 'model_decision') {
    lines.push(`description: ${JSON.stringify(shard.description.trim())}`);
  }
  lines.push('---', '');
  return lines.join('\n');
}

export function compileInstructions(repoRoot, manifest, checkOnly = false) {
  const errors = [];
  const outputs = new Map();
  const protectedSet = new Set(manifest.protectedFrameworkFiles ?? []);
  const maxBytes = manifest.budgets?.maxBytesPerFile ?? 24_000;
  const maxTokens = manifest.budgets?.maxAlwaysOnTokens ?? 20_000;
  const bytesPerToken = manifest.budgets?.bytesPerTokenEstimate ?? 3.8;

  const readConcat = (relPaths) =>
    relPaths.map((p) => readFileSync(path.resolve(repoRoot, p), 'utf8').trim()).join('\n\n') + '\n';

  const agyRootBody = readConcat(manifest.rootAlwaysOn.sources);
  outputs.set(manifest.rootAlwaysOn.agyOutput, agyRootBody);

  if (manifest.rootAlwaysOn.claudeOutput) {
    const claudeSources = [
      ...manifest.rootAlwaysOn.sources,
      ...(manifest.rootAlwaysOn.claudeExtraSources ?? []),
    ];
    outputs.set(manifest.rootAlwaysOn.claudeOutput, readConcat(claudeSources));
  }

  let alwaysOnExpandedBytes = Buffer.byteLength(expandAtIncludes(agyRootBody, repoRoot), 'utf8');

  for (const shard of manifest.scopedShards ?? []) {
    const header = buildYamlFrontmatter(shard);
    const body = readConcat(shard.sources);
    const full = `${header}\n${body}`;
    outputs.set(shard.agyOutput, full);

    const expanded = expandAtIncludes(full, path.dirname(path.resolve(repoRoot, shard.agyOutput)));
    const byteLen = Buffer.byteLength(expanded, 'utf8');
    if (byteLen > maxBytes) {
      errors.push(
        `${shard.agyOutput} is ${byteLen} bytes after @-include expansion (exceeds agy ${maxBytes}-byte hard cap).`
      );
    }
    if (shard.trigger === 'always_on') {
      alwaysOnExpandedBytes += byteLen;
    }
  }

  const rootAgyBytes = Buffer.byteLength(expandAtIncludes(agyRootBody, repoRoot), 'utf8');
  if (rootAgyBytes > maxBytes) {
    errors.push(
      `${manifest.rootAlwaysOn.agyOutput} is ${rootAgyBytes} bytes (exceeds agy ${maxBytes}-byte hard cap).`
    );
  }

  const estimatedAlwaysOnTokens = Math.ceil(alwaysOnExpandedBytes / bytesPerToken);
  if (estimatedAlwaysOnTokens > maxTokens) {
    errors.push(
      `Aggregate always_on rules estimate ${estimatedAlwaysOnTokens} tokens (exceeds ${maxTokens}-token budget).`
    );
  }

  for (const relOut of outputs.keys()) {
    if (protectedSet.has(relOut)) {
      errors.push(`Refusing to overwrite framework-managed file: ${relOut}`);
    }
  }

  if (errors.length > 0) return { ok: false, errors, estimatedAlwaysOnTokens };

  for (const [relOut, content] of outputs.entries()) {
    const absOut = path.resolve(repoRoot, relOut);
    if (checkOnly) {
      const current = existsSync(absOut) ? readFileSync(absOut, 'utf8') : null;
      if (current !== content) {
        errors.push(
          `Out-of-sync projected instruction file: ${relOut} (run pnpm harness:compile).`
        );
      }
    } else {
      mkdirSync(path.dirname(absOut), { recursive: true });
      writeFileSync(absOut, content, 'utf8');
    }
  }

  return { ok: errors.length === 0, errors, estimatedAlwaysOnTokens };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const mIdx = args.indexOf('--manifest');
  const checkOnly = args.includes('--check');
  const manifestPath = path.resolve(
    mIdx >= 0 && args[mIdx + 1]
      ? args[mIdx + 1]
      : 'tools/agent-harness/manifests/instructions.manifest.json'
  );
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const res = compileInstructions(process.cwd(), manifest, checkOnly);
  if (!res.ok) {
    for (const err of res.errors) console.error(`ERROR: ${err}`);
    process.exit(1);
  }
  console.log(
    `instructions ok (${checkOnly ? 'verified' : 'written'} · ~${res.estimatedAlwaysOnTokens} always_on tokens)`
  );
}
