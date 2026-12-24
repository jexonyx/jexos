import type { SVGProps } from 'react';

export interface GnomonMarkProps extends Omit<SVGProps<SVGSVGElement>, 'children'> {
  /** 'compact' uses the optically distilled 32x32 geometry; 'master' uses the 256x256 emblem */
  variant?: 'compact' | 'master';
  /** Accessible label when not decorative */
  label?: string;
  /** Mark SVG as decorative (default: true) */
  decorative?: boolean;
}

/**
 * Token-driven JEXOS Gnomon mark — resolves strictly via Marrowstone CSS custom properties
 * (var(--*)) so toggling Daylight <-> Subterranean updates immediately with zero hex literals.
 */
export function GnomonMark({
  variant = 'compact',
  className,
  label = 'JEXOS Gnomon',
  decorative = true,
  ...rest
}: GnomonMarkProps) {
  const a11yProps = decorative
    ? ({ 'aria-hidden': true } as const)
    : ({ role: 'img', 'aria-label': label } as const);

  if (variant === 'master') {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 256 256"
        className={className}
        {...a11yProps}
        {...rest}
      >
        {/* Celestial Meridian Vernier Arc */}
        <path
          d="M 132.87,28.57 A 104,104 0 0,1 223.73,153.62"
          fill="none"
          stroke="var(--accent-organic-stroke)"
          strokeWidth="1.8"
        />
        <path
          d="M 131.62,40.50 A 92,92 0 0,1 211.99,151.13"
          fill="none"
          stroke="var(--border-datum)"
          strokeWidth="1.2"
          strokeDasharray="3 4"
        />
        {/* Oblique Dial Plane */}
        <ellipse
          cx="128"
          cy="174"
          rx="106"
          ry="44"
          fill="var(--surface-slab)"
          stroke="var(--ink-muted)"
          strokeWidth="1.5"
        />
        <ellipse
          cx="128"
          cy="174"
          rx="76.3"
          ry="31.7"
          fill="none"
          stroke="var(--border-datum)"
          strokeWidth="1.1"
          strokeDasharray="3 5"
        />
        {/* Raking Phthalo Cast Shadow & Verified Geodesic */}
        <path
          d="M 94,174 L 152,174 L 223.3,193.3 C 202,212 152,218 116,214 Z"
          fill="var(--accent-organic-fill)"
          stroke="var(--accent-organic)"
          strokeWidth="1.8"
        />
        <path
          d="M 94,174 C 134,186 168,184 192,190 C 204,193 214,194 223.3,193.3"
          fill="none"
          stroke="var(--accent-organic)"
          strokeWidth="2.6"
        />
        {/* Apex Projection Ray & Dial Reading Reticle */}
        <line
          x1="94"
          y1="34"
          x2="223.3"
          y2="193.3"
          stroke="var(--accent-organic)"
          strokeWidth="1.5"
          strokeDasharray="6 4"
        />
        <circle
          cx="223.3"
          cy="193.3"
          r="11"
          fill="var(--surface-canvas)"
          stroke="var(--accent-organic)"
          strokeWidth="1.8"
        />
        <path
          d="M 223.3,187.8 L 228.8,193.3 L 223.3,198.8 L 217.8,193.3 Z"
          fill="var(--accent-organic)"
        />
        {/* Footing Ripples centered on (94, 174) */}
        <ellipse
          cx="94"
          cy="174"
          rx="22"
          ry="7.4"
          fill="none"
          stroke="var(--accent-signal-stroke)"
          strokeWidth="1.3"
          strokeDasharray="3 3"
        />
        <ellipse
          cx="94"
          cy="174"
          rx="11"
          ry="3.8"
          fill="var(--accent-signal-fill)"
          stroke="var(--accent-signal)"
          strokeWidth="1.4"
        />
        {/* Sculpted Gnomon Blade & Parallel Sighting Cavity */}
        <path
          d="M 88,45 L 94,34 L 94,174 L 84,174 Z"
          fill="var(--accent-signal)"
        />
        <path
          d="M 94,34 L 152,174 L 94,174 Z"
          fill="var(--surface-slab)"
          stroke="var(--accent-signal)"
          strokeWidth="2"
          strokeLinejoin="miter"
        />
        <path
          d="M 94,34 L 152,174 L 141,174 L 94,60.55 Z"
          fill="var(--accent-signal-fill)"
        />
        <path
          d="M 101.5,90.72 L 129.79,159.0 L 101.5,159.0 Z"
          fill="var(--surface-canvas)"
          stroke="var(--accent-signal-stroke)"
          strokeWidth="1.3"
          strokeLinejoin="miter"
        />
        {/* Flush Suspended Plumb Line & Bob */}
        <line
          x1="110"
          y1="111.24"
          x2="110"
          y2="132"
          stroke="var(--accent-signal)"
          strokeWidth="1.5"
        />
        <circle cx="110" cy="111.24" r="1.9" fill="var(--accent-signal)" />
        <path d="M 110,130 L 116,140 L 110,153 L 104,140 Z" fill="var(--accent-signal)" />
        <circle cx="110" cy="140" r="1.5" fill="var(--surface-canvas)" />
        <line
          x1="110"
          y1="156.4"
          x2="110"
          y2="159"
          stroke="var(--accent-signal)"
          strokeWidth="1.4"
        />
        {/* Heavy Style-Edge, Spine, Baseplate & Origin Pin */}
        <line
          x1="94"
          y1="34"
          x2="152"
          y2="174"
          stroke="var(--accent-signal)"
          strokeWidth="4"
          strokeLinecap="butt"
        />
        <line
          x1="94"
          y1="24"
          x2="94"
          y2="174"
          stroke="var(--accent-signal)"
          strokeWidth="2.6"
          strokeLinecap="butt"
        />
        <line
          x1="84"
          y1="174"
          x2="160"
          y2="174"
          stroke="var(--accent-signal)"
          strokeWidth="2.4"
        />
        <circle cx="94" cy="174" r="3.6" fill="var(--accent-signal)" />
        <circle cx="94" cy="174" r="1.4" fill="var(--surface-canvas)" />
        {/* Apex Celestial Reticle */}
        <circle
          cx="94"
          cy="34"
          r="12"
          fill="none"
          stroke="var(--accent-signal-stroke)"
          strokeWidth="1.3"
        />
        <path d="M 94,26.5 L 101.5,34 L 94,41.5 L 86.5,34 Z" fill="var(--accent-signal)" />
        <circle cx="94" cy="34" r="2.2" fill="var(--surface-canvas)" />
      </svg>
    );
  }

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 32 32"
      className={className}
      {...a11yProps}
      {...rest}
    >
      {/* Upper-right celestial meridian arc */}
      <path
        d="M 14.5,3.5 A 13.0,13.0 0 0,1 28.8,17.2"
        fill="none"
        stroke="var(--accent-organic)"
        strokeWidth="2.2"
        strokeLinecap="square"
      />
      {/* Curved oblique dial horizon arc */}
      <path
        d="M 2.5,23.2 C 8.5,29.0 23.5,29.0 29.5,23.2"
        fill="none"
        stroke="var(--accent-organic)"
        strokeWidth="2.2"
      />
      {/* Bold sweeping Phthalo cast shadow wedge */}
      <path
        d="M 9.0,22.5 L 20.5,22.5 L 29.0,23.5 C 24.5,28.2 14.5,28.4 9.5,25.2 Z"
        fill="var(--accent-organic)"
      />
      {/* Sculpted Oxblood Gnomon blade + internal sighting cavity */}
      <path
        d="M 8.5,3.2 L 20.8,22.6 L 8.5,22.6 Z"
        fill="var(--accent-signal)"
        stroke="var(--accent-signal)"
        strokeWidth="1.4"
        strokeLinejoin="miter"
      />
      <path d="M 11.2,11.6 L 16.2,19.8 L 11.2,19.8 Z" fill="var(--surface-canvas)" />
      {/* Upright plumb spine terminating at footing & dial reading jewel */}
      <line
        x1="8.5"
        y1="2.2"
        x2="8.5"
        y2="23.4"
        stroke="var(--accent-signal)"
        strokeWidth="2.4"
        strokeLinecap="butt"
      />
      <circle cx="28.2" cy="23.4" r="2.3" fill="var(--accent-organic)" />
    </svg>
  );
}

export default GnomonMark;
