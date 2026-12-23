import React, { useId, useState } from 'react';

export interface MarginNoteProps {
  /** Sidenote identifier, e.g. "01", "02", or "NOTE // 01" */
  id: string;
  /** Optional prefix label; defaults to "NOTE" */
  label?: string;
  /** Initial expanded state on mobile viewports (< 960px); defaults to false */
  defaultOpen?: boolean;
  /** Optional extra CSS class */
  className?: string;
  children: React.ReactNode;
}

function formatMarginNoteTag(id: string, label: string): string {
  const trimmed = id.trim();
  if (trimmed.includes('//')) {
    return trimmed;
  }
  return `${label} // ${trimmed}`;
}

/**
 * Numbered sidenote.
 * On desktop (>= 960px), aligns to the right margin rail as a quiet architectural note.
 * On mobile (< 960px), renders an inline mechanical `[NOTE // XX]` toggle that expands
 * an inline bordered drawer without horizontal overflow.
 */
export function MarginNote({
  id,
  label = 'NOTE',
  defaultOpen = false,
  className,
  children,
}: MarginNoteProps) {
  const [open, setOpen] = useState<boolean>(defaultOpen);
  const contentId = useId();
  const tag = formatMarginNoteTag(id, label);

  return (
    <aside
      className={className ? `ms-margin-note ${className}` : 'ms-margin-note'}
      data-open={open ? 'true' : 'false'}
      aria-label={tag}
    >
      <button
        type="button"
        className="ms-margin-note-toggle"
        aria-expanded={open}
        aria-controls={contentId}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className="ms-margin-note-toggle-label">[{tag}]</span>
        <span className="ms-margin-note-toggle-indicator" aria-hidden="true">
          {open ? '−' : '+'}
        </span>
      </button>

      <div id={contentId} className="ms-margin-note-content">
        <span className="ms-margin-note-id">{tag}</span>
        <div className="ms-margin-note-body">{children}</div>
      </div>
    </aside>
  );
}
