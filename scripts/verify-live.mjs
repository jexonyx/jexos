#!/usr/bin/env node
// scripts/verify-live.mjs
// Post-deploy live verification probe run locally via `gnomon-watch-release` (and `pnpm verify:live`).
// Verifies HTTP 200 across core routes, active registers, published sequences & monographs,
// live privacy/bot headers, RSS XML validity, and OG image delivery under a permitted preview UA.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const ACTIVE_REGISTERS = new Set(['praxis', 'logos']);

function parseArg(name, fallback) {
  const idx = process.argv.indexOf(name);
  return idx >= 0 && process.argv[idx + 1] ? process.argv[idx + 1] : fallback;
}

function extractFrontmatterField(raw, key) {
  const m = raw.match(new RegExp(`^${key}:\\s*["']?([^"'\\r\\n]+)["']?`, 'm'));
  return m ? m[1].trim() : null;
}

function discoverPublishedMonographs(repoRoot) {
  const dir = path.resolve(repoRoot, 'src/content/monographs');
  if (!existsSync(dir)) return [];
  const items = [];
  for (const file of readdirSync(dir)
    .filter((f) => /\.(md|mdx)$/.test(f))
    .sort()) {
    const raw = readFileSync(path.join(dir, file), 'utf8');
    if (extractFrontmatterField(raw, 'status') === 'DRAFT') continue;
    items.push({
      slug: file.replace(/\.(md|mdx)$/, ''),
      register: extractFrontmatterField(raw, 'register'),
    });
  }
  return items;
}

function discoverPublishedDispatchRegisters(repoRoot) {
  const dir = path.resolve(repoRoot, 'src/content/dispatches');
  if (!existsSync(dir)) return [];
  const registers = [];
  for (const file of readdirSync(dir)
    .filter((f) => /\.(md|mdx)$/.test(f))
    .sort()) {
    const raw = readFileSync(path.join(dir, file), 'utf8');
    if (extractFrontmatterField(raw, 'status') === 'DRAFT') continue;
    const reg = extractFrontmatterField(raw, 'register');
    if (reg) registers.push(reg);
  }
  return registers;
}

function discoverPublishedSequenceSlugs(repoRoot) {
  const dir = path.resolve(repoRoot, 'src/content/sequences');
  if (!existsSync(dir)) return [];
  const slugs = [];
  for (const file of readdirSync(dir)
    .filter((f) => /\.json$/.test(f))
    .sort()) {
    const parsed = JSON.parse(readFileSync(path.join(dir, file), 'utf8'));
    if (parsed.status === 'DRAFT') continue;
    slugs.push(file.replace(/\.json$/, ''));
  }
  return slugs;
}

async function probe(url, headers = {}) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Slackbot-LinkExpanding 1.0', ...headers },
    redirect: 'follow',
    signal: AbortSignal.timeout(15_000),
  });
  return { status: res.status, headers: res.headers, body: await res.text() };
}

async function main() {
  const baseUrl = parseArg('--url', 'https://jexos.io').replace(/\/$/, '');
  const monographs = discoverPublishedMonographs(process.cwd());
  const slugs = monographs.map((m) => m.slug);
  const dispatchRegisters = discoverPublishedDispatchRegisters(process.cwd());
  const activeRegisterSlugs = [
    ...new Set([...monographs.map((m) => m.register).filter(Boolean), ...dispatchRegisters]),
  ]
    .filter((reg) => ACTIVE_REGISTERS.has(reg))
    .sort();
  const sequenceSlugs = discoverPublishedSequenceSlugs(process.cwd());
  const errors = [];

  const isolatedRoutes = ['/curved-triangle/'];
  const htmlRoutes = [
    '/',
    '/sequences',
    ...sequenceSlugs.map((s) => `/sequences/${s}`),
    ...activeRegisterSlugs.map((r) => `/registers/${r}`),
    '/lab',
    ...slugs.map((s) => `/monographs/${s}`),
    ...isolatedRoutes,
  ];
  for (const route of htmlRoutes) {
    const res = await probe(`${baseUrl}${route}`);
    if (res.status !== 200) {
      errors.push(`${route}: expected HTTP 200, got ${res.status}`);
      continue;
    }
    const xRobots = res.headers.get('x-robots-tag') || '';
    if (!xRobots.includes('noai') || !xRobots.includes('noindex')) {
      errors.push(`${route}: missing expected X-Robots-Tag noindex/noai header (got "${xRobots}")`);
    }
    const tdm = res.headers.get('tdm-reservation') || '';
    if (tdm !== '1') {
      errors.push(`${route}: missing TDM-Reservation: 1 header (got "${tdm}")`);
    }
    if (isolatedRoutes.includes(route) && /<a[\s>]/i.test(res.body)) {
      errors.push(`${route}: isolated page must not contain anchors`);
    }
  }

  // Verify /rss.xml
  const rss = await probe(`${baseUrl}/rss.xml`);
  if (rss.status !== 200 || !rss.body.includes('<rss')) {
    errors.push(`/rss.xml: expected HTTP 200 valid RSS XML, got ${rss.status}`);
  }

  // Verify OG cards with permitted preview unfurler UA
  const ogRoutes = [
    '/og/home.png',
    '/og/sequences.png',
    '/og/lab.png',
    ...slugs.map((s) => `/og/monographs/${s}.png`),
  ];
  for (const ogRoute of ogRoutes) {
    const res = await fetch(`${baseUrl}${ogRoute}`, {
      headers: { 'User-Agent': 'Slackbot-LinkExpanding 1.0' },
      signal: AbortSignal.timeout(15_000),
    });
    const ct = res.headers.get('content-type') || '';
    if (res.status !== 200 || !ct.includes('image/png')) {
      errors.push(`${ogRoute}: expected HTTP 200 image/png, got ${res.status} (${ct})`);
    }
  }

  if (errors.length > 0) {
    for (const e of errors) console.error(`LIVE PROBE FAIL: ${e}`);
    process.exit(1);
  }
  console.log(
    `verify-live PASS (${htmlRoutes.length} routes + /rss.xml + ${ogRoutes.length} OG cards @ ${baseUrl})`
  );
}

main().catch((err) => {
  console.error(`verify-live ERROR: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
