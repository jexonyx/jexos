export const REGISTER_SLUGS = ['praxis', 'logos', 'ethos', 'morphe', 'topos', 'mythos'] as const;

export type RegisterSlug = (typeof REGISTER_SLUGS)[number];

export type RegisterLifecycle = 'ACTIVE' | 'DORMANT';

export type RegisterTone = 'organic' | 'signal';

export interface RegisterDefinition {
  readonly slug: RegisterSlug;
  readonly code: string;
  readonly name: string;
  readonly label: string;
  readonly gloss: string;
  readonly lifecycle: RegisterLifecycle;
  readonly tone: RegisterTone;
  readonly order: number;
}

export const REGISTERS: readonly RegisterDefinition[] = [
  {
    slug: 'praxis',
    code: 'REG-01',
    name: 'PRAXIS',
    label: 'Applied Systems & Mechanism',
    gloss:
      'Deterministic harnesses, verification pipelines, runtime boundaries, and concrete engineering mechanisms built for production survival.',
    lifecycle: 'ACTIVE',
    tone: 'organic',
    order: 1,
  },
  {
    slug: 'logos',
    code: 'REG-02',
    name: 'LOGOS',
    label: 'Epistemology & First Principles',
    gloss:
      'Signal abstraction, formal bounds, epistemic limits, and foundational theory governing what an automated system can validly know.',
    lifecycle: 'ACTIVE',
    tone: 'signal',
    order: 2,
  },
  {
    slug: 'ethos',
    code: 'REG-03',
    name: 'ETHOS',
    label: 'Stewardship & Institutional Conduct',
    gloss:
      'Governance structures, accountability boundaries, and human authority over autonomous technical institutions.',
    lifecycle: 'DORMANT',
    tone: 'organic',
    order: 3,
  },
  {
    slug: 'morphe',
    code: 'REG-04',
    name: 'MORPHE',
    label: 'Form, Interface & Craft',
    gloss:
      'Typographic systems, architectural legibility, and tactile instrumentation surfaces built against epistemic drift.',
    lifecycle: 'DORMANT',
    tone: 'signal',
    order: 4,
  },
  {
    slug: 'topos',
    code: 'REG-05',
    name: 'TOPOS',
    label: 'Substrate, Topology & Matter',
    gloss:
      'Physical compute substrates, sovereign infrastructure, energy constraints, and material deployment planes.',
    lifecycle: 'DORMANT',
    tone: 'organic',
    order: 5,
  },
  {
    slug: 'mythos',
    code: 'REG-06',
    name: 'MYTHOS',
    label: 'Culture, Language & Long-Horizon Meaning',
    gloss:
      'Symbolic inheritance, institutional memory, and the enduring human record beyond automation.',
    lifecycle: 'DORMANT',
    tone: 'signal',
    order: 6,
  },
] as const;

export const REGISTER_MAP: Readonly<Record<RegisterSlug, RegisterDefinition>> = Object.fromEntries(
  REGISTERS.map((reg) => [reg.slug, reg])
) as Record<RegisterSlug, RegisterDefinition>;

export function isRegisterSlug(value: string): value is RegisterSlug {
  return (REGISTER_SLUGS as readonly string[]).includes(value);
}

export function getRegister(slug: RegisterSlug): RegisterDefinition {
  return REGISTER_MAP[slug];
}
