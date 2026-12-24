// tools/agent-harness/core/tasks/git-ledger-store.ts
// TaskStorePort implementation backed by an orphan sharded Git ledger branch (`gnomon-ledger`).
// Reads via `git --no-optional-locks show`; writes via isolated temp GIT_INDEX_FILE + commit-tree + update-ref.
// Never switches branches or touches the contributor's working tree.

import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  bucketForTaskId,
  CLOSED_STATUSES,
  formatTaskId,
  parseTaskNumber,
  renderBoardMarkdown,
  taskFilePath,
  type ActiveIndexEntry,
  type ClosedIndexEntry,
  type GnomonTask,
  type LedgerMeta,
} from './schema.ts';

export const DEFAULT_LEDGER_BRANCH = process.env.GNOMON_LEDGER_BRANCH || 'gnomon-ledger';
export const DEFAULT_BUCKET_SIZE = 100;

export interface TaskStorePort {
  isInitialized(): boolean;
  init(): { branch: string; created: boolean };
  getMeta(): LedgerMeta;
  getTask(id: string): GnomonTask | null;
  listActiveIndex(): ActiveIndexEntry[];
  listAllTasks(): GnomonTask[];
  saveTasks(tasks: GnomonTask[], meta: LedgerMeta, commitMessage: string): string;
}

export class GitLedgerStore implements TaskStorePort {
  readonly repoRoot: string;
  readonly branch: string;
  readonly refName: string;

  constructor(repoRoot: string, branch = DEFAULT_LEDGER_BRANCH) {
    this.repoRoot = path.resolve(repoRoot);
    this.branch = branch;
    this.refName = `refs/heads/${branch}`;
  }

  private git(
    args: string[],
    options: { input?: string; env?: NodeJS.ProcessEnv; allowFail?: boolean } = {}
  ): {
    ok: boolean;
    stdout: string;
    stderr: string;
  } {
    try {
      const stdout = execFileSync('git', ['--no-optional-locks', '-C', this.repoRoot, ...args], {
        input: options.input,
        env: options.env ?? process.env,
        encoding: 'utf8',
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      return { ok: true, stdout, stderr: '' };
    } catch (err: unknown) {
      if (options.allowFail) {
        const e = err as { stdout?: string; stderr?: string };
        return { ok: false, stdout: String(e.stdout ?? ''), stderr: String(e.stderr ?? '') };
      }
      throw err;
    }
  }

  resolveRef(ref = this.refName): string | null {
    const res = this.git(['rev-parse', '--verify', '--quiet', ref], { allowFail: true });
    return res.ok ? res.stdout.trim() : null;
  }

  private effectiveReadRef(): string | null {
    return this.resolveRef(this.refName) ?? this.resolveRef(`refs/remotes/origin/${this.branch}`);
  }

  isInitialized(): boolean {
    return this.effectiveReadRef() !== null;
  }

  private readJsonAtRef<T>(ref: string, relPath: string): T | null {
    const res = this.git(['show', `${ref}:${relPath}`], { allowFail: true });
    if (!res.ok) return null;
    try {
      return JSON.parse(res.stdout) as T;
    } catch {
      return null;
    }
  }

  init(): { branch: string; created: boolean } {
    if (this.resolveRef(this.refName)) {
      return { branch: this.branch, created: false };
    }

    // If origin/<branch> already exists locally, seed local ref from it cleanly
    const remoteOid = this.resolveRef(`refs/remotes/origin/${this.branch}`);
    if (remoteOid) {
      this.git(['update-ref', this.refName, remoteOid]);
      return { branch: this.branch, created: false };
    }

    const now = new Date().toISOString();
    const meta: LedgerMeta = {
      schemaVersion: 1,
      prefix: 'GNM',
      nextId: 1,
      bucketSize: DEFAULT_BUCKET_SIZE,
      updatedAt: now,
    };

    this.commitEntries(
      null,
      [
        { path: 'meta.json', content: `${JSON.stringify(meta, null, 2)}\n` },
        { path: 'index/active.json', content: '[]\n' },
        { path: 'BOARD.md', content: renderBoardMarkdown([], now) },
      ],
      'gnomon: initialize sharded task ledger\n\nLedger-Tool: gnomon@v1'
    );
    return { branch: this.branch, created: true };
  }

  getMeta(): LedgerMeta {
    const ref = this.effectiveReadRef();
    if (!ref) {
      return {
        schemaVersion: 1,
        prefix: 'GNM',
        nextId: 1,
        bucketSize: DEFAULT_BUCKET_SIZE,
        updatedAt: new Date().toISOString(),
      };
    }
    return (
      this.readJsonAtRef<LedgerMeta>(ref, 'meta.json') ?? {
        schemaVersion: 1,
        prefix: 'GNM',
        nextId: 1,
        bucketSize: DEFAULT_BUCKET_SIZE,
        updatedAt: new Date().toISOString(),
      }
    );
  }

  getTask(id: string): GnomonTask | null {
    const ref = this.effectiveReadRef();
    if (!ref) return null;
    const meta = this.getMeta();
    const rel = taskFilePath(id, meta.bucketSize);
    return this.readJsonAtRef<GnomonTask>(ref, rel);
  }

  listActiveIndex(): ActiveIndexEntry[] {
    const ref = this.effectiveReadRef();
    if (!ref) return [];
    return this.readJsonAtRef<ActiveIndexEntry[]>(ref, 'index/active.json') ?? [];
  }

  listAllTasks(): GnomonTask[] {
    const ref = this.effectiveReadRef();
    if (!ref) return [];
    const ls = this.git(['ls-tree', '-r', '--name-only', ref, 'tasks'], { allowFail: true });
    if (!ls.ok) return [];
    const paths = ls.stdout
      .split('\n')
      .map((s) => s.trim())
      .filter((p) => p.endsWith('.json'))
      .sort();
    const tasks: GnomonTask[] = [];
    for (const p of paths) {
      const task = this.readJsonAtRef<GnomonTask>(ref, p);
      if (task) tasks.push(task);
    }
    return tasks.sort((a, b) => parseTaskNumber(a.id) - parseTaskNumber(b.id));
  }

  allocateNextId(
    meta: LedgerMeta,
    existingTasks: GnomonTask[]
  ): { id: string; nextMeta: LedgerMeta } {
    const maxExisting = existingTasks.reduce((acc, t) => Math.max(acc, parseTaskNumber(t.id)), 0);
    const num = Math.max(meta.nextId, maxExisting + 1);
    const id = formatTaskId(num);
    return {
      id,
      nextMeta: {
        ...meta,
        nextId: num + 1,
        updatedAt: new Date().toISOString(),
      },
    };
  }

  private buildDerivedProjections(
    allTasks: GnomonTask[],
    bucketSize: number,
    updatedAt: string
  ): { path: string; content: string }[] {
    const active: ActiveIndexEntry[] = [];
    const closedByBucket = new Map<string, ClosedIndexEntry[]>();

    for (const t of [...allTasks].sort((a, b) => parseTaskNumber(a.id) - parseTaskNumber(b.id))) {
      const bucket = bucketForTaskId(t.id, bucketSize);
      const rel = taskFilePath(t.id, bucketSize);
      if (!CLOSED_STATUSES.has(t.status)) {
        active.push({
          id: t.id,
          title: t.title,
          type: t.type,
          status: t.status,
          surface: t.surface,
          priority: t.priority,
          ...(t.parentEpic ? { parentEpic: t.parentEpic } : {}),
          dependsOn: t.dependsOn,
          preMergeCount: t.doneWhen.filter((r) => r.when === 'before_merge').length,
          postDeployCount: t.doneWhen.filter((r) => r.when === 'after_deploy').length,
          bucket,
          path: rel,
          updatedAt: t.updatedAt,
        });
      } else {
        const list = closedByBucket.get(bucket) ?? [];
        list.push({
          id: t.id,
          title: t.title,
          type: t.type,
          status: t.status,
          surface: t.surface,
          closedAt: t.updatedAt,
          path: rel,
        });
        closedByBucket.set(bucket, list);
      }
    }

    const out: { path: string; content: string }[] = [
      { path: 'index/active.json', content: `${JSON.stringify(active, null, 2)}\n` },
      { path: 'BOARD.md', content: renderBoardMarkdown(allTasks, updatedAt) },
    ];

    for (const [bucket, entries] of closedByBucket.entries()) {
      out.push({
        path: `index/closed-${bucket}.json`,
        content: `${JSON.stringify(entries, null, 2)}\n`,
      });
    }
    return out;
  }

  saveTasks(changedTasks: GnomonTask[], meta: LedgerMeta, commitMessage: string): string {
    if (!this.resolveRef(this.refName)) {
      this.init();
    }
    const parentOid = this.resolveRef(this.refName);
    const existing = this.listAllTasks();
    const mergedById = new Map(existing.map((t) => [t.id, t]));
    for (const t of changedTasks) mergedById.set(t.id, t);
    const allTasks = [...mergedById.values()];
    const updatedAt = meta.updatedAt || new Date().toISOString();

    const entries: { path: string; content: string }[] = [
      { path: 'meta.json', content: `${JSON.stringify({ ...meta, updatedAt }, null, 2)}\n` },
      ...changedTasks.map((t) => ({
        path: taskFilePath(t.id, meta.bucketSize),
        content: `${JSON.stringify(t, null, 2)}\n`,
      })),
      ...this.buildDerivedProjections(allTasks, meta.bucketSize, updatedAt),
    ];

    return this.commitEntries(parentOid, entries, `${commitMessage}\n\nLedger-Tool: gnomon@v1`);
  }

  private commitEntries(
    parentOid: string | null,
    entries: { path: string; content: string }[],
    message: string,
    extraParents: string[] = []
  ): string {
    const tmpDir = mkdtempSync(path.join(os.tmpdir(), 'gnomon-idx-'));
    const indexFile = path.join(tmpDir, 'index');
    const env = { ...process.env, GIT_INDEX_FILE: indexFile };

    try {
      if (parentOid) {
        this.git(['read-tree', parentOid], { env });
      }
      for (const entry of entries) {
        const blobOid = this.git(['hash-object', '-w', '--stdin'], {
          input: entry.content,
          env,
        }).stdout.trim();
        this.git(['update-index', '--add', '--cacheinfo', '100644', blobOid, entry.path], { env });
      }
      const treeOid = this.git(['write-tree'], { env }).stdout.trim();

      const commitArgs = ['commit-tree', treeOid];
      if (parentOid) commitArgs.push('-p', parentOid);
      for (const p of extraParents) commitArgs.push('-p', p);
      commitArgs.push('-m', message);

      // Provide fallback committer/author identity for clean CI or unconfigured environments
      const commitEnv = {
        ...env,
        GIT_AUTHOR_NAME:
          process.env.GIT_AUTHOR_NAME || this.gitConfig('user.name') || 'Gnomon Ledger',
        GIT_AUTHOR_EMAIL:
          process.env.GIT_AUTHOR_EMAIL || this.gitConfig('user.email') || 'gnomon@jexos.io',
        GIT_COMMITTER_NAME:
          process.env.GIT_COMMITTER_NAME || this.gitConfig('user.name') || 'Gnomon Ledger',
        GIT_COMMITTER_EMAIL:
          process.env.GIT_COMMITTER_EMAIL || this.gitConfig('user.email') || 'gnomon@jexos.io',
      };

      const commitOid = this.git(commitArgs, { env: commitEnv }).stdout.trim();
      if (parentOid) {
        this.git(['update-ref', this.refName, commitOid, parentOid]);
      } else {
        this.git(['update-ref', this.refName, commitOid]);
      }
      return commitOid;
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  }

  private gitConfig(key: string): string {
    const res = this.git(['config', '--get', key], { allowFail: true });
    return res.ok ? res.stdout.trim() : '';
  }

  /**
   * Conflict-free remote sync for sharded task ledger:
   * fetches origin/<branch>, merges task JSONs by latest updatedAt (rebuilding derived index + BOARD.md),
   * and optionally pushes back to origin/<branch> without touching the active working directory.
   */
  sync({ push = true, remote = 'origin' }: { push?: boolean; remote?: string } = {}): {
    status: string;
    localOid: string;
  } {
    this.git(['fetch', remote, `${this.branch}:refs/remotes/${remote}/${this.branch}`], {
      allowFail: true,
    });
    const localOid = this.resolveRef(this.refName);
    const remoteOid = this.resolveRef(`refs/remotes/${remote}/${this.branch}`);

    if (!localOid && !remoteOid) {
      this.init();
    } else if (!localOid && remoteOid) {
      this.git(['update-ref', this.refName, remoteOid]);
    } else if (localOid && remoteOid && localOid !== remoteOid) {
      // Check fast-forward relationships
      const localBehind = this.git(['merge-base', '--is-ancestor', localOid, remoteOid], {
        allowFail: true,
      }).ok;
      const remoteBehind = this.git(['merge-base', '--is-ancestor', remoteOid, localOid], {
        allowFail: true,
      }).ok;

      if (localBehind) {
        this.git(['update-ref', this.refName, remoteOid, localOid]);
      } else if (!remoteBehind) {
        // Diverged: merge disjoint sharded task files deterministically and rebuild derived indexes
        const localTasks = this.listTasksAtRef(localOid);
        const remoteTasks = this.listTasksAtRef(remoteOid);
        const merged = new Map<string, GnomonTask>();
        for (const t of localTasks) merged.set(t.id, t);
        for (const t of remoteTasks) {
          const prev = merged.get(t.id);
          if (!prev || t.updatedAt > prev.updatedAt) merged.set(t.id, t);
        }
        const allMerged = [...merged.values()];
        const localMeta = this.readJsonAtRef<LedgerMeta>(localOid, 'meta.json') ?? this.getMeta();
        const remoteMeta = this.readJsonAtRef<LedgerMeta>(remoteOid, 'meta.json') ?? this.getMeta();
        const maxNum = allMerged.reduce((acc, t) => Math.max(acc, parseTaskNumber(t.id)), 0);
        const updatedAt = new Date().toISOString();
        const nextMeta: LedgerMeta = {
          schemaVersion: 1,
          prefix: 'GNM',
          nextId: Math.max(localMeta.nextId, remoteMeta.nextId, maxNum + 1),
          bucketSize: localMeta.bucketSize || DEFAULT_BUCKET_SIZE,
          updatedAt,
        };
        const entries = [
          { path: 'meta.json', content: `${JSON.stringify(nextMeta, null, 2)}\n` },
          ...allMerged.map((t) => ({
            path: taskFilePath(t.id, nextMeta.bucketSize),
            content: `${JSON.stringify(t, null, 2)}\n`,
          })),
          ...this.buildDerivedProjections(allMerged, nextMeta.bucketSize, updatedAt),
        ];
        this.commitEntries(
          localOid,
          entries,
          'gnomon: merge diverged ledger shards\n\nLedger-Tool: gnomon@v1',
          [remoteOid]
        );
      }
    }

    const finalOid = this.resolveRef(this.refName)!;
    if (push) {
      this.git(['push', remote, `${this.refName}:${this.refName}`]);
    }
    return { status: push ? 'synced-and-pushed' : 'synced-local', localOid: finalOid };
  }

  private listTasksAtRef(ref: string): GnomonTask[] {
    const ls = this.git(['ls-tree', '-r', '--name-only', ref, 'tasks'], { allowFail: true });
    if (!ls.ok) return [];
    const out: GnomonTask[] = [];
    for (const p of ls.stdout
      .split('\n')
      .map((s) => s.trim())
      .filter((p) => p.endsWith('.json'))) {
      const t = this.readJsonAtRef<GnomonTask>(ref, p);
      if (t) out.push(t);
    }
    return out;
  }
}
