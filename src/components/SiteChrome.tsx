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
import GnomonMark from './GnomonMark';

export interface SiteChromeProps {
  currentPath: string;
  defaultSurface?: SurfaceMode;
  headings?: CommandHeading[];
}

function resolveActiveNavId(currentPath: string): string {
  if (currentPath.startsWith('/dossier')) return 'dossier';
  if (currentPath.startsWith('/lab')) return 'lab';
  if (currentPath.startsWith('/rss')) return 'rss';
  return 'monographs';
}

export function SiteChrome({
  currentPath,
  defaultSurface = 'daylight',
  headings = [],
}: SiteChromeProps) {
  const { surface, setSurface, toggleSurface } = useSurface(defaultSurface);
  const [paletteOpen, setPaletteOpen] = useState(false);

  const navItems = useMemo<SpineNavItem[]>(
    () => [
      { id: 'monographs', label: '01 / MONOGRAPHS', href: '/' },
      { id: 'dossier', label: '02 / DOSSIER', href: '/dossier' },
      { id: 'lab', label: '03 / LAB', href: '/lab' },
      { id: 'rss', label: 'RSS', href: '/rss.xml' },
    ],
    []
  );

  const actions = useMemo<CommandAction[]>(
    () => [
      {
        id: 'route-home',
        label: '01 / Monograph Archive & Dispatches',
        category: 'ROUTE',
        description: '/',
        href: '/',
        keywords: ['home', 'archive', 'index', 'monographs', 'dispatches'],
      },
      {
        id: 'route-mono-001',
        label: 'MONO-001 // Deterministic Containment for Probabilistic Systems',
        category: 'ROUTE',
        description: '/monographs/deterministic-containment',
        href: '/monographs/deterministic-containment',
        keywords: ['monograph', 'containment', 'specimen', 'cantilever', 'opa'],
      },
      {
        id: 'route-mono-002',
        label: 'MONO-002 // Entropic Context Decay in Long-Horizon Agent Loops',
        category: 'ROUTE',
        description: '/monographs/entropic-context-decay',
        href: '/monographs/entropic-context-decay',
        keywords: ['monograph', 'entropy', 'context', 'decay', 'compaction'],
      },
      {
        id: 'route-dossier',
        label: '02 / Public Dossier & Career Ledger',
        category: 'ROUTE',
        description: '/dossier',
        href: '/dossier',
        keywords: ['dossier', 'cv', 'ledger', 'resume', 'print'],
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
    ],
    [setSurface, surface, toggleSurface]
  );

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
