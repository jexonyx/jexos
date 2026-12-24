#!/usr/bin/env node
// .github/scripts/check-pr-gnomon.mjs
// Authoritative server-side PR lineage & Phase A DW-n proof verifier.
// Reads task specifications from `gnomon-ledger` (zero external SaaS API dependency).

import { GitLedgerStore } from '../../tools/agent-harness/core/tasks/git-ledger-store.ts';
import { PLACEHOLDER_RE } from '../../tools/agent-harness/core/tasks/schema.ts';

const BRANCH_RE = /^gnm-(\d{3,})\/[a-z0-9]+(?:-[a-z0-9]+)*$/;
const TITLE_RE = /^(GNM-\d{3,}):\s+\S.+/;
const REF_LINE_RE = /^(Closes|Refs)\s+(GNM-\d{3,})\s*$/gm;

function extractProofRows(prBody) {
  const lines = String(prBody || '').split(/\r?\n/);
  let inProof = false;
  let headers = null;
  const rows = new Map();

  for (const line of lines) {
    const h = /^#{1,4}\s+(.+?)\s*$/.exec(line);
    if (h) {
      if (inProof) break;
      if (/^proof(\s*\(.*\))?$/i.test(h[1])) inProof = true;
      continue;
    }
    if (!inProof || !line.trim().startsWith('|')) continue;
    const cells = line
      .trim()
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((c) => c.trim());
    if (cells.every((c) => /^:?-{2,}:?$/.test(c))) continue;
    if (!headers) {
      headers = cells.map((c) => c.toLowerCase());
    } else {
      const rec = {};
      headers.forEach((col, i) => {
        rec[col] = cells[i] ?? '';
      });
      if (rec.id) rows.set(rec.id, rec.proof ?? rec['proven by'] ?? '');
    }
  }
  return rows;
}

function main() {
  if (process.env.PR_AUTHOR_TYPE === 'Bot') process.exit(0);
  const labels = (process.env.PR_LABELS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (labels.includes('no-task')) {
    console.log('SKIP: PR labeled no-task');
    process.exit(0);
  }

  const branch = process.env.PR_BRANCH || '';
  const title = process.env.PR_TITLE || '';
  const body = process.env.PR_BODY || '';
  const errors = [];

  const bm = BRANCH_RE.exec(branch);
  const tm = TITLE_RE.exec(title);
  if (!bm) errors.push(`Branch "${branch}" must match "gnm-NNN/kebab-slug".`);
  if (!tm) errors.push(`PR title "${title}" must match "GNM-NNN: imperative summary".`);

  const directives = [...body.matchAll(REF_LINE_RE)].map((m) => ({
    verb: m[1].toLowerCase(),
    id: m[2],
  }));
  if (directives.length !== 1) {
    errors.push(
      `PR body must contain exactly one "Closes GNM-NNN" or "Refs GNM-NNN" line (found ${directives.length}).`
    );
  }

  const bKey = bm ? `GNM-${bm[1]}` : null;
  const tKey = tm ? tm[1] : null;
  const dKey = directives[0]?.id ?? null;
  if (bKey && tKey && dKey && (bKey !== tKey || tKey !== dKey)) {
    errors.push(`One task per PR: branch (${bKey}), title (${tKey}), and body (${dKey}) disagree.`);
  }

  if (errors.length === 0 && bKey) {
    const store = new GitLedgerStore(process.cwd());
    if (!store.isInitialized()) {
      console.warn('WARN: gnomon-ledger branch not found; skipping ledger lookup.');
    } else {
      const task = store.getTask(bKey);
      if (!task) {
        errors.push(`Task ${bKey} does not exist in gnomon-ledger.`);
      } else {
        if (task.type === 'epic') {
          errors.push(`${bKey} is an Epic; link an executable child task.`);
        }
        if (task.status === 'done' || task.status === 'canceled') {
          errors.push(`${bKey} is already "${task.status}".`);
        }

        const preRows = task.doneWhen.filter((r) => r.when === 'before_merge');
        const postRows = task.doneWhen.filter((r) => r.when === 'after_deploy');

        if (directives[0].verb === 'closes' && postRows.length > 0) {
          errors.push(
            `PR uses "Closes ${bKey}" but ${postRows.map((r) => r.id).join(', ')} require after_deploy verification; use "Refs ${bKey}".`
          );
        }

        const proofMap = extractProofRows(body);
        for (const row of preRows) {
          const proof = proofMap.get(row.id) ?? '';
          if (PLACEHOLDER_RE.test(proof)) {
            errors.push(
              `PR ## Proof table is missing concrete pre-merge evidence for ${row.id} (${row.check}).`
            );
          }
        }
      }
    }
  }

  if (errors.length > 0) {
    for (const e of errors) console.error(`FAIL: ${e}`);
    process.exit(1);
  }
  console.log(`PASS: PR lineage & Phase A proofs verified for ${bKey}.`);
}

main();
