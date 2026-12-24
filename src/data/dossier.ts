import type { LedgerRowProps, SystemSpecCardProps } from '../marrowstone/ui/index.js';

export const DOSSIER_LEDGER_ROWS: LedgerRowProps[] = [
  {
    period: '2025 — PRESENT',
    organization: 'QUANTIUM',
    location: 'SYDNEY / MELBOURNE',
    role: 'Executive Manager, Applied AI',
    summary:
      'Founded the forward-deployed Applied AI engineering function from zero to production delivery, pairing probabilistic model capabilities with rigid enterprise containment harnesses.',
    metrics: [
      '30 CAPABILITIES / 11 DOMAINS',
      'ZERO-DRIFT SKILLS SUPPLY CHAIN',
      'MULTI-TEAM ADOPTION',
    ],
    highlights: [
      'Authored the AI Fabric Reference Model spanning 30 capabilities across 11 architectural domains, establishing shared governance, observability, and evaluation contracts.',
      'Architected the compiled AI Shaping pipeline separating probabilistic synthesis stages from deterministic OPA/AST verification gates.',
      'Built the gated Skills Marketplace supply chain enabling reusable, version-pinned agent workflows with automated audit checks prior to publication.',
    ],
  },
  {
    period: '2022 — 2025',
    organization: 'QUANTIUM',
    location: 'SYDNEY, NSW',
    role: 'Engineering Lead, Cloud & Platform Systems',
    summary:
      'Led multi-region platform architecture and customer-embedded delivery for large-scale retail analytics and media intelligence workloads.',
    metrics: ['3 CLOUD REGIONS', 'MULTI-TENANT ISOLATION', 'IDENTITY REWRITE'],
    highlights: [
      'Architected and shipped a retail media insights platform embedded on-site with a tier-one North American retailer under strict latency and audit SLAs.',
      'Consolidated multi-tenanted cloud workloads across three sovereign regions with deterministic infrastructure-as-code promotion gates.',
      'Rewrote core identity, federation, and fine-grained authorisation controls to eliminate ambient privilege escalation across shared analytics pipelines.',
    ],
  },
  {
    period: '2019 — 2022',
    organization: 'DISTRIBUTED SYSTEMS PRACTICE',
    location: 'SYDNEY, NSW',
    role: 'Principal Systems Engineer',
    summary:
      'Designed high-throughput data ingestion planes, deterministic build tooling, and formal verification harnesses for regulated production environments.',
    metrics: ['SUB-50MS P99 GATE EVAL', 'BYTE-STABLE BUILDS', '99.98% AVAILABILITY'],
    highlights: [
      'Engineered schema-enforced streaming pipelines processing tens of millions of daily telemetry events with deterministic dead-letter replay.',
      'Introduced reproducible monorepo build graphs and automated contract linters that eliminated configuration drift across staging and production.',
      'Mentored senior engineers on systems design, threat modeling, and operational resilience reviews.',
    ],
  },
];

export const SYSTEM_SPEC_CARDS: SystemSpecCardProps[] = [
  {
    id: 'SPEC-01',
    domain: 'ENTERPRISE ARCHITECTURE',
    title: 'AI Fabric Reference Model',
    thesis:
      'A 30-capability, 11-domain architectural blueprint defining deterministic containment boundaries, model routing, evaluation ledgers, and policy enforcement for production agentic systems.',
    metrics: [
      { label: 'DOMAINS', value: '11' },
      { label: 'CAPABILITIES', value: '30' },
      { label: 'GATE MODE', value: 'FAIL-CLOSED' },
    ],
    href: '/monographs/deterministic-containment',
    hrefLabel: 'READ MONOGRAPH 001',
  },
  {
    id: 'SPEC-02',
    domain: 'AGENT RUNTIME',
    title: 'Compiled AI Shaping Pipeline',
    thesis:
      'Multi-stage orchestration runtime compiling operator specifications into disjoint worker write grants, bounded context windows, and automated static/visual blocking gates.',
    metrics: [
      { label: 'STAGES', value: '4-PHASE DAG' },
      { label: 'ISOLATION', value: 'DISJOINT GRANTS' },
      { label: 'AUDIT RULES', value: '12 CHECKS' },
    ],
    href: '/monographs/entropic-context-decay',
    hrefLabel: 'READ MONOGRAPH 002',
  },
  {
    id: 'SPEC-03',
    domain: 'SUPPLY CHAIN & VERIFICATION',
    title: 'Gated Skills Marketplace',
    thesis:
      'Version-pinned distribution harness for reusable agent skills where every manifest passes schema validation, deterministic policy checks, and reproducible export verification.',
    metrics: [
      { label: 'PROVENANCE', value: 'SHA-256' },
      { label: 'AUDIT CLI', value: 'MS-AUDIT' },
      { label: 'SURFACES', value: 'DUAL PARITY' },
    ],
    href: '/lab',
    hrefLabel: 'INSPECT LAB INDEX',
  },
];
