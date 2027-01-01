#!/usr/bin/env node
// tools/agent-harness/tests/test-harness-parity.mjs
// Dual-driver hexagonal harness contract & sharded gnomon-ledger test suite.
// Run with: node --test tools/agent-harness/tests/test-harness-parity.mjs

import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { claudeCodeHookAdapter } from '../adapters/claude-code/claude-adapter.ts';
import { ifMatchesCommand, translatePreToolUseForAgy } from '../adapters/agy/agy-hook-shim.mjs';
import { parseTranscriptLines } from '../core/transcript-reader.ts';
import { runAllCompilers } from '../core/compile-all.mjs';
import { compilePermissions } from '../core/compile-permissions.mjs';
import { evaluateLineageGate } from '../core/gates/lineage-gate.mjs';
import { evaluateCommitMsgGate } from '../core/gates/commit-msg-gate.mjs';
import { evaluateMergeDeployGate } from '../core/gates/merge-deploy-gate.mjs';
import { evaluateLedgerGuard } from '../core/gates/ledger-guard.mjs';
import { auditSingleFile } from '../core/gates/marrowstone-audit.mjs';
import {
  evaluateShipProof,
  evaluateTaskAssertionsFromTranscript,
} from '../core/gates/ship-proof-gate.mjs';
import { GitLedgerStore } from '../core/tasks/git-ledger-store.ts';
import { runTaskCommand } from '../core/tasks/gnomon-cli.ts';
import { bucketForTaskId, taskFilePath } from '../core/tasks/schema.ts';
import {
  parseCloudflareTraceIp,
  runWithEphemeralAllowlist,
} from '../../../scripts/with-ephemeral-cf-allowlist.mjs';

const REPO_ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../..');

describe('1. Dual-Driver Wire & Fail-Closed Parity (Port 1)', () => {
  it('translates exit 2, deny JSON, ask JSON, and crashes into agy exit 0 strict protojson', () => {
    const allowedKeys = new Set(['decision', 'reason', 'permissionOverrides', 'overwrite']);

    const cases = [
      {
        name: 'exit 2 block',
        res: { status: 2, stdout: '', stderr: 'Branch invalid\n', failClosed: true },
        expected: 'deny',
      },
      {
        name: 'Claude hookSpecificOutput deny',
        res: {
          status: 0,
          stdout: JSON.stringify({
            hookSpecificOutput: {
              hookEventName: 'PreToolUse',
              permissionDecision: 'deny',
              permissionDecisionReason: 'cf deploy prohibited locally',
            },
          }),
          stderr: '',
          failClosed: true,
        },
        expected: 'deny',
      },
      {
        name: 'Claude hookSpecificOutput ask',
        res: {
          status: 0,
          stdout: JSON.stringify({
            hookSpecificOutput: {
              hookEventName: 'PreToolUse',
              permissionDecision: 'ask',
              permissionDecisionReason: 'Confirm Cloudflare lockdown mutation',
            },
          }),
          stderr: '',
          failClosed: true,
        },
        expected: 'ask',
      },
      {
        name: 'Fail-closed crash turns into deny with exit 0',
        res: { status: 1, stdout: '', stderr: 'ReferenceError', failClosed: true },
        expected: 'deny',
      },
    ];

    for (const c of cases) {
      const out = translatePreToolUseForAgy(c.res);
      assert.equal(out.exitCode, 0, `${c.name}: agy MUST exit 0 to avoid fail-open`);
      assert.equal(out.payload.decision, c.expected, `${c.name}: decision mismatch`);
      assert.ok(out.payload.reason && out.payload.reason.length > 0);
      for (const k of Object.keys(out.payload)) {
        assert.equal(allowedKeys.has(k), true, `Unknown protojson key "${k}" causes agy fail-open`);
      }
    }
  });

  it('evaluates compound Bash(...) if-globs identically across subcommands', () => {
    assert.equal(
      ifMatchesCommand('Bash(git push*)', 'cd /tmp && FOO=1 git push -u origin gnm-001/a'),
      true
    );
    assert.equal(ifMatchesCommand('Bash(*cf *)', 'pnpm build && cf deploy --prebuilt'), true);
    assert.equal(ifMatchesCommand('Bash(git push*)', 'git status && git diff'), false);
  });

  it('encodes Claude Stop block_stop cleanly', () => {
    const ctx = claudeCodeHookAdapter.decodeStdin(
      JSON.stringify({ hook_event_name: 'Stop', session_id: 's1', cwd: REPO_ROOT }),
      {}
    );
    assert.ok(ctx);
    const out = claudeCodeHookAdapter.encodeStdout(ctx, {
      decision: 'block_stop',
      reason: 'Run ms-audit',
    });
    assert.equal(out.exitCode, 0);
    assert.deepEqual(JSON.parse(out.stdout), { decision: 'block', reason: 'Run ms-audit' });
  });

  it('executes compiled .agents/plugins/gnomon-harness/hooks.json commands end-to-end from plugin cwd', () => {
    const pluginDir = path.join(REPO_ROOT, '.agents/plugins/gnomon-harness');
    const hooksJson = JSON.parse(readFileSync(path.join(pluginDir, 'hooks.json'), 'utf8'));
    const preToolHooks = hooksJson['gnomon-harness'].PreToolUse.find(
      (g) => g.matcher === 'run_command'
    ).hooks;
    const deployCmd = preToolHooks.find((h) => h.command.includes('merge-deploy-gate')).command;
    const ledgerCmd = preToolHooks.find((h) => h.command.includes('ledger-guard')).command;

    const runFromPluginDir = (shellHookCmd, toolCommand) => {
      const res = spawnSync('sh', ['-c', shellHookCmd], {
        cwd: pluginDir,
        input: JSON.stringify({
          conversationId: 'parity-test',
          cwd: REPO_ROOT,
          workspacePaths: [REPO_ROOT],
          toolCall: { name: 'run_command', args: { CommandLine: toolCommand } },
        }),
        encoding: 'utf8',
      });
      assert.equal(res.status, 0, `Hook exited ${res.status}: ${res.stderr}`);
      return JSON.parse(res.stdout.trim());
    };

    assert.equal(runFromPluginDir(ledgerCmd, 'git status').decision, 'allow');
    assert.equal(runFromPluginDir(ledgerCmd, 'git checkout gnomon-ledger').decision, 'deny');
    assert.equal(runFromPluginDir(deployCmd, 'pnpm deploy').decision, 'deny');
    assert.equal(runFromPluginDir(deployCmd, 'pnpm lockdown:bots').decision, 'ask');
  });
});

describe('2. TranscriptReaderPort Parity (Port 2)', () => {
  it('extracts identical tool calls, outputs, and subagent invocations across Claude and agy JSONL', () => {
    const claudeLines = [
      JSON.stringify({
        type: 'assistant',
        message: {
          content: [
            { type: 'tool_use', id: 'tu_1', name: 'Bash', input: { command: 'pnpm ms-audit' } },
            {
              type: 'tool_use',
              id: 'tu_2',
              name: 'Agent',
              input: { subagent_type: 'editorial-red-pen', prompt: 'Review MONO-003' },
            },
          ],
        },
      }),
      JSON.stringify({
        type: 'user',
        message: {
          content: [
            { type: 'tool_result', tool_use_id: 'tu_1', content: 'ms-audit PASS', is_error: false },
            { type: 'tool_result', tool_use_id: 'tu_2', content: 'APPROVED', is_error: false },
          ],
        },
      }),
      JSON.stringify({
        type: 'assistant',
        message: { content: [{ type: 'text', text: 'All checks passed.' }] },
      }),
    ];

    const agyLines = [
      JSON.stringify({
        step_index: 1,
        source: 'MODEL',
        type: 'PLANNER_RESPONSE',
        content: '',
        tool_calls: [
          { name: 'run_command', args: { CommandLine: '"pnpm ms-audit"' } },
          {
            name: 'invoke_subagent',
            args: { TypeName: '"editorial-red-pen"', Prompt: '"Review MONO-003"' },
          },
        ],
      }),
      JSON.stringify({
        step_index: 2,
        source: 'SYSTEM',
        type: 'GENERIC',
        exit_code: 0,
        content:
          'Created At: 2026-12-24T00:00:00Z\nCompleted At: 2026-12-24T00:00:01Z\nms-audit PASS',
      }),
      JSON.stringify({
        step_index: 3,
        source: 'SYSTEM',
        type: 'GENERIC',
        exit_code: 0,
        content: 'Created At: 2026-12-24T00:00:01Z\nCompleted At: 2026-12-24T00:00:02Z\nAPPROVED',
      }),
      JSON.stringify({
        step_index: 4,
        source: 'MODEL',
        type: 'PLANNER_RESPONSE',
        content: 'All checks passed.',
      }),
    ];

    const fromClaude = parseTranscriptLines(claudeLines);
    const fromAgy = parseTranscriptLines(agyLines);

    assert.equal(fromClaude.lastAssistantText, 'All checks passed.');
    assert.equal(fromAgy.lastAssistantText, 'All checks passed.');
    assert.equal(fromClaude.allToolCalls[0].command, 'pnpm ms-audit');
    assert.equal(fromAgy.allToolCalls[0].command, 'pnpm ms-audit');
    assert.equal(fromClaude.allToolCalls[0].output, 'ms-audit PASS');
    assert.equal(fromAgy.allToolCalls[0].output, 'ms-audit PASS');
    assert.equal(fromClaude.allSubagentCalls[0].subagentName, 'editorial-red-pen');
    assert.equal(fromAgy.allSubagentCalls[0].subagentName, 'editorial-red-pen');
  });
});

describe('3. Compiled Instructions, Permissions, Skills, Subagents & Plugin Parity (Ports 3-7)', () => {
  it('verifies all projected dual-driver surfaces are in sync and within agy byte/token budgets', () => {
    const res = runAllCompilers(REPO_ROOT, true);
    assert.equal(res.ok, true, `Compiler drift detected:\n${res.errors.join('\n')}`);
    assert.ok(res.summary.alwaysOnTokens < 20_000);
    assert.ok(res.summary.skills >= 7);
    assert.equal(res.summary.subagents, 3);
  });

  it('compiles Deny > Ask > Allow capability rules consistently for both drivers', () => {
    const policy = JSON.parse(
      readFileSync(
        path.resolve(REPO_ROOT, 'tools/agent-harness/manifests/permissions.policy.json'),
        'utf8'
      )
    );
    const compiled = compilePermissions(policy);
    assert.ok(compiled.claude.deny.includes('Bash(pnpm deploy)'));
    assert.ok(compiled.agy.deny.includes('command(pnpm deploy)'));
    assert.ok(compiled.claude.ask.includes('Bash(pnpm lockdown:bots)'));
    assert.ok(compiled.agy.ask.includes('command(pnpm lockdown:bots)'));
    assert.ok(
      compiled.claude.ask.includes('Read(**/.env*)') ||
        compiled.claude.ask.includes('Read(**/.env.*)')
    );
    assert.ok(compiled.agy.ask.includes('read_file(**/.env.*)'));
  });
});

describe('4. Contribution, Blast-Radius, Ledger Guard & Marrowstone Gates', () => {
  it('enforces branch lineage and blocks commits/pushes to main', () => {
    const mk = (cmd) => ({
      tool: { kind: 'shell', command: cmd },
      cwd: REPO_ROOT,
      projectDir: REPO_ROOT,
    });
    assert.equal(
      evaluateLineageGate(mk('git checkout -b gnm-014/good-slug'), () => 'main').decision,
      'allow'
    );
    assert.equal(
      evaluateLineageGate(mk('git checkout -b GNM-14-bad'), () => 'main').decision,
      'deny'
    );
    assert.equal(
      evaluateLineageGate(mk('git commit -m "GNM-001: bad on main"'), () => 'main').decision,
      'deny'
    );
    assert.equal(evaluateLineageGate(mk('git push origin main'), () => 'main').decision, 'deny');
    assert.equal(
      evaluateLineageGate(mk('git push -u origin gnm-014/good-slug'), () => 'gnm-014/good-slug')
        .decision,
      'allow'
    );
    assert.equal(
      evaluateLineageGate(mk('gh pr create --title "x"'), () => 'worktree-scratch').decision,
      'deny'
    );
  });

  it('enforces GNM-NNN commit messages and blocks --no-verify', () => {
    const mk = (cmd) => ({ tool: { kind: 'shell', command: cmd } });
    assert.equal(
      evaluateCommitMsgGate(mk('git commit -m "GNM-014: add auditor"')).decision,
      'allow'
    );
    assert.equal(evaluateCommitMsgGate(mk('git commit -m "wip stuff"')).decision, 'deny');
    assert.equal(
      evaluateCommitMsgGate(mk('git commit --no-verify -m "GNM-014: bypass"')).decision,
      'deny'
    );
  });

  it('blocks local cf deploy & --admin merges, and asks on lockdown mutations', () => {
    const mk = (cmd) => ({ tool: { kind: 'shell', command: cmd } });
    assert.equal(evaluateMergeDeployGate(mk('pnpm deploy')).decision, 'deny');
    assert.equal(evaluateMergeDeployGate(mk('cf deploy --prebuilt')).decision, 'deny');
    assert.equal(evaluateMergeDeployGate(mk('gh pr merge 12 --admin')).decision, 'deny');
    assert.equal(evaluateMergeDeployGate(mk('gh pr merge 12 --auto --squash')).decision, 'allow');
    assert.equal(evaluateMergeDeployGate(mk('pnpm lockdown:bots')).decision, 'ask');
    assert.equal(evaluateMergeDeployGate(mk('pnpm lockdown:previews')).decision, 'ask');
  });

  it('blocks direct edits to compiled harness files and raw Git mutations of gnomon-ledger', () => {
    assert.equal(
      evaluateLedgerGuard({
        projectDir: REPO_ROOT,
        cwd: REPO_ROOT,
        tool: { kind: 'edit', filePath: path.join(REPO_ROOT, 'GEMINI.md') },
      }).decision,
      'deny'
    );
    assert.equal(
      evaluateLedgerGuard({
        projectDir: REPO_ROOT,
        cwd: REPO_ROOT,
        tool: { kind: 'shell', command: 'git checkout gnomon-ledger' },
      }).decision,
      'deny'
    );
    assert.equal(
      evaluateLedgerGuard({
        projectDir: REPO_ROOT,
        cwd: REPO_ROOT,
        tool: { kind: 'shell', command: 'git update-ref refs/heads/gnomon-ledger abc123' },
      }).decision,
      'deny'
    );
    assert.equal(
      evaluateLedgerGuard({
        projectDir: REPO_ROOT,
        cwd: REPO_ROOT,
        tool: {
          kind: 'shell',
          command: 'pnpm gnomon transition GNM-001 done --override-reason "emergency"',
        },
      }).decision,
      'ask'
    );
  });

  it('catches Marrowstone MS-AUD violations in synthetic broken CSS/TSX files', () => {
    const tmp = mkdtempSync(path.join(os.tmpdir(), 'ms-audit-test-'));
    try {
      const badCss = path.join(tmp, 'bad.css');
      writeFileSync(
        badCss,
        '.card { border-radius: 12px; font-family: Inter, sans-serif; box-shadow: 0 4px 16px rgba(0,0,0,0.2); backdrop-filter: blur(8px); color: #ff00ff; }\n'
      );
      const findings = auditSingleFile(tmp, badCss);
      const rules = new Set(findings.map((f) => f.rule));
      assert.equal(rules.has('MS-AUD-001'), true);
      assert.equal(rules.has('MS-AUD-002'), true);
      assert.equal(rules.has('MS-AUD-003'), true);
      assert.equal(rules.has('MS-AUD-004'), true);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe('5. Sharded Orphan gnomon-ledger & Ship-Proof Gate', () => {
  it('shards tasks into 100-task buckets, prevents cycles & unproven done transitions, and keeps working tree clean', () => {
    assert.equal(bucketForTaskId('GNM-001', 100), '0001-0100');
    assert.equal(bucketForTaskId('GNM-100', 100), '0001-0100');
    assert.equal(bucketForTaskId('GNM-101', 100), '0101-0200');
    assert.equal(taskFilePath('GNM-101', 100), 'tasks/0101-0200/GNM-101.json');

    const tmpRepo = mkdtempSync(path.join(os.tmpdir(), 'gnomon-ledger-test-'));
    try {
      execFileSync('git', ['init', '-b', 'main'], { cwd: tmpRepo, stdio: 'pipe' });
      execFileSync('git', ['config', 'user.name', 'Test'], { cwd: tmpRepo, stdio: 'pipe' });
      execFileSync('git', ['config', 'user.email', 'test@jexos.io'], {
        cwd: tmpRepo,
        stdio: 'pipe',
      });
      writeFileSync(path.join(tmpRepo, 'README.md'), '# test\n');
      execFileSync('git', ['add', 'README.md'], { cwd: tmpRepo, stdio: 'pipe' });
      execFileSync('git', ['commit', '-m', 'init'], { cwd: tmpRepo, stdio: 'pipe' });

      assert.equal(runTaskCommand(tmpRepo, 'init', []).exitCode, 0);

      const spec1 = path.join(tmpRepo, 'spec1.json');
      writeFileSync(
        spec1,
        JSON.stringify({
          title: 'Build contract auditor',
          type: 'harness',
          surface: 'harness',
          priority: 1,
          scope: ['tools/agent-harness/**'],
          nonGoals: ['Do not edit src/marrowstone/tokens/'],
          why: 'Enforce MS-AUD-001..012 deterministically.',
          what: 'Implement standalone auditor CLI.',
          doneWhen: [
            {
              id: 'DW-1',
              check: 'Auditor exits 0',
              assert: { kind: 'cmd', target: 'pnpm ms-audit' },
              when: 'before_merge',
            },
          ],
        })
      );

      const c1 = runTaskCommand(tmpRepo, 'create', ['--file', spec1, '--json']);
      assert.equal(c1.exitCode, 0, c1.stderr);
      const t1 = JSON.parse(c1.stdout);
      assert.equal(t1.id, 'GNM-001');

      const c2 = runTaskCommand(tmpRepo, 'create', ['--file', spec1, '--json']);
      assert.equal(c2.exitCode, 0);
      const t2 = JSON.parse(c2.stdout);
      assert.equal(t2.id, 'GNM-002');

      // Link GNM-001 blocks GNM-002, then reject reverse cycle GNM-002 blocks GNM-001
      assert.equal(
        runTaskCommand(tmpRepo, 'link', ['GNM-001', 'blocks', 'GNM-002', '--reason', 'order'])
          .exitCode,
        0
      );
      const cycleRes = runTaskCommand(tmpRepo, 'link', [
        'GNM-002',
        'blocks',
        'GNM-001',
        '--reason',
        'cycle',
      ]);
      assert.equal(cycleRes.exitCode, 1);
      assert.match(cycleRes.stderr, /chain\.cycle/);

      // Reject transitioning GNM-001 to done without DW-1 proof
      const badDone = runTaskCommand(tmpRepo, 'transition', ['GNM-001', 'done']);
      assert.equal(badDone.exitCode, 1);
      assert.match(badDone.stderr, /proof\.missing/);

      // Record proof then close GNM-001 cleanly
      assert.equal(
        runTaskCommand(tmpRepo, 'prove', ['GNM-001', '--dw', 'DW-1', '--evidence', 'ms-audit PASS'])
          .exitCode,
        0
      );
      assert.equal(runTaskCommand(tmpRepo, 'transition', ['GNM-001', 'done']).exitCode, 0);

      // Verify closed bucket index exists and active index only holds GNM-002
      const store = new GitLedgerStore(tmpRepo);
      const activeIdx = store.listActiveIndex();
      assert.deepEqual(
        activeIdx.map((a) => a.id),
        ['GNM-002']
      );
      const closedJson = execFileSync(
        'git',
        ['show', 'gnomon-ledger:index/closed-0001-0100.json'],
        { cwd: tmpRepo, encoding: 'utf8' }
      );
      assert.match(closedJson, /GNM-001/);

      // Working tree stays clean on main (aside from temp spec1.json we wrote)
      assert.equal(
        execFileSync('git', ['branch', '--show-current'], {
          cwd: tmpRepo,
          encoding: 'utf8',
        }).trim(),
        'main'
      );
      assert.equal(runTaskCommand(tmpRepo, 'verify', []).exitCode, 0);

      // Verify Stop ship-proof gate catches unreviewed task creation in transcript
      const tPath = path.join(tmpRepo, 'transcript.jsonl');
      writeFileSync(
        tPath,
        [
          JSON.stringify({
            type: 'assistant',
            message: {
              content: [
                {
                  type: 'tool_use',
                  id: 'tu1',
                  name: 'Bash',
                  input: { command: 'pnpm gnomon create --stdin' },
                },
              ],
            },
          }),
          JSON.stringify({
            type: 'user',
            message: {
              content: [
                { type: 'tool_result', tool_use_id: 'tu1', content: 'Created GNM-003: Foo' },
              ],
            },
          }),
          JSON.stringify({
            type: 'assistant',
            message: { content: [{ type: 'text', text: 'Created task GNM-003.' }] },
          }),
        ].join('\n')
      );
      const stopVerdict = evaluateShipProof({
        driver: 'claude-code',
        event: 'stop',
        sessionId: 'test',
        projectDir: tmpRepo,
        cwd: tmpRepo,
        transcriptPath: tPath,
        stopAlreadyContinued: false,
        stopExecutionNum: 0,
        fullyIdle: true,
      });
      assert.equal(stopVerdict.decision, 'block_stop');
      assert.match(stopVerdict.reason, /task-reviewer/);

      // Verify external scratch writes outside projectDir do not invalidate earlier passing DW-n commands
      const scratchSummary = parseTranscriptLines([
        JSON.stringify({
          step_index: 1,
          source: 'MODEL',
          type: 'PLANNER_RESPONSE',
          content: '',
          tool_calls: [{ name: 'run_command', args: { CommandLine: '"pnpm ms-audit"' } }],
        }),
        JSON.stringify({
          step_index: 2,
          source: 'SYSTEM',
          type: 'GENERIC',
          exit_code: 0,
          content: 'ms-audit PASS',
        }),
        JSON.stringify({
          step_index: 3,
          source: 'MODEL',
          type: 'PLANNER_RESPONSE',
          content: '',
          tool_calls: [{ name: 'write_file', args: { Path: '"/tmp/outside-scratch/pr-body.md"' } }],
        }),
        JSON.stringify({
          step_index: 4,
          source: 'SYSTEM',
          type: 'GENERIC',
          exit_code: 0,
          content: 'Created file.',
        }),
      ]);
      const missingAfterScratch = evaluateTaskAssertionsFromTranscript(
        {
          doneWhen: [
            {
              id: 'DW-1',
              check: 'Audit passes',
              assert: { kind: 'cmd', target: 'pnpm ms-audit' },
              when: 'before_merge',
            },
          ],
        },
        scratchSummary,
        tmpRepo
      );
      assert.deepEqual(missingAfterScratch, []);
    } finally {
      rmSync(tmpRepo, { recursive: true, force: true });
    }
  });
});

describe('6. Ephemeral Cloudflare IP Access Rule Wrapper', () => {
  it('creates temporary rule, sweeps stale ephemeral rules, retries on 403 propagation, and always deletes rule', async () => {
    assert.equal(parseCloudflareTraceIp('fl=12f\nip=203.0.113.42\nts=1\n'), '203.0.113.42');
    assert.equal(parseCloudflareTraceIp('ip=2001:db8::1\n'), '2001:db8::1');

    const calls = [];
    const mockFetch = async (url, init = {}) => {
      const method = init.method || 'GET';
      calls.push({ method, url, body: init.body ? JSON.parse(init.body) : undefined });

      if (url.includes('/cdn-cgi/trace')) {
        return new Response('fl=1\nip=203.0.113.99\n', { status: 200 });
      }
      if (url.includes('/zones?name=jexos.io')) {
        return new Response(JSON.stringify({ success: true, result: [{ id: 'zone-123' }] }), {
          status: 200,
        });
      }
      if (method === 'GET' && url.includes('/firewall/access_rules/rules')) {
        return new Response(
          JSON.stringify({
            success: true,
            result: [
              {
                id: 'stale-1',
                notes: 'ephemeral: gnomon release verify-live (run:old)',
                created_on: '2020-01-01T00:00:00Z',
              },
              {
                id: 'manual-keep',
                notes: 'permanent office ip',
                created_on: '2020-01-01T00:00:00Z',
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (method === 'POST' && url.includes('/firewall/access_rules/rules')) {
        return new Response(JSON.stringify({ success: true, result: { id: 'rule-ephem-99' } }), {
          status: 200,
        });
      }
      if (method === 'DELETE' && url.includes('/firewall/access_rules/rules/')) {
        return new Response(JSON.stringify({ success: true, result: { id: 'deleted' } }), {
          status: 200,
        });
      }
      throw new Error(`Unexpected fetch: ${method} ${url}`);
    };

    const resOk = await runWithEphemeralAllowlist({
      token: 'test-token',
      runId: '42',
      initialDelayMs: 0,
      retryDelayMs: 0,
      fetchImpl: mockFetch,
      sleepImpl: async () => {},
      execCommand: (attempt) =>
        attempt === 1
          ? { status: 1, stdout: '', stderr: 'LIVE PROBE FAIL: /: expected HTTP 200, got 403\n' }
          : { status: 0, stdout: 'verify-live PASS\n', stderr: '' },
    });

    assert.equal(resOk.ok, true);
    assert.equal(resOk.attempts, 2);
    assert.equal(resOk.ip, '203.0.113.99');
    assert.ok(calls.some((c) => c.method === 'DELETE' && c.url.endsWith('/stale-1')));
    assert.ok(!calls.some((c) => c.method === 'DELETE' && c.url.endsWith('/manual-keep')));
    assert.ok(calls.some((c) => c.method === 'DELETE' && c.url.endsWith('/rule-ephem-99')));

    // Confirm DELETE cleanup still executes when wrapped verification fails with non-403 error
    const failDeletes = [];
    const resFail = await runWithEphemeralAllowlist({
      token: 'test-token',
      zoneId: 'zone-123',
      runId: '43',
      initialDelayMs: 0,
      retryDelayMs: 0,
      fetchImpl: async (url, init = {}) => {
        if ((init.method || 'GET') === 'DELETE') failDeletes.push(url);
        return mockFetch(url, init);
      },
      sleepImpl: async () => {},
      execCommand: () => ({
        status: 1,
        stdout: '',
        stderr: 'LIVE PROBE FAIL: /: expected HTTP 200, got 500\n',
      }),
    });
    assert.equal(resFail.ok, false);
    assert.equal(resFail.attempts, 1);
    assert.ok(failDeletes.some((u) => u.endsWith('/rule-ephem-99')));
  });
});
