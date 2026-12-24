export interface SpecimenPlateSvgProps {
  gateLocked: boolean;
  entropy: number;
  gateScale: number;
  viscosity: number;
  figureId?: string;
  title?: string;
  className?: string;
}

/**
 * Archival static <svg> plate fallback for RSS readers, print media, and non-canvas inspection.
 * Uses strictly Tier 2 semantic CSS custom properties (var(--*)) — zero hardcoded colors.
 * Renders >= 6 multi-contour <path> elements, vascular filaments, 7 nuclei, 24px rulers,
 * and Oxblood deterministic containment geometry.
 */
export function SpecimenPlateSvg({
  gateLocked,
  entropy,
  gateScale,
  viscosity,
  figureId = 'FIG. 01',
  title = 'Biomorphic Containment Field',
  className,
}: SpecimenPlateSvgProps) {
  const gateW = Math.round(460 * Math.max(0.45, Math.min(1, gateScale)));
  const gateH = Math.round(252 * Math.max(0.45, Math.min(1, gateScale)));
  const gx = Math.round(380 - gateW / 2);
  const gy = Math.round(200 - gateH / 2);

  // Horizontal and vertical 24px drafting ticks
  const xTicks: number[] = [];
  for (let x = 24; x < 760; x += 24) xTicks.push(x);
  const yTicks: number[] = [];
  for (let y = 24; y < 400; y += 24) yTicks.push(y);

  // 7 archival coupled nuclei coordinates
  const nucleiCoords: ReadonlyArray<readonly [number, number]> = [
    [380, 198],
    [454, 178],
    [432, 246],
    [348, 254],
    [304, 212],
    [318, 152],
    [404, 144],
  ];

  const classes = ['ms-chamber-plate-svg', className].filter(Boolean).join(' ');

  return (
    <svg
      className={classes}
      viewBox="0 0 760 400"
      width="760"
      height="400"
      role="img"
      aria-label={`${figureId} static archival plate: ${title}`}
    >
      {/* Layer 0: 24px Architectural Drafting Rulers & Datum Crosshairs */}
      <g stroke="var(--border-datum)" strokeWidth="1" fill="none">
        <line x1="380" y1="20" x2="380" y2="380" strokeDasharray="3 4" />
        <line x1="20" y1="200" x2="740" y2="200" strokeDasharray="3 4" />
        {xTicks.map((x) => (
          <line key={`tx-${x}`} x1={x} y1="0" x2={x} y2={x % 96 === 0 ? 10 : 5} />
        ))}
        {yTicks.map((y) => (
          <line key={`ty-${y}`} x1="0" y1={y} x2={y % 96 === 0 ? 10 : 5} y2={y} />
        ))}
      </g>

      {/* Layer 1 & 2: 0.56 Ghost Halo + 5 Elevation Isocontours (>= 6 <path> elements) */}
      <path
        d="M386,74 C476,72 544,116 552,194 C560,268 492,324 390,326 C288,328 214,276 210,202 C206,126 294,76 386,74 Z"
        fill="none"
        stroke="var(--accent-organic-stroke)"
        strokeWidth="1"
        strokeDasharray="4 5"
      />
      <path
        d="M384,96 C458,92 522,128 526,196 C530,260 474,302 386,304 C300,306 238,266 234,200 C230,134 310,100 384,96 Z"
        fill="none"
        stroke="var(--accent-organic-stroke)"
        strokeWidth="1"
      />
      <path
        d="M382,114 C448,110 500,142 504,198 C508,252 458,286 384,288 C312,290 258,256 254,200 C250,146 316,118 382,114 Z"
        fill="var(--accent-organic-fill)"
        stroke="var(--accent-organic)"
        strokeWidth="2"
      />
      <path
        d="M382,136 C432,134 474,158 476,198 C478,240 442,266 384,268 C326,270 284,244 282,202 C280,160 332,138 382,136 Z"
        fill="none"
        stroke="var(--accent-organic-stroke)"
        strokeWidth="1.2"
      />
      <path
        d="M382,158 C418,156 446,174 448,200 C450,228 424,246 382,248 C342,250 314,230 312,202 C310,174 346,160 382,158 Z"
        fill="var(--accent-organic-fill)"
        stroke="var(--accent-organic)"
        strokeWidth="1.2"
      />
      <path
        d="M380,178 C402,176 418,186 418,200 C418,214 402,224 380,224 C358,224 344,214 344,200 C344,186 358,180 380,178 Z"
        fill="none"
        stroke="var(--accent-organic)"
        strokeWidth="1"
      />

      {/* Vascular Filaments & 7 Coupled Nuclei Markers */}
      <path
        d="M380,198 Q420,174 454,178 M380,198 Q414,230 432,246 M380,198 Q360,234 348,254 M380,198 Q338,216 304,212 M380,198 Q340,174 318,152 M380,198 Q396,166 404,144 M454,178 Q450,214 432,246 M304,212 Q306,180 318,152"
        fill="none"
        stroke="var(--accent-organic-stroke)"
        strokeWidth="1"
      />
      {nucleiCoords.map(([cx, cy], idx) => (
        <g key={`nucleus-${idx}`} stroke="var(--accent-organic)" strokeWidth="1" fill="none">
          <rect x={cx - 3} y={cy - 3} width="6" height="6" />
          <line x1={cx - 6} y1={cy} x2={cx + 6} y2={cy} />
          <line x1={cx} y1={cy - 6} x2={cx} y2={cy + 6} />
        </g>
      ))}

      {/* Layer 3: Deterministic Containment Gate (Oxblood) + Wall-Stress Bars */}
      <g>
        {!gateLocked && (
          <rect
            x={gx}
            y={gy}
            width={gateW}
            height={gateH}
            fill="var(--accent-signal-fill)"
            stroke="none"
          />
        )}
        <rect
          x={gx}
          y={gy}
          width={gateW}
          height={gateH}
          fill="none"
          stroke="var(--accent-signal)"
          strokeWidth="1.5"
          strokeDasharray={gateLocked ? undefined : '6 6'}
        />
        {/* Gate corner ticks */}
        <path
          d={`M${gx - 8},${gy} L${gx},${gy} L${gx},${gy - 8} M${gx + gateW + 8},${gy} L${gx + gateW},${gy} L${gx + gateW},${gy - 8} M${gx - 8},${gy + gateH} L${gx},${gy + gateH} L${gx},${gy + gateH + 8} M${gx + gateW + 8},${gy + gateH} L${gx + gateW},${gy + gateH} L${gx + gateW},${gy + gateH + 8}`}
          fill="none"
          stroke="var(--accent-signal)"
          strokeWidth="2"
        />
        {/* Oxblood Wall-Stress Bars */}
        <rect
          x={gx + gateW * 0.3}
          y={gy - 4}
          width={gateW * 0.4}
          height="3"
          fill="var(--accent-signal)"
        />
        <rect
          x={gx + gateW * 0.34}
          y={gy + gateH + 1}
          width={gateW * 0.32}
          height="3"
          fill="var(--accent-signal)"
        />
        <rect
          x={gx - 4}
          y={gy + gateH * 0.28}
          width="3"
          height={gateH * 0.44}
          fill="var(--accent-signal)"
        />
        <rect
          x={gx + gateW + 1}
          y={gy + gateH * 0.24}
          width="3"
          height={gateH * 0.52}
          fill="var(--accent-signal)"
        />

        {/* Breach Tethers when gate is unlocked */}
        {!gateLocked && (
          <path
            d={`M${gx + gateW},${gy + gateH * 0.36} L542,172 M${gx},${gy + gateH * 0.62} L218,224`}
            fill="none"
            stroke="var(--accent-signal)"
            strokeWidth="1.25"
            strokeDasharray="3 3"
          />
        )}
      </g>

      {/* Layer 4: Archival Telemetry Annotations */}
      <g fontFamily="var(--font-mono)" fontSize="10.5">
        <text x="16" y="26" fill="var(--ink-muted)">
          + ARCHIVAL PLATE // 76x40 MARCHING SQUARES
        </text>
        <text x="744" y="26" fill="var(--ink-muted)" textAnchor="end">
          +
        </text>
        <text x={gx + 4} y={Math.max(42, gy - 10)} fill="var(--accent-signal)">
          DETERMINISTIC_GATE ({gateLocked ? 'CONTAINED' : 'UNBOUNDED'})
        </text>
        <text x="16" y="384" fill="var(--ink-muted)">
          {`STATE: ${gateLocked ? 'CONTAINED' : 'UNBOUNDED'} // ENTROPY: ${entropy.toFixed(2)} // GATE: ${gateScale.toFixed(2)} // VISCOSITY: ${viscosity.toFixed(2)}`}
        </text>
        <text x="744" y="384" fill="var(--accent-organic)" textAnchor="end">
          NUCLEI: 07 // ISO: 0.56..2.15
        </text>
      </g>
    </svg>
  );
}
