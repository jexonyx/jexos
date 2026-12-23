import { useCallback, useEffect, useState } from 'react';
import {
  SURFACE_PALETTES,
  type SurfaceMode,
  type SurfacePalette,
} from '../../tokens/index.js';

export type { SurfaceMode, SurfacePalette };

export const SURFACE_STORAGE_KEY = 'ms-surface';
export const SURFACE_CHANGE_EVENT = 'ms:surface-change';

export interface SurfaceChangeEventDetail {
  surface: SurfaceMode;
}

export interface UseSurfaceResult {
  surface: SurfaceMode;
  palette: SurfacePalette;
  setSurface: (next: SurfaceMode) => void;
  toggleSurface: () => void;
}

function isSurfaceMode(value: unknown): value is SurfaceMode {
  return value === 'daylight' || value === 'subterranean';
}

function readInitialSurface(defaultMode: SurfaceMode): SurfaceMode {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return defaultMode;
  }

  const domAttr = document.documentElement.getAttribute('data-surface');
  if (isSurfaceMode(domAttr)) {
    return domAttr;
  }

  try {
    const stored = window.localStorage.getItem(SURFACE_STORAGE_KEY);
    if (isSurfaceMode(stored)) {
      return stored;
    }
  } catch {
    // Ignore storage access restrictions (private browsing / sandboxed iframes)
  }

  return defaultMode;
}

export function applySurfaceToDocument(
  next: SurfaceMode,
  options: { emitEvent?: boolean } = {}
): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return;
  }

  const currentAttr = document.documentElement.getAttribute('data-surface');
  if (currentAttr !== next) {
    document.documentElement.setAttribute('data-surface', next);
  }

  try {
    window.localStorage.setItem(SURFACE_STORAGE_KEY, next);
  } catch {
    // Ignore storage write failures
  }

  if (options.emitEvent !== false) {
    window.dispatchEvent(
      new CustomEvent<SurfaceChangeEventDetail>(SURFACE_CHANGE_EVENT, {
        detail: { surface: next },
      })
    );
  }
}

export function useSurface(defaultMode: SurfaceMode = 'daylight'): UseSurfaceResult {
  const [surface, setSurfaceState] = useState<SurfaceMode>(() =>
    readInitialSurface(defaultMode)
  );

  // Ensure initial DOM attribute & storage are populated on client mount
  useEffect(() => {
    const resolved = readInitialSurface(defaultMode);
    if (resolved !== surface) {
      setSurfaceState(resolved);
    }
    if (document.documentElement.getAttribute('data-surface') !== resolved) {
      applySurfaceToDocument(resolved, { emitEvent: false });
    }
    // Run only on initial mount / defaultMode change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultMode]);

  // Listen to cross-island custom events, DOM attribute mutations, and storage changes
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }

    const onSurfaceEvent = (event: Event) => {
      const custom = event as CustomEvent<SurfaceChangeEventDetail | SurfaceMode>;
      const candidate =
        typeof custom.detail === 'string'
          ? custom.detail
          : custom.detail?.surface;
      if (isSurfaceMode(candidate)) {
        setSurfaceState((prev) => (prev === candidate ? prev : candidate));
      }
    };

    const onStorage = (event: StorageEvent) => {
      if (event.key === SURFACE_STORAGE_KEY && isSurfaceMode(event.newValue)) {
        const next = event.newValue;
        setSurfaceState((prev) => (prev === next ? prev : next));
        if (document.documentElement.getAttribute('data-surface') !== next) {
          document.documentElement.setAttribute('data-surface', next);
        }
      }
    };

    const observer = new MutationObserver(() => {
      const attr = document.documentElement.getAttribute('data-surface');
      if (isSurfaceMode(attr)) {
        setSurfaceState((prev) => (prev === attr ? prev : attr));
      }
    });

    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-surface'],
    });

    window.addEventListener(SURFACE_CHANGE_EVENT, onSurfaceEvent);
    window.addEventListener('storage', onStorage);

    return () => {
      observer.disconnect();
      window.removeEventListener(SURFACE_CHANGE_EVENT, onSurfaceEvent);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const setSurface = useCallback((next: SurfaceMode) => {
    setSurfaceState(next);
    applySurfaceToDocument(next, { emitEvent: true });
  }, []);

  const toggleSurface = useCallback(() => {
    setSurfaceState((prev) => {
      const next: SurfaceMode = prev === 'daylight' ? 'subterranean' : 'daylight';
      applySurfaceToDocument(next, { emitEvent: true });
      return next;
    });
  }, []);

  return {
    surface,
    palette: SURFACE_PALETTES[surface],
    setSurface,
    toggleSurface,
  };
}
