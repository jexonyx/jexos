// tools/agent-harness/core/types.ts
// Zero-dependency Node >=24 native type-stripping ESM contracts for Port 1 (HookLifecyclePort).

export type AgentDriverId = 'claude-code' | 'agy';

export type HookEvent =
  | 'session_start'
  | 'prompt_submit'
  | 'pre_tool_use'
  | 'post_tool_use'
  | 'pre_invocation'
  | 'stop'
  | 'session_end';

export type ToolKind = 'shell' | 'read' | 'write' | 'edit' | 'subagent' | 'mcp' | 'other';

export interface CanonicalToolInput {
  callId?: string;
  kind: ToolKind;
  /** Raw host tool name, e.g. 'Bash', 'run_command', 'edit_file', 'Edit'. */
  rawName: string;
  /** Normalized operation name, e.g. 'shell', 'edit', 'write', or connector-stripped MCP op. */
  canonicalOp: string;
  /** Shell command string when kind === 'shell'. */
  command?: string;
  /** Target file path when kind === 'read' | 'write' | 'edit'. */
  filePath?: string;
  /** Normalized argument map. */
  args: Record<string, unknown>;
}

export interface HookContext {
  driver: AgentDriverId;
  event: HookEvent;
  sessionId: string;
  projectDir: string;
  cwd: string;
  transcriptPath?: string;
  artifactDir?: string;
  /** Populated on prompt_submit (UserPromptSubmit / PreInvocation#0). */
  prompt?: string;
  /** Model invocation index within the current turn (0 on initial prompt, 1+ after tool rounds). */
  invocationNum?: number;
  /** Step index in trajectory for PostToolUse output recovery in agy. */
  stepIdx?: number;
  /** Populated on pre_tool_use and post_tool_use. */
  tool?: CanonicalToolInput;
  /** Untruncated tool stdout/result on post_tool_use. */
  toolOutput?: string;
  toolError?: string;
  /** True when a Stop hook has already forced continuation in the current turn. */
  stopAlreadyContinued: boolean;
  /** Number of forced Stop continuations so far in this turn. */
  stopExecutionNum: number;
  /** True when all background tasks in the session are idle. */
  fullyIdle: boolean;
}

export interface HookVerdict {
  /**
   * - 'allow': permit tool or stop
   * - 'deny': hard-block PreToolUse
   * - 'ask': force interactive human confirmation dialog on PreToolUse
   * - 'block_stop': prevent agent from stopping on Stop event and inject reason
   */
  decision: 'allow' | 'deny' | 'ask' | 'block_stop';
  reason?: string;
  /** Context injected into the model's conversation trajectory. */
  injectSystemMessage?: string;
  /** Optional UI-only markdown banner (rendered via metadata.user_markdown in agy or systemMessage in Claude). */
  userMarkdownBanner?: string;
  /** Optional shallow argument rewrite on PreToolUse. */
  overwriteToolArgs?: Record<string, unknown>;
}

export interface HookLifecyclePort {
  readonly id: string;
  readonly failClosed?: boolean;
  handle(ctx: HookContext): Promise<HookVerdict> | HookVerdict;
}

export interface HookProtocolAdapter {
  readonly driver: AgentDriverId;
  decodeStdin(rawStdin: string, env: NodeJS.ProcessEnv): HookContext | null;
  encodeStdout(ctx: HookContext, verdict: HookVerdict): { stdout: string; exitCode: number };
}
