import type { ArchitectureNode } from '../marrowstone/ui/index.js';

export const CONTAINMENT_PIPELINE_NODES: ArchitectureNode[] = [
  {
    id: 'P-01',
    label: 'PHASE 01 // SPECIFICATION & CONTEXT LOCK',
    kind: 'phase',
    detail:
      'Captures operator intent, pins immutable repository digests, and compiles a strict execution envelope before any stochastic synthesis begins.',
    meta: ['DETERMINISTIC ENVELOPE', 'SHA-256 LOCK'],
    children: [
      {
        id: 'A-01',
        label: 'SPEC SYNTHESISER',
        kind: 'agent',
        detail:
          'Probabilistic planning pass that proposes candidate task graphs, file touchpoints, and explicit acceptance predicates from repository context.',
        meta: ['PROBABILISTIC', 'READ-ONLY SANDBOX'],
      },
      {
        id: 'G-01',
        label: 'GATE 01 // SCHEMA & GRANT VALIDATOR',
        kind: 'gate',
        detail:
          'Hard OPA Rego boundary verifying that proposed file grants are strictly disjoint, paths stay inside workspace roots, and zero forbidden credentials are referenced.',
        meta: ['OPA REGO', 'EXIT 0 REQUIRED', 'FAIL-CLOSED'],
        code: `package marrowstone.grants

default allow := false

allow if {
  count(violations) == 0
  input.workspace.pinned_digest != ""
}`,
      },
    ],
  },
  {
    id: 'P-02',
    label: 'PHASE 02 // BOUNDED SYNTHESIS CHAMBER',
    kind: 'phase',
    detail:
      'Executes scoped tool invocations inside an ephemeral filesystem snapshot where every write and network request is metered against a formal budget.',
    meta: ['EPHEMERAL WORKTREE', 'METERED EGRESS'],
    children: [
      {
        id: 'A-02',
        label: 'ARTIFACT BUILDER WORKER',
        kind: 'agent',
        detail:
          'Generates code, prose, and schema diffs within its declared directory grant while streaming structured telemetry events to the host ledger.',
        meta: ['PROBABILISTIC', 'SCOPED WRITE GRANT'],
      },
      {
        id: 'G-02',
        label: 'GATE 02 // AST & CONTRACT AUDITOR',
        kind: 'gate',
        detail:
          'Deterministic static verifier running PostCSS, TypeScript compiler checks, and invariant rules (MS-AUD-001..012) before any artifact leaves the chamber.',
        meta: ['MS-AUDIT', 'STRICT TSC', 'ZERO BLOCKER'],
        code: `pnpm --filter @marrowstone/tokens build
pnpm --filter @marrowstone/ui typecheck
pnpm ms-audit --strict`,
      },
    ],
  },
  {
    id: 'P-03',
    label: 'PHASE 03 // PARITY VERIFICATION & RELEASE',
    kind: 'phase',
    detail:
      'Executes headless browser parity matrices and cryptographic provenance signing prior to merging worktrees into the main branch.',
    meta: ['PLAYWRIGHT MATRIX', 'SIGNED ATTESTATION'],
    children: [
      {
        id: 'G-03',
        label: 'GATE 03 // VISUAL & BEHAVIORAL PARITY',
        kind: 'gate',
        detail:
          'Runs automated Daylight/Subterranean/Mobile/Print assertions, canvas pixel liveness checks, and RSS/XML schema validation with zero console errors.',
        meta: ['CHROMIUM HEADLESS', 'SURFACE PARITY'],
        code: `assert(scrollWidth <= innerWidth)
assert(consoleErrors.length === 0)
assert(borderRadius === "0px")`,
      },
      {
        id: 'G-04',
        label: 'GATE 04 // PROVENANCE MERGE LOCK',
        kind: 'gate',
        detail:
          'Final deterministic commit barrier requiring clean exit codes across all upstream gates and attaching the signed lockfile attestation to the release.',
        meta: ['SLSA ATTESTATION', 'IMMUTABLE LEDGER'],
      },
    ],
  },
];

export const LAB_RUNTIME_NODES: ArchitectureNode[] = [
  {
    id: 'R-01',
    label: 'STAGE 01 // INGRESS & CAPABILITY LEASE',
    kind: 'phase',
    detail:
      'Mints short-lived, scope-attenuated capability tokens per agent run so compromised tool prompts cannot escalate privileges laterally.',
    meta: ['CAPABILITY-BASED', 'TTL 900S'],
    children: [
      {
        id: 'RG-01',
        label: 'GATE // LEASE ATTENUATION CHECK',
        kind: 'gate',
        detail:
          'Rejects wildcard tool grants and enforces least-privilege read/write path sets before container hydration.',
        meta: ['ZERO WILDCARD', 'HARD DENY'],
        code: `deny[msg] {
  grant := input.grants[_]
  contains(grant.path, "**")
  not grant.explicit_scope
  msg := "unbounded glob grant prohibited"
}`,
      },
      {
        id: 'RA-01',
        label: 'CONTEXT COMPACTOR',
        kind: 'agent',
        detail:
          'Summarises evicted history turns into typed evidence tuples while keeping authoritative lockfiles pinned in raw verbatim form.',
        meta: ['BOUNDED WINDOW', 'VERBATIM PINS'],
      },
    ],
  },
  {
    id: 'R-02',
    label: 'STAGE 02 // EXECUTION & TELEMETRY BUS',
    kind: 'phase',
    detail:
      'Routes every model call, shell command, and file mutation through an append-only telemetry ledger with deterministic replay seeds.',
    meta: ['APPEND-ONLY LOG', 'REPLAYABLE'],
    children: [
      {
        id: 'RA-02',
        label: 'TOOL EXECUTOR DAEMON',
        kind: 'agent',
        detail:
          'Dispatches typed MCP and filesystem operations inside an isolated sandbox namespace with strict wall-clock timeouts.',
        meta: ['SANDBOXED', 'MCP PROTOCOL'],
      },
      {
        id: 'RG-02',
        label: 'GATE // DIFF BUDGET & DRIFT BREAKER',
        kind: 'gate',
        detail:
          'Trips immediately if a worker mutates files outside its write grant, exceeds entropy thresholds, or loops on identical failing diagnostics.',
        meta: ['CIRCUIT BREAKER', 'WRITE-GRANT GUARD'],
        code: `if (!grantSet.allows(mutatedPath)) {
  tripBreaker({ code: "GRANT_BREACH", path: mutatedPath });
}`,
      },
    ],
  },
  {
    id: 'R-03',
    label: 'STAGE 03 // ARTIFACT ATTESTATION',
    kind: 'phase',
    detail:
      'Verifies output schemas, runs deterministic build/test pipelines, and publishes reproducible bundles.',
    meta: ['REPRODUCIBLE BUILD', 'ZERO DRIFT'],
    children: [
      {
        id: 'RG-03',
        label: 'GATE // DETERMINISTIC VERIFIER SUITE',
        kind: 'gate',
        detail:
          'Requires green typecheck, static contract audit, and end-to-end behavioral matrix before marking the run complete.',
        meta: ['BLOCKING GATE', 'EXIT 0'],
      },
    ],
  },
];
