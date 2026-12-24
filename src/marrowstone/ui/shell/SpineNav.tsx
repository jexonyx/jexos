import { useEffect, useId, useState, type MouseEvent, type ReactNode } from 'react';
import { useSurface, type SurfaceMode } from '../hooks/useSurface.js';
import { CMDK_OPEN_EVENT } from './CommandPalette.js';

export interface SpineNavItem {
  id: string;
  label: string;
  href?: string;
  active?: boolean;
  external?: boolean;
  onSelect?: () => void;
}

export interface SpineNavProps {
  /** Brand label displayed beside the status node or custom brand icon */
  brand: string;
  /** Optional custom icon element rendered in place of the default status node */
  brandIcon?: ReactNode;
  /** Optional href for the brand element */
  brandHref?: string;
  /** Optional click handler for the brand element */
  onBrandClick?: () => void;
  /** Primary route or view links */
  items: SpineNavItem[];
  /** Active item identifier (alternative to per-item `active`) */
  activeId?: string;
  /** Callback fired when an item is selected */
  onSelectItem?: (id: string) => void;
  /** Default surface passed to useSurface() when uncontrolled */
  defaultSurface?: SurfaceMode;
  /** Optional controlled surface mode */
  surface?: SurfaceMode;
  /** Optional controlled surface toggle callback */
  onToggleSurface?: () => void;
  /** Callback fired when the ⌘K trigger is clicked; dispatches `ms:cmdk-open` if omitted */
  onOpenCommandPalette?: () => void;
  /** Render the ⌘K command palette button (default: true) */
  showCommandTrigger?: boolean;
  /** Render the Daylight/Subterranean surface toggle (default: true) */
  showSurfaceToggle?: boolean;
  /** Accessible label for the `<nav>` landmark */
  navLabel?: string;
  /** Optional additional class names for `<header>` */
  className?: string;
}

export function SpineNav({
  brand,
  brandIcon,
  brandHref,
  onBrandClick,
  items,
  activeId,
  onSelectItem,
  defaultSurface = 'daylight',
  surface: controlledSurface,
  onToggleSurface: controlledToggleSurface,
  onOpenCommandPalette,
  showCommandTrigger = true,
  showSurfaceToggle = true,
  navLabel = 'Primary',
  className,
}: SpineNavProps) {
  const internalSurface = useSurface(defaultSurface);
  const activeSurface: SurfaceMode = controlledSurface ?? internalSurface.surface;
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navId = useId();

  useEffect(() => {
    if (!mobileMenuOpen) {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  const handleSurfaceToggle = () => {
    if (controlledToggleSurface) {
      controlledToggleSurface();
      return;
    }
    internalSurface.toggleSurface();
  };

  const handleOpenCommandPalette = () => {
    setMobileMenuOpen(false);
    if (onOpenCommandPalette) {
      onOpenCommandPalette();
      return;
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(CMDK_OPEN_EVENT));
    }
  };

  const handleItemClick = (
    event: MouseEvent<HTMLAnchorElement | HTMLButtonElement>,
    item: SpineNavItem
  ) => {
    setMobileMenuOpen(false);

    if (item.onSelect) {
      if (!item.external) {
        event.preventDefault();
      }
      item.onSelect();
      return;
    }

    if (onSelectItem && !item.external) {
      event.preventDefault();
      onSelectItem(item.id);
    }
  };

  const surfaceLabel = activeSurface === 'daylight' ? 'DAYLIGHT' : 'SUBTERRANEAN';
  const headerClass = className ? `ms-spine ${className}` : 'ms-spine';

  return (
    <header className={headerClass}>
      {brandHref ? (
        <a
          className="ms-spine-brand"
          href={brandHref}
          onClick={
            onBrandClick
              ? (event) => {
                  event.preventDefault();
                  setMobileMenuOpen(false);
                  onBrandClick();
                }
              : undefined
          }
        >
          {brandIcon ?? <span className="ms-status-node" aria-hidden="true" />}
          <span className="ms-spine-brand-label">{brand}</span>
        </a>
      ) : (
        <div className="ms-spine-brand">
          {brandIcon ?? <span className="ms-status-node" aria-hidden="true" />}
          <span className="ms-spine-brand-label">{brand}</span>
        </div>
      )}

      {items.length > 0 && (
        <nav
          id={navId}
          className="ms-spine-nav"
          aria-label={navLabel}
          data-collapsible="true"
          data-open={mobileMenuOpen ? 'true' : 'false'}
        >
          {items.map((item) => {
            const isActive = item.active ?? (activeId !== undefined && activeId === item.id);
            const isSpaButton = !item.href;

            if (isSpaButton) {
              return (
                <button
                  key={item.id}
                  type="button"
                  className="ms-spine-link"
                  aria-current={isActive ? 'page' : undefined}
                  data-active={isActive ? 'true' : undefined}
                  onClick={(event) => handleItemClick(event, item)}
                >
                  {item.label}
                </button>
              );
            }

            return (
              <a
                key={item.id}
                href={item.href}
                className="ms-spine-link"
                aria-current={isActive ? 'page' : undefined}
                data-active={isActive ? 'true' : undefined}
                target={item.external ? '_blank' : undefined}
                rel={item.external ? 'noopener noreferrer' : undefined}
                onClick={(event) => handleItemClick(event, item)}
              >
                {item.label}
              </a>
            );
          })}
        </nav>
      )}

      <div className="ms-spine-actions">
        {showSurfaceToggle && (
          <button
            type="button"
            className="ms-btn"
            onClick={handleSurfaceToggle}
            aria-label={`Switch surface mode (current: ${activeSurface})`}
            aria-pressed={activeSurface === 'subterranean'}
            suppressHydrationWarning
          >
            {surfaceLabel}
          </button>
        )}

        {showCommandTrigger && (
          <button
            type="button"
            className="ms-btn"
            onClick={handleOpenCommandPalette}
            aria-label="Open command palette"
            title="Command Palette (⌘K)"
          >
            ⌘K
          </button>
        )}

        {items.length > 0 && (
          <button
            type="button"
            className="ms-btn ms-spine-menu-toggle"
            aria-expanded={mobileMenuOpen}
            aria-controls={navId}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
          >
            {mobileMenuOpen ? 'CLOSE' : 'NAV'}
          </button>
        )}
      </div>
    </header>
  );
}

export default SpineNav;
