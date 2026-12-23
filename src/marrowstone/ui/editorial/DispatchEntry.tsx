import React from 'react';

export interface DispatchEntryProps {
  /** Short log identifier, e.g. "DSP-014" */
  id: string;
  /** Date string, e.g. "2026-04-12" */
  date: string;
  /** Classification tags rendered as compact 0px monospace chips */
  tags?: string[];
  /** Compact dispatch headline */
  title: string;
  /** Optional permalink wrapping the title */
  href?: string;
  /** Optional extra CSS class */
  className?: string;
  children: React.ReactNode;
}

/**
 * Compact short-form log entry separated by 1px datum rules for interleaving
 * brief field dispatches alongside long-form monographs.
 */
export function DispatchEntry({
  id,
  date,
  tags = [],
  title,
  href,
  className,
  children,
}: DispatchEntryProps) {
  return (
    <article className={className ? `ms-dispatch ${className}` : 'ms-dispatch'}>
      <header className="ms-dispatch-header">
        <div className="ms-dispatch-meta">
          <span className="ms-dispatch-id">{id}</span>
          <time className="ms-dispatch-date" dateTime={date}>
            {date}
          </time>
        </div>

        {tags.length > 0 && (
          <ul className="ms-dispatch-tags" aria-label="Dispatch tags">
            {tags.map((tag) => (
              <li key={tag} className="ms-dispatch-tag">
                {tag}
              </li>
            ))}
          </ul>
        )}
      </header>

      <h3 className="ms-dispatch-title">
        {href ? (
          <a className="ms-dispatch-link" href={href}>
            {title}
          </a>
        ) : (
          title
        )}
      </h3>

      <div className="ms-dispatch-body">{children}</div>
    </article>
  );
}
