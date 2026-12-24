// tools/agent-harness/core/tasks/schema.ts
// Canonical domain schema, typed DW-n grammar, DAG cycle/blocker checks, and forward-pressure formatter
// for the `gnomon` sharded task ledger (GNM-NNN). Zero external dependencies.

export const TASK_ID_RE = /^GNM-\d{3,}$/;
export const DW_ID_RE = /^DW-\d+$/;
export const PLACEHOLDER_RE = /^$|^(tbd|todo|n\/a|na|none|pending|\?|-+|\.+)$/i;

export type TaskType = 'task' | 'monograph' | 'artifact' | 'ui' | 'infra' | 'harness' | 'epic';
export type TaskSurface =
  'editorial' | 'marrowstone-ui' | 'specimen' | 'cloudflare' | 'harness' | 'core';
export type TaskStatus =
  'draft' | 'ready' | 'in_progress' | 'in_review' | 'deployed' | 'done' | 'canceled';
export type DependencyKind = 'blocks' | 'dependent' | 'relates';
export type AssertionKind = 'cmd' | 'file' | 'subagent' | 'live' | 'manual';
export type VerificationPhase = 'before_merge' | 'after_deploy';

export const VALID_TYPES = new Set<TaskType>([
  'task',
  'monograph',
  'artifact',
  'ui',
  'infra',
  'harness',
  'epic',
]);

export const VALID_SURFACES = new Set<TaskSurface>([
  'editorial',
  'marrowstone-ui',
  'specimen',
  'cloudflare',
  'harness',
  'core',
]);

export const VALID_STATUSES = new Set<TaskStatus>([
  'draft',
  'ready',
  'in_progress',
  'in_review',
  'deployed',
  'done',
  'canceled',
]);

export const CLOSED_STATUSES = new Set<TaskStatus>(['done', 'canceled']);
export const VALID_ASSERTION_KINDS = new Set<AssertionKind>([
  'cmd',
  'file',
  'subagent',
  'live',
  'manual',
]);
export const VALID_REVIEW_SUBAGENTS = new Set([
  'editorial-red-pen',
  'surface-critic',
  'task-reviewer',
]);

export interface DoneWhenAssertion {
  kind: AssertionKind;
  target: string;
}

export interface DoneWhenRow {
  id: string;
  check: string;
  assert: DoneWhenAssertion;
  when: VerificationPhase;
}

export interface TaskDependency {
  id: string;
  kind: DependencyKind;
  reason: string;
}

export interface ProofRecord {
  dwId: string;
  evidence: string;
  deferredTo?: string;
  at: string;
  actor: string;
}

export interface DeployEvidence {
  sha: string;
  prNumber?: number;
  directive: 'closes' | 'refs';
  runUrl?: string;
  liveOk: boolean;
  summary: string;
  at: string;
}

export interface TaskReviewRecord {
  reviewedBy: string;
  verdict: 'APPROVED' | 'FINDINGS';
  notes?: string;
  at: string;
}

export interface TaskHistoryEntry {
  at: string;
  op: string;
  from?: string;
  to?: string;
  actor: string;
  note?: string;
}

export interface GnomonTask {
  schemaVersion: 1;
  id: string;
  title: string;
  type: TaskType;
  status: TaskStatus;
  surface: TaskSurface;
  priority: number;
  parentEpic?: string;
  scope: string[];
  nonGoals: string[];
  why: string;
  what: string;
  dependsOn: TaskDependency[];
  doneWhen: DoneWhenRow[];
  proofs: ProofRecord[];
  deployEvidence: DeployEvidence[];
  review?: TaskReviewRecord;
  createdAt: string;
  updatedAt: string;
  history: TaskHistoryEntry[];
}

export interface LedgerMeta {
  schemaVersion: 1;
  prefix: 'GNM';
  nextId: number;
  bucketSize: number;
  updatedAt: string;
}

export interface ActiveIndexEntry {
  id: string;
  title: string;
  type: TaskType;
  status: TaskStatus;
  surface: TaskSurface;
  priority: number;
  parentEpic?: string;
  dependsOn: TaskDependency[];
  preMergeCount: number;
  postDeployCount: number;
  bucket: string;
  path: string;
  updatedAt: string;
}

export interface ClosedIndexEntry {
  id: string;
  title: string;
  type: TaskType;
  status: TaskStatus;
  surface: TaskSurface;
  closedAt: string;
  path: string;
}

export interface ValidationIssue {
  rule: string;
  taskId: string;
  severity: 'error' | 'warning';
  message: string;
}

export function parseTaskNumber(id: string): number {
  const m = /^GNM-(\d+)$/.exec(id);
  if (!m) throw new Error(`Invalid task ID: "${id}" (expected GNM-NNN)`);
  return Number.parseInt(m[1], 10);
}

export function formatTaskId(num: number): string {
  return `GNM-${String(num).padStart(3, '0')}`;
}

export function bucketForTaskNumber(num: number, bucketSize = 100): string {
  const start = Math.floor((Math.max(1, num) - 1) / bucketSize) * bucketSize + 1;
  const end = start + bucketSize - 1;
  return `${String(start).padStart(4, '0')}-${String(end).padStart(4, '0')}`;
}

export function bucketForTaskId(id: string, bucketSize = 100): string {
  return bucketForTaskNumber(parseTaskNumber(id), bucketSize);
}

export function taskFilePath(id: string, bucketSize = 100): string {
  return `tasks/${bucketForTaskId(id, bucketSize)}/${id}.json`;
}

export function parseAssertionString(raw: string): DoneWhenAssertion | null {
  const m = /^(cmd|file|subagent|live|manual):\s*(.+)$/i.exec(String(raw ?? '').trim());
  if (!m) return null;
  return {
    kind: m[1].toLowerCase() as AssertionKind,
    target: m[2].trim(),
  };
}

export function validateTask(task: GnomonTask): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const pushErr = (rule: string, message: string) =>
    issues.push({ rule, taskId: task.id || '<new>', severity: 'error', message });

  if (!TASK_ID_RE.test(task.id))
    pushErr('schema.id', `Invalid task id "${task.id}" (expected GNM-NNN).`);
  if (!task.title || PLACEHOLDER_RE.test(task.title.trim())) {
    pushErr('schema.title', 'Task title is missing or placeholder.');
  }
  if (!VALID_TYPES.has(task.type)) pushErr('schema.type', `Invalid task type "${task.type}".`);
  if (!VALID_SURFACES.has(task.surface))
    pushErr('schema.surface', `Invalid surface "${task.surface}".`);
  if (!VALID_STATUSES.has(task.status))
    pushErr('schema.status', `Invalid status "${task.status}".`);
  if (!Number.isInteger(task.priority) || task.priority < 1 || task.priority > 5) {
    pushErr('schema.priority', 'Priority must be an integer 1..5 (1 = highest).');
  }
  if (!task.why || PLACEHOLDER_RE.test(task.why.trim())) {
    pushErr('schema.why', 'Field "why" must state a concrete architectural/editorial rationale.');
  }
  if (!task.what || PLACEHOLDER_RE.test(task.what.trim())) {
    pushErr('schema.what', 'Field "what" must state the bounded implementation specification.');
  }
  if (task.parentEpic && !TASK_ID_RE.test(task.parentEpic)) {
    pushErr('schema.parentEpic', `Invalid parentEpic "${task.parentEpic}".`);
  }

  if (task.type !== 'epic') {
    if (!Array.isArray(task.scope) || task.scope.length === 0) {
      pushErr(
        'schema.scope',
        'Executable tasks must declare at least one file/glob entry in "scope".'
      );
    }
    if (!Array.isArray(task.doneWhen) || task.doneWhen.length === 0) {
      pushErr(
        'schema.doneWhen',
        'Executable tasks must declare at least one structured DW-n row in "doneWhen".'
      );
    }
  }

  const seenDw = new Set<string>();
  for (const row of task.doneWhen ?? []) {
    if (!DW_ID_RE.test(row.id)) {
      pushErr('schema.dw.id', `Invalid Done-When ID "${row.id}" (expected DW-n).`);
    }
    if (seenDw.has(row.id)) {
      pushErr('schema.dw.dup', `Duplicate Done-When ID "${row.id}".`);
    }
    seenDw.add(row.id);
    if (!row.check || PLACEHOLDER_RE.test(row.check.trim())) {
      pushErr('schema.dw.check', `${row.id}: "check" is empty or placeholder.`);
    }
    if (!row.assert || !VALID_ASSERTION_KINDS.has(row.assert.kind)) {
      pushErr(
        'schema.dw.assert',
        `${row.id}: assertion kind must be cmd|file|subagent|live|manual.`
      );
    } else {
      if (!row.assert.target || PLACEHOLDER_RE.test(row.assert.target.trim())) {
        pushErr('schema.dw.target', `${row.id}: assertion target is empty or placeholder.`);
      }
      if (row.assert.kind === 'subagent' && !VALID_REVIEW_SUBAGENTS.has(row.assert.target)) {
        pushErr(
          'schema.dw.subagent',
          `${row.id}: unknown subagent "${row.assert.target}" (allowed: ${[...VALID_REVIEW_SUBAGENTS].join(', ')}).`
        );
      }
      if (row.assert.kind === 'live' && row.when !== 'after_deploy') {
        pushErr(
          'schema.dw.live-phase',
          `${row.id}: "live" assertions must set when="after_deploy".`
        );
      }
    }
    if (row.when !== 'before_merge' && row.when !== 'after_deploy') {
      pushErr('schema.dw.when', `${row.id}: "when" must be "before_merge" or "after_deploy".`);
    }
  }

  for (const dep of task.dependsOn ?? []) {
    if (!TASK_ID_RE.test(dep.id)) {
      pushErr('schema.dep.id', `Invalid dependency ID "${dep.id}".`);
    }
    if (dep.id === task.id) {
      pushErr('chain.cycle', `Self-dependency on ${task.id} is prohibited.`);
    }
    if (dep.kind !== 'blocks' && dep.kind !== 'dependent' && dep.kind !== 'relates') {
      pushErr('schema.dep.kind', `Invalid dependency kind "${dep.kind}".`);
    }
    if (
      (dep.kind === 'blocks' || dep.kind === 'dependent') &&
      (!dep.reason || PLACEHOLDER_RE.test(dep.reason))
    ) {
      pushErr(
        'schema.dep.reason',
        `Dependency ${dep.id} (${dep.kind}) requires a non-empty reason.`
      );
    }
  }

  return issues;
}

export function isRowSatisfied(
  task: GnomonTask,
  dwId: string,
  allTasksById: Map<string, GnomonTask>
): { ok: boolean; reason: string } {
  const matching = (task.proofs ?? []).filter((p) => p.dwId === dwId);
  for (const proof of matching) {
    if (proof.deferredTo) {
      const target = allTasksById.get(proof.deferredTo);
      if (!target || target.id === task.id || target.status === 'canceled') continue;
      const backRefRe = new RegExp(`\\b${task.id}\\b`);
      const hasBackRef =
        backRefRe.test(target.why) ||
        backRefRe.test(target.what) ||
        target.dependsOn.some((d) => d.id === task.id) ||
        target.proofs.some((p) => backRefRe.test(p.evidence));
      if (hasBackRef) {
        return { ok: true, reason: `Bilaterally deferred to ${target.id}` };
      }
    } else if (proof.evidence && !PLACEHOLDER_RE.test(proof.evidence.trim())) {
      return { ok: true, reason: `Proven at ${proof.at}` };
    }
  }
  return { ok: false, reason: `Missing proof or bilateral deferral for ${dwId}` };
}

export function checkDoneReadiness(
  task: GnomonTask,
  allTasks: GnomonTask[]
): { ok: boolean; errors: string[] } {
  const byId = new Map(allTasks.map((t) => [t.id, t]));
  const errors: string[] = [];

  for (const dep of task.dependsOn ?? []) {
    if (dep.kind !== 'blocks' && dep.kind !== 'dependent') continue;
    const blocker = byId.get(dep.id);
    if (!blocker) {
      errors.push(`chain.dangling: Blocker ${dep.id} does not exist in ledger.`);
    } else if (!CLOSED_STATUSES.has(blocker.status)) {
      errors.push(
        `chain.close-open: Cannot transition ${task.id} to done while ${dep.kind} dependency ${blocker.id} is "${blocker.status}".`
      );
    }
  }

  for (const row of task.doneWhen ?? []) {
    const res = isRowSatisfied(task, row.id, byId);
    if (!res.ok) {
      errors.push(
        `proof.missing: ${row.id} (${row.when}, ${row.assert.kind}: ${row.assert.target}) — ${res.reason}.`
      );
    }
  }

  return { ok: errors.length === 0, errors };
}

export function validateGraph(tasks: GnomonTask[]): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const byId = new Map(tasks.map((t) => [t.id, t]));

  for (const task of tasks) {
    issues.push(...validateTask(task));
    if (task.status === 'done') {
      const readiness = checkDoneReadiness(task, tasks);
      for (const err of readiness.errors) {
        issues.push({ rule: err.split(':')[0], taskId: task.id, severity: 'error', message: err });
      }
    }
    if (task.parentEpic) {
      const epic = byId.get(task.parentEpic);
      if (!epic) {
        issues.push({
          rule: 'schema.parentEpic',
          taskId: task.id,
          severity: 'error',
          message: `Parent epic ${task.parentEpic} does not exist.`,
        });
      } else if (epic.type !== 'epic') {
        issues.push({
          rule: 'schema.parentEpic',
          taskId: task.id,
          severity: 'error',
          message: `Parent ${task.parentEpic} has type "${epic.type}" (must be "epic").`,
        });
      }
    }
  }

  // Cycle detection over directed edges: blocker -> blocked
  const adj = new Map<string, string[]>();
  for (const task of tasks) {
    for (const dep of task.dependsOn ?? []) {
      if (dep.kind !== 'blocks' && dep.kind !== 'dependent') continue;
      if (!byId.has(dep.id)) {
        issues.push({
          rule: 'chain.dangling',
          taskId: task.id,
          severity: 'error',
          message: `Dependency ${dep.id} does not exist in ledger.`,
        });
        continue;
      }
      const list = adj.get(dep.id) ?? [];
      list.push(task.id);
      adj.set(dep.id, list);
    }
  }

  const reportedCycles = new Set<string>();
  for (const start of adj.keys()) {
    const stack: [string, string[]][] = [[start, [start]]];
    const visited = new Set<string>();
    while (stack.length > 0) {
      const [curr, trail] = stack.pop()!;
      for (const nxt of adj.get(curr) ?? []) {
        if (nxt === start) {
          const sig = [...trail].sort().join('>');
          if (!reportedCycles.has(sig)) {
            reportedCycles.add(sig);
            issues.push({
              rule: 'chain.cycle',
              taskId: start,
              severity: 'error',
              message: `Dependency cycle detected: ${[...trail, nxt].join(' -> ')}.`,
            });
          }
          break;
        }
        if (!visited.has(nxt)) {
          visited.add(nxt);
          stack.push([nxt, [...trail, nxt]]);
        }
      }
    }
  }

  return issues;
}

export function rankNextTasks(tasks: GnomonTask[]): GnomonTask[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const unlocks = new Map<string, string[]>();

  for (const t of tasks) {
    if (CLOSED_STATUSES.has(t.status)) continue;
    for (const dep of t.dependsOn ?? []) {
      if (dep.kind !== 'blocks' && dep.kind !== 'dependent') continue;
      const list = unlocks.get(dep.id) ?? [];
      list.push(t.id);
      unlocks.set(dep.id, list);
    }
  }

  const depthCache = new Map<string, number>();
  const chainDepth = (id: string, seen = new Set<string>()): number => {
    if (depthCache.has(id)) return depthCache.get(id)!;
    if (seen.has(id)) return 0;
    const nextSeen = new Set(seen);
    nextSeen.add(id);
    const children = unlocks.get(id) ?? [];
    const maxChild = children.reduce((acc, c) => Math.max(acc, 1 + chainDepth(c, nextSeen)), 0);
    depthCache.set(id, maxChild);
    return maxChild;
  };

  const candidates = tasks.filter((t) => {
    if (t.type === 'epic') return false;
    if (t.status !== 'ready') return false;
    // Drop tasks with any open hard `blocks` dependency (`dependent` may start in parallel)
    const hasOpenBlocker = (t.dependsOn ?? []).some((d) => {
      if (d.kind !== 'blocks') return false;
      const blocker = byId.get(d.id);
      return blocker ? !CLOSED_STATUSES.has(blocker.status) : true;
    });
    return !hasOpenBlocker;
  });

  return candidates.sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    const depthDiff = chainDepth(b.id) - chainDepth(a.id);
    if (depthDiff !== 0) return depthDiff;
    const fanoutDiff = (unlocks.get(b.id)?.length ?? 0) - (unlocks.get(a.id)?.length ?? 0);
    if (fanoutDiff !== 0) return fanoutDiff;
    return parseTaskNumber(a.id) - parseTaskNumber(b.id);
  });
}

export function formatForwardPressureContext(task: GnomonTask, allTasks?: GnomonTask[]): string {
  const byId = new Map((allTasks ?? [task]).map((t) => [t.id, t]));
  const preRows = task.doneWhen.filter((r) => r.when === 'before_merge');
  const postRows = task.doneWhen.filter((r) => r.when === 'after_deploy');
  const directive = postRows.length > 0 ? `Refs ${task.id}` : `Closes ${task.id}`;

  const lines = [
    `[GNOMON TASK CONTEXT // ${task.id} (${task.status.toUpperCase()})]`,
    `Title: ${task.title}`,
    `Type: ${task.type} | Surface: ${task.surface} | PR Directive Required: ${directive}`,
    `Scope: ${task.scope.join(', ')}`,
    ...(task.nonGoals.length > 0 ? [`Non-goals: ${task.nonGoals.join('; ')}`] : []),
    `Why: ${task.why}`,
    `What: ${task.what}`,
    `Done-When Contract:`,
    ...task.doneWhen.map((r) => {
      const sat = isRowSatisfied(task, r.id, byId);
      const mark = sat.ok ? 'PROVEN' : 'OPEN';
      return `  - [${mark}] ${r.id} (${r.when}) | ${r.assert.kind}: ${r.assert.target} — ${r.check}`;
    }),
  ];

  if (preRows.length > 0 && postRows.length > 0) {
    lines.push(
      `Note: Because ${postRows.map((r) => r.id).join(', ')} require post-deploy verification, open the PR with "${directive}" (NOT "Closes ${task.id}").`
    );
  }
  return lines.join('\n');
}

export function renderBoardMarkdown(tasks: GnomonTask[], updatedAt: string): string {
  const active = tasks
    .filter((t) => !CLOSED_STATUSES.has(t.status))
    .sort((a, b) => a.priority - b.priority || parseTaskNumber(a.id) - parseTaskNumber(b.id));
  const recentClosed = tasks
    .filter((t) => CLOSED_STATUSES.has(t.status))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 20);

  const rowLine = (t: GnomonTask) => {
    const deps =
      t.dependsOn.length > 0 ? t.dependsOn.map((d) => `${d.kind}:${d.id}`).join(', ') : '—';
    const dwDone = t.doneWhen.filter((r) => t.proofs.some((p) => p.dwId === r.id)).length;
    return `| ${t.id} | ${t.status} | P${t.priority} | ${t.type} | ${t.surface} | ${t.title.replaceAll('|', '\\|')} | ${dwDone}/${t.doneWhen.length} | ${deps} |`;
  };

  return [
    '# GNOMON — Sharded Task Ledger (`gnomon-ledger`)',
    '',
    `> Generated deterministically by \`gnomon\`. Do not hand-edit this branch. Updated: \`${updatedAt}\``,
    '',
    `## Active Tasks (${active.length})`,
    '',
    '| ID | Status | Pri | Type | Surface | Title | DW Proofs | Dependencies |',
    '| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |',
    ...(active.length > 0
      ? active.map(rowLine)
      : ['| — | — | — | — | — | No active tasks | — | — |']),
    '',
    `## Recently Closed (${recentClosed.length})`,
    '',
    '| ID | Status | Pri | Type | Surface | Title | DW Proofs | Dependencies |',
    '| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |',
    ...(recentClosed.length > 0
      ? recentClosed.map(rowLine)
      : ['| — | — | — | — | — | None | — | — |']),
    '',
  ].join('\n');
}
