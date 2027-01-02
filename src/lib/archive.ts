import { getCollection, type CollectionEntry } from 'astro:content';
import {
  REGISTERS,
  getRegister,
  type RegisterDefinition,
  type RegisterSlug,
} from '../data/registers';

export type MonographEntry = CollectionEntry<'monographs'>;
export type SequenceEntry = CollectionEntry<'sequences'>;
export type DispatchEntryRecord = CollectionEntry<'dispatches'>;

export interface SerializableRouteAction {
  id: string;
  label: string;
  category: 'ROUTE';
  description: string;
  href: string;
  keywords: string[];
}

export interface ActiveRegisterSummary {
  register: RegisterDefinition;
  monographCount: number;
  dispatchCount: number;
  totalCount: number;
}

export interface ResolvedSequenceSlot {
  order: number;
  label: string;
  title: string;
  register: RegisterDefinition;
  declaredStatus: 'PUBLISHED' | 'FORTHCOMING' | 'PLANNED';
  effectiveStatus: 'PUBLISHED' | 'FORTHCOMING' | 'PLANNED';
  slug: string | null;
  href: string | null;
  monograph: MonographEntry | null;
}

export interface ResolvedSequenceManifest {
  entry: SequenceEntry;
  slug: string;
  slots: ResolvedSequenceSlot[];
  publishedCount: number;
  totalSlots: number;
  registers: RegisterDefinition[];
}

export interface UnreleasedSlotCue {
  order: number;
  label: string;
  title: string;
  status: 'FORTHCOMING' | 'PLANNED';
}

export interface SequenceTraversal {
  mode: 'sequence';
  sequence: ResolvedSequenceManifest;
  currentSlot: ResolvedSequenceSlot;
  prev: ResolvedSequenceSlot | null;
  next: ResolvedSequenceSlot | null;
  skippedBefore: UnreleasedSlotCue[];
  skippedAfter: UnreleasedSlotCue[];
}

export interface RegisterTraversal {
  mode: 'register';
  register: RegisterDefinition;
  prev: { slug: string; entry: MonographEntry } | null;
  next: { slug: string; entry: MonographEntry } | null;
}

export type MonographTraversal = SequenceTraversal | RegisterTraversal;

export interface ResolvedCrossRef {
  slug: string;
  href: string;
  entry: MonographEntry;
  register: RegisterDefinition;
  note?: string;
}

export function entrySlug(entry: { id: string }): string {
  return entry.id.replace(/\.(mdx?|json)$/, '');
}

export function formatIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function parseCodeNumber(idCode: string): number {
  const match = /(\d+)$/.exec(idCode);
  return match ? Number.parseInt(match[1], 10) : 0;
}

/** Chronological publication order (decoupled from idCode and sequence.order). */
export function compareByPubDateDesc<
  T extends { id: string; data: { pubDate: Date; idCode: string } },
>(a: T, b: T): number {
  const timeDiff = b.data.pubDate.getTime() - a.data.pubDate.getTime();
  if (timeDiff !== 0) return timeDiff;
  const codeDiff = parseCodeNumber(b.data.idCode) - parseCodeNumber(a.data.idCode);
  if (codeDiff !== 0) return codeDiff;
  return entrySlug(a).localeCompare(entrySlug(b));
}

/** Catalog identifier order (decoupled from pubDate and sequence.order). */
export function compareByIdCodeAsc<T extends { id: string; data: { idCode: string } }>(
  a: T,
  b: T
): number {
  const codeDiff = parseCodeNumber(a.data.idCode) - parseCodeNumber(b.data.idCode);
  if (codeDiff !== 0) return codeDiff;
  return entrySlug(a).localeCompare(entrySlug(b));
}

export function isPublishedMonograph(entry: MonographEntry): boolean {
  return entry.data.status !== 'DRAFT';
}

export function isPublishedSequence(entry: SequenceEntry): boolean {
  return entry.data.status !== 'DRAFT';
}

export function isPublishedDispatch(entry: DispatchEntryRecord): boolean {
  return entry.data.status !== 'DRAFT';
}

export async function getPublishedMonographs(): Promise<MonographEntry[]> {
  const all = await getCollection('monographs');
  return all.filter(isPublishedMonograph).sort(compareByPubDateDesc);
}

export async function getPublishedSequences(): Promise<SequenceEntry[]> {
  const all = await getCollection('sequences');
  return all.filter(isPublishedSequence).sort(compareByIdCodeAsc);
}

export async function getPublishedDispatches(): Promise<DispatchEntryRecord[]> {
  const all = await getCollection('dispatches');
  return all.filter(isPublishedDispatch).sort(compareByPubDateDesc);
}

/**
 * Only ACTIVE registers with at least one published entry surface in the UI.
 * Dormant canon registers remain schema-valid but stay hidden until promoted and populated.
 */
export function getActiveRegistersWithCounts(
  monographs: readonly MonographEntry[],
  dispatches: readonly DispatchEntryRecord[]
): ActiveRegisterSummary[] {
  const results: ActiveRegisterSummary[] = [];

  for (const register of REGISTERS) {
    if (register.lifecycle !== 'ACTIVE') continue;
    const monographCount = monographs.filter((m) => m.data.register === register.slug).length;
    const dispatchCount = dispatches.filter((d) => d.data.register === register.slug).length;
    const totalCount = monographCount + dispatchCount;
    if (totalCount > 0) {
      results.push({ register, monographCount, dispatchCount, totalCount });
    }
  }

  return results;
}

export function isRegisterSurfaced(
  slug: RegisterSlug,
  activeRegisters: readonly ActiveRegisterSummary[]
): boolean {
  return activeRegisters.some((item) => item.register.slug === slug);
}

export function resolveSequenceManifest(
  sequenceEntry: SequenceEntry,
  publishedMonographs: readonly MonographEntry[]
): ResolvedSequenceManifest {
  const seqSlug = entrySlug(sequenceEntry);
  const bySlug = new Map(publishedMonographs.map((m) => [entrySlug(m), m]));

  const sortedSlots = [...sequenceEntry.data.slots].sort((a, b) => a.order - b.order);

  const slots: ResolvedSequenceSlot[] = sortedSlots.map((slot) => {
    const matchedMonograph =
      (slot.slug ? bySlug.get(slot.slug) : undefined) ??
      publishedMonographs.find(
        (m) => m.data.sequence?.slug === seqSlug && m.data.sequence?.order === slot.order
      ) ??
      null;

    // Enforce DRAFT exclusion: a slot is PUBLISHED only when declared PUBLISHED and a
    // non-DRAFT monograph actually exists in the published collection.
    const isEffectivelyPublished = slot.status === 'PUBLISHED' && matchedMonograph !== null;
    const effectiveStatus: 'PUBLISHED' | 'FORTHCOMING' | 'PLANNED' = isEffectivelyPublished
      ? 'PUBLISHED'
      : slot.status === 'PLANNED'
        ? 'PLANNED'
        : 'FORTHCOMING';

    const resolvedSlug =
      isEffectivelyPublished && matchedMonograph ? entrySlug(matchedMonograph) : null;

    return {
      order: slot.order,
      label: slot.label,
      title: matchedMonograph && isEffectivelyPublished ? matchedMonograph.data.title : slot.title,
      register: getRegister(slot.register),
      declaredStatus: slot.status,
      effectiveStatus,
      slug: resolvedSlug,
      href: resolvedSlug ? `/monographs/${resolvedSlug}` : null,
      monograph: isEffectivelyPublished ? matchedMonograph : null,
    };
  });

  const registerSlugsSeen = new Set<RegisterSlug>();
  const registers: RegisterDefinition[] = [];
  for (const slot of slots) {
    if (!registerSlugsSeen.has(slot.register.slug)) {
      registerSlugsSeen.add(slot.register.slug);
      registers.push(slot.register);
    }
  }

  return {
    entry: sequenceEntry,
    slug: seqSlug,
    slots,
    publishedCount: slots.filter((s) => s.effectiveStatus === 'PUBLISHED').length,
    totalSlots: slots.length,
    registers,
  };
}

export function resolveAllSequences(
  sequences: readonly SequenceEntry[],
  publishedMonographs: readonly MonographEntry[]
): ResolvedSequenceManifest[] {
  return sequences.map((seq) => resolveSequenceManifest(seq, publishedMonographs));
}

export function findMonographSequence(
  entry: MonographEntry,
  manifests: readonly ResolvedSequenceManifest[]
): { manifest: ResolvedSequenceManifest; slot: ResolvedSequenceSlot } | null {
  const placement = entry.data.sequence;
  if (!placement) return null;

  const manifest = manifests.find((m) => m.slug === placement.slug);
  if (!manifest) return null;

  const slug = entrySlug(entry);
  const slot =
    manifest.slots.find((s) => s.slug === slug) ??
    manifest.slots.find((s) => s.order === placement.order);
  if (!slot) return null;

  return { manifest, slot };
}

/**
 * Reading-flow containment:
 * - Sequenced monographs traverse strictly by `sequence.order` within their Sequence,
 *   skipping unreleased (FORTHCOMING/PLANNED) slots and recording cues for them.
 * - Standalone monographs traverse strictly by `pubDate` within standalone monographs
 *   of the same Register, never leaking into another Register or mid-Sequence.
 */
export function getMonographTraversal(
  entry: MonographEntry,
  publishedMonographs: readonly MonographEntry[],
  manifests: readonly ResolvedSequenceManifest[]
): MonographTraversal {
  const seqMatch = findMonographSequence(entry, manifests);
  if (seqMatch) {
    const { manifest, slot: currentSlot } = seqMatch;
    const currentIndex = manifest.slots.findIndex((s) => s.order === currentSlot.order);

    let prev: ResolvedSequenceSlot | null = null;
    const skippedBefore: UnreleasedSlotCue[] = [];
    for (let i = currentIndex - 1; i >= 0; i--) {
      const candidate = manifest.slots[i];
      if (candidate.effectiveStatus === 'PUBLISHED' && candidate.href) {
        prev = candidate;
        break;
      }
      skippedBefore.unshift({
        order: candidate.order,
        label: candidate.label,
        title: candidate.title,
        status: candidate.effectiveStatus === 'PLANNED' ? 'PLANNED' : 'FORTHCOMING',
      });
    }

    let next: ResolvedSequenceSlot | null = null;
    const skippedAfter: UnreleasedSlotCue[] = [];
    for (let i = currentIndex + 1; i < manifest.slots.length; i++) {
      const candidate = manifest.slots[i];
      if (candidate.effectiveStatus === 'PUBLISHED' && candidate.href) {
        next = candidate;
        break;
      }
      skippedAfter.push({
        order: candidate.order,
        label: candidate.label,
        title: candidate.title,
        status: candidate.effectiveStatus === 'PLANNED' ? 'PLANNED' : 'FORTHCOMING',
      });
    }

    return {
      mode: 'sequence',
      sequence: manifest,
      currentSlot,
      prev,
      next,
      skippedBefore,
      skippedAfter,
    };
  }

  // Standalone monograph: contained strictly within standalone monographs of the same Register.
  const register = getRegister(entry.data.register);
  const siblings = publishedMonographs
    .filter((m) => m.data.register === register.slug && !m.data.sequence)
    .sort(compareByPubDateDesc);

  const slug = entrySlug(entry);
  const idx = siblings.findIndex((m) => entrySlug(m) === slug);
  const prevEntry = idx > 0 ? siblings[idx - 1] : null;
  const nextEntry = idx >= 0 && idx < siblings.length - 1 ? siblings[idx + 1] : null;

  return {
    mode: 'register',
    register,
    prev: prevEntry ? { slug: entrySlug(prevEntry), entry: prevEntry } : null,
    next: nextEntry ? { slug: entrySlug(nextEntry), entry: nextEntry } : null,
  };
}

export function resolveCrossRefs(
  entry: MonographEntry,
  publishedMonographs: readonly MonographEntry[]
): ResolvedCrossRef[] {
  const bySlug = new Map(publishedMonographs.map((m) => [entrySlug(m), m]));
  const currentSlug = entrySlug(entry);
  const seen = new Set<string>();
  const resolved: ResolvedCrossRef[] = [];

  for (const raw of entry.data.crossRefs) {
    const slug = typeof raw === 'string' ? raw : raw.slug;
    const note = typeof raw === 'string' ? undefined : raw.note;
    if (!slug || slug === currentSlug || seen.has(slug)) continue;

    const target = bySlug.get(slug);
    if (!target) continue; // Silently drop DRAFT or unresolved targets

    seen.add(slug);
    resolved.push({
      slug,
      href: `/monographs/${slug}`,
      entry: target,
      register: getRegister(target.data.register),
      note,
    });
  }

  return resolved;
}

/**
 * Hydrate all ⌘K Command Palette ROUTE actions dynamically from published collections.
 * Guarantees zero hardcoded monograph lists and strict DRAFT exclusion.
 */
export async function getSiteCommandRoutes(): Promise<SerializableRouteAction[]> {
  const [monographs, sequences, dispatches] = await Promise.all([
    getPublishedMonographs(),
    getPublishedSequences(),
    getPublishedDispatches(),
  ]);
  const activeRegisters = getActiveRegistersWithCounts(monographs, dispatches);
  const manifests = resolveAllSequences(sequences, monographs);

  const actions: SerializableRouteAction[] = [
    {
      id: 'route-archive',
      label: '01 / Archive & Dispatches',
      category: 'ROUTE',
      description: '/',
      href: '/',
      keywords: ['home', 'archive', 'index', 'monographs', 'dispatches'],
    },
    {
      id: 'route-sequences',
      label: '02 / Conceptual Sequences',
      category: 'ROUTE',
      description: '/sequences',
      href: '/sequences',
      keywords: ['sequences', 'series', 'arcs', 'manifest', 'reading'],
    },
    {
      id: 'route-lab',
      label: '03 / Systems & Code Lab',
      category: 'ROUTE',
      description: '/lab',
      href: '/lab',
      keywords: ['lab', 'projects', 'table', 'architecture', 'subterranean'],
    },
  ];

  for (const item of activeRegisters) {
    actions.push({
      id: `route-register-${item.register.slug}`,
      label: `REGISTER // ${item.register.name} — ${item.register.label}`,
      category: 'ROUTE',
      description: `/registers/${item.register.slug}`,
      href: `/registers/${item.register.slug}`,
      keywords: [
        'register',
        item.register.slug,
        item.register.code.toLowerCase(),
        item.register.label.toLowerCase(),
      ],
    });
  }

  for (const manifest of manifests) {
    actions.push({
      id: `route-sequence-${manifest.slug}`,
      label: `${manifest.entry.data.idCode} // ${manifest.entry.data.title}`,
      category: 'ROUTE',
      description: `/sequences/${manifest.slug} (${manifest.publishedCount}/${manifest.totalSlots} PUBLISHED)`,
      href: `/sequences/${manifest.slug}`,
      keywords: [
        'sequence',
        manifest.entry.data.idCode.toLowerCase(),
        manifest.slug,
        ...manifest.registers.map((r) => r.slug),
      ],
    });
  }

  for (const mono of monographs) {
    const slug = entrySlug(mono);
    const reg = getRegister(mono.data.register);
    const seqMatch = findMonographSequence(mono, manifests);
    actions.push({
      id: `route-mono-${slug}`,
      label: `${mono.data.idCode} // ${mono.data.title}`,
      category: 'ROUTE',
      description: `/monographs/${slug} · ${reg.name}${seqMatch ? ` · ${seqMatch.manifest.entry.data.idCode} ${seqMatch.slot.label}` : ''}`,
      href: `/monographs/${slug}`,
      keywords: [
        'monograph',
        mono.data.idCode.toLowerCase(),
        reg.slug,
        reg.label.toLowerCase(),
        ...(seqMatch
          ? [seqMatch.manifest.entry.data.idCode.toLowerCase(), seqMatch.manifest.slug]
          : []),
        ...mono.data.tags.map((t) => t.toLowerCase()),
      ],
    });
  }

  actions.push({
    id: 'route-rss',
    label: 'RSS // Monographs Syndication Feed',
    category: 'ROUTE',
    description: '/rss.xml',
    href: '/rss.xml',
    keywords: ['rss', 'feed', 'xml', 'subscribe'],
  });

  return actions;
}
