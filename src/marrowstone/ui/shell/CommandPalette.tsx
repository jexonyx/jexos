import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';

export const CMDK_OPEN_EVENT = 'ms:cmdk-open';

export type CommandCategory = 'ROUTE' | 'SECTION' | 'SURFACE' | 'ACTION';

export const COMMAND_CATEGORY_ORDER: readonly CommandCategory[] = [
  'ROUTE',
  'SECTION',
  'SURFACE',
  'ACTION',
] as const;

export interface CommandAction {
  id: string;
  label: string;
  category: CommandCategory;
  description?: string;
  shortcut?: string;
  keywords?: string[];
  onSelect?: () => void;
  href?: string;
}

export interface CommandHeading {
  id: string;
  label: string;
  level?: number;
}

export interface CommandPaletteProps {
  /** Primary command actions (routes, surface toggles, workspace actions) */
  actions: CommandAction[];
  /** Optional page sections converted into SECTION entries */
  sections?: CommandHeading[];
  /** Alias for `sections` */
  headings?: CommandHeading[];
  /** Controlled open state. Omit to let CommandPalette manage open state internally */
  open?: boolean;
  /** Callback fired when open state changes */
  onOpenChange?: (open: boolean) => void;
  /** Convenience callback fired when the palette closes */
  onClose?: () => void;
  /** Optional DOM element ID (e.g. 'ms-cmdk-trigger') that opens the palette on click */
  triggerId?: string;
  /** Search input placeholder */
  placeholder?: string;
  /** Dialog aria-label */
  ariaLabel?: string;
  /** Header bar label */
  title?: string;
  /** Bind global ⌘K / Ctrl+K shortcut (default: true) */
  enableShortcut?: boolean;
  /** Auto-discover headings with `id` attributes inside `<main>` when open if no sections/headings are passed */
  autoDiscoverHeadings?: boolean;
}

interface GroupedCommands {
  category: CommandCategory;
  items: CommandAction[];
}

function discoverDocumentHeadings(): CommandHeading[] {
  if (typeof document === 'undefined') {
    return [];
  }

  const root = document.querySelector('main') ?? document.body;
  const nodes = root.querySelectorAll<HTMLElement>('h1[id], h2[id], h3[id], section[id][data-heading]');
  const result: CommandHeading[] = [];
  const seen = new Set<string>();

  nodes.forEach((node) => {
    const id = node.id.trim();
    const label = (node.dataset.heading ?? node.textContent ?? '').trim();
    if (!id || !label || seen.has(id)) {
      return;
    }
    seen.add(id);
    const levelMatch = /^H([1-6])$/i.exec(node.tagName);
    result.push({
      id,
      label,
      level: levelMatch ? Number(levelMatch[1]) : 2,
    });
  });

  return result;
}

function scrollToSection(id: string): void {
  if (typeof document === 'undefined') {
    return;
  }
  const target = document.getElementById(id);
  if (!target) {
    return;
  }
  target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  if (typeof window !== 'undefined' && window.history?.replaceState) {
    window.history.replaceState(null, '', `#${id}`);
  }
}

export function CommandPalette({
  actions,
  sections,
  headings,
  open: controlledOpen,
  onOpenChange,
  onClose,
  triggerId,
  placeholder = 'FILTER ROUTES, SECTIONS, OR ACTIONS...',
  ariaLabel = 'Command Palette',
  title = 'COMMAND PALETTE // ⌘K',
  enableShortcut = true,
  autoDiscoverHeadings = false,
}: CommandPaletteProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [discoveredHeadings, setDiscoveredHeadings] = useState<CommandHeading[]>([]);

  const isControlled = controlledOpen !== undefined;
  const isOpen = isControlled ? controlledOpen : uncontrolledOpen;

  const listId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const itemRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const wasOpenRef = useRef(false);

  const setOpenState = useCallback(
    (next: boolean) => {
      if (!isControlled) {
        setUncontrolledOpen(next);
      }
      onOpenChange?.(next);
      if (!next) {
        onClose?.();
      }
    },
    [isControlled, onClose, onOpenChange]
  );

  const closePalette = useCallback(
    (restoreFocus = true) => {
      setOpenState(false);
      if (restoreFocus && previousFocusRef.current) {
        const target = previousFocusRef.current;
        previousFocusRef.current = null;
        if (typeof target.focus === 'function' && document.contains(target)) {
          target.focus();
        }
      } else {
        previousFocusRef.current = null;
      }
    },
    [setOpenState]
  );

  // Global ⌘K / Ctrl+K shortcut, `ms:cmdk-open` custom event, and optional triggerId
  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (enableShortcut && (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        if (isOpen) {
          closePalette(true);
        } else {
          if (document.activeElement instanceof HTMLElement) {
            previousFocusRef.current = document.activeElement;
          }
          setOpenState(true);
        }
      } else if (isOpen && event.key === 'Escape') {
        event.preventDefault();
        closePalette(true);
      }
    };

    const onCustomOpen = () => {
      if (document.activeElement instanceof HTMLElement) {
        previousFocusRef.current = document.activeElement;
      }
      setOpenState(true);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener(CMDK_OPEN_EVENT, onCustomOpen);

    const triggerEl = triggerId ? document.getElementById(triggerId) : null;
    triggerEl?.addEventListener('click', onCustomOpen);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener(CMDK_OPEN_EVENT, onCustomOpen);
      triggerEl?.removeEventListener('click', onCustomOpen);
    };
  }, [closePalette, enableShortcut, isOpen, setOpenState, triggerId]);

  // Capture focus, reset query, discover headings, and focus input on open; restore on close
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      if (!previousFocusRef.current && document.activeElement instanceof HTMLElement) {
        previousFocusRef.current = document.activeElement;
      }
      setQuery('');
      setActiveIndex(0);

      const hasExplicitSections =
        (sections && sections.length > 0) || (headings && headings.length > 0);
      if (autoDiscoverHeadings && !hasExplicitSections) {
        setDiscoveredHeadings(discoverDocumentHeadings());
      }

      inputRef.current?.focus();
    } else if (!isOpen && wasOpenRef.current) {
      if (previousFocusRef.current) {
        const target = previousFocusRef.current;
        previousFocusRef.current = null;
        const activeEl = document.activeElement;
        const focusLostToBody = activeEl === null || activeEl === document.body;
        if (focusLostToBody && typeof target.focus === 'function' && document.contains(target)) {
          target.focus();
        }
      }
    }

    wasOpenRef.current = isOpen;
  }, [autoDiscoverHeadings, headings, isOpen, sections]);

  const combinedItems = useMemo<CommandAction[]>(() => {
    const rawSections = sections ?? headings ?? (autoDiscoverHeadings ? discoveredHeadings : []);
    const sectionActions: CommandAction[] = rawSections.map((heading) => ({
      id: `section-${heading.id}`,
      label: heading.label,
      category: 'SECTION',
      description: `#${heading.id}`,
      keywords: [heading.id, 'heading', 'section'],
      onSelect: () => scrollToSection(heading.id),
    }));

    const seenIds = new Set<string>();
    const merged: CommandAction[] = [];

    for (const item of [...actions, ...sectionActions]) {
      if (seenIds.has(item.id)) {
        continue;
      }
      seenIds.add(item.id);
      merged.push(item);
    }

    return merged;
  }, [actions, autoDiscoverHeadings, discoveredHeadings, headings, sections]);

  const { groups, flatItems } = useMemo<{
    groups: GroupedCommands[];
    flatItems: CommandAction[];
  }>(() => {
    const normalized = query.trim().toLowerCase();

    const filtered = normalized
      ? combinedItems.filter((item) => {
          const haystack = [
            item.label,
            item.category,
            item.description ?? '',
            ...(item.keywords ?? []),
          ]
            .join(' ')
            .toLowerCase();
          return haystack.includes(normalized);
        })
      : combinedItems;

    const bucketMap = new Map<CommandCategory, CommandAction[]>();
    for (const category of COMMAND_CATEGORY_ORDER) {
      bucketMap.set(category, []);
    }

    for (const item of filtered) {
      const bucket = bucketMap.get(item.category);
      if (bucket) {
        bucket.push(item);
      } else {
        bucketMap.get('ACTION')?.push(item);
      }
    }

    const orderedGroups: GroupedCommands[] = [];
    const orderedFlat: CommandAction[] = [];

    for (const category of COMMAND_CATEGORY_ORDER) {
      const items = bucketMap.get(category) ?? [];
      if (items.length > 0) {
        orderedGroups.push({ category, items });
        orderedFlat.push(...items);
      }
    }

    return { groups: orderedGroups, flatItems: orderedFlat };
  }, [combinedItems, query]);

  // Keep activeIndex clamped when filter results change
  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const clampedIndex =
    flatItems.length === 0 ? -1 : Math.min(activeIndex, flatItems.length - 1);
  const activeItem = clampedIndex >= 0 ? flatItems[clampedIndex] : undefined;

  // Scroll active item into view smoothly when navigating with arrow keys
  useEffect(() => {
    if (!isOpen || !activeItem) {
      return;
    }
    const element = itemRefs.current.get(activeItem.id);
    if (element && typeof element.scrollIntoView === 'function') {
      element.scrollIntoView({ block: 'nearest' });
    }
  }, [activeItem, isOpen]);

  const executeItem = useCallback(
    (item: CommandAction) => {
      if (!item.onSelect && item.href && typeof window !== 'undefined') {
        previousFocusRef.current = null;
        setOpenState(false);
        window.location.href = item.href;
        return;
      }

      setOpenState(false);
      item.onSelect?.();
    },
    [setOpenState]
  );

  const handleDialogKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closePalette(true);
      return;
    }

    if (flatItems.length === 0) {
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % flatItems.length);
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((prev) => (prev - 1 + flatItems.length) % flatItems.length);
      return;
    }

    if (event.key === 'Home') {
      event.preventDefault();
      setActiveIndex(0);
      return;
    }

    if (event.key === 'End') {
      event.preventDefault();
      setActiveIndex(flatItems.length - 1);
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      const target = flatItems[clampedIndex >= 0 ? clampedIndex : 0];
      if (target) {
        executeItem(target);
      }
    }
  };

  if (!isOpen) {
    return null;
  }

  let runningIndex = 0;

  return (
    <div
      className="ms-cmdk-scrim"
      onClick={() => closePalette(true)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        className="ms-cmdk-dialog"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={handleDialogKeyDown}
      >
        <div className="ms-cmdk-header">
          <span>{title}</span>
          <button
            type="button"
            className="ms-cmdk-close"
            onClick={() => closePalette(true)}
            aria-label="Close command palette"
          >
            ESC
          </button>
        </div>

        <div className="ms-cmdk-search-wrap">
          <span className="ms-cmdk-prompt" aria-hidden="true">
            &gt;
          </span>
          <input
            ref={inputRef}
            type="text"
            className="ms-cmdk-input"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={placeholder}
            role="combobox"
            aria-expanded="true"
            aria-autocomplete="list"
            aria-controls={listId}
            aria-activedescendant={activeItem ? `${listId}-opt-${activeItem.id}` : undefined}
            aria-label={placeholder}
          />
        </div>

        <div id={listId} role="listbox" aria-label={ariaLabel} className="ms-cmdk-list">
          {groups.length === 0 ? (
            <div className="ms-cmdk-empty">NO MATCHING COMMANDS FOR &ldquo;{query}&rdquo;</div>
          ) : (
            groups.map((group) => {
              const groupLabelId = `${listId}-grp-${group.category}`;
              return (
                <div
                  key={group.category}
                  role="group"
                  aria-labelledby={groupLabelId}
                  className="ms-cmdk-group"
                >
                  <div id={groupLabelId} className="ms-cmdk-group-label">
                    {group.category}
                  </div>
                  {group.items.map((item) => {
                    const itemIndex = runningIndex++;
                    const isActive = itemIndex === clampedIndex;
                    return (
                      <button
                        key={item.id}
                        id={`${listId}-opt-${item.id}`}
                        ref={(node) => {
                          if (node) {
                            itemRefs.current.set(item.id, node);
                          } else {
                            itemRefs.current.delete(item.id);
                          }
                        }}
                        type="button"
                        role="option"
                        aria-selected={isActive}
                        data-active={isActive ? 'true' : 'false'}
                        className="ms-cmdk-item"
                        onMouseEnter={() => setActiveIndex(itemIndex)}
                        onClick={() => executeItem(item)}
                      >
                        <span className="ms-cmdk-item-main">
                          <span className="ms-cmdk-item-label">{item.label}</span>
                          {item.description && (
                            <span className="ms-cmdk-item-desc">{item.description}</span>
                          )}
                        </span>
                        <span className="ms-cmdk-item-meta">
                          {item.shortcut && (
                            <span className="ms-cmdk-shortcut">{item.shortcut}</span>
                          )}
                          <span className="ms-cmdk-item-category">{item.category}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              );
            })
          )}
        </div>

        <div className="ms-cmdk-footer">
          <span className="ms-cmdk-hints">
            <span>
              <span className="ms-cmdk-kbd">↑↓</span>SELECT
            </span>
            <span>
              <span className="ms-cmdk-kbd">↵</span>EXECUTE
            </span>
            <span>
              <span className="ms-cmdk-kbd">ESC</span>CLOSE
            </span>
          </span>
          <span>{flatItems.length} ITEMS</span>
        </div>
      </div>
    </div>
  );
}

export default CommandPalette;
