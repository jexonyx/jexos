// tools/agent-harness/core/tasks/gnomon-cli.ts
// Programmatic task ledger operations for `gnomon` backed by GitLedgerStore (`gnomon-ledger`).

import { readFileSync } from 'node:fs';
import { GitLedgerStore } from './git-ledger-store.ts';
import {
  checkDoneReadiness,
  CLOSED_STATUSES,
  formatForwardPressureContext,
  parseAssertionString,
  rankNextTasks,
  renderBoardMarkdown,
  validateGraph,
  validateTask,
  VALID_STATUSES,
  type DependencyKind,
  type DoneWhenRow,
  type GnomonTask,
  type TaskStatus,
  type TaskSurface,
  type TaskType,
} from './schema.ts';

function parseFlags(argv: string[]): {
  positional: string[];
  flags: Record<string, string | boolean | string[]>;
} {
  const positional: string[] = [];
  const flags: Record<string, string | boolean | string[]> = {};
  for (let i = 0; i < argv.length; i++) {
    const tok = argv[i];
    if (!tok.startsWith('--')) {
      positional.push(tok);
      continue;
    }
    const eq = tok.indexOf('=');
    const key = eq >= 0 ? tok.slice(2, eq) : tok.slice(2);
    let val: string | boolean = true;
    if (eq >= 0) {
      val = tok.slice(eq + 1);
    } else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) {
      val = argv[++i];
    }
    if (key in flags) {
      const prev = flags[key];
      flags[key] = Array.isArray(prev) ? [...prev, String(val)] : [String(prev), String(val)];
    } else {
      flags[key] = val;
    }
  }
  return { positional, flags };
}

function actorIdentity(): string {
  const driver = process.env.HARNESS_DRIVER || 'cli';
  const sid = process.env.HARNESS_SESSION_ID || process.env.CLAUDE_CODE_SESSION_ID || '';
  return sid ? `${driver}:${sid.slice(0, 8)}` : driver;
}

function normalizeDoneWhenInput(rawRows: unknown[]): DoneWhenRow[] {
  return rawRows.map((raw, idx) => {
    const r = raw as Record<string, unknown>;
    let assertObj = r.assert as { kind?: string; target?: string } | undefined;
    if (!assertObj && typeof r.provenBy === 'string') {
      assertObj = parseAssertionString(r.provenBy) ?? undefined;
    }
    return {
      id: String(r.id ?? `DW-${idx + 1}`),
      check: String(r.check ?? ''),
      assert: {
        kind: (assertObj?.kind ?? 'manual') as DoneWhenRow['assert']['kind'],
        target: String(assertObj?.target ?? ''),
      },
      when: (r.when === 'after_deploy' ? 'after_deploy' : 'before_merge') as DoneWhenRow['when'],
    };
  });
}

export function runTaskCommand(
  repoRoot: string,
  subcommand: string,
  rawArgs: string[]
): {
  exitCode: number;
  stdout: string;
  stderr: string;
} {
  const { positional, flags } = parseFlags(rawArgs);
  const branch = typeof flags.branch === 'string' ? flags.branch : undefined;
  const store = new GitLedgerStore(repoRoot, branch);
  const asJson = Boolean(flags.json);

  if (subcommand === 'init') {
    const res = store.init();
    return {
      exitCode: 0,
      stdout: asJson
        ? `${JSON.stringify(res, null, 2)}\n`
        : `${res.created ? 'Initialized' : 'Already initialized'} sharded ledger branch "${res.branch}".\n`,
      stderr: '',
    };
  }

  if (subcommand === 'create') {
    let spec: Record<string, unknown>;
    if (typeof flags.file === 'string') {
      spec = JSON.parse(readFileSync(flags.file, 'utf8'));
    } else if (flags.stdin) {
      spec = JSON.parse(readFileSync(0, 'utf8'));
    } else {
      return {
        exitCode: 2,
        stdout: '',
        stderr: 'Usage: gnomon create --file <spec.json> | --stdin\n',
      };
    }

    if (!store.isInitialized()) store.init();
    const existing = store.listAllTasks();
    const { id, nextMeta } = store.allocateNextId(store.getMeta(), existing);
    const now = new Date().toISOString();

    const task: GnomonTask = {
      schemaVersion: 1,
      id,
      title: String(spec.title ?? ''),
      type: (spec.type ?? 'task') as TaskType,
      status: (spec.status ?? 'ready') as TaskStatus,
      surface: (spec.surface ?? 'core') as TaskSurface,
      priority: Number(spec.priority ?? 2),
      ...(spec.parentEpic ? { parentEpic: String(spec.parentEpic) } : {}),
      scope: Array.isArray(spec.scope) ? spec.scope.map(String) : [],
      nonGoals: Array.isArray(spec.nonGoals) ? spec.nonGoals.map(String) : [],
      why: String(spec.why ?? ''),
      what: String(spec.what ?? ''),
      dependsOn: Array.isArray(spec.dependsOn) ? (spec.dependsOn as GnomonTask['dependsOn']) : [],
      doneWhen: Array.isArray(spec.doneWhen) ? normalizeDoneWhenInput(spec.doneWhen) : [],
      proofs: [],
      deployEvidence: [],
      createdAt: now,
      updatedAt: now,
      history: [
        { at: now, op: 'create', to: String(spec.status ?? 'ready'), actor: actorIdentity() },
      ],
    };

    const allCandidate = [...existing, task];
    const issues = [
      ...validateTask(task),
      ...validateGraph(allCandidate).filter(
        (i) => i.taskId === task.id || i.rule === 'chain.cycle'
      ),
    ].filter((i) => i.severity === 'error');

    if (issues.length > 0) {
      return {
        exitCode: 1,
        stdout: '',
        stderr: `Task validation failed:\n${issues.map((i) => `- [${i.rule}] ${i.message}`).join('\n')}\n`,
      };
    }

    store.saveTasks([task], nextMeta, `gnomon: create ${task.id} — ${task.title}`);
    return {
      exitCode: 0,
      stdout: asJson ? `${JSON.stringify(task, null, 2)}\n` : `Created ${task.id}: ${task.title}\n`,
      stderr: '',
    };
  }

  if (subcommand === 'update') {
    const id = positional[0];
    if (!id || (typeof flags.file !== 'string' && !flags.stdin)) {
      return {
        exitCode: 2,
        stdout: '',
        stderr: 'Usage: gnomon update <GNM-NNN> --file <patch.json> | --stdin\n',
      };
    }
    const existingTask = store.getTask(id);
    if (!existingTask) return { exitCode: 1, stdout: '', stderr: `Task ${id} not found.\n` };
    const patch = JSON.parse(
      typeof flags.file === 'string' ? readFileSync(flags.file, 'utf8') : readFileSync(0, 'utf8')
    ) as Record<string, unknown>;
    const now = new Date().toISOString();
    const updated: GnomonTask = {
      ...existingTask,
      ...(patch.title !== undefined ? { title: String(patch.title) } : {}),
      ...(patch.type !== undefined ? { type: patch.type as TaskType } : {}),
      ...(patch.surface !== undefined ? { surface: patch.surface as TaskSurface } : {}),
      ...(patch.priority !== undefined ? { priority: Number(patch.priority) } : {}),
      ...(patch.why !== undefined ? { why: String(patch.why) } : {}),
      ...(patch.what !== undefined ? { what: String(patch.what) } : {}),
      ...(Array.isArray(patch.scope) ? { scope: patch.scope.map(String) } : {}),
      ...(Array.isArray(patch.nonGoals) ? { nonGoals: patch.nonGoals.map(String) } : {}),
      ...(Array.isArray(patch.doneWhen)
        ? { doneWhen: normalizeDoneWhenInput(patch.doneWhen) }
        : {}),
      updatedAt: now,
      history: [...existingTask.history, { at: now, op: 'update', actor: actorIdentity() }],
    };
    const allCandidate = store.listAllTasks().map((t) => (t.id === id ? updated : t));
    const issues = [
      ...validateTask(updated),
      ...validateGraph(allCandidate).filter((i) => i.taskId === id || i.rule === 'chain.cycle'),
    ].filter((i) => i.severity === 'error');
    if (issues.length > 0) {
      return {
        exitCode: 1,
        stdout: '',
        stderr: `Task update failed:\n${issues.map((i) => `- [${i.rule}] ${i.message}`).join('\n')}\n`,
      };
    }
    store.saveTasks([updated], store.getMeta(), `gnomon: update ${id}`);
    return {
      exitCode: 0,
      stdout: asJson
        ? `${JSON.stringify(updated, null, 2)}\n`
        : `Updated ${id}: ${updated.title}\n`,
      stderr: '',
    };
  }

  if (subcommand === 'show') {
    const id = positional[0];
    if (!id)
      return {
        exitCode: 2,
        stdout: '',
        stderr: 'Usage: gnomon show <GNM-NNN> [--json|--context]\n',
      };
    const task = store.getTask(id);
    if (!task) return { exitCode: 1, stdout: '', stderr: `Task ${id} not found in ledger.\n` };
    if (flags.context) {
      return {
        exitCode: 0,
        stdout: `${formatForwardPressureContext(task, store.listAllTasks())}\n`,
        stderr: '',
      };
    }
    return { exitCode: 0, stdout: `${JSON.stringify(task, null, 2)}\n`, stderr: '' };
  }

  if (subcommand === 'list') {
    const statusFilter = typeof flags.status === 'string' ? flags.status : null;
    const unblockedOnly = Boolean(flags.unblocked);
    if (!statusFilter && !unblockedOnly && !flags.all) {
      // Fast O(open) path reading only index/active.json
      const active = store.listActiveIndex();
      if (asJson)
        return { exitCode: 0, stdout: `${JSON.stringify(active, null, 2)}\n`, stderr: '' };
      const lines = active.map(
        (t) =>
          `${t.id}  [${t.status.padEnd(11)}]  P${t.priority}  (${t.type}/${t.surface})  ${t.title}`
      );
      return { exitCode: 0, stdout: `${lines.join('\n') || 'No active tasks.'}\n`, stderr: '' };
    }

    let tasks = store.listAllTasks();
    if (statusFilter) tasks = tasks.filter((t) => t.status === statusFilter);
    else if (!flags.all) tasks = tasks.filter((t) => !CLOSED_STATUSES.has(t.status));
    if (unblockedOnly) {
      const byId = new Map(store.listAllTasks().map((t) => [t.id, t]));
      tasks = tasks.filter(
        (t) =>
          !t.dependsOn.some((d) => {
            if (d.kind !== 'blocks') return false;
            const b = byId.get(d.id);
            return b ? !CLOSED_STATUSES.has(b.status) : true;
          })
      );
    }
    if (asJson) return { exitCode: 0, stdout: `${JSON.stringify(tasks, null, 2)}\n`, stderr: '' };
    const lines = tasks.map(
      (t) =>
        `${t.id}  [${t.status.padEnd(11)}]  P${t.priority}  (${t.type}/${t.surface})  ${t.title}`
    );
    return { exitCode: 0, stdout: `${lines.join('\n') || 'No matching tasks.'}\n`, stderr: '' };
  }

  if (subcommand === 'next') {
    const ranked = rankNextTasks(store.listAllTasks());
    const limit = typeof flags.limit === 'string' ? Number(flags.limit) : 5;
    const top = ranked.slice(0, limit);
    if (asJson) return { exitCode: 0, stdout: `${JSON.stringify(top, null, 2)}\n`, stderr: '' };
    if (top.length === 0)
      return { exitCode: 0, stdout: 'No unblocked ready tasks available.\n', stderr: '' };
    const lines = top.map(
      (t, i) => `${i + 1}. ${t.id} [P${t.priority} ${t.type}/${t.surface}] ${t.title}`
    );
    return { exitCode: 0, stdout: `${lines.join('\n')}\n`, stderr: '' };
  }

  if (subcommand === 'link') {
    const [blockerId, kind, targetId] = positional;
    const reason = typeof flags.reason === 'string' ? flags.reason : '';
    if (!blockerId || !kind || !targetId) {
      return {
        exitCode: 2,
        stdout: '',
        stderr: 'Usage: gnomon link <GNM-A> <blocks|dependent|relates> <GNM-B> --reason "..."\n',
      };
    }
    const target = store.getTask(targetId);
    const blocker = store.getTask(blockerId);
    if (!target || !blocker) {
      return { exitCode: 1, stdout: '', stderr: `Both ${blockerId} and ${targetId} must exist.\n` };
    }
    const now = new Date().toISOString();
    const updated: GnomonTask = {
      ...target,
      dependsOn: [
        ...target.dependsOn.filter((d) => !(d.id === blockerId && d.kind === kind)),
        { id: blockerId, kind: kind as DependencyKind, reason },
      ],
      updatedAt: now,
      history: [
        ...target.history,
        {
          at: now,
          op: 'link',
          note: `${blockerId} ${kind} ${targetId}: ${reason}`,
          actor: actorIdentity(),
        },
      ],
    };

    const allCandidate = store.listAllTasks().map((t) => (t.id === updated.id ? updated : t));
    const issues = validateGraph(allCandidate).filter((i) => i.severity === 'error');
    if (issues.length > 0) {
      return {
        exitCode: 1,
        stdout: '',
        stderr: `Link rejected:\n${issues.map((i) => `- [${i.rule}] ${i.message}`).join('\n')}\n`,
      };
    }
    store.saveTasks([updated], store.getMeta(), `gnomon: link ${blockerId} ${kind} ${targetId}`);
    return {
      exitCode: 0,
      stdout: `Linked: ${blockerId} ${kind} ${targetId}\n`,
      stderr: '',
    };
  }

  if (subcommand === 'prove') {
    const id = positional[0];
    const dwId = typeof flags.dw === 'string' ? flags.dw : '';
    const evidence = typeof flags.evidence === 'string' ? flags.evidence : '';
    const deferredTo = typeof flags.defer === 'string' ? flags.defer : undefined;

    if (!id || !dwId || (!evidence && !deferredTo)) {
      return {
        exitCode: 2,
        stdout: '',
        stderr: 'Usage: gnomon prove <GNM-NNN> --dw DW-1 --evidence "..." [--defer GNM-MMM]\n',
      };
    }
    const task = store.getTask(id);
    if (!task) return { exitCode: 1, stdout: '', stderr: `Task ${id} not found.\n` };
    if (!task.doneWhen.some((r) => r.id === dwId)) {
      return { exitCode: 1, stdout: '', stderr: `${id} has no Done-When row "${dwId}".\n` };
    }

    const now = new Date().toISOString();
    const updated: GnomonTask = {
      ...task,
      proofs: [
        ...task.proofs,
        {
          dwId,
          evidence: evidence || `deferred to ${deferredTo}`,
          ...(deferredTo ? { deferredTo } : {}),
          at: now,
          actor: actorIdentity(),
        },
      ],
      updatedAt: now,
      history: [
        ...task.history,
        {
          at: now,
          op: 'prove',
          note: `${dwId}: ${deferredTo ? `deferred to ${deferredTo}` : evidence}`,
          actor: actorIdentity(),
        },
      ],
    };

    if (deferredTo) {
      const followUp = store.getTask(deferredTo);
      if (!followUp || followUp.id === id || followUp.status === 'canceled') {
        return {
          exitCode: 1,
          stdout: '',
          stderr: `Bilateral deferral failed: target ${deferredTo} does not exist or is canceled.\n`,
        };
      }
      const backRefRe = new RegExp(`\\b${id}\\b`);
      const hasBackRef =
        backRefRe.test(followUp.why) ||
        backRefRe.test(followUp.what) ||
        followUp.dependsOn.some((d) => d.id === id);
      if (!hasBackRef) {
        return {
          exitCode: 1,
          stdout: '',
          stderr: `Bilateral deferral failed: follow-up ${deferredTo} must reference ${id} in its why/what/dependsOn.\n`,
        };
      }
    }

    store.saveTasks([updated], store.getMeta(), `gnomon: record proof ${dwId} on ${id}`);
    return {
      exitCode: 0,
      stdout: `Recorded proof for ${id} / ${dwId}\n`,
      stderr: '',
    };
  }

  if (subcommand === 'review') {
    const id = positional[0];
    const verdict = typeof flags.verdict === 'string' ? flags.verdict.toUpperCase() : 'APPROVED';
    const by = typeof flags.by === 'string' ? flags.by : 'task-reviewer';
    const notes = typeof flags.notes === 'string' ? flags.notes : undefined;
    if (!id || (verdict !== 'APPROVED' && verdict !== 'FINDINGS')) {
      return {
        exitCode: 2,
        stdout: '',
        stderr:
          'Usage: gnomon review <GNM-NNN> --verdict APPROVED|FINDINGS [--by task-reviewer] [--notes "..."]\n',
      };
    }
    const task = store.getTask(id);
    if (!task) return { exitCode: 1, stdout: '', stderr: `Task ${id} not found.\n` };
    const now = new Date().toISOString();
    const updated: GnomonTask = {
      ...task,
      review: { reviewedBy: by, verdict, ...(notes ? { notes } : {}), at: now },
      updatedAt: now,
      history: [
        ...task.history,
        { at: now, op: 'review', note: `${by}: ${verdict}`, actor: actorIdentity() },
      ],
    };
    store.saveTasks([updated], store.getMeta(), `gnomon: review ${id} (${verdict})`);
    return { exitCode: 0, stdout: `Recorded ${verdict} review on ${id}\n`, stderr: '' };
  }

  if (subcommand === 'transition') {
    const [id, nextStatusRaw] = positional;
    const nextStatus = nextStatusRaw as TaskStatus;
    const overrideReason =
      typeof flags['override-reason'] === 'string' ? flags['override-reason'].trim() : '';

    if (!id || !VALID_STATUSES.has(nextStatus)) {
      return {
        exitCode: 2,
        stdout: '',
        stderr: `Usage: gnomon transition <GNM-NNN> <${[...VALID_STATUSES].join('|')}> [--override-reason "..."]\n`,
      };
    }

    const task = store.getTask(id);
    if (!task) return { exitCode: 1, stdout: '', stderr: `Task ${id} not found.\n` };
    const allTasks = store.listAllTasks();

    if (nextStatus === 'done' && !overrideReason) {
      const readiness = checkDoneReadiness(task, allTasks);
      if (!readiness.ok) {
        return {
          exitCode: 1,
          stdout: '',
          stderr: `Cannot transition ${id} to done:\n${readiness.errors.map((e) => `- ${e}`).join('\n')}\n`,
        };
      }
    }

    const now = new Date().toISOString();
    const updated: GnomonTask = {
      ...task,
      status: nextStatus,
      updatedAt: now,
      history: [
        ...task.history,
        {
          at: now,
          op: overrideReason ? 'transition-override' : 'transition',
          from: task.status,
          to: nextStatus,
          actor: actorIdentity(),
          ...(overrideReason ? { note: `OVERRIDE: ${overrideReason}` } : {}),
        },
      ],
    };

    store.saveTasks(
      [updated],
      store.getMeta(),
      `gnomon: transition ${id} ${task.status} -> ${nextStatus}`
    );
    return {
      exitCode: 0,
      stdout: `Transitioned ${id}: ${task.status} -> ${nextStatus}\n`,
      stderr: '',
    };
  }

  if (subcommand === 'record-deploy') {
    const id = positional[0];
    const sha = typeof flags.sha === 'string' ? flags.sha : '';
    const directive = flags.directive === 'closes' ? 'closes' : 'refs';
    const liveOk = flags['live-ok'] !== 'false' && flags['live-ok'] !== false;
    const runUrl = typeof flags['run-url'] === 'string' ? flags['run-url'] : undefined;
    const prNumber = typeof flags.pr === 'string' ? Number(flags.pr) : undefined;
    const summary =
      typeof flags.summary === 'string' ? flags.summary : `Deployed ${sha.slice(0, 8)}`;

    if (!id || !sha) {
      return {
        exitCode: 2,
        stdout: '',
        stderr:
          'Usage: gnomon record-deploy <GNM-NNN> --sha <sha> [--directive closes|refs] [--run-url <url>] [--summary "..."]\n',
      };
    }

    const task = store.getTask(id);
    if (!task) return { exitCode: 1, stdout: '', stderr: `Task ${id} not found.\n` };
    const now = new Date().toISOString();
    const allTasks = store.listAllTasks();

    const proofs = [...task.proofs];
    if (liveOk) {
      for (const row of task.doneWhen) {
        if (row.when === 'after_deploy' && row.assert.kind === 'live') {
          proofs.push({
            dwId: row.id,
            evidence: `${summary}${runUrl ? ` (${runUrl})` : ''}`,
            at: now,
            actor: 'release-ci',
          });
        }
      }
    }

    const candidate: GnomonTask = {
      ...task,
      proofs,
      deployEvidence: [
        ...task.deployEvidence,
        {
          sha,
          ...(prNumber ? { prNumber } : {}),
          directive,
          ...(runUrl ? { runUrl } : {}),
          liveOk,
          summary,
          at: now,
        },
      ],
      status: task.status,
      updatedAt: now,
      history: [
        ...task.history,
        {
          at: now,
          op: 'record-deploy',
          note: `${directive} @ ${sha.slice(0, 8)}: ${summary}`,
          actor: 'release-ci',
        },
      ],
    };

    const hasPostDeploy = candidate.doneWhen.some((r) => r.when === 'after_deploy');
    if (directive === 'closes' && !hasPostDeploy) {
      const readiness = checkDoneReadiness(
        candidate,
        allTasks.map((t) => (t.id === id ? candidate : t))
      );
      if (readiness.ok) {
        candidate.status = 'done';
        candidate.history.push({
          at: now,
          op: 'transition',
          from: task.status,
          to: 'done',
          actor: 'release-ci',
          note: 'Auto-closed on merge deploy',
        });
      } else {
        candidate.status = 'deployed';
      }
    } else if (liveOk && !CLOSED_STATUSES.has(candidate.status)) {
      candidate.status = 'deployed';
    }

    store.saveTasks(
      [candidate],
      store.getMeta(),
      `gnomon: record-deploy ${id} @ ${sha.slice(0, 8)}`
    );
    return {
      exitCode: 0,
      stdout: `Recorded deploy on ${id} (status: ${candidate.status})\n`,
      stderr: '',
    };
  }

  if (subcommand === 'verify') {
    if (!store.isInitialized()) {
      return { exitCode: 0, stdout: 'gnomon ledger not initialized yet (0 errors).\n', stderr: '' };
    }
    const tasks = store.listAllTasks();
    const issues = validateGraph(tasks);
    const errors = issues.filter((i) => i.severity === 'error');
    if (asJson) {
      return {
        exitCode: errors.length > 0 ? 1 : 0,
        stdout: `${JSON.stringify({ ok: errors.length === 0, taskCount: tasks.length, issues }, null, 2)}\n`,
        stderr: '',
      };
    }
    if (errors.length > 0) {
      return {
        exitCode: 1,
        stdout: '',
        stderr: `Ledger verification failed (${errors.length} error(s)):\n${errors.map((e) => `- [${e.rule}] ${e.taskId}: ${e.message}`).join('\n')}\n`,
      };
    }
    return {
      exitCode: 0,
      stdout: `gnomon ledger verified (${tasks.length} tasks, 0 errors).\n`,
      stderr: '',
    };
  }

  if (subcommand === 'board') {
    const tasks = store.listAllTasks();
    return {
      exitCode: 0,
      stdout: renderBoardMarkdown(tasks, new Date().toISOString()),
      stderr: '',
    };
  }

  if (subcommand === 'sync') {
    const noPush = Boolean(flags['no-push']);
    const res = store.sync({ push: !noPush });
    return {
      exitCode: 0,
      stdout: asJson
        ? `${JSON.stringify(res, null, 2)}\n`
        : `Ledger ${res.status} (${res.localOid.slice(0, 8)}).\n`,
      stderr: '',
    };
  }

  return {
    exitCode: 2,
    stdout: '',
    stderr: `Unknown gnomon task subcommand: "${subcommand}"\n`,
  };
}
