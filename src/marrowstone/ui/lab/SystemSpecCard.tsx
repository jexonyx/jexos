export interface SystemSpecMetric {
  label: string;
  value: string;
}

export interface SystemSpecCardProps {
  id: string;
  domain: string;
  title: string;
  thesis: string;
  metrics: SystemSpecMetric[];
  href?: string;
  hrefLabel?: string;
  className?: string;
}

export function SystemSpecCard({
  id,
  domain,
  title,
  thesis,
  metrics,
  href,
  hrefLabel = 'INSPECT SPECIFICATION',
  className,
}: SystemSpecCardProps) {
  const rootClassName = className ? `ms-spec-card ${className}` : 'ms-spec-card';

  return (
    <article className={rootClassName} data-spec-id={id}>
      <header className="ms-spec-card-header">
        <span>
          <span className="ms-spec-card-id">{id}</span> // {domain}
        </span>
      </header>

      <div className="ms-spec-card-body">
        <h3 className="ms-spec-card-title">{title}</h3>
        <p className="ms-spec-card-thesis">{thesis}</p>
      </div>

      {metrics.length > 0 && (
        <dl className="ms-spec-card-metrics">
          {metrics.map((metric) => (
            <div key={metric.label} className="ms-spec-metric">
              <dt className="ms-spec-metric-label">{metric.label}</dt>
              <dd className="ms-spec-metric-value">{metric.value}</dd>
            </div>
          ))}
        </dl>
      )}

      {href && (
        <footer className="ms-spec-card-footer">
          <a href={href} className="ms-spec-card-link">
            <span>{hrefLabel}</span>
            <span aria-hidden="true">↗</span>
          </a>
        </footer>
      )}
    </article>
  );
}

export default SystemSpecCard;
