export interface LedgerRowProps {
  period: string;
  organization: string;
  location: string;
  role: string;
  summary: string;
  highlights: string[];
  metrics?: string[];
  className?: string;
}

export function LedgerRow({
  period,
  organization,
  location,
  role,
  summary,
  highlights,
  metrics,
  className,
}: LedgerRowProps) {
  const rootClassName = className ? `ms-ledger-row ${className}` : 'ms-ledger-row';

  return (
    <article className={rootClassName}>
      <div className="ms-ledger-meta">
        <div className="ms-ledger-period">{period}</div>
        <div className="ms-ledger-org">{organization}</div>
        <div className="ms-ledger-location">{location}</div>
      </div>

      <div className="ms-ledger-body">
        <h3 className="ms-ledger-role">{role}</h3>
        <p className="ms-ledger-summary">{summary}</p>

        {metrics && metrics.length > 0 && (
          <div className="ms-ledger-metrics" aria-label="Key outcomes">
            {metrics.map((metric) => (
              <span key={metric} className="ms-badge" data-tone="organic">
                {metric}
              </span>
            ))}
          </div>
        )}

        {highlights.length > 0 && (
          <ul className="ms-ledger-highlights">
            {highlights.map((item, idx) => (
              <li key={`${idx}-${item}`} className="ms-ledger-highlight-item">
                {item}
              </li>
            ))}
          </ul>
        )}
      </div>
    </article>
  );
}

export default LedgerRow;
