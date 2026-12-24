// tools/agent-harness/core/transcript-reader.ts
// Port 2: Dual-driver trajectory proof reader (Claude Code .jsonl & Antigravity transcript_full.jsonl).
// Zero external dependencies — Node >=24 native type-stripping ESM.

import { existsSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AgentDriverId } from './types.ts';

export interface CanonicalToolCall {
  /** Monotonic call index across the entire session (1-based). */
  seq: number;
  stepIndex?: number;
  callId?: string;
  rawName: string;
  canonicalOp: string;
  /** Shell command when this call ran a shell tool (`Bash` or `run_command`). */
  command?: string;
  /** File path when this call read/edited/wrote a file. */
  filePath?: string;
  args: Record<string, unknown>;
  output: string;
  isError: boolean;
  exitCode?: number;
}

export interface CanonicalSubagentCall {
  seq: number;
  subagentName: string;
  prompt: string;
  output: string;
}

export interface CanonicalTurn {
  turnIndex: number;
  userPrompt: string;
  assistantTexts: string[];
  lastAssistantText: string;
  toolCalls: CanonicalToolCall[];
  subagentCalls: CanonicalSubagentCall[];
  userDenied: boolean;
}

export interface TranscriptSummary {
  driver: AgentDriverId;
  resolvedPath: string;
  turns: CanonicalTurn[];
  allToolCalls: CanonicalToolCall[];
  allSubagentCalls: CanonicalSubagentCall[];
  lastAssistantText: string;
  lastTurnUserDenied: boolean;
}

const SYNTHETIC_PROMPT_RE =
  /^\s*(?:Stop hook feedback|<system-reminder>|\[Request interrupted|Caveat:|<local-command)/;
const USER_DENIAL_RE =
  /(?:user\s+(?:rejected|denied|declined|cancelled|canceled)|\[Request interrupted by user|Permission denied by user)/i;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function expandHome(p: string): string {
  return p.startsWith('~/') ? path.join(os.homedir(), p.slice(2)) : p;
}

export function normalizeToolOperation(
  rawName: string,
  rawArgs: Record<string, unknown>
): { op: string; args: Record<string, unknown>; command?: string; filePath?: string } {
  if (rawName === 'Bash' || rawName === 'run_command') {
    const command =
      typeof rawArgs.command === 'string'
        ? rawArgs.command
        : typeof rawArgs.CommandLine === 'string'
          ? rawArgs.CommandLine
          : '';
    return { op: 'shell', args: rawArgs, command };
  }
  if (rawName === 'Write' || rawName === 'write_file') {
    const filePath =
      typeof rawArgs.file_path === 'string'
        ? rawArgs.file_path
        : typeof rawArgs.Path === 'string'
          ? rawArgs.Path
          : typeof rawArgs.TargetFile === 'string'
            ? rawArgs.TargetFile
            : undefined;
    return { op: 'write', args: rawArgs, filePath };
  }
  if (
    rawName === 'Edit' ||
    rawName === 'MultiEdit' ||
    rawName === 'edit_file' ||
    rawName === 'replace_file_content' ||
    rawName === 'multi_replace_file_content'
  ) {
    const filePath =
      typeof rawArgs.file_path === 'string'
        ? rawArgs.file_path
        : typeof rawArgs.Path === 'string'
          ? rawArgs.Path
          : typeof rawArgs.TargetFile === 'string'
            ? rawArgs.TargetFile
            : undefined;
    return { op: 'edit', args: rawArgs, filePath };
  }
  if (rawName === 'Read' || rawName === 'read_file' || rawName === 'view_file') {
    const filePath =
      typeof rawArgs.file_path === 'string'
        ? rawArgs.file_path
        : typeof rawArgs.Path === 'string'
          ? rawArgs.Path
          : typeof rawArgs.AbsolutePath === 'string'
            ? rawArgs.AbsolutePath
            : undefined;
    return { op: 'read', args: rawArgs, filePath };
  }

  let op = rawName;
  if (op.includes('__') || op.includes('/')) op = op.replace(/^.*(?:__|\/)/, '');
  else if (/^mcp_[A-Za-z0-9-]+_/.test(op)) op = op.replace(/^mcp_[A-Za-z0-9-]+_/, '');

  if (/^execute(?:Read|Write|Destructive)$/.test(op)) {
    const innerName = typeof rawArgs.name === 'string' ? rawArgs.name : op;
    const innerArgs = isRecord(rawArgs.inputs) ? rawArgs.inputs : rawArgs;
    return { op: innerName.replace(/^.*(?:__|\/)/, ''), args: innerArgs };
  }

  return { op, args: rawArgs };
}

function unwrapAgyArgs(rawArgs: unknown): Record<string, unknown> {
  if (!isRecord(rawArgs)) return {};
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(rawArgs)) {
    if (typeof v === 'string') {
      const trimmed = v.trim();
      if (
        (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
        (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
        (trimmed.startsWith('[') && trimmed.endsWith(']')) ||
        trimmed === 'true' ||
        trimmed === 'false' ||
        /^-?\d+(?:\.\d+)?$/.test(trimmed)
      ) {
        try {
          out[k] = JSON.parse(trimmed);
          continue;
        } catch {
          // Keep literal string
        }
      }
    }
    out[k] = v;
  }
  return out;
}

export function stripAgyTimestampHeader(content: string): string {
  return content.replace(/^Created At: [^\n]*\nCompleted At: [^\n]*\n/, '');
}

export function resolveBestTranscriptPath(transcriptPath: string): string {
  const expanded = expandHome(transcriptPath);
  if (expanded.endsWith('transcript.jsonl')) {
    const fullSibling = expanded.replace(/transcript\.jsonl$/, 'transcript_full.jsonl');
    if (existsSync(fullSibling)) return fullSibling;
  }
  return expanded;
}

function extractClaudeResultText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .filter((b): b is Record<string, unknown> => isRecord(b) && typeof b.text === 'string')
      .map((b) => b.text as string)
      .join('\n');
  }
  return '';
}

export function readTranscript(transcriptPath: string): TranscriptSummary {
  const resolvedPath = resolveBestTranscriptPath(transcriptPath);
  if (!resolvedPath || !existsSync(resolvedPath)) {
    return {
      driver: 'claude-code',
      resolvedPath,
      turns: [],
      allToolCalls: [],
      allSubagentCalls: [],
      lastAssistantText: '',
      lastTurnUserDenied: false,
    };
  }

  const rawLines = readFileSync(resolvedPath, 'utf8')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  return parseTranscriptLines(rawLines, resolvedPath);
}

export function parseTranscriptLines(
  rawLines: string[],
  resolvedPath = '<memory>'
): TranscriptSummary {
  const rows: Record<string, unknown>[] = [];
  for (const line of rawLines) {
    try {
      const parsed = JSON.parse(line);
      if (isRecord(parsed)) rows.push(parsed);
    } catch {
      // Skip partial/torn tail lines during concurrent append
    }
  }

  const isAgy = rows.some((r) => typeof r.step_index === 'number' && typeof r.source === 'string');
  return isAgy ? parseAgyRows(resolvedPath, rows) : parseClaudeRows(resolvedPath, rows);
}

function parseAgyRows(resolvedPath: string, rows: Record<string, unknown>[]): TranscriptSummary {
  const turns: CanonicalTurn[] = [];
  const allToolCalls: CanonicalToolCall[] = [];
  const allSubagentCalls: CanonicalSubagentCall[] = [];
  let currentTurn: CanonicalTurn | null = null;
  let seq = 0;
  let pendingQueue: { call: CanonicalToolCall; sub?: CanonicalSubagentCall }[] = [];

  const ensureTurn = (promptText = ''): CanonicalTurn => {
    if (!currentTurn) {
      currentTurn = {
        turnIndex: turns.length,
        userPrompt: promptText,
        assistantTexts: [],
        lastAssistantText: '',
        toolCalls: [],
        subagentCalls: [],
        userDenied: false,
      };
      turns.push(currentTurn);
    }
    return currentTurn;
  };

  for (const row of rows) {
    const type = typeof row.type === 'string' ? row.type : '';
    const source = typeof row.source === 'string' ? row.source : '';
    const content = typeof row.content === 'string' ? row.content : '';

    if (source === 'USER' && type === 'USER_INPUT' && !SYNTHETIC_PROMPT_RE.test(content)) {
      pendingQueue = [];
      currentTurn = {
        turnIndex: turns.length,
        userPrompt: content,
        assistantTexts: [],
        lastAssistantText: '',
        toolCalls: [],
        subagentCalls: [],
        userDenied: USER_DENIAL_RE.test(content),
      };
      turns.push(currentTurn);
      continue;
    }

    if (source === 'MODEL' && type === 'PLANNER_RESPONSE') {
      const turn = ensureTurn();
      pendingQueue = [];
      if (content.trim()) {
        turn.assistantTexts.push(content);
        turn.lastAssistantText = content;
      }
      const calls = Array.isArray(row.tool_calls) ? row.tool_calls : [];
      for (const rawCall of calls) {
        if (!isRecord(rawCall) || typeof rawCall.name !== 'string') continue;
        seq += 1;
        const unwrapped = unwrapAgyArgs(rawCall.args);
        const norm = normalizeToolOperation(rawCall.name, unwrapped);
        const callRecord: CanonicalToolCall = {
          seq,
          stepIndex: typeof row.step_index === 'number' ? row.step_index : undefined,
          rawName: rawCall.name,
          canonicalOp: norm.op,
          command: norm.command,
          filePath: norm.filePath,
          args: norm.args,
          output: '',
          isError: false,
        };
        turn.toolCalls.push(callRecord);
        allToolCalls.push(callRecord);

        let subCall: CanonicalSubagentCall | undefined;
        if (rawCall.name === 'invoke_subagent') {
          const subName = String(
            norm.args.TypeName ??
              norm.args.AgentName ??
              norm.args.name ??
              norm.args.subagent_name ??
              norm.args.agent ??
              ''
          );
          const subPrompt = String(
            norm.args.Prompt ?? norm.args.prompt ?? norm.args.task ?? norm.args.brief ?? ''
          );
          subCall = { seq, subagentName: subName, prompt: subPrompt, output: '' };
          turn.subagentCalls.push(subCall);
          allSubagentCalls.push(subCall);
        }
        pendingQueue.push({ call: callRecord, sub: subCall });
      }
      continue;
    }

    if (type === 'GENERIC' && pendingQueue.length > 0) {
      const item = pendingQueue.shift()!;
      const cleaned = stripAgyTimestampHeader(content);
      item.call.output = cleaned;
      item.call.exitCode = typeof row.exit_code === 'number' ? row.exit_code : undefined;
      item.call.isError =
        row.status === 'ERROR' || (typeof row.exit_code === 'number' && row.exit_code !== 0);
      if (item.sub) item.sub.output = cleaned;
      if (item.call.isError && USER_DENIAL_RE.test(cleaned) && currentTurn) {
        currentTurn.userDenied = true;
      }
    }
  }

  const lastAssistantText =
    [...turns].reverse().find((t) => t.lastAssistantText.trim().length > 0)?.lastAssistantText ??
    '';
  const lastTurnUserDenied = turns.at(-1)?.userDenied ?? false;
  return {
    driver: 'agy',
    resolvedPath,
    turns,
    allToolCalls,
    allSubagentCalls,
    lastAssistantText,
    lastTurnUserDenied,
  };
}

function parseClaudeRows(resolvedPath: string, rows: Record<string, unknown>[]): TranscriptSummary {
  const turns: CanonicalTurn[] = [];
  const allToolCalls: CanonicalToolCall[] = [];
  const allSubagentCalls: CanonicalSubagentCall[] = [];
  const pendingById = new Map<string, { call: CanonicalToolCall; sub?: CanonicalSubagentCall }>();
  let currentTurn: CanonicalTurn | null = null;
  let seq = 0;

  const ensureTurn = (promptText = ''): CanonicalTurn => {
    if (!currentTurn) {
      currentTurn = {
        turnIndex: turns.length,
        userPrompt: promptText,
        assistantTexts: [],
        lastAssistantText: '',
        toolCalls: [],
        subagentCalls: [],
        userDenied: false,
      };
      turns.push(currentTurn);
    }
    return currentTurn;
  };

  for (const row of rows) {
    const type = typeof row.type === 'string' ? row.type : '';
    const msg = isRecord(row.message) ? row.message : {};
    const rawContent = msg.content;
    const blocks: Record<string, unknown>[] =
      typeof rawContent === 'string'
        ? [{ type: 'text', text: rawContent }]
        : Array.isArray(rawContent)
          ? rawContent.filter(isRecord)
          : [];

    if (type === 'user') {
      const hasToolResult = blocks.some((b) => b.type === 'tool_result');
      if (!hasToolResult && !row.isMeta && row.toolUseResult === undefined) {
        const text = blocks
          .filter((b) => b.type === 'text' && typeof b.text === 'string')
          .map((b) => b.text as string)
          .join('\n');
        if (text.trim() && !SYNTHETIC_PROMPT_RE.test(text)) {
          currentTurn = {
            turnIndex: turns.length,
            userPrompt: text,
            assistantTexts: [],
            lastAssistantText: '',
            toolCalls: [],
            subagentCalls: [],
            userDenied: USER_DENIAL_RE.test(text),
          };
          turns.push(currentTurn);
        } else if (USER_DENIAL_RE.test(text) && currentTurn) {
          currentTurn.userDenied = true;
        }
        continue;
      }

      for (const b of blocks) {
        if (b.type !== 'tool_result' || typeof b.tool_use_id !== 'string') continue;
        const matched = pendingById.get(b.tool_use_id);
        if (matched) {
          const text = extractClaudeResultText(b.content);
          matched.call.output = text;
          matched.call.isError = Boolean(b.is_error);
          matched.call.exitCode = matched.call.isError ? 1 : 0;
          if (matched.sub) matched.sub.output = text;
          if (matched.call.isError && USER_DENIAL_RE.test(text) && currentTurn) {
            currentTurn.userDenied = true;
          }
        }
      }
      continue;
    }

    if (type === 'assistant') {
      const turn = ensureTurn();
      const text = blocks
        .filter((b) => b.type === 'text' && typeof b.text === 'string')
        .map((b) => b.text as string)
        .join('\n');
      if (text.trim()) {
        turn.assistantTexts.push(text);
        turn.lastAssistantText = text;
      }

      for (const b of blocks) {
        if (b.type !== 'tool_use' || typeof b.name !== 'string') continue;
        seq += 1;
        const rawInput = isRecord(b.input) ? b.input : {};
        const norm = normalizeToolOperation(b.name, rawInput);
        const callId = typeof b.id === 'string' ? b.id : undefined;
        const callRecord: CanonicalToolCall = {
          seq,
          callId,
          rawName: b.name,
          canonicalOp: norm.op,
          command: norm.command,
          filePath: norm.filePath,
          args: norm.args,
          output: '',
          isError: false,
        };
        turn.toolCalls.push(callRecord);
        allToolCalls.push(callRecord);

        let subCall: CanonicalSubagentCall | undefined;
        if (b.name === 'Agent' || b.name === 'Task') {
          const subName = String(rawInput.subagent_type ?? '');
          const subPrompt = String(rawInput.prompt ?? '');
          subCall = { seq, subagentName: subName, prompt: subPrompt, output: '' };
          turn.subagentCalls.push(subCall);
          allSubagentCalls.push(subCall);
        }
        if (callId) pendingById.set(callId, { call: callRecord, sub: subCall });
      }
    }
  }

  const lastAssistantText =
    [...turns].reverse().find((t) => t.lastAssistantText.trim().length > 0)?.lastAssistantText ??
    '';
  const lastTurnUserDenied = turns.at(-1)?.userDenied ?? false;
  return {
    driver: 'claude-code',
    resolvedPath,
    turns,
    allToolCalls,
    allSubagentCalls,
    lastAssistantText,
    lastTurnUserDenied,
  };
}
