import type { LabProject } from '../marrowstone/ui/index.js';

export const LAB_PROJECTS: LabProject[] = [
  {
    id: 'LAB-01',
    name: 'AI Fabric Reference Model',
    stack: 'ARCHITECTURE / OPA REGO / SPEC',
    status: 'ACTIVE',
    year: 2026,
    summary:
      'Canonical 11-domain capability topology separating probabilistic inference planes from deterministic policy, identity, and audit enforcement layers.',
    metrics: ['30 CAPABILITIES', '11 DOMAINS', 'REV 2.0'],
    href: '/monographs/deterministic-containment',
  },
  {
    id: 'LAB-02',
    name: 'Deterministic Agent Runtime',
    stack: 'TYPESCRIPT / MCP / SANDBOX',
    status: 'ACTIVE',
    year: 2026,
    summary:
      'Capability-leased execution harness with append-only telemetry replay, disjoint directory write grants, and automated circuit breakers on drift.',
    metrics: ['SUB-4MS POLICY CHECK', 'ZERO AMBIENT GRANTS'],
    href: '/monographs/entropic-context-decay',
  },
  {
    id: 'LAB-03',
    name: 'Marrowstone Contract Auditor',
    stack: 'TYPESCRIPT / POSTCSS / AST',
    status: 'ACTIVE',
    year: 2026,
    summary:
      'Zero-tolerance static design and architecture auditor enforcing 12 deterministic contract rules across token packages, UI primitives, and templates.',
    metrics: ['12 RULES', '0 HEX LEAKS', 'CI BLOCKING'],
    href: '/registers/praxis',
  },
  {
    id: 'LAB-04',
    name: 'Evidentiality Syntax Parser',
    stack: 'PYTHON / VERIFIERS / FORMAL',
    status: 'EXPERIMENTAL',
    year: 2026,
    summary:
      'Typed claim-graph verifier tagging every generated assertion with provenance class (observed, derived, or extrapolated) before synthesis commits.',
    metrics: ['3 EVIDENCE TIERS', 'GRAMMAR V0.4'],
    href: '/monographs/entropic-context-decay',
  },
  {
    id: 'LAB-05',
    name: 'Marching Squares Telemetry Field',
    stack: 'CANVAS 2D / TYPESCRIPT / SVG',
    status: 'EXPERIMENTAL',
    year: 2025,
    summary:
      'Real-time 76x40 scalar isocontour visualizer modeling entropy deformation against hard Oxblood containment walls with archival SVG plate fallback.',
    metrics: ['76x40 GRID', '6 CONTOUR BANDS', '60 FPS'],
    href: '/monographs/deterministic-containment',
  },
  {
    id: 'LAB-06',
    name: 'Multi-Region Identity Federation',
    stack: 'GO / OIDC / TERRAFORM',
    status: 'ARCHIVED',
    year: 2024,
    summary:
      'Sovereign three-region cloud identity consolidation replacing static service credentials with short-lived workload attestation across tenant boundaries.',
    metrics: ['3 REGIONS', '0 STATIC SECRETS'],
    href: '/registers/praxis',
  },
];
