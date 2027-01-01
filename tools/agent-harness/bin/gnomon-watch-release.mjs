#!/usr/bin/env node
// tools/agent-harness/bin/gnomon-watch-release.mjs
// Local background watcher spawned after raising/queuing a PR (zero LLM tokens while polling).
// Stage 1: Watches PR CI checks & auto-merge until MERGED (exits non-zero on conflict/failure/close).
// Stage 2: Watches `.github/workflows/release.yml` on the merge commit SHA until completed.
// Stage 3: Executes `pnpm verify:live --url https://jexos.io` from the local network so Cloudflare
//          Free-plan Bot Fight Mode stays fully intact and the local agent session handles any failure.
//
// Usage:
//   node tools/agent-harness/bin/gnomon-watch-release.mjs <pr-number> [--url https://jexos.io] [--interval 15] [--timeout 900]

import { execFileSync, spawnSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

const FAIL_CONCLUSIONS = new Set(['FAILURE', 'TIMED_OUT', 'CANCELLED', 'ACTION_REQUIRED', 'STALE']);

function parseFlags(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const tok = argv[i];
    if (tok.startsWith('--')) {
      const key = tok.slice(2);
      const val = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
      flags[key] = val;
    } else {
      positional.push(tok);
    }
  }
  return { positional, flags };
}

export function classifyPrState(pr) {
  if (!pr) return { status: 'pending' };
  if (pr.state === 'MERGED') {
    const sha = pr.mergeCommit?.oid || '';
    return sha ? { status: 'merged', mergeSha: sha } : { status: 'pending' };
  }
  if (pr.state === 'CLOSED') {
    return { status: 'closed', reason: 'PR was closed without merging.' };
  }
  if (String(pr.mergeStateStatus || '').toUpperCase() === 'DIRTY') {
    return { status: 'conflict', reason: 'PR has merge conflicts (mergeStateStatus=DIRTY).' };
  }
  const checks = Array.isArray(pr.statusCheckRollup) ? pr.statusCheckRollup : [];
  const failed = checks.filter((c) =>
    FAIL_CONCLUSIONS.has(String(c.conclusion || '').toUpperCase())
  );
  if (failed.length > 0) {
    const names = failed.map((c) => c.name || c.context || 'check').join(', ');
    return { status: 'ci_failed', reason: `PR check(s) failed: ${names}` };
  }
  return { status: 'pending' };
}

export function classifyReleaseRun(runs) {
  if (!Array.isArray(runs) || runs.length === 0) return { status: 'waiting' };
  const run = runs[0];
  if (run.status !== 'completed') {
    return { status: 'in_progress', runId: run.databaseId, url: run.url };
  }
  if (String(run.conclusion || '').toLowerCase() === 'success') {
    return { status: 'succeeded', runId: run.databaseId, url: run.url };
  }
  return {
    status: 'failed',
    runId: run.databaseId,
    url: run.url,
    conclusion: run.conclusion || 'failure',
  };
}

export async function watchPrAndRelease({
  prNumber,
  url = 'https://jexos.io',
  intervalMs = 15_000,
  timeoutMs = 900_000,
  fetchPr,
  fetchReleaseRuns,
  runVerifyLive,
  sleepImpl = delay,
  nowImpl = Date.now,
  log = (msg) => console.log(msg),
}) {
  const deadline = nowImpl() + timeoutMs;
  let mergeSha = '';

  // Stage 1: Wait for PR checks & merge
  log(`gnomon-watch-release: watching PR #${prNumber} for CI & merge...`);
  while (true) {
    const pr = await fetchPr(prNumber);
    const state = classifyPrState(pr);

    if (state.status === 'merged') {
      mergeSha = state.mergeSha;
      log(`PR_MERGED: PR #${prNumber} merged at ${mergeSha}`);
      break;
    }
    if (state.status === 'conflict') {
      return { ok: false, code: 'PR_CONFLICT', exitCode: 2, message: state.reason };
    }
    if (state.status === 'ci_failed') {
      return { ok: false, code: 'CI_FAILED', exitCode: 1, message: state.reason };
    }
    if (state.status === 'closed') {
      return { ok: false, code: 'PR_CLOSED', exitCode: 3, message: state.reason };
    }
    if (nowImpl() >= deadline) {
      return {
        ok: false,
        code: 'TIMEOUT_PR',
        exitCode: 4,
        message: `Timed out waiting for PR #${prNumber} to merge.`,
      };
    }
    await sleepImpl(intervalMs);
  }

  // Stage 2: Wait for release.yml workflow on merge commit SHA
  log(`gnomon-watch-release: watching release.yml for commit ${mergeSha.slice(0, 8)}...`);
  let releaseUrl = '';
  let releaseRunId = null;
  while (true) {
    const runs = await fetchReleaseRuns(mergeSha);
    const rel = classifyReleaseRun(runs);
    if (rel.status === 'succeeded') {
      releaseUrl = rel.url || '';
      releaseRunId = rel.runId ?? null;
      log(`RELEASE_DEPLOYED: release.yml succeeded (${releaseUrl || mergeSha.slice(0, 8)})`);
      break;
    }
    if (rel.status === 'failed') {
      return {
        ok: false,
        code: 'RELEASE_FAILED',
        exitCode: 5,
        mergeSha,
        releaseUrl: rel.url || '',
        message: `release.yml ended with "${rel.conclusion}" (${rel.url || rel.runId}).`,
      };
    }
    if (nowImpl() >= deadline) {
      return {
        ok: false,
        code: 'TIMEOUT_RELEASE',
        exitCode: 6,
        mergeSha,
        message: `Timed out waiting for release.yml on ${mergeSha.slice(0, 8)}.`,
      };
    }
    await sleepImpl(intervalMs);
  }

  // Stage 3: Execute local `pnpm verify:live --url <url>` from the local session network
  log(`gnomon-watch-release: running local live verification against ${url}...`);
  const live = await runVerifyLive(url);
  if (live.status !== 0) {
    return {
      ok: false,
      code: 'LIVE_VERIFY_FAILED',
      exitCode: 7,
      mergeSha,
      releaseUrl,
      output: `${live.stdout || ''}${live.stderr || ''}`.trim(),
      message: `Local verify:live failed against ${url} after release.yml succeeded.`,
    };
  }

  return {
    ok: true,
    code: 'LIVE_VERIFIED',
    exitCode: 0,
    mergeSha,
    releaseRunId,
    releaseUrl,
    output: (live.stdout || '').trim(),
    message: `LIVE_VERIFIED: PR #${prNumber} deployed (${mergeSha.slice(0, 8)}) and passed local verify:live @ ${url}`,
  };
}

function defaultFetchPr(prNumber) {
  const out = execFileSync(
    'gh',
    [
      'pr',
      'view',
      String(prNumber),
      '--json',
      'state,mergeCommit,mergeStateStatus,statusCheckRollup',
    ],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
  );
  return JSON.parse(out);
}

function defaultFetchReleaseRuns(mergeSha) {
  const out = execFileSync(
    'gh',
    [
      'run',
      'list',
      '--workflow',
      'release.yml',
      '--commit',
      mergeSha,
      '--json',
      'databaseId,status,conclusion,url',
      '--limit',
      '5',
    ],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
  );
  return JSON.parse(out);
}

function defaultRunVerifyLive(url) {
  const res = spawnSync('pnpm', ['verify:live', '--url', url], {
    cwd: process.cwd(),
    encoding: 'utf8',
  });
  if (res.stdout) process.stdout.write(res.stdout);
  if (res.stderr) process.stderr.write(res.stderr);
  return { status: res.status ?? 1, stdout: res.stdout || '', stderr: res.stderr || '' };
}

async function main() {
  const { positional, flags } = parseFlags(process.argv.slice(2));
  const prNumber = positional[0] ? String(positional[0]).replace(/^#/, '') : '';
  if (!prNumber || !/^\d+$/.test(prNumber)) {
    console.error(
      'Usage: gnomon-watch-release.mjs <pr-number> [--url https://jexos.io] [--interval 15] [--timeout 900]'
    );
    process.exit(2);
  }

  const url = typeof flags.url === 'string' ? flags.url : 'https://jexos.io';
  const intervalMs = Number(flags.interval || 15) * 1000;
  const timeoutMs = Number(flags.timeout || 900) * 1000;

  const result = await watchPrAndRelease({
    prNumber,
    url,
    intervalMs,
    timeoutMs,
    fetchPr: defaultFetchPr,
    fetchReleaseRuns: defaultFetchReleaseRuns,
    runVerifyLive: defaultRunVerifyLive,
  });

  if (result.ok) {
    console.log(result.message);
    if (result.releaseUrl) console.log(`Release Run: ${result.releaseUrl}`);
    console.log(
      'Next: fetch latest gnomon-ledger (`pnpm gnomon sync --no-push`), record DW proof (`pnpm gnomon prove <GNM-NNN> --dw DW-n --evidence "..."`), transition `<GNM-NNN>` to `done`, and `pnpm gnomon sync`.'
    );
    process.exit(0);
  } else {
    console.error(`${result.code}: ${result.message}`);
    process.exit(result.exitCode || 1);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(
      `gnomon-watch-release ERROR: ${err instanceof Error ? err.message : String(err)}`
    );
    process.exit(1);
  });
}
