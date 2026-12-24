#!/usr/bin/env node
// tools/agent-harness/core/gates/marrowstone-audit.mjs
// Standalone deterministic Marrowstone Contract Auditor (MS-AUD-001 through MS-AUD-012).
// Runs in two modes:
//   1. CLI mode: `pnpm ms-audit [--json] [--file <path>]`
//   2. PostToolUse hook mode: fast single-file feedback on Edit/Write in src/

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const FORBIDDEN_FONTS_RE = /\b(Inter|Roboto|SF Pro|Plus Jakarta Sans|Geist)\b/g;
const RAW_COLOR_RE = /(?:#[0-9a-fA-F]{3,8}\b|\brgba?\s*\()/g;
const TAILWIND_ROUNDED_RE = /\brounded-(?!none\b)[a-z0-9[\]-]+\b/g;
const LEGACY_NS_RE = /\b(?:obsidian-biomorph|bio-brutalist-v0)\b/gi;
const SCAN_EXTS = new Set(['.css', '.ts', '.tsx', '.astro', '.mdx', '.md']);

function walkFiles(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'dist' || name === '.astro' || name.startsWith('.'))
      continue;
    const full = path.join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walkFiles(full, out);
    else if (SCAN_EXTS.has(path.extname(name))) out.push(full);
  }
  return out;
}

function stripComments(text, isCss) {
  let out = text.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
  if (!isCss) {
    out = out.replace(/(^|[^:])\/\/.*$/gm, '$1');
  }
  return out;
}

function lineNumberAt(text, index) {
  let line = 1;
  for (let i = 0; i < index && i < text.length; i++) {
    if (text[i] === '\n') line++;
  }
  return line;
}

export function auditSingleFile(repoRoot, absPath) {
  const rel = path.relative(repoRoot, absPath).replaceAll('\\', '/');
  const ext = path.extname(absPath);
  const raw = readFileSync(absPath, 'utf8');
  const isCss = ext === '.css';
  const isTokens = rel.startsWith('src/marrowstone/tokens/');
  const isMonograph = rel.startsWith('src/content/monographs/');
  const cleaned = stripComments(raw, isCss);
  const findings = [];

  const push = (severity, rule, line, message) =>
    findings.push({ severity, rule, file: rel, line, message });

  // MS-AUD-001: border-radius != 0 / 0px / var(--radius-structure) (whitelist .ms-status-node & @keyframes ms-breathe)
  if (isCss) {
    const brRe = /border-radius\s*:\s*([^;}{]+);/g;
    let m;
    while ((m = brRe.exec(cleaned)) !== null) {
      const val = m[1].trim();
      if (/^(?:0(?:px)?|var\(--radius-structure\)|none|inherit|initial)$/.test(val)) continue;
      const before = cleaned.slice(Math.max(0, m.index - 260), m.index);
      if (/\.ms-status-node\b|@keyframes\s+ms-breathe\b/.test(before)) continue;
      push(
        'BLOCKER',
        'MS-AUD-001',
        lineNumberAt(cleaned, m.index),
        `Forbidden non-zero border-radius: "${val}"`
      );
    }
  } else {
    let m;
    while ((m = TAILWIND_ROUNDED_RE.exec(cleaned)) !== null) {
      push(
        'BLOCKER',
        'MS-AUD-001',
        lineNumberAt(cleaned, m.index),
        `Forbidden Tailwind radius class "${m[0]}"`
      );
    }
    TAILWIND_ROUNDED_RE.lastIndex = 0;
  }

  // MS-AUD-002: Forbidden SaaS typefaces
  if (!isMonograph) {
    let m;
    while ((m = FORBIDDEN_FONTS_RE.exec(cleaned)) !== null) {
      push(
        'BLOCKER',
        'MS-AUD-002',
        lineNumberAt(cleaned, m.index),
        `Forbidden SaaS typeface "${m[1]}"`
      );
    }
    FORBIDDEN_FONTS_RE.lastIndex = 0;
  }

  // MS-AUD-003: Soft blur shadows or backdrop-filter blur
  if (isCss) {
    const bfRe = /backdrop-filter\s*:\s*[^;]*blur\s*\(/gi;
    let m;
    while ((m = bfRe.exec(cleaned)) !== null) {
      push(
        'BLOCKER',
        'MS-AUD-003',
        lineNumberAt(cleaned, m.index),
        'Forbidden glassmorphism backdrop-filter blur(...)'
      );
    }
    const bsRe = /box-shadow\s*:\s*([^;}{]+);/g;
    while ((m = bsRe.exec(cleaned)) !== null) {
      const val = m[1].trim();
      if (/^none(?:\s*!important)?$/i.test(val)) continue;
      // Approved 0px-blur raking shadow (e.g. `10px 10px 0px 0px var(--shadow-cantilever)`)
      const lengths = val.match(/-?\d+(?:\.\d+)?(?:px|rem|em)/g) ?? [];
      const blurVal = lengths[2] ? Number.parseFloat(lengths[2]) : 0;
      if (blurVal > 0) {
        push(
          'BLOCKER',
          'MS-AUD-003',
          lineNumberAt(cleaned, m.index),
          `Forbidden blurred box-shadow ("${val}")`
        );
      }
    }
  }

  // MS-AUD-004: Hardcoded #hex / rgb( / rgba( outside token definitions & SVG brand assets
  if (!isTokens && !rel.startsWith('src/assets/') && !isMonograph && !rel.endsWith('tokens.css')) {
    let m;
    while ((m = RAW_COLOR_RE.exec(cleaned)) !== null) {
      const lineIdx = lineNumberAt(cleaned, m.index);
      const lineText = cleaned.split('\n')[lineIdx - 1] ?? '';
      // Skip URL fragments (#section) or data URIs in CSS/MDX comments
      if (
        m[0].startsWith('#') &&
        /(?:href=|url\(|id=|clipPath|#[a-zA-Z_-]{3,})/.test(lineText) &&
        !/[:\s,]#[0-9a-fA-F]{3,8}\b/.test(lineText)
      ) {
        continue;
      }
      // Allow CSS variable fallback only when inside var(--..., fallback)
      if (/var\(--[^)]*$/.test(lineText.slice(0, lineText.indexOf(m[0])))) continue;
      push(
        'BLOCKER',
        'MS-AUD-004',
        lineIdx,
        `Hardcoded color literal "${m[0]}" — use var(--*) from @marrowstone/tokens`
      );
    }
    RAW_COLOR_RE.lastIndex = 0;
  }

  // MS-AUD-005: Inline style={{...}} on structural UI components (allow --* custom props or canvas geometry)
  if (
    (ext === '.tsx' || ext === '.astro') &&
    /^src\/marrowstone\/ui\/(?:shell|editorial|lab)\//.test(rel)
  ) {
    const stRe = /style=\{\{([\s\S]*?)\}\}/g;
    let m;
    while ((m = stRe.exec(cleaned)) !== null) {
      const inner = m[1].trim();
      const nonCustomProp = inner
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .some(
          (entry) =>
            !/^['"]--[a-z0-9-]+['"]\s*:/.test(entry) && !/^(?:width|height|cursor)\s*:/.test(entry)
        );
      if (nonCustomProp) {
        push(
          'BLOCKER',
          'MS-AUD-005',
          lineNumberAt(cleaned, m.index),
          'Inline style={{...}} on structural UI component'
        );
      }
    }
  }

  // MS-AUD-006: Unstyled <input type="range"> without .ms-slider
  if (ext === '.tsx' || ext === '.astro' || ext === '.mdx') {
    const rangeRe = /<input\b[^>]*type=["']range["'][^>]*>/g;
    let m;
    while ((m = rangeRe.exec(cleaned)) !== null) {
      if (!/\bms-slider\b/.test(m[0])) {
        push(
          'BLOCKER',
          'MS-AUD-006',
          lineNumberAt(cleaned, m.index),
          '<input type="range"> must include class "ms-slider"'
        );
      }
    }
  }

  // MS-AUD-007 & MS-AUD-008: SpecimenChamber static SVG fallback & stable RAF deps
  if (rel.endsWith('SpecimenChamber.tsx')) {
    if (!/(SpecimenPlateSvg|<svg\b)/.test(cleaned)) {
      push('BLOCKER', 'MS-AUD-007', 1, 'SpecimenChamber must render a static <svg> fallback plate');
    }
    const rafEffectRe = /useEffect\s*\([\s\S]*?requestAnimationFrame[\s\S]*?,\s*\[([^\]]*)\]\s*\)/g;
    let m;
    while ((m = rafEffectRe.exec(cleaned)) !== null) {
      const deps = m[1];
      const badDep = /\b(entropy|gateScale|viscosity|gateLocked)\b/.exec(deps);
      if (badDep) {
        push(
          'BLOCKER',
          'MS-AUD-008',
          lineNumberAt(cleaned, m.index),
          `SpecimenChamber RAF useEffect dependency array must not include live target "${badDep[1]}"`
        );
      }
    }
  }

  // MS-AUD-010: Legacy namespace leaks
  {
    let m;
    while ((m = LEGACY_NS_RE.exec(cleaned)) !== null) {
      push(
        'BLOCKER',
        'MS-AUD-010',
        lineNumberAt(cleaned, m.index),
        `Legacy namespace leak "${m[0]}"`
      );
    }
    LEGACY_NS_RE.lastIndex = 0;
  }

  // MS-AUD-011: Single Rupture Rule (>2 SpecimenChamber instances per page/MDX)
  if (ext === '.mdx' || ext === '.astro') {
    const matches = cleaned.match(/<SpecimenChamber\b/g) ?? [];
    if (matches.length > 2) {
      push(
        'WARNING',
        'MS-AUD-011',
        1,
        `Single Rupture Rule: ${matches.length} <SpecimenChamber> instances in one file (max 2 without section separation)`
      );
    }
  }

  return findings;
}

export function auditRepo(repoRoot, singleFilePath = null) {
  const findings = [];

  if (singleFilePath) {
    const abs = path.isAbsolute(singleFilePath)
      ? singleFilePath
      : path.resolve(repoRoot, singleFilePath);
    if (existsSync(abs) && SCAN_EXTS.has(path.extname(abs))) {
      findings.push(...auditSingleFile(repoRoot, abs));
    }
    return {
      ok: !findings.some((f) => f.severity === 'BLOCKER'),
      blockers: findings.filter((f) => f.severity === 'BLOCKER').length,
      warnings: findings.filter((f) => f.severity === 'WARNING').length,
      findings,
    };
  }

  const files = walkFiles(path.resolve(repoRoot, 'src'));
  for (const f of files) {
    findings.push(...auditSingleFile(repoRoot, f));
  }

  // MS-AUD-009: Single source of truth (no duplicated tokens.css or primitives.css outside src/marrowstone/tokens)
  const tokenCssFiles = files
    .map((f) => path.relative(repoRoot, f).replaceAll('\\', '/'))
    .filter((rel) => rel.endsWith('/tokens.css') || rel.endsWith('/primitives.css'));
  for (const rel of tokenCssFiles) {
    if (rel !== 'src/marrowstone/tokens/tokens.css') {
      findings.push({
        severity: 'BLOCKER',
        rule: 'MS-AUD-009',
        file: rel,
        line: 1,
        message: 'Duplicated tokens.css/primitives.css outside canonical src/marrowstone/tokens/',
      });
    }
  }

  // MS-AUD-012: Mandatory @media print hygiene across Marrowstone stylesheets
  const allCssText = files
    .filter((f) => f.endsWith('.css'))
    .map((f) => readFileSync(f, 'utf8'))
    .join('\n');
  const printBlocks = [...allCssText.matchAll(/@media\s+print\s*\{([\s\S]*?)\n\}/g)]
    .map((m) => m[1])
    .join('\n');
  for (const requiredSelector of [
    '.ms-spine-actions',
    '.ms-chamber-deck',
    '.ms-cantilever-actions',
    '.ms-cantilever-slab',
  ]) {
    if (!printBlocks.includes(requiredSelector)) {
      findings.push({
        severity: 'BLOCKER',
        rule: 'MS-AUD-012',
        file: 'src/marrowstone/ui/styles/',
        line: 1,
        message: `Missing @media print hygiene rule for "${requiredSelector}"`,
      });
    }
  }

  const blockers = findings.filter((f) => f.severity === 'BLOCKER').length;
  const warnings = findings.filter((f) => f.severity === 'WARNING').length;
  return { ok: blockers === 0, blockers, warnings, findings };
}

export default {
  id: 'marrowstone-audit',
  failClosed: false,
  handle: (ctx) => {
    if (ctx.event !== 'post_tool_use' || !ctx.tool?.filePath) return { decision: 'allow' };
    const projectDir = ctx.projectDir || ctx.cwd || process.cwd();
    const abs = path.isAbsolute(ctx.tool.filePath)
      ? ctx.tool.filePath
      : path.resolve(projectDir, ctx.tool.filePath);
    const rel = path.relative(projectDir, abs).replaceAll('\\', '/');
    if (!rel.startsWith('src/')) return { decision: 'allow' };

    const res = auditRepo(projectDir, abs);
    if (res.findings.length === 0) return { decision: 'allow' };

    const lines = res.findings.map(
      (f) => `- [${f.severity}] ${f.rule} ${f.file}:${f.line} — ${f.message}`
    );
    return {
      decision: 'allow',
      injectSystemMessage: `marrowstone-audit detected ${res.blockers} blocker(s), ${res.warnings} warning(s) in ${rel}:\n${lines.join('\n')}\nFix all blockers before committing.`,
    };
  },
};

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const asJson = args.includes('--json');
  const fIdx = args.indexOf('--file');
  const singleFile = fIdx >= 0 ? args[fIdx + 1] : null;
  const res = auditRepo(process.cwd(), singleFile);

  if (asJson) {
    process.stdout.write(`${JSON.stringify(res, null, 2)}\n`);
  } else if (res.findings.length === 0) {
    console.log('ms-audit PASS (0 blockers, 0 warnings)');
  } else {
    for (const f of res.findings) {
      console.error(`[${f.severity}] ${f.rule} ${f.file}:${f.line} — ${f.message}`);
    }
    console.error(
      `ms-audit ${res.ok ? 'PASS (with warnings)' : 'FAIL'} (${res.blockers} blockers, ${res.warnings} warnings)`
    );
  }
  process.exit(res.ok ? 0 : 1);
}
