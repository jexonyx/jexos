import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import katex from 'katex';
import { copyToClipboard } from './clipboard.js';

export interface EquationSlabProps {
  /** Raw LaTeX source compiled to KaTeX display math */
  tex: string;
  /** Optional equation numbering, e.g. "(1.1)" or "EQ-04" */
  equationNumber?: string;
  /** Optional header label, e.g. "ENTROPY BOUND" */
  label?: string;
  /** Optional plain-language intuition rendered below the display equation */
  caption?: string;
  /** Initial expanded state for the raw LaTeX source drawer; defaults to false */
  defaultShowTex?: boolean;
  /** Optional extra CSS class */
  className?: string;
}

const COPY_FEEDBACK_MS = 1400;

/**
 * Architectural display-math chamber backed by KaTeX, paired with a mechanical
 * `[VIEW TEX]` raw source drawer and `[COPY TEX]` action.
 */
export function EquationSlab({
  tex,
  equationNumber,
  label,
  caption,
  defaultShowTex = false,
  className,
}: EquationSlabProps) {
  const [showTex, setShowTex] = useState<boolean>(defaultShowTex);
  const [copied, setCopied] = useState<boolean>(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sourceId = useId();

  const rendered = useMemo(() => {
    try {
      const html = katex.renderToString(tex, {
        displayMode: true,
        throwOnError: false,
        strict: 'ignore',
        output: 'htmlAndMathml',
      });
      return { html, error: null as string | null };
    } catch (err) {
      return {
        html: '',
        error: err instanceof Error ? err.message : 'Unable to compile LaTeX expression.',
      };
    }
  }, [tex]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleCopyTex = useCallback(async () => {
    await copyToClipboard(tex);
    setCopied(true);
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
    }
    timerRef.current = setTimeout(() => {
      setCopied(false);
      timerRef.current = null;
    }, COPY_FEEDBACK_MS);
  }, [tex]);

  return (
    <figure className={className ? `ms-equation-slab ${className}` : 'ms-equation-slab'}>
      <div className="ms-slab-header">
        <div className="ms-equation-slab-meta">
          <span className="ms-equation-label">{label ?? 'EQUATION'}</span>
          {equationNumber && <span className="ms-equation-num">{equationNumber}</span>}
        </div>

        <div className="ms-equation-actions">
          <button
            type="button"
            className="ms-btn ms-slab-action-btn"
            data-active={showTex ? 'true' : 'false'}
            aria-expanded={showTex}
            aria-controls={sourceId}
            onClick={() => setShowTex((prev) => !prev)}
          >
            {showTex ? '[HIDE TEX]' : '[VIEW TEX]'}
          </button>
          <button
            type="button"
            className="ms-btn ms-slab-action-btn"
            data-active={copied ? 'true' : 'false'}
            onClick={handleCopyTex}
            aria-live="polite"
            aria-label={copied ? 'LaTeX source copied to clipboard' : 'Copy LaTeX source to clipboard'}
          >
            {copied ? '[COPIED TEX]' : '[COPY TEX]'}
          </button>
        </div>
      </div>

      <div className="ms-equation-body" data-numbered={equationNumber ? 'true' : 'false'}>
        {rendered.error ? (
          <div className="ms-equation-error" role="alert">
            KATEX RENDER ERROR: {rendered.error}
          </div>
        ) : (
          <div
            className="ms-equation-math"
            dangerouslySetInnerHTML={{ __html: rendered.html }}
          />
        )}
        {equationNumber && <span className="ms-equation-tag">{equationNumber}</span>}
      </div>

      {showTex && (
        <div id={sourceId} className="ms-equation-source">
          <div className="ms-equation-source-label">RAW LATEX SOURCE</div>
          <pre className="ms-equation-source-pre">
            <code>{tex}</code>
          </pre>
        </div>
      )}

      {caption && <figcaption className="ms-equation-caption">{caption}</figcaption>}
    </figure>
  );
}
