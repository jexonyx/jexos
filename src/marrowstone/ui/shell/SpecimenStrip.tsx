export type SpecimenTone = 'default' | 'organic' | 'signal';

export interface SpecimenStripItem {
  label: string;
  value: string;
  tone?: SpecimenTone;
}

export interface SpecimenStripProps {
  items: SpecimenStripItem[];
  /** Optional class names (e.g. `ms-span-12`) appended to `.ms-specimen-strip` */
  className?: string;
  /** Accessible label for the metadata strip region */
  ariaLabel?: string;
}

export function SpecimenStrip({
  items,
  className,
  ariaLabel = 'Specimen metadata',
}: SpecimenStripProps) {
  const stripClass = className ? `ms-specimen-strip ${className}` : 'ms-specimen-strip';

  return (
    <div className={stripClass} role="region" aria-label={ariaLabel}>
      {items.map((item, index) => (
        <span key={`${index}-${item.label}`} className="ms-specimen-item">
          <span className="ms-specimen-label">{item.label}:</span>
          <strong
            className="ms-specimen-value"
            data-tone={item.tone && item.tone !== 'default' ? item.tone : undefined}
          >
            {item.value}
          </strong>
        </span>
      ))}
    </div>
  );
}

export default SpecimenStrip;
