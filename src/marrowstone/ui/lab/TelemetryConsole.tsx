import { useEffect, useMemo, useState } from 'react';

export type TelemetryTone = 'organic' | 'signal';
export type TelemetryFilterTone = 'all' | TelemetryTone;

export interface TelemetryEntry {
  id: string | number;
  ts: string;
  message: string;
  tone: TelemetryTone;
}

export interface TelemetryConsoleProps {
  entries: TelemetryEntry[];
  onClear?: () => void;
  title?: string;
  filterTone?: TelemetryFilterTone;
  onFilterToneChange?: (tone: TelemetryFilterTone) => void;
  className?: string;
}

const TONE_FILTERS: readonly { value: TelemetryFilterTone; label: string }[] = [
  { value: 'all', label: 'ALL' },
  { value: 'organic', label: 'ORGANIC' },
  { value: 'signal', label: 'SIGNAL' },
];

export function TelemetryConsole({
  entries,
  onClear,
  title = 'TELEMETRY // LIVE TRACE',
  filterTone,
  onFilterToneChange,
  className,
}: TelemetryConsoleProps) {
  const [activeTone, setActiveTone] = useState<TelemetryFilterTone>(filterTone ?? 'all');

  useEffect(() => {
    if (filterTone !== undefined) {
      setActiveTone(filterTone);
    }
  }, [filterTone]);

  const handleSelectTone = (tone: TelemetryFilterTone) => {
    setActiveTone(tone);
    onFilterToneChange?.(tone);
  };

  const visibleEntries = useMemo(() => {
    if (activeTone === 'all') return entries;
    return entries.filter((entry) => entry.tone === activeTone);
  }, [entries, activeTone]);

  const rootClassName = className
    ? `ms-telemetry-console ${className}`
    : 'ms-telemetry-console';

  return (
    <section className={rootClassName} aria-label={title}>
      <div className="ms-slab-header ms-telemetry-header">
        <span className="ms-telemetry-title-group">
          <span>{title}</span>
          <span className="ms-telemetry-count">
            [{String(visibleEntries.length).padStart(2, '0')}]
          </span>
        </span>
        {onClear && (
          <button
            type="button"
            className="ms-btn"
            disabled={entries.length === 0}
            onClick={onClear}
          >
            CLEAR
          </button>
        )}
      </div>

      <div className="ms-telemetry-filters" role="group" aria-label="Filter telemetry by tone">
        {TONE_FILTERS.map((item) => {
          const isActive = activeTone === item.value;
          return (
            <button
              key={item.value}
              type="button"
              className="ms-btn"
              data-tone={item.value === 'signal' ? 'signal' : undefined}
              data-active={isActive}
              aria-pressed={isActive}
              onClick={() => handleSelectTone(item.value)}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      <div
        className="ms-telemetry-stream"
        role="log"
        aria-live="polite"
        aria-relevant="additions text"
      >
        {visibleEntries.length === 0 ? (
          <div className="ms-telemetry-empty">
            {entries.length === 0
              ? '[AWAITING SIGNALS...]'
              : `[NO ${activeTone.toUpperCase()} SIGNALS]`}
          </div>
        ) : (
          visibleEntries.map((entry) => (
            <div
              key={entry.id}
              className="ms-telemetry-entry"
              data-tone={entry.tone}
            >
              <span className="ms-telemetry-ts">{entry.ts}</span>
              <span className="ms-telemetry-msg">{entry.message}</span>
            </div>
          ))
        )}
      </div>
    </section>
  );
}

export default TelemetryConsole;
