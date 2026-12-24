// tools/agent-harness/adapters/claude-code/claude-adapter.ts
// Port 1: Claude Code Protocol Adapter (snake_case JSON <-> HookContext / HookVerdict).

import path from 'node:path';
import { normalizeToolOperation } from '../../core/transcript-reader.ts';
import type {
  CanonicalToolInput,
  HookContext,
  HookEvent,
  HookProtocolAdapter,
  HookVerdict,
  ToolKind,
} from '../../core/types.ts';

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function classifyClaudeTool(
  rawName: string,
  rawInput: Record<string, unknown>
): CanonicalToolInput {
  const norm = normalizeToolOperation(rawName, rawInput);
  if (rawName === 'Bash') {
    return {
      kind: 'shell',
      rawName,
      canonicalOp: 'shell',
      command: norm.command ?? '',
      args: norm.args,
    };
  }
  if (rawName === 'Read' || rawName === 'Glob' || rawName === 'Grep') {
    return {
      kind: 'read',
      rawName,
      canonicalOp: rawName.toLowerCase(),
      filePath:
        typeof rawInput.file_path === 'string'
          ? rawInput.file_path
          : typeof rawInput.path === 'string'
            ? rawInput.path
            : undefined,
      args: rawInput,
    };
  }
  if (
    rawName === 'Write' ||
    rawName === 'Edit' ||
    rawName === 'MultiEdit' ||
    rawName === 'NotebookEdit'
  ) {
    const kind: ToolKind = rawName === 'Write' ? 'write' : 'edit';
    const fp =
      typeof rawInput.file_path === 'string'
        ? rawInput.file_path
        : typeof rawInput.notebook_path === 'string'
          ? rawInput.notebook_path
          : undefined;
    return { kind, rawName, canonicalOp: rawName.toLowerCase(), filePath: fp, args: rawInput };
  }
  if (rawName === 'Agent' || rawName === 'Task') {
    return { kind: 'subagent', rawName, canonicalOp: 'subagent', args: rawInput };
  }
  if (rawName.startsWith('mcp__') || rawName.startsWith('mcp_')) {
    return { kind: 'mcp', rawName, canonicalOp: norm.op, args: norm.args };
  }
  return { kind: 'other', rawName, canonicalOp: rawName, args: rawInput };
}

const EVENT_MAP: Record<string, HookEvent> = {
  SessionStart: 'session_start',
  UserPromptSubmit: 'prompt_submit',
  PreToolUse: 'pre_tool_use',
  PostToolUse: 'post_tool_use',
  Stop: 'stop',
  SessionEnd: 'session_end',
};

export const claudeCodeHookAdapter: HookProtocolAdapter = {
  driver: 'claude-code',

  decodeStdin(rawStdin: string, env: NodeJS.ProcessEnv): HookContext | null {
    let json: unknown;
    try {
      json = rawStdin.trim() ? JSON.parse(rawStdin) : {};
    } catch {
      return null;
    }
    if (!isRecord(json)) return null;
    const hostEvent = typeof json.hook_event_name === 'string' ? json.hook_event_name : '';
    const event = EVENT_MAP[hostEvent];
    if (!event) return null;

    const cwd = typeof json.cwd === 'string' && json.cwd ? json.cwd : process.cwd();
    const projectDir = env.CLAUDE_PROJECT_DIR ? path.resolve(env.CLAUDE_PROJECT_DIR) : cwd;
    const rawToolName = typeof json.tool_name === 'string' ? json.tool_name : '';
    const rawToolInput = isRecord(json.tool_input) ? json.tool_input : {};

    let toolOutput: string | undefined;
    if (typeof json.tool_response === 'string') {
      toolOutput = json.tool_response;
    } else if (isRecord(json.tool_response)) {
      toolOutput =
        typeof json.tool_response.stdout === 'string'
          ? json.tool_response.stdout
          : JSON.stringify(json.tool_response);
    }

    return {
      driver: env.HARNESS_DRIVER === 'agy' ? 'agy' : 'claude-code',
      event,
      sessionId:
        typeof json.session_id === 'string'
          ? json.session_id
          : (env.HARNESS_SESSION_ID ?? env.CLAUDE_CODE_SESSION_ID ?? 'unknown'),
      projectDir,
      cwd,
      transcriptPath: typeof json.transcript_path === 'string' ? json.transcript_path : undefined,
      prompt: typeof json.prompt === 'string' ? json.prompt : undefined,
      invocationNum: event === 'prompt_submit' ? 0 : undefined,
      tool: rawToolName ? classifyClaudeTool(rawToolName, rawToolInput) : undefined,
      toolOutput,
      stopAlreadyContinued: Boolean(json.stop_hook_active),
      stopExecutionNum: json.stop_hook_active ? 1 : 0,
      fullyIdle: true,
    };
  },

  encodeStdout(ctx: HookContext, verdict: HookVerdict): { stdout: string; exitCode: number } {
    if (ctx.event === 'pre_tool_use') {
      if (verdict.decision === 'deny' || verdict.decision === 'ask') {
        return {
          stdout: JSON.stringify({
            hookSpecificOutput: {
              hookEventName: 'PreToolUse',
              permissionDecision: verdict.decision,
              permissionDecisionReason:
                verdict.reason ?? 'Blocked by repository governance policy.',
            },
          }),
          exitCode: 0,
        };
      }
      if (verdict.injectSystemMessage || verdict.overwriteToolArgs || verdict.userMarkdownBanner) {
        return {
          stdout: JSON.stringify({
            ...(verdict.userMarkdownBanner ? { systemMessage: verdict.userMarkdownBanner } : {}),
            hookSpecificOutput: {
              hookEventName: 'PreToolUse',
              permissionDecision: 'allow',
              ...(verdict.injectSystemMessage
                ? { additionalContext: verdict.injectSystemMessage }
                : {}),
              ...(verdict.overwriteToolArgs ? { updatedInput: verdict.overwriteToolArgs } : {}),
            },
          }),
          exitCode: 0,
        };
      }
      return { stdout: '', exitCode: 0 };
    }

    if (ctx.event === 'stop') {
      if (verdict.decision === 'block_stop') {
        return {
          stdout: JSON.stringify({
            decision: 'block',
            reason: verdict.reason ?? 'Session stop blocked by governance check.',
          }),
          exitCode: 0,
        };
      }
      if (verdict.userMarkdownBanner) {
        return {
          stdout: JSON.stringify({ systemMessage: verdict.userMarkdownBanner }),
          exitCode: 0,
        };
      }
      return { stdout: '', exitCode: 0 };
    }

    const hookEventName =
      ctx.event === 'session_start'
        ? 'SessionStart'
        : ctx.event === 'prompt_submit'
          ? 'UserPromptSubmit'
          : ctx.event === 'post_tool_use'
            ? 'PostToolUse'
            : undefined;

    if (hookEventName && (verdict.injectSystemMessage || verdict.userMarkdownBanner)) {
      return {
        stdout: JSON.stringify({
          ...(verdict.userMarkdownBanner ? { systemMessage: verdict.userMarkdownBanner } : {}),
          ...(verdict.injectSystemMessage
            ? {
                hookSpecificOutput: {
                  hookEventName,
                  additionalContext: verdict.injectSystemMessage,
                },
              }
            : {}),
        }),
        exitCode: 0,
      };
    }
    return { stdout: '', exitCode: 0 };
  },
};
