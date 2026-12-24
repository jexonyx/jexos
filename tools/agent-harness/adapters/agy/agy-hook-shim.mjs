#!/usr/bin/env node
// tools/agent-harness/adapters/agy/agy-hook-shim.mjs
// Universal fail-closed Antigravity (agy) HookProtocolAdapter.
// Guarantees exit 0 + strict protojson on every PreToolUse/PostToolUse/Stop/SessionStart/PreInvocation,
// evaluates Bash(...) compound subcommand if-globs, recovers untruncated PostToolUse output from
// transcript_full.jsonl, and spools advisory context across PostToolUse -> PreInvocation#1+.
//
// Usage:
//   node tools/agent-harness/adapters/agy/agy-hook-shim.mjs <event> [--fail-closed] [--if "Bash(git push*)"] -- <cmd> [args...]
//   node tools/agent-harness/adapters/agy/agy-hook-shim.mjs pre-invocation-flush

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

function expandHome(p) {
  return typeof p === 'string' && p.startsWith('~/') ? path.join(os.homedir(), p.slice(2)) : p;
}

export function ifMatchesCommand(ifRule, commandLine) {
  if (!ifRule) return true;
  const m = /^Bash\((.*)\)$/.exec(ifRule);
  if (!m) return true;
  const pattern = m[1];

  const globToRegExp = (glob) =>
    new RegExp(
      '^' +
        glob
          .replace(/[.+^${}()|[\]\\]/g, '\\$&')
          .replace(/\*/g, '.*')
          .replace(/\?/g, '.') +
        '$'
    );

  const primaryRe = globToRegExp(pattern);
  const bareCommand = pattern.endsWith(' *') ? pattern.slice(0, -2) : null;
  const bareRe = bareCommand ? globToRegExp(bareCommand) : null;

  const segments = String(commandLine ?? '').split(/&&|\|\||;|\||\n/);
  for (let sub of segments) {
    sub = sub.trim();
    while (/^\(+\s*/.test(sub)) sub = sub.replace(/^\(+\s*/, '');
    while (/^[A-Za-z_][A-Za-z0-9_]*=[^\s]*\s+/.test(sub)) {
      sub = sub.replace(/^[A-Za-z_][A-Za-z0-9_]*=[^\s]*\s+/, '');
    }
    if (!sub) continue;
    if (primaryRe.test(sub) || (bareRe && bareRe.test(sub))) return true;
  }
  return false;
}

export function recoverAgyStepOutput(transcriptPath, stepIdx) {
  if (!transcriptPath || typeof stepIdx !== 'number') return '';
  const resolved = expandHome(transcriptPath);
  const fullPath = resolved.replace(/transcript\.jsonl$/, 'transcript_full.jsonl');
  const target = existsSync(fullPath) ? fullPath : existsSync(resolved) ? resolved : null;
  if (!target) return '';
  try {
    const lines = readFileSync(target, 'utf8').split('\n');
    for (let i = lines.length - 1; i >= 0; i--) {
      const line = lines[i].trim();
      if (!line) continue;
      const obj = JSON.parse(line);
      if (obj.step_index === stepIdx && typeof obj.content === 'string') {
        return obj.content.replace(/^Created At: [^\n]*\nCompleted At: [^\n]*\n/, '');
      }
    }
  } catch {
    // Transcript may not have flushed yet
  }
  return '';
}

function scratchQueuePath(artifactDir, conversationId) {
  const base = artifactDir
    ? path.join(expandHome(artifactDir), 'scratch')
    : path.join(
        os.tmpdir(),
        `agy-harness-scratch-${String(conversationId || 'default').replace(/[^\w-]/g, '_')}`
      );
  mkdirSync(base, { recursive: true });
  return path.join(base, 'pending_ctx.json');
}

function appendPendingContext(artifactDir, conversationId, item) {
  const file = scratchQueuePath(artifactDir, conversationId);
  let queue = [];
  try {
    if (existsSync(file)) queue = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    queue = [];
  }
  queue.push(item);
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(queue), 'utf8');
  renameSync(tmp, file);
}

function popPendingContext(artifactDir, conversationId) {
  const file = scratchQueuePath(artifactDir, conversationId);
  if (!existsSync(file)) return [];
  try {
    const items = JSON.parse(readFileSync(file, 'utf8'));
    rmSync(file, { force: true });
    return Array.isArray(items) ? items : [];
  } catch {
    rmSync(file, { force: true });
    return [];
  }
}

export function toSynthesizedClaudeInput(agyInput, eventName, recoveredOutput = '') {
  const cwd = agyInput.cwd || agyInput.workspacePaths?.[0] || process.cwd();
  const call = agyInput.toolCall || {};
  const args = call.args || {};
  let toolName = call.name || '';
  let toolInput = { ...args };

  if (toolName === 'run_command') {
    toolName = 'Bash';
    toolInput = { command: args.CommandLine ?? '' };
  } else if (toolName === 'read_file' || toolName === 'view_file') {
    toolName = 'Read';
    toolInput = { file_path: args.Path ?? args.AbsolutePath ?? '' };
  } else if (toolName === 'write_file') {
    toolName = 'Write';
    toolInput = { file_path: args.Path ?? args.TargetFile ?? '' };
  } else if (
    toolName === 'edit_file' ||
    toolName === 'replace_file_content' ||
    toolName === 'multi_replace_file_content'
  ) {
    toolName = 'Edit';
    toolInput = { file_path: args.Path ?? args.TargetFile ?? '' };
  }

  const claudeEvent =
    eventName === 'pre-invocation-prompt'
      ? 'UserPromptSubmit'
      : eventName === 'session-start'
        ? 'SessionStart'
        : eventName === 'pre-tool-use'
          ? 'PreToolUse'
          : eventName === 'post-tool-use'
            ? 'PostToolUse'
            : eventName === 'stop'
              ? 'Stop'
              : eventName;

  return {
    session_id: agyInput.conversationId ?? '',
    transcript_path: agyInput.transcriptPath
      ? expandHome(agyInput.transcriptPath).replace(/transcript\.jsonl$/, 'transcript_full.jsonl')
      : '',
    cwd,
    hook_event_name: claudeEvent,
    ...(claudeEvent === 'SessionStart' ? { source: 'startup' } : {}),
    ...(claudeEvent === 'UserPromptSubmit' ? { prompt: agyInput.lastUserInput ?? '' } : {}),
    ...(toolName ? { tool_name: toolName, tool_input: toolInput } : {}),
    ...(claudeEvent === 'PostToolUse'
      ? { tool_response: { stdout: recoveredOutput, stderr: agyInput.error ?? '' } }
      : {}),
    ...(claudeEvent === 'Stop' ? { stop_hook_active: Boolean(agyInput.continuationActive) } : {}),
  };
}

/**
 * Pure translation helper exported for dual-driver parity tests.
 * Never returns non-zero exitCode or unrecognized protojson keys on PreToolUse.
 */
export function translatePreToolUseForAgy({ status, stdout, stderr, error, failClosed }) {
  if (status === 2) {
    const reason = (stderr || stdout || 'Blocked by PreToolUse gate.').trim();
    return { exitCode: 0, payload: { decision: 'deny', reason } };
  }
  if (error || (status !== 0 && failClosed)) {
    const detail = error ? error.message : `exit status ${status}`;
    return {
      exitCode: 0,
      payload: {
        decision: 'deny',
        reason: `Fail-closed gate error (${detail}): ${(stderr || '').trim()}`,
      },
    };
  }
  const out = (stdout || '').trim();
  if (!out) return { exitCode: 0, payload: { decision: 'allow' } };
  try {
    const parsed = JSON.parse(out);
    const hso = parsed.hookSpecificOutput || {};
    const decision = hso.permissionDecision || parsed.decision || 'allow';
    const reason = hso.permissionDecisionReason || parsed.reason;
    const pendingCtx =
      hso.additionalContext || parsed.systemMessage
        ? {
            systemMessage: hso.additionalContext || parsed.systemMessage,
            userMarkdown: parsed.systemMessage,
          }
        : undefined;
    if (decision === 'deny' || decision === 'ask') {
      return {
        exitCode: 0,
        payload: { decision, ...(reason ? { reason } : {}) },
        pendingCtx,
      };
    }
    return { exitCode: 0, payload: { decision: 'allow' }, pendingCtx };
  } catch {
    return {
      exitCode: 0,
      payload: failClosed
        ? { decision: 'deny', reason: 'Unparseable output from fail-closed gate.' }
        : { decision: 'allow' },
    };
  }
}

function emitAgyJson(obj) {
  process.stdout.write(`${JSON.stringify(obj)}\n`);
  process.exit(0);
}

function main() {
  const argv = process.argv.slice(2);
  const mode = argv[0];
  let failClosed = false;
  const ifRules = [];
  const sepIdx = argv.indexOf('--');
  const flagSlice = sepIdx >= 0 ? argv.slice(1, sepIdx) : argv.slice(1);
  const targetCmd = sepIdx >= 0 ? argv.slice(sepIdx + 1) : [];

  for (let i = 0; i < flagSlice.length; i++) {
    if (flagSlice[i] === '--fail-closed') {
      failClosed = true;
    } else if (flagSlice[i] === '--if' && flagSlice[i + 1]) {
      ifRules.push(flagSlice[++i]);
    }
  }

  let agyInput = {};
  try {
    const raw = readFileSync(0, 'utf8').trim();
    if (raw) agyInput = JSON.parse(raw);
  } catch {
    emitAgyJson(
      mode === 'pre-tool-use' && failClosed
        ? { decision: 'deny', reason: 'Fail-closed gate received invalid stdin JSON.' }
        : {}
    );
  }

  if (mode === 'pre-invocation-flush') {
    const items = popPendingContext(agyInput.artifactDirectoryPath, agyInput.conversationId);
    if (items.length === 0) emitAgyJson({});
    emitAgyJson({
      injectSteps: items.map((item) => ({
        systemMessage: {
          systemMessage: item.systemMessage || '',
          ...(item.userMarkdown ? { metadata: { user_markdown: item.userMarkdown } } : {}),
        },
      })),
    });
  }

  if (mode === 'pre-invocation-prompt' && (agyInput.invocationNum ?? 0) !== 0) {
    emitAgyJson({});
  }

  if (ifRules.length > 0 && agyInput.toolCall?.name === 'run_command') {
    const cmdLine = agyInput.toolCall?.args?.CommandLine ?? '';
    if (!ifRules.some((r) => ifMatchesCommand(r, cmdLine))) {
      emitAgyJson(mode === 'pre-tool-use' ? { decision: 'allow' } : {});
    }
  }

  if (targetCmd.length === 0) emitAgyJson({});

  const projectRoot = agyInput.workspacePaths?.[0] || agyInput.cwd || process.cwd();
  const recoveredOutput =
    mode === 'post-tool-use' ? recoverAgyStepOutput(agyInput.transcriptPath, agyInput.stepIdx) : '';
  const synthPayload = JSON.stringify(toSynthesizedClaudeInput(agyInput, mode, recoveredOutput));

  const childEnv = {
    ...process.env,
    PROJECT_ROOT: projectRoot,
    CLAUDE_PROJECT_DIR: projectRoot,
    HARNESS_DRIVER: 'agy',
    HARNESS_SESSION_ID: agyInput.conversationId ?? '',
    CLAUDE_CODE_SESSION_ID: agyInput.conversationId ?? '',
  };

  const res = spawnSync(targetCmd[0], targetCmd.slice(1), {
    cwd: agyInput.cwd || projectRoot,
    input: synthPayload,
    env: childEnv,
    encoding: 'utf8',
    timeout: 28_000,
  });

  if (mode === 'pre-tool-use') {
    const translated = translatePreToolUseForAgy({
      status: res.status,
      stdout: res.stdout,
      stderr: res.stderr,
      error: res.error,
      failClosed,
    });
    if (translated.pendingCtx) {
      appendPendingContext(
        agyInput.artifactDirectoryPath,
        agyInput.conversationId,
        translated.pendingCtx
      );
    }
    emitAgyJson(translated.payload);
  }

  if (mode === 'post-tool-use') {
    const out = (res.stdout || '').trim();
    if (out) {
      try {
        const parsed = JSON.parse(out);
        const ctxText = parsed.hookSpecificOutput?.additionalContext || parsed.systemMessage;
        if (ctxText) {
          appendPendingContext(agyInput.artifactDirectoryPath, agyInput.conversationId, {
            systemMessage: ctxText,
            userMarkdown: parsed.systemMessage,
          });
        }
      } catch {
        // Ignore non-JSON stdout on PostToolUse
      }
    }
    emitAgyJson({});
  }

  if (mode === 'session-start' || mode === 'pre-invocation-prompt') {
    const out = (res.stdout || '').trim();
    if (!out) emitAgyJson({});
    try {
      const parsed = JSON.parse(out);
      const sys = parsed.hookSpecificOutput?.additionalContext || parsed.systemMessage;
      if (sys) {
        emitAgyJson({
          injectSteps: [
            {
              systemMessage: {
                systemMessage: sys,
                ...(parsed.systemMessage
                  ? { metadata: { user_markdown: parsed.systemMessage } }
                  : {}),
              },
            },
          ],
        });
      }
    } catch {
      emitAgyJson({ injectSteps: [{ systemMessage: { systemMessage: out } }] });
    }
    emitAgyJson({});
  }

  if (mode === 'stop') {
    const out = (res.stdout || '').trim();
    if (!out) emitAgyJson({});
    try {
      const parsed = JSON.parse(out);
      if (parsed.decision === 'block' || parsed.decision === 'continue') {
        emitAgyJson({
          decision: 'continue',
          reason: parsed.reason || 'Continue working to satisfy stop gates.',
        });
      }
    } catch {
      // Allow normal stop on non-JSON
    }
    emitAgyJson({});
  }

  emitAgyJson({});
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
