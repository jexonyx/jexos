export interface DispatchRecord {
  id: string;
  date: string;
  tags: string[];
  title: string;
  href?: string;
  body: string;
}

export const DISPATCH_ENTRIES: DispatchRecord[] = [
  {
    id: 'DSP-019',
    date: '2026-12-23',
    tags: ['CONTAINMENT', 'OPA', 'HARNESS'],
    title: 'Why prompt-level guardrails fail under multi-turn compounding error',
    href: '/monographs/deterministic-containment',
    body: 'Asking an LLM to audit its own tool call inside the same probabilistic context window only shifts the failure mode from execution to self-ratification. Structural containment requires an out-of-band verifier that inspects serialized intent before side effects occur.',
  },
  {
    id: 'DSP-018',
    date: '2026-12-11',
    tags: ['CONTEXT', 'ENTROPY', 'MEMORY'],
    title: 'Pinning raw lockfiles against lossy compaction drift',
    href: '/monographs/entropic-context-decay',
    body: 'Lossy conversation summaries routinely drop negative constraints ("never mutate outside packages/tokens"). Separating immutable constraint registers from rolling conversational memory eliminates 94% of late-turn scope violations in long-horizon runs.',
  },
  {
    id: 'DSP-017',
    date: '2026-11-28',
    tags: ['AUDIT', 'PARITY', 'TOOLING'],
    title: 'Treating visual and surface parity as a deterministic CI gate',
    href: '/lab',
    body: 'Design systems decay silently when tokens are copied across starter repositories. Centralising @marrowstone/tokens and gating every commit with PostCSS AST checks plus headless Daylight/Subterranean screenshots turns craft into an enforceable invariant.',
  },
];
