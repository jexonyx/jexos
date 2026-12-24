#!/usr/bin/env node
// tools/agent-harness/core/compile-skills.mjs
// Port 5: Validates canonical .claude/skills/*/SKILL.md packages for strict Claude + agy portability
// and emits zero-copy .agents/skills.json mount.

import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const KEBAB_NAME_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function parseSkillFrontmatter(markdown) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/.exec(markdown);
  if (!match) return null;
  const meta = {};
  let currentKey = null;
  for (const line of match[1].split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const kv = /^([a-zA-Z0-9_-]+):\s*(.*)$/.exec(line);
    if (kv) {
      currentKey = kv[1];
      const rawVal = kv[2].trim();
      meta[currentKey] =
        rawVal === '>' || rawVal === '>-' || rawVal === '|' || rawVal === '|-' ? '' : rawVal;
    } else if (currentKey && /^\s+/.test(line)) {
      meta[currentKey] = `${meta[currentKey]} ${line.trim()}`.trim();
    }
  }
  return { meta, body: match[2] };
}

export function validateAndCompileSkills(repoRoot, checkOnly = false) {
  const skillsRoot = path.resolve(repoRoot, '.claude/skills');
  const errors = [];
  const discovered = [];

  if (!existsSync(skillsRoot)) {
    return { ok: false, errors: ['Missing .claude/skills directory.'], discovered };
  }

  for (const entry of readdirSync(skillsRoot).sort()) {
    const dir = path.join(skillsRoot, entry);
    if (!statSync(dir).isDirectory()) continue;
    const skillFile = path.join(dir, 'SKILL.md');
    if (!existsSync(skillFile)) {
      errors.push(`.claude/skills/${entry}: missing SKILL.md.`);
      continue;
    }
    const raw = readFileSync(skillFile, 'utf8');
    const parsed = parseSkillFrontmatter(raw);
    if (!parsed) {
      errors.push(`.claude/skills/${entry}/SKILL.md: missing YAML frontmatter (required by agy).`);
      continue;
    }
    const { name, description } = parsed.meta;
    if (!name || !KEBAB_NAME_RE.test(name)) {
      errors.push(`.claude/skills/${entry}/SKILL.md: "name" must be lowercase kebab-case.`);
    } else if (name !== entry) {
      errors.push(
        `.claude/skills/${entry}/SKILL.md: "name" (${name}) must match parent directory (${entry}).`
      );
    }
    if (!description || description.trim().length < 10) {
      errors.push(`.claude/skills/${entry}/SKILL.md: "description" is missing or too short.`);
    }
    if (
      /\$CLAUDE_CODE_SESSION_ID\b/.test(parsed.body) &&
      !/HARNESS_SESSION_ID|ANTIGRAVITY_CONVERSATION_ID/.test(parsed.body)
    ) {
      errors.push(
        `.claude/skills/${entry}/SKILL.md: hardcodes $CLAUDE_CODE_SESSION_ID without dual-driver fallback.`
      );
    }
    discovered.push(name);
  }

  const skillsJsonPath = path.resolve(repoRoot, '.agents/skills.json');
  const expectedSkillsJson = `${JSON.stringify({ entries: [{ path: '.claude/skills' }] }, null, 2)}\n`;

  if (checkOnly) {
    const current = existsSync(skillsJsonPath) ? readFileSync(skillsJsonPath, 'utf8') : null;
    if (current !== expectedSkillsJson) {
      errors.push('Out-of-sync .agents/skills.json (run pnpm harness:compile).');
    }
  } else if (errors.length === 0) {
    mkdirSync(path.dirname(skillsJsonPath), { recursive: true });
    writeFileSync(skillsJsonPath, expectedSkillsJson, 'utf8');
  }

  return { ok: errors.length === 0, errors, discovered };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const checkOnly = process.argv.includes('--check');
  const res = validateAndCompileSkills(process.cwd(), checkOnly);
  if (!res.ok) {
    for (const err of res.errors) console.error(`ERROR: ${err}`);
    process.exit(1);
  }
  console.log(`skills ok (${res.discovered.length} portable skills: ${res.discovered.join(', ')})`);
}
