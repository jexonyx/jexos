import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import { SURFACE_PALETTES, type SurfaceMode } from '../marrowstone/tokens/index.js';
import { useSurface } from '../marrowstone/ui/index.js';
import GnomonMark from './GnomonMark';

export interface GnomonChamberProps {
  /** Archival figure identifier */
  figureId?: string;
  /** Instrument plate title */
  title?: string;
  /** Right-hand header stamp */
  stamp?: string;
  /** Thesis caption rendered below the stage */
  caption?: string;
  /** Optional wrapper class name */
  className?: string;
}

interface GnomonPalette {
  canvas: string;
  slab: string;
  inkPrimary: string;
  inkMuted: string;
  borderDatum: string;
  accentOrganic: string;
  accentOrganicFill: string;
  accentOrganicStroke: string;
  accentSignal: string;
  accentSignalFill: string;
  accentSignalStroke: string;
}

interface TerrainRingSpec {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  lobes: ReadonlyArray<readonly [number, number, number]>;
  bold: boolean;
  speed: number;
}

interface SignalPulse {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  age: number;
  duration: number;
}

interface GnomonSimState {
  /** Azimuth in degrees: -56 (morning / west shadow) .. +56 (canonical 4 PM / east shadow) */
  azimuth: number;
  azimuthTarget: number;
  /** Biomorphic terrain turbulence: 0..1 */
  turbulence: number;
  turbulenceTarget: number;
  /** Continuous diurnal sweep toggle */
  sweepEnabled: boolean;
  sweepPhase: number;
  /** Pointer tracking inside the chamber (normalized 0..1) */
  pointerActive: number;
  pointerActiveTarget: number;
  pointerAzimuth: number;
  /** Physical damped pendulum state for the suspended Oxblood plumb bob (radians) */
  plumbTheta: number;
  plumbOmega: number;
  lastAzimuth: number;
  /** Expanding verification signal pulses across the dial plane */
  pulses: SignalPulse[];
  /** Monotonic simulation clock */
  time: number;
  /** Live viewport dimensions */
  width: number;
  height: number;
  /** Surface mode and resolved palette */
  surface: SurfaceMode;
  palette: GnomonPalette;
}

function shouldUseStaticFallback(): boolean {
  if (typeof window === 'undefined') return false;

  // 1. Explicit OS/browser reduced-motion preference
  if (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return true;
  }

  // 2. Data-saver / low-power mode hint
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean };
  };
  if (nav.connection?.saveData) {
    return true;
  }

  // 3. Resource-constrained hardware (<= 2 logical cores or <= 2 GB reported RAM)
  if (
    typeof nav.hardwareConcurrency === 'number' &&
    nav.hardwareConcurrency > 0 &&
    nav.hardwareConcurrency <= 2
  ) {
    return true;
  }
  if (typeof nav.deviceMemory === 'number' && nav.deviceMemory > 0 && nav.deviceMemory <= 2) {
    return true;
  }

  return false;
}

// Canonical 256x256 Gnomon geometry constants (matches src/assets/brand/emblem.svg)
const VIEW_SIZE = 256;
const DIAL_CX = 128;
const DIAL_CY = 174;
const DIAL_RX = 106;
const DIAL_RY = 44;
const MERIDIAN_CX = 122;
const MERIDIAN_CY = 132;
const MERIDIAN_R_OUTER = 104;
const MERIDIAN_R_INNER = 92;
const APEX_X = 94;
const APEX_Y = 34;
const BASE_Y = 174;
const TOE_X = 152;
const PLUMB_ANCHOR_X = 110.0;
const PLUMB_ANCHOR_Y = 111.24;

const DEFAULT_AZIMUTH = 56;
const DEFAULT_TURBULENCE = 0.35;

// Primary east topographic basin (canonical 4 PM) + secondary west ridge revealed on sweep/pulse
const TERRAIN_RINGS: readonly TerrainRingSpec[] = [
  // East basin (identical harmonic profile to emblem.svg)
  {
    cx: 156,
    cy: 184,
    rx: 76,
    ry: 24,
    lobes: [
      [2, 0.08, 0.3],
      [3, 0.05, 1.4],
    ],
    bold: false,
    speed: 0.75,
  },
  {
    cx: 162,
    cy: 186,
    rx: 57,
    ry: 17.6,
    lobes: [
      [2, 0.08, 0.3],
      [3, 0.05, 1.4],
    ],
    bold: true,
    speed: 0.9,
  },
  {
    cx: 168,
    cy: 188,
    rx: 38,
    ry: 12,
    lobes: [
      [2, 0.08, 0.3],
      [3, 0.05, 1.4],
    ],
    bold: false,
    speed: 1.05,
  },
  {
    cx: 174,
    cy: 190,
    rx: 21,
    ry: 7,
    lobes: [
      [2, 0.08, 0.3],
      [3, 0.05, 1.4],
    ],
    bold: true,
    speed: 1.2,
  },
  {
    cx: 178,
    cy: 191,
    rx: 9.5,
    ry: 3.3,
    lobes: [
      [2, 0.08, 0.3],
      [3, 0.05, 1.4],
    ],
    bold: false,
    speed: 1.35,
  },
  // West ridge (ghosted at 4 PM, illuminated dynamically as shadow sweeps west or on verification pulse)
  {
    cx: 74,
    cy: 188,
    rx: 42,
    ry: 14.5,
    lobes: [
      [2, 0.07, 2.1],
      [3, 0.05, 0.6],
    ],
    bold: false,
    speed: 0.85,
  },
  {
    cx: 68,
    cy: 190,
    rx: 25,
    ry: 8.8,
    lobes: [
      [2, 0.07, 2.1],
      [3, 0.05, 0.6],
    ],
    bold: true,
    speed: 1.1,
  },
  {
    cx: 64,
    cy: 191,
    rx: 11,
    ry: 4.1,
    lobes: [
      [2, 0.07, 2.1],
      [3, 0.05, 0.6],
    ],
    bold: false,
    speed: 1.3,
  },
];

function paletteFromTokens(surface: SurfaceMode): GnomonPalette {
  const token = SURFACE_PALETTES[surface];
  return {
    canvas: token.canvas,
    slab: token.slab,
    inkPrimary: token.inkPrimary,
    inkMuted: token.inkMuted,
    borderDatum: token.borderDatum,
    accentOrganic: token.accentOrganic,
    accentOrganicFill: token.accentOrganicFill,
    accentOrganicStroke: token.accentOrganicStroke,
    accentSignal: token.accentSignal,
    accentSignalFill: token.accentSignalFill,
    accentSignalStroke: token.accentSignalStroke,
  };
}

function readLivePalette(surface: SurfaceMode): GnomonPalette {
  const fallback = paletteFromTokens(surface);
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return fallback;
  }
  const cs = window.getComputedStyle(document.documentElement);
  const readVar = (cssVar: string, fb: string): string => {
    const value = cs.getPropertyValue(cssVar).trim();
    return value.length > 0 ? value : fb;
  };
  return {
    canvas: readVar('--surface-canvas', fallback.canvas),
    slab: readVar('--surface-slab', fallback.slab),
    inkPrimary: readVar('--ink-primary', fallback.inkPrimary),
    inkMuted: readVar('--ink-muted', fallback.inkMuted),
    borderDatum: readVar('--border-datum', fallback.borderDatum),
    accentOrganic: readVar('--accent-organic', fallback.accentOrganic),
    accentOrganicFill: readVar('--accent-organic-fill', fallback.accentOrganicFill),
    accentOrganicStroke: readVar('--accent-organic-stroke', fallback.accentOrganicStroke),
    accentSignal: readVar('--accent-signal', fallback.accentSignal),
    accentSignalFill: readVar('--accent-signal-fill', fallback.accentSignalFill),
    accentSignalStroke: readVar('--accent-signal-stroke', fallback.accentSignalStroke),
  };
}

function traceTerrainRing(
  ctx: CanvasRenderingContext2D,
  ring: TerrainRingSpec,
  time: number,
  turbulence: number
): void {
  const steps = 64;
  const ampScale = 0.45 + turbulence * 1.15;
  const phaseShift = time * ring.speed * (0.28 + turbulence * 0.85);
  const breath = 1 + Math.sin(time * 0.8 + ring.cx * 0.04) * (0.015 + turbulence * 0.035);

  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const a = (Math.PI * 2 * i) / steps;
    let mod = breath;
    for (let k = 0; k < ring.lobes.length; k++) {
      const [freq, amp, phase] = ring.lobes[k];
      mod += amp * ampScale * Math.sin(freq * a + phase + phaseShift * (k === 0 ? 1 : -0.7));
    }
    const px = ring.cx + ring.rx * mod * Math.cos(a);
    const py = ring.cy + ring.ry * mod * Math.sin(a);
    if (i === 0) {
      ctx.moveTo(px, py);
    } else {
      ctx.lineTo(px, py);
    }
  }
  ctx.closePath();
}

function readingPointForAzimuth(azimuthDeg: number): { x: number; y: number; phiRad: number } {
  // Maps +56° -> phi = 25.6° -> (223.6, 193.0), matching canonical emblem.svg (223.3, 193.3)
  const phiDeg = 90 - azimuthDeg * 1.15;
  const phiRad = (phiDeg * Math.PI) / 180;
  return {
    x: DIAL_CX + DIAL_RX * Math.cos(phiRad),
    y: DIAL_CY + DIAL_RY * Math.sin(phiRad),
    phiRad,
  };
}

function shadowAnglesForAzimuth(azimuthDeg: number): {
  phiLead: number;
  phiRight: number;
  phiLeft: number;
} {
  const phiLead = ((90 - azimuthDeg * 1.15) * Math.PI) / 180;
  const norm = azimuthDeg / 56; // -1 .. +1
  const halfSpread = 0.55; // ~31.5° half-width (63° total illuminated corridor)
  return {
    phiLead,
    phiRight: phiLead - halfSpread * (1 - norm),
    phiLeft: phiLead + halfSpread * (1 + norm),
  };
}

function buildShadowPath(ctx: CanvasRenderingContext2D, azimuthDeg: number): void {
  const { phiRight, phiLeft } = shadowAnglesForAzimuth(azimuthDeg);
  const steps = 20;
  const padScale = 1.16;

  ctx.beginPath();
  ctx.moveTo(APEX_X, BASE_Y);
  ctx.lineTo(TOE_X, BASE_Y);
  for (let i = 0; i <= steps; i++) {
    const a = phiRight + ((phiLeft - phiRight) * i) / steps;
    ctx.lineTo(
      DIAL_CX + DIAL_RX * padScale * Math.cos(a),
      DIAL_CY + DIAL_RY * padScale * Math.sin(a)
    );
  }
  ctx.closePath();
}

function renderGnomonScene(
  ctx: CanvasRenderingContext2D,
  sim: GnomonSimState,
  w: number,
  h: number
): void {
  const p = sim.palette;
  const az = sim.azimuth;
  const turb = sim.turbulence;
  const reading = readingPointForAzimuth(az);

  // Uniform fit of canonical 256x256 artwork inside canvas with breathing room for telemetry
  const padX = 16;
  const padTop = 26;
  const padBottom = 28;
  const availW = Math.max(160, w - padX * 2);
  const availH = Math.max(160, h - padTop - padBottom);
  const scale = Math.min(availW / VIEW_SIZE, availH / VIEW_SIZE);
  const offsetX = (w - VIEW_SIZE * scale) * 0.5;
  const offsetY = padTop + (availH - VIEW_SIZE * scale) * 0.5;

  ctx.save();
  ctx.translate(offsetX, offsetY);
  ctx.scale(scale, scale);

  // =========================================================================
  // LAYER 0: CELESTIAL MERIDIAN VERNIER ARCS & OBLIQUE DIAL PLANE
  // =========================================================================
  const a0 = (-84 * Math.PI) / 180;
  const a1 = (12 * Math.PI) / 180;

  ctx.save();
  ctx.strokeStyle = p.accentOrganicStroke;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(MERIDIAN_CX, MERIDIAN_CY, MERIDIAN_R_OUTER, a0, a1);
  ctx.stroke();

  ctx.strokeStyle = p.borderDatum;
  ctx.lineWidth = 1.1;
  ctx.setLineDash([3, 4]);
  ctx.beginPath();
  ctx.arc(MERIDIAN_CX, MERIDIAN_CY, MERIDIAN_R_INNER, a0, a1);
  ctx.stroke();

  // Upper-left dashed sky arc
  ctx.setLineDash([5, 5]);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(
    MERIDIAN_CX,
    MERIDIAN_CY,
    MERIDIAN_R_OUTER,
    (-148 * Math.PI) / 180,
    (-98 * Math.PI) / 180
  );
  ctx.stroke();
  ctx.setLineDash([]);

  // Vernier calibration ticks along the upper-right meridian arc
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const ang = a0 + t * (a1 - a0);
    const isMajor = i % 4 === 0;
    const r0 = isMajor ? MERIDIAN_R_OUTER - 9 : MERIDIAN_R_OUTER - 4;
    const r1 = isMajor ? MERIDIAN_R_OUTER + 3.5 : MERIDIAN_R_OUTER;
    ctx.strokeStyle = isMajor ? p.accentOrganic : p.inkMuted;
    ctx.lineWidth = isMajor ? 1.5 : 1.0;
    ctx.beginPath();
    ctx.moveTo(MERIDIAN_CX + r0 * Math.cos(ang), MERIDIAN_CY + r0 * Math.sin(ang));
    ctx.lineTo(MERIDIAN_CX + r1 * Math.cos(ang), MERIDIAN_CY + r1 * Math.sin(ang));
    ctx.stroke();
  }

  // Live sliding vernier azimuth marker on the celestial arc
  const vernierT = (az + 56) / 112;
  const vernierAng = a0 + vernierT * (a1 - a0);
  const vx = MERIDIAN_CX + MERIDIAN_R_OUTER * Math.cos(vernierAng);
  const vy = MERIDIAN_CY + MERIDIAN_R_OUTER * Math.sin(vernierAng);
  ctx.fillStyle = p.accentSignal;
  ctx.fillRect(vx - 3, vy - 3, 6, 6);
  ctx.restore();

  // Oblique dial base plane
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(DIAL_CX, DIAL_CY, DIAL_RX, DIAL_RY, 0, 0, Math.PI * 2);
  ctx.save();
  ctx.globalAlpha = 0.72;
  ctx.fillStyle = p.canvas;
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = p.borderDatum;
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Inner reference ellipse & cardinal hairlines
  ctx.setLineDash([3, 5]);
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.ellipse(DIAL_CX, DIAL_CY, DIAL_RX * 0.72, DIAL_RY * 0.72, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.beginPath();
  ctx.moveTo(DIAL_CX - DIAL_RX, DIAL_CY);
  ctx.lineTo(DIAL_CX + DIAL_RX, DIAL_CY);
  ctx.stroke();

  ctx.setLineDash([3, 4]);
  ctx.beginPath();
  ctx.moveTo(DIAL_CX, DIAL_CY - DIAL_RY);
  ctx.lineTo(DIAL_CX, DIAL_CY + DIAL_RY);
  ctx.stroke();
  ctx.setLineDash([]);

  // Ghosted unmeasured information terrain (clipped to dial plane)
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(DIAL_CX, DIAL_CY, DIAL_RX, DIAL_RY, 0, 0, Math.PI * 2);
  ctx.clip();

  ctx.strokeStyle = p.inkMuted;
  ctx.globalAlpha = 0.32;
  ctx.lineWidth = 1.1;
  ctx.setLineDash([3, 4]);
  for (let i = 0; i < TERRAIN_RINGS.length; i++) {
    traceTerrainRing(ctx, TERRAIN_RINGS[i], sim.time, turb);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();

  // Graduated perimeter ticks around dial rim
  for (let deg = 0; deg < 360; deg += 15) {
    const rad = (deg * Math.PI) / 180;
    const isCardinal = deg % 90 === 0;
    const isMajor = deg % 30 === 0;
    if (deg > 180 && !isMajor) continue;
    const innerScale = isCardinal ? 0.86 : isMajor ? 0.88 : 0.93;
    ctx.strokeStyle = isCardinal ? p.inkPrimary : isMajor ? p.inkMuted : p.borderDatum;
    ctx.lineWidth = isCardinal ? 1.6 : isMajor ? 1.3 : 1.0;
    ctx.beginPath();
    ctx.moveTo(
      DIAL_CX + DIAL_RX * innerScale * Math.cos(rad),
      DIAL_CY + DIAL_RY * innerScale * Math.sin(rad)
    );
    ctx.lineTo(DIAL_CX + DIAL_RX * Math.cos(rad), DIAL_CY + DIAL_RY * Math.sin(rad));
    ctx.stroke();
  }
  ctx.restore();

  // =========================================================================
  // LAYER 1 & 2: STRATIFIED PHTHALO CAST SHADOW, LIT TERRAIN & VERIFIED GEODESIC
  // =========================================================================
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(DIAL_CX, DIAL_CY, DIAL_RX, DIAL_RY, 0, 0, Math.PI * 2);
  ctx.clip();

  // Shadow clip region
  const { phiRight, phiLeft } = shadowAnglesForAzimuth(az);
  const rightRimX = DIAL_CX + DIAL_RX * Math.cos(phiRight);
  const rightRimY = DIAL_CY + DIAL_RY * Math.sin(phiRight);
  const leftRimX = DIAL_CX + DIAL_RX * Math.cos(phiLeft);
  const leftRimY = DIAL_CY + DIAL_RY * Math.sin(phiLeft);

  ctx.save();
  buildShadowPath(ctx, az);
  ctx.fillStyle = p.accentOrganicFill;
  ctx.fill();
  ctx.clip();

  // Secondary inner umbra wash for depth
  ctx.beginPath();
  ctx.moveTo(APEX_X, BASE_Y);
  ctx.lineTo(TOE_X, BASE_Y);
  ctx.lineTo(
    DIAL_CX + DIAL_RX * 0.86 * Math.cos(phiRight + 0.08),
    DIAL_CY + DIAL_RY * 0.86 * Math.sin(phiRight + 0.08)
  );
  ctx.lineTo(
    DIAL_CX + DIAL_RX * 0.86 * Math.cos(phiLeft - 0.08),
    DIAL_CY + DIAL_RY * 0.86 * Math.sin(phiLeft - 0.08)
  );
  ctx.closePath();
  ctx.fillStyle = p.accentOrganicFill;
  ctx.fill();

  // Luminous Phthalo terrain strata illuminated inside the cast shadow
  for (let i = 0; i < TERRAIN_RINGS.length; i++) {
    const ring = TERRAIN_RINGS[i];
    traceTerrainRing(ctx, ring, sim.time, turb);
    if (ring.bold) {
      ctx.fillStyle = p.accentOrganicFill;
      ctx.fill();
    }
    ctx.strokeStyle = p.accentOrganic;
    ctx.lineWidth = ring.bold ? 1.9 : 1.3;
    ctx.stroke();
  }

  // Verified Geodesic Reading Path dynamically routed from (94, 174) -> reading reticle
  const geoMid1X = APEX_X + (reading.x - APEX_X) * 0.36;
  const geoMid1Y =
    BASE_Y + (reading.y - BASE_Y) * 0.42 + Math.sin(sim.time * 1.1) * (2.5 + turb * 4.5);
  const geoMid2X = APEX_X + (reading.x - APEX_X) * 0.72;
  const geoMid2Y =
    BASE_Y + (reading.y - BASE_Y) * 0.76 - Math.cos(sim.time * 0.9) * (2.2 + turb * 3.8);

  ctx.strokeStyle = p.accentOrganic;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(APEX_X, BASE_Y);
  ctx.bezierCurveTo(geoMid1X, geoMid1Y, geoMid2X, geoMid2Y, reading.x, reading.y);
  ctx.stroke();

  // Calibrated square geodesic waypoints (t = 0.42 and t = 0.72)
  const evalCubic = (t: number, p0: number, p1: number, p2: number, p3: number) => {
    const mt = 1 - t;
    return mt * mt * mt * p0 + 3 * mt * mt * t * p1 + 3 * mt * t * t * p2 + t * t * t * p3;
  };
  ctx.fillStyle = p.accentOrganic;
  for (const t of [0.42, 0.72]) {
    const wx = evalCubic(t, APEX_X, geoMid1X, geoMid2X, reading.x);
    const wy = evalCubic(t, BASE_Y, geoMid1Y, geoMid2Y, reading.y);
    ctx.fillRect(wx - 2.75, wy - 2.75, 5.5, 5.5);
  }
  ctx.restore();

  // Verification Signal Pulse Wavefronts — illuminate dark terrain wherever a pulse ring passes
  for (let i = 0; i < sim.pulses.length; i++) {
    const pulse = sim.pulses[i];
    const life = Math.max(0, 1 - pulse.age / pulse.duration);
    const outerR = Math.max(2, pulse.radius);
    const innerR = Math.max(0, pulse.radius - 26);

    // Annular terrain reveal band where the pulse turns the lights on
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(pulse.x, pulse.y, outerR, outerR * 0.44, 0, 0, Math.PI * 2);
    if (innerR > 2) {
      ctx.ellipse(pulse.x, pulse.y, innerR, innerR * 0.44, 0, 0, Math.PI * 2, true);
    }
    ctx.clip('evenodd');

    ctx.globalAlpha = life * 0.9;
    for (let r = 0; r < TERRAIN_RINGS.length; r++) {
      const ring = TERRAIN_RINGS[r];
      traceTerrainRing(ctx, ring, sim.time, turb);
      ctx.strokeStyle = p.accentOrganic;
      ctx.lineWidth = ring.bold ? 1.8 : 1.25;
      ctx.stroke();
    }
    ctx.restore();

    // Expanding crisp elliptical wavefront ring on the oblique dial plane
    ctx.save();
    ctx.globalAlpha = life * 0.85;
    ctx.strokeStyle = p.accentOrganic;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.ellipse(pulse.x, pulse.y, outerR, outerR * 0.44, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // Crisp continuous leading & trailing edges of cast shadow across the dial
  ctx.strokeStyle = az >= 0 ? p.accentOrganic : p.accentOrganicStroke;
  ctx.lineWidth = az >= 0 ? 2.1 : 1.3;
  ctx.beginPath();
  ctx.moveTo(TOE_X, BASE_Y);
  ctx.lineTo(rightRimX, rightRimY);
  ctx.stroke();

  ctx.strokeStyle = az < 0 ? p.accentOrganic : p.accentOrganicStroke;
  ctx.lineWidth = az < 0 ? 2.1 : 1.3;
  ctx.beginPath();
  ctx.moveTo(APEX_X, BASE_Y);
  ctx.lineTo(leftRimX, leftRimY);
  ctx.stroke();
  ctx.restore();

  // Re-stroke clean dial rim above clipped shadow
  ctx.strokeStyle = p.inkMuted;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.ellipse(DIAL_CX, DIAL_CY, DIAL_RX, DIAL_RY, 0, 0, Math.PI * 2);
  ctx.stroke();

  // =========================================================================
  // CONVERGENT INCOMING SOLAR RAYS & APEX PROJECTION BEAM
  // =========================================================================
  const raySpan = az / 56;
  const rayOriginX = APEX_X - raySpan * 74;
  const rayOriginY = 18 + Math.abs(raySpan) * 14;
  const dashFlow = -(sim.time * (14 + turb * 16));

  ctx.save();
  ctx.lineDashOffset = dashFlow;
  const rayOffsets: readonly [number, number, string, number][] = [
    [-8, -12, p.borderDatum, 1.15],
    [0, 8, p.inkMuted, 1.25],
    [8, 30, p.borderDatum, 1.1],
  ];
  for (let i = 0; i < rayOffsets.length; i++) {
    const [ox, oy, color, width] = rayOffsets[i];
    const sx = rayOriginX + ox;
    const sy = Math.max(8, rayOriginY + oy);
    const cx1 = sx + (APEX_X - sx) * 0.55;
    const cy1 = sy + (APEX_Y - sy) * 0.32;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(cx1, cy1, APEX_X, APEX_Y);
    ctx.stroke();
  }

  // Grazing projection ray from apex (94, 34) straight to live dial reading reticle
  ctx.strokeStyle = p.accentOrganic;
  ctx.lineWidth = 1.45;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.moveTo(APEX_X, APEX_Y);
  ctx.lineTo(reading.x, reading.y);
  ctx.stroke();

  // Secondary tangent projection ray from mid-style edge
  ctx.strokeStyle = p.accentOrganicStroke;
  ctx.lineWidth = 1.0;
  ctx.setLineDash([3, 5]);
  ctx.beginPath();
  ctx.moveTo(122, 102);
  ctx.lineTo(reading.x * 0.88 + DIAL_CX * 0.12, reading.y + 10);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Live Dial Perimeter Reading Reticle at (reading.x, reading.y)
  ctx.save();
  ctx.beginPath();
  ctx.arc(reading.x, reading.y, 11, 0, Math.PI * 2);
  ctx.save();
  ctx.globalAlpha = 0.82;
  ctx.fillStyle = p.canvas;
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = p.accentOrganic;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.fillStyle = p.accentOrganic;
  ctx.beginPath();
  ctx.moveTo(reading.x, reading.y - 5.5);
  ctx.lineTo(reading.x + 5.5, reading.y);
  ctx.lineTo(reading.x, reading.y + 5.5);
  ctx.lineTo(reading.x - 5.5, reading.y);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = p.canvas;
  ctx.beginPath();
  ctx.arc(reading.x, reading.y, 1.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // =========================================================================
  // LAYER 3: DETERMINISTIC OXBLOOD GNOMON BLADE & PHYSICAL SUSPENDED PLUMB BOB
  // =========================================================================
  // Ground-Truth Footing Ripples centered precisely on (94, 174)
  const ripplePulse = 1 + Math.sin(sim.time * 1.8) * 0.04;
  ctx.save();
  ctx.strokeStyle = p.accentSignalStroke;
  ctx.lineWidth = 1.25;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.ellipse(APEX_X, BASE_Y, 22 * ripplePulse, 7.4 * ripplePulse, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = p.accentSignalFill;
  ctx.strokeStyle = p.accentSignal;
  ctx.lineWidth = 1.35;
  ctx.beginPath();
  ctx.ellipse(APEX_X, BASE_Y, 11, 3.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Left 3D orthographic cast-stone flank
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(88, 45);
  ctx.lineTo(APEX_X, APEX_Y);
  ctx.lineTo(APEX_X, BASE_Y);
  ctx.lineTo(84, BASE_Y);
  ctx.closePath();
  ctx.fillStyle = p.accentSignal;
  ctx.fill();
  ctx.save();
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = p.canvas;
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = p.accentSignal;
  ctx.lineWidth = 1.4;
  ctx.lineJoin = 'miter';
  ctx.stroke();

  // Main front architectural face
  ctx.beginPath();
  ctx.moveTo(APEX_X, APEX_Y);
  ctx.lineTo(TOE_X, BASE_Y);
  ctx.lineTo(APEX_X, BASE_Y);
  ctx.closePath();
  ctx.fillStyle = p.slab;
  ctx.fill();
  ctx.strokeStyle = p.accentSignal;
  ctx.lineWidth = 2.0;
  ctx.stroke();

  // Parallel hypotenuse architectural chamfer
  ctx.beginPath();
  ctx.moveTo(APEX_X, APEX_Y);
  ctx.lineTo(TOE_X, BASE_Y);
  ctx.lineTo(141, BASE_Y);
  ctx.lineTo(APEX_X, 60.55);
  ctx.closePath();
  ctx.fillStyle = p.accentSignalFill;
  ctx.fill();

  // Pierced parallel calibration cavity
  ctx.beginPath();
  ctx.moveTo(101.5, 90.72);
  ctx.lineTo(129.79, 159);
  ctx.lineTo(101.5, 159);
  ctx.closePath();
  ctx.fillStyle = p.canvas;
  ctx.fill();
  ctx.strokeStyle = p.accentSignalStroke;
  ctx.lineWidth = 1.3;
  ctx.stroke();

  // Calibration scale ticks along inner vertical cavity wall
  ctx.strokeStyle = p.accentSignalStroke;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(101.5, 112);
  ctx.lineTo(105.0, 112);
  ctx.moveTo(101.5, 136);
  ctx.lineTo(105.0, 136);
  ctx.stroke();

  ctx.strokeStyle = p.accentSignal;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(101.5, 124);
  ctx.lineTo(106.3, 124);
  ctx.stroke();

  // Datum witness tick on the cavity floor directly beneath true vertical
  ctx.strokeStyle = p.accentSignal;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(PLUMB_ANCHOR_X, 156.4);
  ctx.lineTo(PLUMB_ANCHOR_X, 159.0);
  ctx.stroke();

  // PHYSICALLY SIMULATED SUSPENDED PLUMB LINE & FACETED DIAMOND BOB
  // Rotates around exact flush ceiling anchor (110.00, 111.24) inside the cavity
  ctx.save();
  ctx.translate(PLUMB_ANCHOR_X, PLUMB_ANCHOR_Y);
  ctx.rotate(-sim.plumbTheta);

  // Suspension filament
  ctx.strokeStyle = p.accentSignal;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 20.76);
  ctx.stroke();

  // Faceted diamond plumb bob (centered at local y = 28.76 -> global y = 140.0)
  ctx.fillStyle = p.accentSignal;
  ctx.beginPath();
  ctx.moveTo(0, 18.76);
  ctx.lineTo(6.0, 28.76);
  ctx.lineTo(0, 41.76);
  ctx.lineTo(-6.0, 28.76);
  ctx.closePath();
  ctx.fill();

  ctx.save();
  ctx.globalAlpha = 0.28;
  ctx.fillStyle = p.canvas;
  ctx.beginPath();
  ctx.moveTo(0, 21.76);
  ctx.lineTo(3.8, 28.76);
  ctx.lineTo(0, 36.76);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = p.canvas;
  ctx.beginPath();
  ctx.arc(0, 28.76, 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Flush anchor bead on cavity ceiling
  ctx.fillStyle = p.accentSignal;
  ctx.beginPath();
  ctx.arc(PLUMB_ANCHOR_X, PLUMB_ANCHOR_Y, 1.9, 0, Math.PI * 2);
  ctx.fill();

  // Heavy machined Oxblood style-edge, vertical spine, footing anchor & origin pin at (94, 174)
  ctx.strokeStyle = p.accentSignal;
  ctx.lineCap = 'butt';
  ctx.lineWidth = 4.0;
  ctx.beginPath();
  ctx.moveTo(APEX_X, APEX_Y);
  ctx.lineTo(TOE_X, BASE_Y);
  ctx.stroke();

  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(APEX_X, 24);
  ctx.lineTo(APEX_X, BASE_Y);
  ctx.stroke();

  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(84, BASE_Y);
  ctx.lineTo(160, BASE_Y);
  ctx.stroke();

  ctx.fillStyle = p.accentSignal;
  ctx.beginPath();
  ctx.arc(APEX_X, BASE_Y, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = p.canvas;
  ctx.beginPath();
  ctx.arc(APEX_X, BASE_Y, 1.4, 0, Math.PI * 2);
  ctx.fill();

  // Apex Celestial Reticle Jewel at (94, 34)
  ctx.strokeStyle = p.accentSignalStroke;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(APEX_X, APEX_Y, 12, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = p.accentSignal;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(77, APEX_Y);
  ctx.lineTo(111, APEX_Y);
  ctx.stroke();

  ctx.fillStyle = p.accentSignal;
  ctx.beginPath();
  ctx.moveTo(APEX_X, APEX_Y - 7.5);
  ctx.lineTo(APEX_X + 7.5, APEX_Y);
  ctx.lineTo(APEX_X, APEX_Y + 7.5);
  ctx.lineTo(APEX_X - 7.5, APEX_Y);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = p.canvas;
  ctx.beginPath();
  ctx.arc(APEX_X, APEX_Y, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.restore();

  // =========================================================================
  // LAYER 4: TELEMETRY OVERLAY (Crisp 10px IBM Plex Mono pinned to corners)
  // =========================================================================
  ctx.save();
  ctx.font = '10px "IBM Plex Mono", ui-monospace, monospace';

  // Corner registration marks (+)
  ctx.fillStyle = p.inkMuted;
  ctx.textAlign = 'left';
  ctx.fillText('+', 10, 18);
  ctx.fillText('+', 10, h - 10);
  ctx.textAlign = 'right';
  ctx.fillText('+', w - 10, 18);
  ctx.fillText('+', w - 10, h - 10);

  // Top telemetry: live azimuth & plumb pendulum deviation
  const azSign = az >= 0 ? '+' : '';
  const plumbDeg = (sim.plumbTheta * 180) / Math.PI;
  const plumbAbs = Math.abs(plumbDeg);

  ctx.textAlign = 'left';
  ctx.fillStyle = p.inkMuted;
  ctx.fillText(`AZ ${azSign}${az.toFixed(1)}°`, 24, 18);

  ctx.textAlign = 'right';
  ctx.fillStyle = plumbAbs > 1.8 ? p.accentSignal : p.accentOrganic;
  ctx.fillText(`PLUMB ${plumbDeg >= 0 ? '+' : ''}${plumbDeg.toFixed(1)}°`, w - 24, 18);

  // Bottom telemetry: terrain illumination coverage + interaction cue
  const baseLit = 28 + Math.round(Math.abs(az / 56) * 14);
  const pulseBoost = sim.pulses.reduce(
    (acc, pulse) => acc + Math.round((1 - pulse.age / pulse.duration) * 32),
    0
  );
  const litPct = Math.min(98, baseLit + pulseBoost);

  ctx.textAlign = 'left';
  ctx.fillStyle = p.inkMuted;
  ctx.fillText(`LIT ${litPct}% // FLUX ${turb.toFixed(2)}`, 24, h - 10);

  ctx.textAlign = 'right';
  ctx.fillText(sim.pulses.length > 0 ? 'SIGNAL ACTIVE' : 'HOVER · CLICK', w - 24, h - 10);
  ctx.restore();
}

/**
 * Interactive Marrowstone Specimen Instrument — FIG. 00 // THE GNOMON
 *
 * Follows ms-artifact-builder (5-layer HiDPI canvas, viscous damping, mechanical controls,
 * static SVG fallback) and ms-surface-auditor (zero hardcoded hexes, zero RAF restarts,
 * live Daylight <-> Subterranean parity, archival monochrome print fallback).
 */
export function GnomonChamber({
  figureId = 'FIG. 00',
  title = 'THE GNOMON',
  stamp = 'JEXOS.IO',
  caption,
  className,
}: GnomonChamberProps) {
  const { surface } = useSurface();
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [azimuthTarget, setAzimuthTarget] = useState(DEFAULT_AZIMUTH);
  const [turbulenceTarget, setTurbulenceTarget] = useState(DEFAULT_TURBULENCE);
  const [sweepEnabled, setSweepEnabled] = useState(true);
  const [fallbackMode, setFallbackMode] = useState(false);
  const [canvasReady, setCanvasReady] = useState(false);

  // Mutable simulation state — guarantees MS-AUD-008 (zero RAF restarts on control changes)
  const simRef = useRef<GnomonSimState>({
    azimuth: DEFAULT_AZIMUTH,
    azimuthTarget: DEFAULT_AZIMUTH,
    turbulence: DEFAULT_TURBULENCE,
    turbulenceTarget: DEFAULT_TURBULENCE,
    sweepEnabled: true,
    sweepPhase: Math.asin(Math.min(0.99, DEFAULT_AZIMUTH / 56)),
    pointerActive: 0,
    pointerActiveTarget: 0,
    pointerAzimuth: DEFAULT_AZIMUTH,
    plumbTheta: 0,
    plumbOmega: 0,
    lastAzimuth: DEFAULT_AZIMUTH,
    pulses: [],
    time: 0,
    width: 360,
    height: 268,
    surface,
    palette: paletteFromTokens(surface),
  });

  // Automatically engage static SVG fallback on reduced-motion or resource-constrained devices
  useEffect(() => {
    const evaluateFallback = () => {
      if (shouldUseStaticFallback()) {
        setFallbackMode(true);
      } else {
        setFallbackMode(false);
      }
    };

    evaluateFallback();

    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => evaluateFallback();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);

  useEffect(() => {
    simRef.current.azimuthTarget = azimuthTarget;
  }, [azimuthTarget]);

  useEffect(() => {
    simRef.current.turbulenceTarget = turbulenceTarget;
  }, [turbulenceTarget]);

  useEffect(() => {
    simRef.current.sweepEnabled = sweepEnabled;
    if (sweepEnabled) {
      const clamped = Math.max(-0.98, Math.min(0.98, simRef.current.azimuth / 56));
      simRef.current.sweepPhase = Math.asin(clamped);
    }
  }, [sweepEnabled]);

  useEffect(() => {
    simRef.current.surface = surface;
    simRef.current.palette = readLivePalette(surface);
  }, [surface]);

  const injectPulse = useCallback((dialX = APEX_X, dialY = BASE_Y) => {
    const sim = simRef.current;
    sim.pulses.push({
      x: dialX,
      y: dialY,
      radius: 4,
      maxRadius: 145,
      age: 0,
      duration: 1.55,
    });
    if (sim.pulses.length > 4) {
      sim.pulses.shift();
    }
    // Physical impulse kick to the suspended Oxblood plumb bob
    const direction = dialX >= PLUMB_ANCHOR_X ? 1 : -1;
    sim.plumbOmega += direction * 0.42;
  }, []);

  const handleCanvasClick = useCallback(
    (e: ReactMouseEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;
      const padX = 16;
      const padTop = 26;
      const padBottom = 28;
      const availW = Math.max(160, rect.width - padX * 2);
      const availH = Math.max(160, rect.height - padTop - padBottom);
      const scale = Math.min(availW / VIEW_SIZE, availH / VIEW_SIZE);
      const offsetX = (rect.width - VIEW_SIZE * scale) * 0.5;
      const offsetY = padTop + (availH - VIEW_SIZE * scale) * 0.5;

      const viewX = Math.max(36, Math.min(220, (cx - offsetX) / scale));
      const viewY = Math.max(140, Math.min(212, (cy - offsetY) / scale));
      injectPulse(viewX, viewY);
    },
    [injectPulse]
  );

  // Continuous 60fps RAF loop (MS-AUD-008: strictly NO numeric simulation targets in deps!)
  useEffect(() => {
    if (fallbackMode) return;
    if (shouldUseStaticFallback()) {
      setFallbackMode(true);
      return;
    }
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      // Automatic fallback when 2D canvas is unavailable or blocked
      setFallbackMode(true);
      return;
    }

    let animId = 0;
    let lastTimestamp = performance.now();

    const syncCanvasSize = () => {
      const dpr = window.devicePixelRatio || 1;
      const rect = wrap.getBoundingClientRect();
      const w = Math.max(240, Math.round(rect.width || canvas.clientWidth || 360));
      const h = Math.max(248, Math.round(rect.height || canvas.clientHeight || 268));
      simRef.current.width = w;
      simRef.current.height = h;
      const backingW = Math.floor(w * dpr);
      const backingH = Math.floor(h * dpr);
      if (canvas.width !== backingW || canvas.height !== backingH) {
        canvas.width = backingW;
        canvas.height = backingH;
      }
    };

    syncCanvasSize();
    simRef.current.palette = readLivePalette(simRef.current.surface);

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            syncCanvasSize();
          })
        : null;
    resizeObserver?.observe(wrap);

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0) return;
      const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      // Moving cursor left -> west shadow (-56°), right -> canonical 4 PM east shadow (+56°)
      simRef.current.pointerAzimuth = -56 + nx * 112;
      simRef.current.pointerActiveTarget = 1;
    };

    const onPointerLeave = () => {
      simRef.current.pointerActiveTarget = 0;
    };

    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerleave', onPointerLeave);

    const renderFrame = (now: number) => {
      if (typeof document !== 'undefined' && document.hidden) {
        lastTimestamp = now;
        animId = window.requestAnimationFrame(renderFrame);
        return;
      }

      const sim = simRef.current;
      const dt = Math.min(0.05, Math.max(0.008, (now - lastTimestamp) / 1000));
      lastTimestamp = now;

      sim.time += dt;

      // Resolve desired azimuth target: pointer hover > diurnal sweep > slider target
      if (sim.sweepEnabled && sim.pointerActiveTarget < 0.5) {
        sim.sweepPhase += dt * 0.36;
        sim.azimuthTarget = Math.sin(sim.sweepPhase) * 54;
      }

      // Viscous damped interpolation (mandatory ms-artifact-builder Step 4)
      const paramLerp = 1 - Math.exp(-5.4 * dt);
      const pointerLerp = 1 - Math.exp(-6.4 * dt);
      sim.pointerActive += (sim.pointerActiveTarget - sim.pointerActive) * pointerLerp;
      sim.turbulence += (sim.turbulenceTarget - sim.turbulence) * paramLerp;

      const blendedAzTarget =
        sim.azimuthTarget * (1 - sim.pointerActive) + sim.pointerAzimuth * sim.pointerActive;
      sim.azimuth += (blendedAzTarget - sim.azimuth) * paramLerp;

      // Damped physical harmonic pendulum for the suspended Oxblood plumb bob
      const azVelocity = (sim.azimuth - sim.lastAzimuth) / dt;
      sim.lastAzimuth = sim.azimuth;
      const ambientDrive = Math.sin(sim.time * 1.9) * 0.012 * (0.25 + sim.turbulence);
      const springK = 22.0;
      const dampingC = 4.6;
      const inertialTorque = Math.max(-1.8, Math.min(1.8, -azVelocity * 0.008));
      const alpha =
        -springK * sim.plumbTheta - dampingC * sim.plumbOmega + inertialTorque + ambientDrive;
      sim.plumbOmega += alpha * dt;
      sim.plumbTheta += sim.plumbOmega * dt;

      // Keep diamond bob strictly inside the asymmetric triangular sighting cavity bounds
      const minTheta = (-4.4 * Math.PI) / 180;
      const maxTheta = (9.4 * Math.PI) / 180;
      if (sim.plumbTheta < minTheta) {
        sim.plumbTheta = minTheta;
        sim.plumbOmega *= -0.25;
      } else if (sim.plumbTheta > maxTheta) {
        sim.plumbTheta = maxTheta;
        sim.plumbOmega *= -0.25;
      }

      // Advance expanding verification signal pulses
      for (let i = sim.pulses.length - 1; i >= 0; i--) {
        const pulse = sim.pulses[i];
        pulse.age += dt;
        const progress = Math.min(1, pulse.age / pulse.duration);
        const eased = 1 - Math.pow(1 - progress, 2.2);
        pulse.radius = 4 + eased * pulse.maxRadius;
        if (pulse.age >= pulse.duration) {
          sim.pulses.splice(i, 1);
        }
      }

      const dpr = window.devicePixelRatio || 1;
      const w = sim.width;
      const h = sim.height;
      const backingW = Math.floor(w * dpr);
      const backingH = Math.floor(h * dpr);
      if (canvas.width !== backingW || canvas.height !== backingH) {
        canvas.width = backingW;
        canvas.height = backingH;
      }

      // Instantaneous live surface check for Daylight <-> Subterranean transitions
      const domSurface = document.documentElement.getAttribute('data-surface');
      if (
        (domSurface === 'daylight' || domSurface === 'subterranean') &&
        domSurface !== sim.surface
      ) {
        sim.surface = domSurface;
        sim.palette = readLivePalette(domSurface);
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      renderGnomonScene(ctx, sim, w, h);

      animId = window.requestAnimationFrame(renderFrame);
    };

    renderFrame(performance.now());
    setCanvasReady(true);

    return () => {
      window.cancelAnimationFrame(animId);
      resizeObserver?.disconnect();
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerleave', onPointerLeave);
    };
  }, [fallbackMode]);

  const rootClasses = ['ms-gnomon-plate', className].filter(Boolean).join(' ');

  return (
    <aside className={rootClasses} aria-label="JEXOS Gnomon interactive instrument and thesis">
      <div className="ms-gnomon-plate-header">
        <span className="ms-gnomon-plate-id">
          {figureId} // {title}
        </span>
        <span className="ms-gnomon-plate-stamp">
          <span className="ms-badge" data-tone={fallbackMode ? 'signal' : 'organic'}>
            {fallbackMode ? 'PLATE' : sweepEnabled ? 'SWEEP' : 'LIVE'}
          </span>
          <span>{stamp}</span>
        </span>
      </div>

      {fallbackMode ? (
        <div className="ms-chamber-plate ms-gnomon-plate-stage">
          <span className="ms-gnomon-reg ms-gnomon-reg-tl" aria-hidden="true">
            +
          </span>
          <span className="ms-gnomon-reg ms-gnomon-reg-tr" aria-hidden="true">
            +
          </span>
          <span className="ms-gnomon-reg ms-gnomon-reg-bl" aria-hidden="true">
            +
          </span>
          <span className="ms-gnomon-reg ms-gnomon-reg-br" aria-hidden="true">
            +
          </span>
          <GnomonMark
            variant="master"
            decorative={false}
            label="The JEXOS Gnomon — archival static vector plate"
            className="ms-gnomon-plate-svg"
          />
        </div>
      ) : (
        <div ref={wrapRef} className="ms-chamber-canvas-wrap ms-gnomon-canvas-wrap">
          {!canvasReady && (
            <div className="ms-gnomon-ssr-fallback" aria-hidden="true">
              <GnomonMark variant="master" className="ms-gnomon-plate-svg" />
            </div>
          )}
          <canvas
            ref={canvasRef}
            className="ms-chamber-canvas"
            onClick={handleCanvasClick}
            aria-label="Interactive JEXOS Gnomon — move pointer to sweep solar shadow across information terrain, click to inject verification signal pulse"
          />
        </div>
      )}

      {/* Print-only crisp vector fallback (MS-AUD-012) */}
      <div className="ms-chamber-plate ms-gnomon-print-plate" aria-hidden="true">
        <GnomonMark variant="master" className="ms-gnomon-plate-svg" />
      </div>

      {!fallbackMode && (
        <div className="ms-chamber-deck ms-gnomon-deck" role="group" aria-label="Gnomon controls">
          <div className="ms-gnomon-sliders">
            <label className="ms-slider-group ms-gnomon-slider-group">
              <span>AZIMUTH</span>
              <input
                className="ms-slider"
                type="range"
                min="-56"
                max="56"
                step="2"
                value={azimuthTarget}
                aria-label="Solar azimuth angle"
                onChange={(e) => {
                  setSweepEnabled(false);
                  setAzimuthTarget(parseFloat(e.target.value));
                }}
              />
              <span className="ms-slider-val">
                {sweepEnabled
                  ? 'AUTO'
                  : azimuthTarget >= 0
                    ? `+${azimuthTarget}°`
                    : `${azimuthTarget}°`}
              </span>
            </label>

            <label className="ms-slider-group ms-gnomon-slider-group">
              <span>FLUX</span>
              <input
                className="ms-slider"
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={turbulenceTarget}
                aria-label="Terrain flux turbulence"
                onChange={(e) => setTurbulenceTarget(parseFloat(e.target.value))}
              />
              <span className="ms-slider-val">{turbulenceTarget.toFixed(2)}</span>
            </label>
          </div>

          <div className="ms-gnomon-actions">
            <button
              type="button"
              className="ms-btn ms-gnomon-btn"
              data-active={sweepEnabled}
              aria-pressed={sweepEnabled}
              onClick={() => {
                if (sweepEnabled) {
                  const snapped = Math.max(
                    -56,
                    Math.min(56, Math.round(simRef.current.azimuth / 2) * 2)
                  );
                  setAzimuthTarget(snapped);
                  setSweepEnabled(false);
                } else {
                  setSweepEnabled(true);
                }
              }}
            >
              {sweepEnabled ? 'PAUSE SWEEP' : 'SWEEP'}
            </button>

            <button
              type="button"
              className="ms-btn ms-gnomon-btn"
              onClick={() => injectPulse(APEX_X, BASE_Y)}
            >
              PULSE
            </button>
          </div>
        </div>
      )}

      {caption && <p className="ms-gnomon-plate-caption">{caption}</p>}
    </aside>
  );
}

export default GnomonChamber;
