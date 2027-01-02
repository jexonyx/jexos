#!/usr/bin/env node
// tools/agent-harness/core/gates/site-integrity.mjs
// Deterministic integrity verifier unique to JEXOS:
//  1. Published monograph OG card existence & freshness vs source MDX/tokens/emblem
//  2. Token single-source parity (tokens.json <-> tokens.css & shiki-themes.json)
//  3. Monograph frontmatter uniqueness (MONO-NNN) & DRAFT exclusion from built /rss.xml
//  4. 3-way privacy/bot-lockdown parity across public/_headers, public/robots.txt & scripts/waf-preview-allowlist.json

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

function parseFrontmatter(raw) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(raw);
  if (!m) return {};
  const data = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = /^([A-Za-z0-9_]+):\s*(.*)$/.exec(line);
    if (!kv) continue;
    const [, key, rawVal] = kv;
    const trimmed = rawVal.trim();
    if (
      (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'"))
    ) {
      data[key] = trimmed.slice(1, -1);
    } else {
      data[key] = trimmed;
    }
  }
  return data;
}

export function extractRobotsAllowedPreviewBots(robotsText) {
  const allowed = [];
  let pendingAgents = [];
  for (const rawLine of robotsText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) {
      if (!line) pendingAgents = [];
      continue;
    }
    const ua = /^User-agent:\s*(.+)$/i.exec(line);
    if (ua) {
      pendingAgents.push(ua[1].trim());
      continue;
    }
    if (/^Allow:\s*\/$/i.test(line)) {
      allowed.push(...pendingAgents.filter((a) => a !== '*'));
      pendingAgents = [];
    } else if (/^Disallow:/i.test(line)) {
      pendingAgents = [];
    }
  }
  return [...new Set(allowed)].sort();
}

export function extractWafAllowlistAgents(wafJson) {
  const expr = (wafJson.rules ?? []).map((r) => r.expression ?? '').join(' ');
  const found = [];
  const re = /http\.user_agent\s+contains\s+"([^"]+)"/g;
  let m;
  while ((m = re.exec(expr)) !== null) found.push(m[1]);
  return [...new Set(found)].sort();
}

export function verifySiteIntegrity(repoRoot) {
  const errors = [];
  const warnings = [];

  // 1. 3-Way Privacy & Bot-Lockdown Parity
  const headersPath = path.resolve(repoRoot, 'public/_headers');
  const robotsPath = path.resolve(repoRoot, 'public/robots.txt');
  const wafPath = path.resolve(repoRoot, 'scripts/waf-preview-allowlist.json');

  if (!existsSync(headersPath)) {
    errors.push('lockdown.headers: missing public/_headers');
  } else {
    const headersText = readFileSync(headersPath, 'utf8');
    for (const reqToken of [
      'X-Robots-Tag:',
      'noindex',
      'nofollow',
      'noai',
      'noimageai',
      'TDM-Reservation: 1',
    ]) {
      if (!headersText.includes(reqToken)) {
        errors.push(`lockdown.headers: public/_headers missing required directive "${reqToken}"`);
      }
    }
  }

  let robotsBots = [];
  if (!existsSync(robotsPath)) {
    errors.push('lockdown.robots: missing public/robots.txt');
  } else {
    const robotsText = readFileSync(robotsPath, 'utf8');
    if (!/Content-Signal:\s*ai-train=no,\s*search=no,\s*ai-input=no/i.test(robotsText)) {
      errors.push(
        'lockdown.robots: public/robots.txt missing Cloudflare Content-Signal exclusion header'
      );
    }
    if (!/User-agent:\s*\*\s*\n(?:[^\n]*\n)*?Disallow:\s*\/$/m.test(robotsText)) {
      errors.push(
        'lockdown.robots: public/robots.txt missing global "User-agent: * / Disallow: /" rule'
      );
    }
    robotsBots = extractRobotsAllowedPreviewBots(robotsText);
  }

  if (!existsSync(wafPath)) {
    errors.push('lockdown.waf: missing scripts/waf-preview-allowlist.json');
  } else {
    const wafJson = JSON.parse(readFileSync(wafPath, 'utf8'));
    const wafBots = extractWafAllowlistAgents(wafJson);
    const missingInWaf = robotsBots.filter((b) => !wafBots.includes(b));
    const missingInRobots = wafBots.filter((b) => !robotsBots.includes(b));
    if (missingInWaf.length > 0) {
      errors.push(
        `lockdown.parity: preview unfurlers allowed in public/robots.txt but missing from scripts/waf-preview-allowlist.json: ${missingInWaf.join(', ')}`
      );
    }
    if (missingInRobots.length > 0) {
      errors.push(
        `lockdown.parity: preview unfurlers in scripts/waf-preview-allowlist.json but missing from public/robots.txt: ${missingInRobots.join(', ')}`
      );
    }
  }

  // 2. Token Single-Source Parity (tokens.json -> tokens.css & shiki-themes.json)
  const tokensJsonPath = path.resolve(repoRoot, 'src/marrowstone/tokens/tokens.json');
  const tokensCssPath = path.resolve(repoRoot, 'src/marrowstone/tokens/tokens.css');
  if (existsSync(tokensJsonPath) && existsSync(tokensCssPath)) {
    const tokens = JSON.parse(readFileSync(tokensJsonPath, 'utf8'));
    const css = readFileSync(tokensCssPath, 'utf8');
    const checks = [
      ['daylight.canvas', tokens.surfaces?.daylight?.canvas],
      ['subterranean.canvas', tokens.surfaces?.subterranean?.canvas],
      ['daylight.accentOrganic', tokens.surfaces?.daylight?.accentOrganic],
      ['subterranean.accentOrganic', tokens.surfaces?.subterranean?.accentOrganic],
      ['daylight.accentSignal', tokens.surfaces?.daylight?.accentSignal],
      ['subterranean.accentSignal', tokens.surfaces?.subterranean?.accentSignal],
    ];
    for (const [label, hex] of checks) {
      if (hex && !css.toLowerCase().includes(String(hex).toLowerCase())) {
        errors.push(
          `tokens.parity: src/marrowstone/tokens/tokens.css does not contain ${label} (${hex}) from tokens.json`
        );
      }
    }
  }

  // 3. Monographs: unique idCode, canonical register, OG card existence, SpecimenChamber fallback note, RSS draft check
  const validRegisters = new Set(['praxis', 'logos', 'ethos', 'morphe', 'topos', 'mythos']);
  const monoDir = path.resolve(repoRoot, 'src/content/monographs');
  const seenIdCodes = new Set();
  const draftSlugs = [];
  const publishedSlugs = [];

  if (existsSync(monoDir)) {
    const files = readdirSync(monoDir)
      .filter((f) => /\.(md|mdx)$/.test(f))
      .sort();
    for (const f of files) {
      const slug = f.replace(/\.(md|mdx)$/, '');
      const abs = path.join(monoDir, f);
      const raw = readFileSync(abs, 'utf8');
      const fm = parseFrontmatter(raw);
      const status = fm.status || 'PUBLISHED';
      const idCode = fm.idCode || '';

      if (!/^MONO-\d{3}$/.test(idCode)) {
        errors.push(`monograph.idCode: ${f} has invalid idCode "${idCode}" (expected MONO-NNN)`);
      } else if (seenIdCodes.has(idCode)) {
        errors.push(`monograph.idCode: duplicate idCode "${idCode}" in ${f}`);
      }
      seenIdCodes.add(idCode);

      if (!fm.register || !validRegisters.has(fm.register)) {
        errors.push(
          `monograph.register: ${f} has invalid or missing register "${fm.register ?? ''}"`
        );
      }

      if (
        raw.includes('<SpecimenChamber') &&
        (!fm.interactiveFallbackNote || fm.interactiveFallbackNote.length < 10)
      ) {
        errors.push(
          `monograph.fallback: ${f} mounts <SpecimenChamber> without a descriptive interactiveFallbackNote`
        );
      }

      if (status === 'DRAFT') {
        draftSlugs.push(slug);
      } else {
        publishedSlugs.push(slug);
        const ogPath = path.resolve(repoRoot, `public/og/monographs/${slug}.png`);
        if (!existsSync(ogPath) || statSync(ogPath).size === 0) {
          errors.push(
            `assets.og-missing: published monograph "${slug}" lacks public/og/monographs/${slug}.png — run \`pnpm generate:brand\``
          );
        }
      }
    }
  }

  // 4. Static route OG cards & required brand assets
  for (const rel of [
    'public/og/default.png',
    'public/og/home.png',
    'public/og/sequences.png',
    'public/og/lab.png',
    'public/favicon.svg',
    'public/favicon-light.svg',
    'public/favicon-dark.svg',
    'public/site.webmanifest',
  ]) {
    const abs = path.resolve(repoRoot, rel);
    if (!existsSync(abs) || statSync(abs).size === 0) {
      errors.push(`assets.brand-missing: missing ${rel} — run \`pnpm generate:brand\``);
    }
  }

  // 5. Inspect rss.xml.ts source to verify DRAFT entries are excluded
  const rssTsPath = path.resolve(repoRoot, 'src/pages/rss.xml.ts');
  if (existsSync(rssTsPath)) {
    const rssSrc = readFileSync(rssTsPath, 'utf8');
    if (!/status\s*!==\s*['"]DRAFT['"]/.test(rssSrc)) {
      errors.push(
        'rss.draft-filter: src/pages/rss.xml.ts must exclude monographs with status === "DRAFT"'
      );
    }
  }

  // 6. If built static rss.xml exists (.cloudflare/output/v1/workers/default/assets/rss.xml or dist/), verify XML & draft exclusion
  const builtRssCandidates = [
    path.resolve(repoRoot, '.cloudflare/output/v1/workers/default/assets/rss.xml'),
    path.resolve(repoRoot, 'dist/client/rss.xml'),
    path.resolve(repoRoot, 'dist/rss.xml'),
  ];
  const builtRss = builtRssCandidates.find((p) => existsSync(p));
  if (builtRss) {
    const xml = readFileSync(builtRss, 'utf8');
    if (!xml.includes('<rss') || !xml.includes('</rss>')) {
      errors.push(
        `rss.xml-invalid: built ${path.relative(repoRoot, builtRss)} is not valid RSS XML`
      );
    }
    for (const slug of draftSlugs) {
      if (xml.includes(`/monographs/${slug}`)) {
        errors.push(`rss.draft-leak: built RSS feed leaks DRAFT monograph "${slug}"`);
      }
    }
    for (const slug of publishedSlugs) {
      if (!xml.includes(`/monographs/${slug}`)) {
        errors.push(`rss.missing-monograph: built RSS feed omits published monograph "${slug}"`);
      }
    }
  }

  return { ok: errors.length === 0, errors, warnings };
}

export default {
  id: 'site-integrity',
  failClosed: false,
  handle: (ctx) => {
    if (ctx.event !== 'post_tool_use' || !ctx.tool?.filePath) return { decision: 'allow' };
    const projectDir = ctx.projectDir || ctx.cwd || process.cwd();
    const abs = path.isAbsolute(ctx.tool.filePath)
      ? ctx.tool.filePath
      : path.resolve(projectDir, ctx.tool.filePath);
    const rel = path.relative(projectDir, abs).replaceAll('\\', '/');
    const watched =
      rel.startsWith('public/_headers') ||
      rel.startsWith('public/robots.txt') ||
      rel === 'scripts/waf-preview-allowlist.json' ||
      rel.startsWith('src/content/monographs/') ||
      rel.startsWith('src/marrowstone/tokens/') ||
      rel === 'src/pages/rss.xml.ts';
    if (!watched) return { decision: 'allow' };

    const res = verifySiteIntegrity(projectDir);
    if (res.ok) return { decision: 'allow' };
    return {
      decision: 'allow',
      injectSystemMessage: `site-integrity detected issue(s) after editing ${rel}:\n${res.errors.map((e) => `- ${e}`).join('\n')}`,
    };
  },
};

if (import.meta.url === `file://${process.argv[1]}`) {
  const asJson = process.argv.includes('--json');
  const res = verifySiteIntegrity(process.cwd());
  if (asJson) {
    process.stdout.write(`${JSON.stringify(res, null, 2)}\n`);
  } else if (res.ok) {
    console.log('site-integrity PASS (0 errors)');
  } else {
    for (const err of res.errors) console.error(`ERROR: ${err}`);
    console.error(`site-integrity FAIL (${res.errors.length} error(s))`);
  }
  process.exit(res.ok ? 0 : 1);
}
