import React from 'react';

export type AxiomTone = 'organic' | 'signal';

export interface AxiomCalloutProps {
  /** Invariant classification label, e.g. "INVARIANT // 01" or "HARD GATE" */
  label: string;
  /** Left structural beam & label accent: 'organic' (Phthalo, default) or 'signal' (Oxblood) */
  tone?: AxiomTone;
  /** Optional extra CSS class */
  className?: string;
  children: React.ReactNode;
}

/**
 * 0px-radius, 3px-left-bordered invariant callout block for formal laws,
 * architectural constraints, and deterministic gate warnings.
 */
export function AxiomCallout({
  label,
  tone = 'organic',
  className,
  children,
}: AxiomCalloutProps) {
  return (
    <aside
      className={className ? `ms-axiom ${className}` : 'ms-axiom'}
      data-tone={tone}
      aria-label={label}
    >
      <div className="ms-axiom-label">{label}</div>
      <div className="ms-axiom-body">{children}</div>
    </aside>
  );
}
