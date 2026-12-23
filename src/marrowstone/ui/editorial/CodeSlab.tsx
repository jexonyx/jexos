import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { copyToClipboard } from './clipboard.js';

export interface CodeSlabProps {
  /** Raw source code string (rendered directly when highlightedHtml is omitted, and copied by [COPY]) */
  code?: string;
  /** Optional pre-highlighted HTML markup (e.g. from Shiki) */
  highlightedHtml?: string;
  /** Language tag shown in the stark monospace header, e.g. "rego", "typescript", "json" */
  language: string;
  /** Optional file path or trace identifier shown in header */
  filePath?: string;
  /** Optional explicit line count override; computed from `code` if omitted */
  lineCount?: number;
  /** Show monospace line numbers when rendering raw `code` */
  showLineNumbers?: boolean;
  /** Optional footer caption */
  caption?: string;
  /** Optional extra CSS class */
  className?: string;
}

const COPY_FEEDBACK_MS = 1400;

/**
 * Flush-left 8-column code and trace slab with stark monospace header and
 * mechanical `[COPY]` -> `[COPIED]` feedback in Phthalo organic tone.
 */
export function CodeSlab({
  code,
  highlightedHtml,
  language,
  filePath,
  lineCount,
  showLineNumbers = false,
  caption,
  className,
}: CodeSlabProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const highlightedRef = useRef<HTMLDivElement | null>(null);

  const lines = useMemo(() => {
    if (code === undefined) return [];
    const normalized = code.endsWith('\n') ? code.slice(0, -1) : code;
    return normalized.split('\n');
  }, [code]);

  const resolvedLineCount = useMemo(() => {
    if (typeof lineCount === 'number') return lineCount;
    if (code !== undefined) return lines.length;
    return undefined;
  }, [lineCount, code, lines.length]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleCopy = useCallback(async () => {
    const payload = code ?? highlightedRef.current?.textContent ?? '';
    await copyToClipboard(payload);

    setCopied(true);
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
    }
    timerRef.current = setTimeout(() => {
      setCopied(false);
      timerRef.current = null;
    }, COPY_FEEDBACK_MS);
  }, [code]);

  return (
    <figure className={className ? `ms-code-slab ${className}` : 'ms-code-slab'}>
      <div className="ms-slab-header">
        <div className="ms-code-slab-meta">
          <span className="ms-code-slab-lang">{language}</span>
          {filePath && (
            <>
              <span className="ms-code-slab-sep" aria-hidden="true">
                //
              </span>
              <span className="ms-code-slab-path">{filePath}</span>
            </>
          )}
          {resolvedLineCount !== undefined && (
            <>
              <span className="ms-code-slab-sep" aria-hidden="true">
                //
              </span>
              <span className="ms-code-slab-lines">
                {resolvedLineCount} {resolvedLineCount === 1 ? 'LINE' : 'LINES'}
              </span>
            </>
          )}
        </div>

        <div className="ms-code-slab-actions">
          <button
            type="button"
            className="ms-btn ms-slab-action-btn"
            data-active={copied ? 'true' : 'false'}
            onClick={handleCopy}
            aria-live="polite"
            aria-label={copied ? 'Code copied to clipboard' : 'Copy code to clipboard'}
          >
            {copied ? '[COPIED]' : '[COPY]'}
          </button>
        </div>
      </div>

      {highlightedHtml ? (
        <div
          ref={highlightedRef}
          className="ms-code-slab-highlighted"
          dangerouslySetInnerHTML={{ __html: highlightedHtml }}
        />
      ) : showLineNumbers ? (
        <pre className="ms-code-slab-pre ms-code-slab-numbered">
          <code>
            {lines.map((line, index) => (
              <span key={index} className="ms-code-line">
                <span className="ms-code-line-num" aria-hidden="true">
                  {index + 1}
                </span>
                <span className="ms-code-line-text">{line.length > 0 ? line : ' '}</span>
              </span>
            ))}
          </code>
        </pre>
      ) : (
        <pre className="ms-code-slab-pre">
          <code>{code ?? ''}</code>
        </pre>
      )}

      {caption && <figcaption className="ms-code-slab-caption">{caption}</figcaption>}
    </figure>
  );
}
