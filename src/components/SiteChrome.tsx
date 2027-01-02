import { useMemo, useState } from 'react';
import {
  CommandPalette,
  SpineNav,
  useSurface,
  type CommandAction,
  type CommandHeading,
  type SpineNavItem,
  type SurfaceMode,
} from '../marrowstone/ui/index.js';
import type { SerializableRouteAction } from '../lib/archive';
import GnomonMark from './GnomonMark';

export interface SiteChromeProps {
  currentPath: string;
  defaultSurface?: SurfaceMode;
  headings?: CommandHeading[];
  routeActions?: SerializableRouteAction[];
}

const FALLBACK_ROUTE_ACTIONS: SerializableRouteAction[] = [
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
    keywords: ['sequences', 'series', 'arcs', 'manifest'],
  },
  {
    id: 'route-lab',
    label: '03 / Systems & Code Lab',
    category: 'ROUTE',
    description: '/lab',
    href: '/lab',
    keywords: ['lab', 'projects', 'table', 'architecture', 'subterranean'],
  },
  {
    id: 'route-rss',
    label: 'RSS // Monographs Syndication Feed',
    category: 'ROUTE',
    description: '/rss.xml',
    href: '/rss.xml',
    keywords: ['rss', 'feed', 'xml', 'subscribe'],
  },
];

function resolveActiveNavId(currentPath: string): string {
  if (currentPath.startsWith('/sequences')) return 'sequences';
  if (currentPath.startsWith('/lab')) return 'lab';
  return 'archive';
}

export function SiteChrome({
  currentPath,
  defaultSurface = 'daylight',
  headings = [],
  routeActions,
}: SiteChromeProps) {
  const { surface, setSurface, toggleSurface } = useSurface(defaultSurface);
  const [paletteOpen, setPaletteOpen] = useState(false);

  const navItems = useMemo<SpineNavItem[]>(
    () => [
      { id: 'archive', label: '01 / ARCHIVE', href: '/' },
      { id: 'sequences', label: '02 / SEQUENCES', href: '/sequences' },
      { id: 'lab', label: '03 / LAB', href: '/lab' },
    ],
    []
  );

  const actions = useMemo<CommandAction[]>(() => {
    const resolvedRoutes: CommandAction[] =
      routeActions && routeActions.length > 0 ? routeActions : FALLBACK_ROUTE_ACTIONS;

    return [
      ...resolvedRoutes,
      {
        id: 'surface-toggle',
        label:
          surface === 'daylight'
            ? 'Switch Surface to Subterranean (Basalt)'
            : 'Switch Surface to Daylight (Travertine)',
        category: 'SURFACE',
        description: `Current surface: ${surface.toUpperCase()}`,
        shortcut: 'T',
        keywords: ['theme', 'surface', 'dark', 'light', 'daylight', 'subterranean'],
        onSelect: () => toggleSurface(),
      },
      {
        id: 'surface-daylight',
        label: 'Set Surface: Daylight (Travertine)',
        category: 'SURFACE',
        description: 'Archival paper daylight ground',
        keywords: ['light', 'daylight', 'travertine'],
        onSelect: () => setSurface('daylight'),
      },
      {
        id: 'surface-subterranean',
        label: 'Set Surface: Subterranean (Basalt)',
        category: 'SURFACE',
        description: 'Low-glare subterranean basalt ground',
        keywords: ['dark', 'subterranean', 'basalt'],
        onSelect: () => setSurface('subterranean'),
      },
      {
        id: 'action-print',
        label: 'Print Current Document (Archival Monochrome)',
        category: 'ACTION',
        description: 'Triggers @media print monochrome stylesheet',
        shortcut: '⌘P',
        keywords: ['print', 'pdf', 'export'],
        onSelect: () => {
          if (typeof window !== 'undefined') {
            window.print();
          }
        },
      },
    ];
  }, [routeActions, setSurface, surface, toggleSurface]);

  return (
    <>
      <SpineNav
        brand="JEX FATIN // ARCHIVE"
        brandIcon={<GnomonMark variant="compact" className="ms-brand-icon" />}
        brandHref="/"
        items={navItems}
        activeId={resolveActiveNavId(currentPath)}
        defaultSurface={defaultSurface}
        surface={surface}
        onToggleSurface={toggleSurface}
        onOpenCommandPalette={() => setPaletteOpen(true)}
      />
      <CommandPalette
        actions={actions}
        headings={headings.length > 0 ? headings : undefined}
        autoDiscoverHeadings
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        title="MARROWSTONE // COMMAND PALETTE"
      />
    </>
  );
}

export default SiteChrome;
