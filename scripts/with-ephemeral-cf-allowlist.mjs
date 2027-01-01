#!/usr/bin/env node
// scripts/with-ephemeral-cf-allowlist.mjs
// Temporarily whitelists the current runner's egress IP via a Cloudflare IP Access Rule
// (evaluated before Free-plan Bot Fight Mode), runs the wrapped verification command with
// bounded propagation retry on HTTP 403, and always deletes the rule in `finally`.
//
// Usage:
//   CLOUDFLARE_API_TOKEN=... node scripts/with-ephemeral-cf-allowlist.mjs -- pnpm verify:live --url https://jexos.io

import { spawnSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

const CF_API_BASE = 'https://api.cloudflare.com/client/v4';
const NOTE_PREFIX = 'ephemeral: gnomon release verify-live';
const STALE_RULE_MAX_AGE_MS = 15 * 60 * 1000;

export function parseCloudflareTraceIp(traceText) {
  const m = /^ip=([^\r\n]+)$/m.exec(String(traceText || ''));
  return m ? m[1].trim() : null;
}

export async function detectEgressIp(fetchImpl = fetch) {
  const traceUrls = ['https://1.1.1.1/cdn-cgi/trace', 'https://cloudflare.com/cdn-cgi/trace'];
  for (const url of traceUrls) {
    try {
      const res = await fetchImpl(url, { signal: AbortSignal.timeout(10_000) });
      if (!res.ok) continue;
      const ip = parseCloudflareTraceIp(await res.text());
      if (ip) return ip;
    } catch {
      // Try next endpoint
    }
  }
  const res = await fetchImpl('https://api.ipify.org', { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`Unable to determine runner egress IP (HTTP ${res.status})`);
  const ip = (await res.text()).trim();
  if (!ip) throw new Error('Unable to determine runner egress IP (empty response)');
  return ip;
}

async function cfJson(fetchImpl, token, method, apiPath, body) {
  const res = await fetchImpl(`${CF_API_BASE}${apiPath}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(15_000),
  });
  const text = await res.text();
  let parsed = {};
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    parsed = { success: false, errors: [{ message: text }] };
  }
  if (!res.ok || parsed.success === false) {
    const detail = (parsed.errors ?? [])
      .map((e) => `${e.code ?? ''} ${e.message ?? ''}`.trim())
      .join('; ');
    const err = new Error(
      `Cloudflare API ${method} ${apiPath} failed (HTTP ${res.status}): ${detail || text}`
    );
    err.status = res.status;
    throw err;
  }
  return parsed.result;
}

export async function resolveZoneId(fetchImpl, token, zoneName, explicitZoneId) {
  if (explicitZoneId) return explicitZoneId;
  const zones = await cfJson(
    fetchImpl,
    token,
    'GET',
    `/zones?name=${encodeURIComponent(zoneName)}&status=active`
  );
  if (!Array.isArray(zones) || zones.length === 0 || !zones[0]?.id) {
    throw new Error(`Could not resolve active Cloudflare zone ID for "${zoneName}".`);
  }
  return zones[0].id;
}

export async function sweepStaleEphemeralRules(fetchImpl, token, zoneId, nowMs = Date.now()) {
  let deleted = 0;
  try {
    const rules = await cfJson(
      fetchImpl,
      token,
      'GET',
      `/zones/${zoneId}/firewall/access_rules/rules?mode=whitelist&per_page=100`
    );
    for (const rule of Array.isArray(rules) ? rules : []) {
      if (typeof rule.notes !== 'string' || !rule.notes.startsWith(NOTE_PREFIX)) continue;
      const createdMs = Date.parse(rule.created_on || '');
      if (!Number.isFinite(createdMs) || nowMs - createdMs < STALE_RULE_MAX_AGE_MS) continue;
      await cfJson(
        fetchImpl,
        token,
        'DELETE',
        `/zones/${zoneId}/firewall/access_rules/rules/${rule.id}`
      );
      deleted += 1;
    }
  } catch {
    // Non-fatal: stale sweep should never block primary verification
  }
  return deleted;
}

export async function runWithEphemeralAllowlist({
  token,
  zoneName = 'jexos.io',
  zoneId: explicitZoneId,
  runId = 'local',
  maxAttempts = 4,
  retryDelayMs = 4_000,
  initialDelayMs = 2_000,
  fetchImpl = fetch,
  sleepImpl = delay,
  execCommand,
}) {
  if (!token) {
    throw new Error(
      'Missing CLOUDFLARE_API_TOKEN (or CLOUDFLARE_VERIFY_API_TOKEN). Grant Zone -> Firewall Services: Edit scoped to jexos.io.'
    );
  }

  const zoneId = await resolveZoneId(fetchImpl, token, zoneName, explicitZoneId);
  await sweepStaleEphemeralRules(fetchImpl, token, zoneId);

  const ip = await detectEgressIp(fetchImpl);
  const target = ip.includes(':') ? 'ip6' : 'ip';
  const notes = `${NOTE_PREFIX} (run:${runId})`;

  let createdRule;
  try {
    createdRule = await cfJson(
      fetchImpl,
      token,
      'POST',
      `/zones/${zoneId}/firewall/access_rules/rules`,
      {
        mode: 'whitelist',
        configuration: { target, value: ip },
        notes,
      }
    );
  } catch (err) {
    if (err && (err.status === 403 || /10000|Authentication error/i.test(String(err.message)))) {
      throw new Error(
        `${err.message}\nHint: Grant "Zone -> Firewall Services: Edit" scoped to "${zoneName}" on CLOUDFLARE_API_TOKEN (or set CLOUDFLARE_VERIFY_API_TOKEN in the GitHub production environment).`
      );
    }
    throw err;
  }

  const ruleId = createdRule?.id;
  if (!ruleId) throw new Error('Cloudflare API created IP Access Rule without returning an id.');

  let cleanedUp = false;
  const cleanup = async () => {
    if (cleanedUp) return;
    cleanedUp = true;
    await cfJson(
      fetchImpl,
      token,
      'DELETE',
      `/zones/${zoneId}/firewall/access_rules/rules/${ruleId}`
    );
  };

  try {
    if (initialDelayMs > 0) await sleepImpl(initialDelayMs);
    let lastResult = { status: 1, stdout: '', stderr: '' };
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      lastResult = await execCommand(attempt);
      if (lastResult.status === 0) {
        return { ok: true, attempts: attempt, ip, ruleId, lastResult };
      }
      const combined = `${lastResult.stdout || ''}\n${lastResult.stderr || ''}`;
      const isPropagation403 = /\bgot 403\b/i.test(combined);
      if (!isPropagation403 || attempt === maxAttempts) {
        return { ok: false, attempts: attempt, ip, ruleId, lastResult };
      }
      await sleepImpl(retryDelayMs);
    }
    return { ok: false, attempts: maxAttempts, ip, ruleId, lastResult };
  } finally {
    await cleanup();
  }
}

async function main() {
  const argv = process.argv.slice(2);
  const sepIdx = argv.indexOf('--');
  const cmd = sepIdx >= 0 ? argv.slice(sepIdx + 1) : argv;
  if (cmd.length === 0) {
    console.error('Usage: with-ephemeral-cf-allowlist.mjs -- <command> [args...]');
    process.exit(2);
  }

  const token = process.env.CLOUDFLARE_VERIFY_API_TOKEN || process.env.CLOUDFLARE_API_TOKEN || '';
  const zoneName = process.env.CLOUDFLARE_ZONE_NAME || 'jexos.io';
  const zoneId = process.env.CLOUDFLARE_ZONE_ID || undefined;
  const runId = process.env.GITHUB_RUN_ID || `local-${process.pid}`;

  const result = await runWithEphemeralAllowlist({
    token,
    zoneName,
    zoneId,
    runId,
    execCommand: (attempt) => {
      console.log(`ephemeral-cf-allowlist: running verification command (attempt ${attempt}/4)...`);
      const res = spawnSync(cmd[0], cmd.slice(1), {
        cwd: process.cwd(),
        env: process.env,
        encoding: 'utf8',
      });
      if (res.stdout) process.stdout.write(res.stdout);
      if (res.stderr) process.stderr.write(res.stderr);
      return { status: res.status ?? 1, stdout: res.stdout || '', stderr: res.stderr || '' };
    },
  });

  console.log(
    `ephemeral-cf-allowlist: removed temporary IP Access Rule ${result.ruleId} (attempts: ${result.attempts}).`
  );
  process.exit(result.ok ? 0 : result.lastResult.status || 1);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(
      `ephemeral-cf-allowlist ERROR: ${err instanceof Error ? err.message : String(err)}`
    );
    process.exit(1);
  });
}
