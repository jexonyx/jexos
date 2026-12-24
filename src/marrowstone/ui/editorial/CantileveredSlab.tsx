import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type SlabMode = 'cantilevered' | 'inline';
export type SlabTone = 'signal' | 'organic';

export interface SlabEntry {
  /** Short reference code, e.g. "REF-01" or "LOCK-04" */
  id: string;
  /** Classification badge, e.g. "OPA REGO GATE" or "LOCK FILE" */
  category: string;
  /** Editorial heading rendered in STIX Two Text */
  title: string;
  /** Concise explanation or proof note */
  summary: string;
  /** Optional code, policy, or lock-file excerpt */
  code?: string;
  /** Optional metadata footer strings */
  source?: string;
  version?: string;
  /** Chromatic beam tone: 'signal' (Oxblood, default) or 'organic' (Phthalo) */
  tone?: SlabTone;
}

export interface SlabContextValue {
  entries: Record<string, SlabEntry>;
  activeId: string | null;
  mode: SlabMode;
  openSlab: (id: string) => void;
  toggleSlab: (id: string) => void;
  closeSlab: () => void;
  setMode: (mode: SlabMode) => void;
  toggleMode: () => void;
  registerInlineIds: (ids: string[]) => () => void;
  hasInlineSlot: (id: string) => boolean;
}

const SlabContext = createContext<SlabContextValue | null>(null);

export interface CantileveredSlabProviderProps {
  /** Registry of citation proof entries keyed by their id */
  entries: SlabEntry[];
  /** Default projection mode on desktop */
  defaultMode?: SlabMode;
  /** Optionally pre-open one entry on mount */
  initialActiveId?: string | null;
  children: React.ReactNode;
}

/**
 * Coordinates the Single Active Slab Rule across an essay or spec view.
 * Enforces Escape-to-retract and synchronized Cantilevered <-> Flat Inline switching.
 */
export function CantileveredSlabProvider({
  entries,
  defaultMode = 'cantilevered',
  initialActiveId = null,
  children,
}: CantileveredSlabProviderProps) {
  const [activeId, setActiveId] = useState<string | null>(initialActiveId);
  const [mode, setMode] = useState<SlabMode>(defaultMode);
  const [inlineCounts, setInlineCounts] = useState<Record<string, number>>({});

  const entryMap = useMemo<Record<string, SlabEntry>>(() => {
    const map: Record<string, SlabEntry> = {};
    for (const item of entries) {
      map[item.id] = item;
    }
    return map;
  }, [entries]);

  const openSlab = useCallback((id: string) => setActiveId(id), []);
  const closeSlab = useCallback(() => setActiveId(null), []);
  const toggleSlab = useCallback((id: string) => {
    setActiveId((curr) => (curr === id ? null : id));
  }, []);
  const toggleMode = useCallback(() => {
    setMode((curr) => (curr === 'cantilevered' ? 'inline' : 'cantilevered'));
  }, []);

  const registerInlineIds = useCallback((ids: string[]) => {
    setInlineCounts((prev) => {
      const next = { ...prev };
      for (const id of ids) {
        next[id] = (next[id] ?? 0) + 1;
      }
      return next;
    });

    return () => {
      setInlineCounts((prev) => {
        const next = { ...prev };
        for (const id of ids) {
          const remaining = (next[id] ?? 1) - 1;
          if (remaining <= 0) {
            delete next[id];
          } else {
            next[id] = remaining;
          }
        }
        return next;
      });
    };
  }, []);

  const hasInlineSlot = useCallback((id: string) => (inlineCounts[id] ?? 0) > 0, [inlineCounts]);

  useEffect(() => {
    if (activeId === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeSlab();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeId, closeSlab]);

  const contextValue = useMemo<SlabContextValue>(
    () => ({
      entries: entryMap,
      activeId,
      mode,
      openSlab,
      toggleSlab,
      closeSlab,
      setMode,
      toggleMode,
      registerInlineIds,
      hasInlineSlot,
    }),
    [
      entryMap,
      activeId,
      mode,
      openSlab,
      toggleSlab,
      closeSlab,
      toggleMode,
      registerInlineIds,
      hasInlineSlot,
    ]
  );

  return <SlabContext.Provider value={contextValue}>{children}</SlabContext.Provider>;
}

export function useCantileveredSlab(): SlabContextValue {
  const ctx = useContext(SlabContext);
  if (!ctx) {
    throw new Error('useCantileveredSlab must be used inside <CantileveredSlabProvider>');
  }
  return ctx;
}

export interface SlabCitationProps {
  /** Matches SlabEntry.id */
  id: string;
  /** Optional custom button label; defaults to `[id]` */
  label?: string;
}

/**
 * Inline Oxblood/Phthalo citation trigger dropped directly inside prose paragraphs.
 */
export function SlabCitation({ id, label }: SlabCitationProps) {
  const { entries, activeId, toggleSlab } = useCantileveredSlab();
  const entry = entries[id];
  const isActive = activeId === id;
  const tone: SlabTone = entry?.tone ?? 'signal';

  return (
    <button
      type="button"
      className="ms-cite-trigger"
      data-tone={tone}
      aria-expanded={isActive}
      aria-controls={`ms-slab-${id}`}
      onClick={() => toggleSlab(id)}
    >
      {label ?? `[${id}]`}
    </button>
  );
}

export interface SlabCardProps {
  entry: SlabEntry;
  mode: SlabMode;
  onClose: () => void;
  onToggleMode?: () => void;
}

/**
 * Renders the proof card itself. Used both by the desktop margin cantilever
 * and by the flat-inline fallback slot.
 */
export function SlabCard({ entry, mode, onClose, onToggleMode }: SlabCardProps) {
  const tone: SlabTone = entry.tone ?? 'signal';
  return (
    <aside
      id={`ms-slab-${entry.id}`}
      className="ms-cantilever-slab"
      data-mode={mode}
      data-tone={tone}
      aria-label={`${entry.id}: ${entry.title}`}
    >
      <div className="ms-cantilever-header">
        <span>
          <span className="ms-cantilever-id">{entry.id}</span> // {entry.category}
        </span>
        <div className="ms-cantilever-actions">
          {onToggleMode && (
            <button
              type="button"
              className="ms-cantilever-close"
              onClick={onToggleMode}
              title="Switch projection mode"
            >
              {mode === 'cantilevered' ? 'INLINE' : 'CANTILEVER'}
            </button>
          )}
          <button
            type="button"
            className="ms-cantilever-close"
            onClick={onClose}
            aria-label="Close proof slab"
          >
            CLOSE ×
          </button>
        </div>
      </div>

      <div className="ms-cantilever-body">
        <h4 className="ms-cantilever-title">{entry.title}</h4>
        <p className="ms-cantilever-prose">{entry.summary}</p>
        {entry.code && (
          <pre className="ms-cantilever-code">
            <code>{entry.code}</code>
          </pre>
        )}
      </div>

      {(entry.source || entry.version) && (
        <div className="ms-cantilever-meta">
          <span>{entry.source ?? 'ARCHIVE PROOF'}</span>
          <span>{entry.version ?? 'REV 1.0'}</span>
        </div>
      )}
    </aside>
  );
}

export const CantileveredSlab = SlabCard;

export interface CantileveredMarginRailProps {
  idleLabel?: string;
}

/**
 * Place inside your desktop right-rail margin column (`ms-span-4 ms-cell-right` or `.ms-reading-rail`).
 * Stays flat & quiet when idle; projects the active proof slab over the seam on click.
 */
export function CantileveredMarginRail({
  idleLabel = 'SELECT ANY OXBLOOD CITATION [REF] IN THE PROSE TO CANTILEVER ITS PROOF SLAB.',
}: CantileveredMarginRailProps) {
  const { entries, activeId, mode, closeSlab, toggleMode, hasInlineSlot } = useCantileveredSlab();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const activeEntry = activeId ? entries[activeId] : null;

  if (mode === 'inline') {
    if (mounted && activeEntry && !hasInlineSlot(activeEntry.id)) {
      return (
        <div className="ms-cantilever-anchor">
          <SlabCard
            entry={activeEntry}
            mode="inline"
            onClose={closeSlab}
            onToggleMode={toggleMode}
          />
        </div>
      );
    }

    return (
      <div className="ms-cantilever-idle">
        MODE: FLAT INLINE // CITATIONS EXPAND FLUSH INSIDE THE READING COLUMN.
      </div>
    );
  }

  if (!activeEntry) {
    return <div className="ms-cantilever-idle">{idleLabel}</div>;
  }

  return (
    <div className="ms-cantilever-anchor">
      <SlabCard
        entry={activeEntry}
        mode="cantilevered"
        onClose={closeSlab}
        onToggleMode={toggleMode}
      />
    </div>
  );
}

export interface InlineSlabSlotProps {
  ids: string[];
}

/**
 * Slot placed directly beneath a paragraph so that when the user
 * toggles `FLAT INLINE` mode, the proof expands cleanly in-flow.
 */
export function InlineSlabSlot({ ids }: InlineSlabSlotProps) {
  const { entries, activeId, mode, closeSlab, toggleMode, registerInlineIds } =
    useCantileveredSlab();
  const idsKey = ids.join('\0');

  useEffect(() => {
    const parsedIds = idsKey ? idsKey.split('\0') : [];
    if (parsedIds.length === 0) return;
    return registerInlineIds(parsedIds);
  }, [idsKey, registerInlineIds]);

  if (mode !== 'inline' || !activeId || !ids.includes(activeId)) return null;
  const entry = entries[activeId];
  if (!entry) return null;

  return <SlabCard entry={entry} mode="inline" onClose={closeSlab} onToggleMode={toggleMode} />;
}

export interface CantileveredModeToggleProps {
  className?: string;
}

/**
 * Mechanical toggle button for switching between CANTILEVERED SLAB and FLAT INLINE.
 */
export function CantileveredModeToggle({ className }: CantileveredModeToggleProps = {}) {
  const { mode, toggleMode } = useCantileveredSlab();
  return (
    <button
      type="button"
      className={className ? `ms-btn ${className}` : 'ms-btn'}
      data-active={mode === 'cantilevered' ? 'true' : 'false'}
      onClick={toggleMode}
    >
      {mode === 'cantilevered' ? 'MODE: CANTILEVERED SLAB' : 'MODE: FLAT INLINE'}
    </button>
  );
}
