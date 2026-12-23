import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import { SURFACE_PALETTES, type SurfaceMode } from '../../tokens/index.js';
import { useSurface } from '../hooks/useSurface.js';
import {
  GRID_COLS,
  GRID_ROWS,
  drawIsocontour,
  evaluateField,
  fillIsocontour,
  sampleFieldGradient,
} from './marchingSquares.js';
import { applyPulseImpulse, computeGateBounds, seedNuclei, stepNuclei } from './physics.js';
import { SpecimenPlateSvg } from './SpecimenPlateSvg.js';
import type {
  ChamberPalette,
  GateBounds,
  SimulationState,
  SpecimenChamberHandle,
  SpecimenChamberProps,
  SpecimenTelemetryCallback,
  SpecimenTelemetryTone,
  WallStress,
} from './types.js';

const DEFAULT_ENTROPY = 0.45;
const DEFAULT_GATE_SCALE = 0.68;
const DEFAULT_VISCOSITY = 0.55;

const GHOST_HALO_ISO = 0.56;
const ELEVATION_ISOCONTOURS = [0.78, 1.0, 1.32, 1.7, 2.15] as const;
const FILL_ISOCONTOURS = [1.0, 1.62] as const;

function paletteFromTokens(surface: SurfaceMode): ChamberPalette {
  const token = SURFACE_PALETTES[surface];
  return {
    canvas: token.canvas,
    slab: token.slab,
    inkPrimary: token.inkPrimary,
    inkMuted: token.inkMuted,
    borderDatum: token.borderDatum,
    borderStrong: token.borderStrong,
    accentOrganic: token.accentOrganic,
    accentOrganicFill: token.accentOrganicFill,
    accentOrganicStroke: token.accentOrganicStroke,
    accentSignal: token.accentSignal,
    accentSignalFill: token.accentSignalFill,
    accentSignalStroke: token.accentSignalStroke,
  };
}

function readLivePalette(surface: SurfaceMode): ChamberPalette {
  const fallback = paletteFromTokens(surface);
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return fallback;
  }

  const cs = window.getComputedStyle(document.documentElement);
  const readVar = (cssVar: string, fb: string): string => {
    const v = cs.getPropertyValue(cssVar).trim();
    return v.length > 0 ? v : fb;
  };

  return {
    canvas: readVar('--surface-canvas', fallback.canvas),
    slab: readVar('--surface-slab', fallback.slab),
    inkPrimary: readVar('--ink-primary', fallback.inkPrimary),
    inkMuted: readVar('--ink-muted', fallback.inkMuted),
    borderDatum: readVar('--border-datum', fallback.borderDatum),
    borderStrong: readVar('--border-strong', fallback.borderStrong),
    accentOrganic: readVar('--accent-organic', fallback.accentOrganic),
    accentOrganicFill: readVar('--accent-organic-fill', fallback.accentOrganicFill),
    accentOrganicStroke: readVar('--accent-organic-stroke', fallback.accentOrganicStroke),
    accentSignal: readVar('--accent-signal', fallback.accentSignal),
    accentSignalFill: readVar('--accent-signal-fill', fallback.accentSignalFill),
    accentSignalStroke: readVar('--accent-signal-stroke', fallback.accentSignalStroke),
  };
}

function renderDraftingRulers(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  palette: ChamberPalette
): void {
  const cx = w * 0.5;
  const cy = h * 0.5;

  ctx.save();
  ctx.strokeStyle = palette.borderDatum;
  ctx.fillStyle = palette.inkMuted;
  ctx.lineWidth = 1;

  // Center datum crosshairs
  ctx.setLineDash([2, 4]);
  ctx.beginPath();
  ctx.moveTo(cx, 16);
  ctx.lineTo(cx, h - 16);
  ctx.moveTo(16, cy);
  ctx.lineTo(w - 16, cy);
  ctx.stroke();
  ctx.setLineDash([]);

  // 24px drafting ruler ticks along top and left edges
  ctx.beginPath();
  for (let x = 24; x < w - 12; x += 24) {
    const isMajor = x % 96 === 0;
    const len = isMajor ? 10 : 5;
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, len);
  }
  for (let y = 24; y < h - 12; y += 24) {
    const isMajor = y % 96 === 0;
    const len = isMajor ? 10 : 5;
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(len, y + 0.5);
  }
  ctx.stroke();

  // Calibrated ruler coordinates on major ticks
  ctx.font = '9px "IBM Plex Mono", ui-monospace, monospace';
  for (let x = 96; x < w - 48; x += 96) {
    ctx.fillText(String(x).padStart(3, '0'), x + 3, 11);
  }
  for (let y = 96; y < h - 36; y += 96) {
    ctx.fillText(String(y).padStart(3, '0'), 13, y + 3);
  }

  ctx.restore();
}

function renderGradientNeedles(
  ctx: CanvasRenderingContext2D,
  field: Float32Array,
  w: number,
  h: number,
  palette: ChamberPalette
): void {
  ctx.save();
  ctx.strokeStyle = palette.accentOrganicStroke;
  ctx.lineWidth = 1;
  ctx.globalAlpha = 0.52;
  ctx.beginPath();

  for (let y = 48; y < h - 24; y += 48) {
    for (let x = 48; x < w - 24; x += 48) {
      const { gx, gy, value } = sampleFieldGradient(field, GRID_COLS, GRID_ROWS, w, h, x, y);
      const mag = Math.hypot(gx, gy);
      if (mag < 0.012 || value < 0.16) continue;

      const ux = gx / mag;
      const uy = gy / mag;
      const len = Math.min(13, 3.5 + mag * 34);

      ctx.moveTo(x - ux * len * 0.35, y - uy * len * 0.35);
      ctx.lineTo(x + ux * len * 0.65, y + uy * len * 0.65);

      // Tiny perpendicular tail tick at needle base
      ctx.moveTo(x - uy * 2, y + ux * 2);
      ctx.lineTo(x + uy * 2, y - ux * 2);
    }
  }

  ctx.stroke();
  ctx.restore();
}

function renderVascularFilaments(
  ctx: CanvasRenderingContext2D,
  sim: SimulationState,
  w: number,
  h: number,
  palette: ChamberPalette
): void {
  const nuclei = sim.nuclei;
  const count = nuclei.length;
  const maxLinkDist = Math.min(w, h) * 0.44;

  ctx.save();
  ctx.strokeStyle = palette.accentOrganicStroke;
  ctx.lineWidth = 1;

  for (let i = 0; i < count; i++) {
    const a = nuclei[i];
    const ax = a.x * w;
    const ay = a.y * h;

    for (let j = i + 1; j < count; j++) {
      const b = nuclei[j];
      const bx = b.x * w;
      const by = b.y * h;
      const dist = Math.hypot(bx - ax, by - ay);
      if (dist > maxLinkDist || dist < 4) continue;

      const alpha = (1 - dist / maxLinkDist) * 0.7;
      ctx.globalAlpha = alpha;

      const mx = (ax + bx) * 0.5;
      const my = (ay + by) * 0.5;
      const perpX = -(by - ay) / dist;
      const perpY = (bx - ax) / dist;
      const bow = Math.sin(sim.time * 1.4 + a.phase + b.phase) * (6 + sim.entropy * 14);

      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.quadraticCurveTo(mx + perpX * bow, my + perpY * bow, bx, by);
      ctx.stroke();
    }
  }

  // Crisp square registration markers on each coupled nucleus
  ctx.globalAlpha = 0.9;
  ctx.strokeStyle = palette.accentOrganic;
  ctx.fillStyle = palette.accentOrganic;
  ctx.lineWidth = 1;
  for (let i = 0; i < count; i++) {
    const n = nuclei[i];
    const px = n.x * w;
    const py = n.y * h;
    ctx.strokeRect(px - 2.5, py - 2.5, 5, 5);
    ctx.beginPath();
    ctx.moveTo(px - 6, py);
    ctx.lineTo(px + 6, py);
    ctx.moveTo(px, py - 6);
    ctx.lineTo(px, py + 6);
    ctx.stroke();
  }

  ctx.restore();
}

function renderPulseRings(
  ctx: CanvasRenderingContext2D,
  sim: SimulationState,
  w: number,
  h: number,
  palette: ChamberPalette
): void {
  if (sim.pulses.length === 0) return;

  ctx.save();
  for (let i = 0; i < sim.pulses.length; i++) {
    const p = sim.pulses[i];
    const life = Math.max(0, 1 - p.age / p.duration);
    const px = p.x * w;
    const py = p.y * h;
    const stroke = p.tone === 'signal' ? palette.accentSignal : palette.accentOrganic;

    // Primary expanding wavefront ring
    ctx.globalAlpha = life * 0.85;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.arc(px, py, Math.max(2, p.radius), 0, Math.PI * 2);
    ctx.stroke();

    // Secondary echo ring
    if (p.radius > 20) {
      ctx.globalAlpha = life * 0.4;
      ctx.lineWidth = 1;
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(px, py, Math.max(2, p.radius * 0.72), 0, Math.PI * 2);
      ctx.stroke();
    }

    // Origin registration cross
    ctx.globalAlpha = life * 0.9;
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(px - 5, py);
    ctx.lineTo(px + 5, py);
    ctx.moveTo(px, py - 5);
    ctx.lineTo(px, py + 5);
    ctx.stroke();
  }
  ctx.restore();
}

function renderContainmentGate(
  ctx: CanvasRenderingContext2D,
  sim: SimulationState,
  gate: GateBounds,
  stress: WallStress,
  w: number,
  h: number,
  palette: ChamberPalette
): void {
  ctx.save();

  // Breach wash when gate lock drops below half
  if (sim.lockFactor < 0.5) {
    ctx.fillStyle = palette.accentSignalFill;
    ctx.fillRect(gate.left, gate.top, gate.width, gate.height);
    ctx.setLineDash([6, 6]);
  }

  // Primary Oxblood gate perimeter
  ctx.strokeStyle = palette.accentSignal;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(gate.left, gate.top, gate.width, gate.height);

  // Corner registration ticks (8px)
  const tick = 8;
  ctx.setLineDash([]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(gate.left - tick, gate.top);
  ctx.lineTo(gate.left, gate.top);
  ctx.lineTo(gate.left, gate.top - tick);

  ctx.moveTo(gate.right + tick, gate.top);
  ctx.lineTo(gate.right, gate.top);
  ctx.lineTo(gate.right, gate.top - tick);

  ctx.moveTo(gate.left - tick, gate.bottom);
  ctx.lineTo(gate.left, gate.bottom);
  ctx.lineTo(gate.left, gate.bottom + tick);

  ctx.moveTo(gate.right + tick, gate.bottom);
  ctx.lineTo(gate.right, gate.bottom);
  ctx.lineTo(gate.right, gate.bottom + tick);
  ctx.stroke();

  // Oxblood Wall-Stress Bars along all 4 gate edges
  ctx.fillStyle = palette.accentSignal;
  const maxBarThickness = 5;

  if (stress.top > 0.03) {
    const barW = gate.width * Math.min(0.88, 0.14 + stress.top * 0.74);
    const barH = 1.5 + stress.top * maxBarThickness;
    ctx.fillRect(gate.cx - barW * 0.5, gate.top - barH - 2, barW, barH);
  }
  if (stress.bottom > 0.03) {
    const barW = gate.width * Math.min(0.88, 0.14 + stress.bottom * 0.74);
    const barH = 1.5 + stress.bottom * maxBarThickness;
    ctx.fillRect(gate.cx - barW * 0.5, gate.bottom + 2, barW, barH);
  }
  if (stress.left > 0.03) {
    const barH = gate.height * Math.min(0.88, 0.14 + stress.left * 0.74);
    const barW = 1.5 + stress.left * maxBarThickness;
    ctx.fillRect(gate.left - barW - 2, gate.cy - barH * 0.5, barW, barH);
  }
  if (stress.right > 0.03) {
    const barH = gate.height * Math.min(0.88, 0.14 + stress.right * 0.74);
    const barW = 1.5 + stress.right * maxBarThickness;
    ctx.fillRect(gate.right + 2, gate.cy - barH * 0.5, barW, barH);
  }

  // Breach Tethers: dashed Oxblood vectors connecting gate anchors to breaching nuclei
  ctx.strokeStyle = palette.accentSignal;
  ctx.lineWidth = 1.25;
  for (let i = 0; i < sim.nuclei.length; i++) {
    const n = sim.nuclei[i];
    const px = n.x * w;
    const py = n.y * h;
    const isOutside =
      px < gate.left || px > gate.right || py < gate.top || py > gate.bottom;
    if (!isOutside) continue;

    const anchorX = Math.max(gate.left, Math.min(gate.right, px));
    const anchorY = Math.max(gate.top, Math.min(gate.bottom, py));

    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(anchorX, anchorY);
    ctx.lineTo(px, py);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.fillRect(anchorX - 2, anchorY - 2, 4, 4);
    ctx.strokeRect(px - 3.5, py - 3.5, 7, 7);
  }

  // Pointer reticle inside chamber
  if (sim.pointerActive > 0.04) {
    const mx = sim.pointerX * w;
    const my = sim.pointerY * h;
    ctx.globalAlpha = sim.pointerActive * 0.75;
    ctx.strokeStyle = palette.accentSignal;
    ctx.lineWidth = 1;
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(mx - 8, my);
    ctx.lineTo(mx + 8, my);
    ctx.moveTo(mx, my - 8);
    ctx.lineTo(mx, my + 8);
    ctx.stroke();
  }

  ctx.restore();
}

function renderTelemetryOverlay(
  ctx: CanvasRenderingContext2D,
  sim: SimulationState,
  gate: GateBounds,
  stress: WallStress,
  w: number,
  h: number,
  palette: ChamberPalette
): void {
  ctx.save();
  ctx.font = '10.5px "IBM Plex Mono", ui-monospace, monospace';

  // Top corner registration markers
  ctx.fillStyle = palette.inkMuted;
  ctx.fillText('+', 10, 22);
  ctx.fillText('+', w - 18, 22);

  // Top-right grid resolution readout
  ctx.textAlign = 'right';
  ctx.fillText(
    `GRID ${GRID_COLS}x${GRID_ROWS} // NUCLEI 0${sim.nuclei.length} // ISO 0.56..2.15`,
    w - 26,
    22
  );

  // Gate tag just above top-left corner of Oxblood frame
  ctx.textAlign = 'left';
  ctx.fillStyle = palette.accentSignal;
  const gateLabelY = Math.max(36, gate.top - 10);
  ctx.fillText(
    `GATE [${sim.gateLocked ? 'LOCKED' : 'UNBOUNDED'}]`,
    Math.max(14, gate.left),
    gateLabelY
  );

  // Bottom-left live telemetry strip
  ctx.fillStyle = palette.inkMuted;
  const pressurePct = Math.round(stress.max * 100);
  ctx.fillText(
    `STATE: ${sim.gateLocked ? 'CONTAINED' : 'UNBOUNDED'} // ENTROPY: ${sim.entropy.toFixed(2)} // VISC: ${sim.viscosity.toFixed(2)} // WALL_STRESS: ${pressurePct}%`,
    14,
    h - 12
  );

  // Bottom-right hint
  if (w >= 520) {
    ctx.textAlign = 'right';
    ctx.fillText('CLICK FIELD TO INJECT PULSE', w - 14, h - 12);
  }

  ctx.restore();
}

/**
 * MARROWSTONE — Biomorphic Reference Chamber (v2.0 / v1.3 Simulation Fidelity)
 *
 * 76x40 real-time Marching Squares scalar field driven by 7 coupled biomorphic nuclei,
 * 5 elevation isocontours + 0.56 ghost halo, 2 translucent filled polygon passes,
 * 24px architectural drafting rulers, 48px gradient needles, vascular filaments,
 * Oxblood wall-stress bars, breach tethers, click-to-inject pulse rings, ResizeObserver
 * + HiDPI backing store, live Daylight/Subterranean token switching, and static SVG plate.
 */
export const SpecimenChamber = forwardRef<SpecimenChamberHandle, SpecimenChamberProps>(
  function SpecimenChamber(
    {
      figureId = 'FIG. 01',
      title = 'Biomorphic Containment Field',
      caption,
      initialEntropy = DEFAULT_ENTROPY,
      initialGateScale = DEFAULT_GATE_SCALE,
      initialViscosity = DEFAULT_VISCOSITY,
      initialGateLocked = true,
      initialFallbackMode = false,
      height,
      className,
      onTelemetry,
      onTelemetryEvent,
      pulseTrigger,
      resetTrigger,
    },
    ref
  ) {
    const { surface } = useSurface();

    const wrapRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);

    const [entropyTarget, setEntropyTarget] = useState(initialEntropy);
    const [gateScaleTarget, setGateScaleTarget] = useState(initialGateScale);
    const [viscosityTarget, setViscosityTarget] = useState(initialViscosity);
    const [gateLocked, setGateLocked] = useState(initialGateLocked);
    const [fallbackMode, setFallbackMode] = useState(initialFallbackMode);

    // Keep telemetry callbacks in a ref so the RAF effect never depends on callback identity
    const telemetryRef = useRef<{
      onTelemetry?: SpecimenTelemetryCallback;
      onTelemetryEvent?: SpecimenTelemetryCallback;
    }>({ onTelemetry, onTelemetryEvent });
    telemetryRef.current.onTelemetry = onTelemetry;
    telemetryRef.current.onTelemetryEvent = onTelemetryEvent;

    const emitTelemetry = useCallback((message: string, tone: SpecimenTelemetryTone) => {
      telemetryRef.current.onTelemetry?.(message, tone);
      telemetryRef.current.onTelemetryEvent?.(message, tone);
    }, []);

    // Mutable simulation state — updated in place to guarantee MS-AUD-008 (zero RAF restarts)
    const simRef = useRef<SimulationState>({
      entropy: initialEntropy,
      entropyTarget: initialEntropy,
      gateScale: initialGateScale,
      gateScaleTarget: initialGateScale,
      viscosity: initialViscosity,
      viscosityTarget: initialViscosity,
      lockFactor: initialGateLocked ? 1 : 0,
      lockTarget: initialGateLocked ? 1 : 0,
      gateLocked: initialGateLocked,
      pointerX: 0.5,
      pointerY: 0.5,
      pointerTargetX: 0.5,
      pointerTargetY: 0.5,
      pointerActive: 0,
      pointerActiveTarget: 0,
      nuclei: seedNuclei(7),
      pulses: [],
      nextPulseId: 1,
      wallStress: {
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        total: 0,
        max: 0,
        breachCount: 0,
      },
      field: new Float32Array((GRID_COLS + 1) * (GRID_ROWS + 1)),
      time: 0,
      width: 640,
      height: Math.max(360, height ?? 400),
      surface,
      palette: paletteFromTokens(surface),
    });

    // Synchronize React control targets & live surface palette into simRef without restarting RAF
    useEffect(() => {
      simRef.current.entropyTarget = entropyTarget;
    }, [entropyTarget]);

    useEffect(() => {
      simRef.current.gateScaleTarget = gateScaleTarget;
    }, [gateScaleTarget]);

    useEffect(() => {
      simRef.current.viscosityTarget = viscosityTarget;
    }, [viscosityTarget]);

    useEffect(() => {
      simRef.current.lockTarget = gateLocked ? 1 : 0;
      simRef.current.gateLocked = gateLocked;
    }, [gateLocked]);

    useEffect(() => {
      simRef.current.surface = surface;
      simRef.current.palette = readLivePalette(surface);
    }, [surface]);

    const injectPulse = useCallback(
      (nx = 0.5, ny = 0.5) => {
        const tone: SpecimenTelemetryTone = simRef.current.gateLocked ? 'organic' : 'signal';
        const pulse = applyPulseImpulse(simRef.current, nx, ny, tone);
        emitTelemetry(
          `PULSE #${String(pulse.id).padStart(2, '0')} injected at (${pulse.x.toFixed(2)}, ${pulse.y.toFixed(2)})`,
          tone
        );
      },
      [emitTelemetry]
    );

    const handleReset = useCallback(() => {
      setEntropyTarget(initialEntropy);
      setGateScaleTarget(initialGateScale);
      setViscosityTarget(initialViscosity);
      setGateLocked(initialGateLocked);
      simRef.current.nuclei = seedNuclei(7);
      simRef.current.pulses = [];
      emitTelemetry('CHAMBER reset to nominal baseline', 'organic');
    }, [emitTelemetry, initialEntropy, initialGateLocked, initialGateScale, initialViscosity]);

    const setGateLockedImperative = useCallback(
      (locked: boolean) => {
        setGateLocked(locked);
        emitTelemetry(
          locked ? 'GATE_LOCK engaged // CONTAINED' : 'GATE_LOCK released // UNBOUNDED',
          locked ? 'organic' : 'signal'
        );
      },
      [emitTelemetry]
    );

    useImperativeHandle(
      ref,
      () => ({
        injectPulse,
        reset: handleReset,
        setGateLocked: setGateLockedImperative,
      }),
      [handleReset, injectPulse, setGateLockedImperative]
    );

    // Optional declarative triggers for CommandPalette / external control integration
    const lastPulseTriggerRef = useRef(pulseTrigger);
    useEffect(() => {
      if (pulseTrigger !== undefined && pulseTrigger !== lastPulseTriggerRef.current) {
        lastPulseTriggerRef.current = pulseTrigger;
        injectPulse(0.5, 0.5);
      }
    }, [injectPulse, pulseTrigger]);

    const lastResetTriggerRef = useRef(resetTrigger);
    useEffect(() => {
      if (resetTrigger !== undefined && resetTrigger !== lastResetTriggerRef.current) {
        lastResetTriggerRef.current = resetTrigger;
        handleReset();
      }
    }, [handleReset, resetTrigger]);

    // Continuous 60fps Marching Squares RAF loop (MS-AUD-008: NO numeric simulation targets in deps!)
    useEffect(() => {
      if (fallbackMode) return;
      const canvas = canvasRef.current;
      const wrap = wrapRef.current;
      if (!canvas || !wrap) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      let animId = 0;
      let lastTimestamp = performance.now();

      const syncCanvasSize = () => {
        const dpr = window.devicePixelRatio || 1;
        const rect = wrap.getBoundingClientRect();
        const w = Math.max(300, Math.round(rect.width || canvas.clientWidth || 640));
        const h = Math.max(360, Math.round(rect.height || canvas.clientHeight || 400));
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
        if (rect.width <= 0 || rect.height <= 0) return;
        simRef.current.pointerTargetX = (e.clientX - rect.left) / rect.width;
        simRef.current.pointerTargetY = (e.clientY - rect.top) / rect.height;
        simRef.current.pointerActiveTarget = 1;
      };

      const onPointerLeave = () => {
        simRef.current.pointerActiveTarget = 0;
      };

      canvas.addEventListener('pointermove', onPointerMove);
      canvas.addEventListener('pointerleave', onPointerLeave);

      const renderFrame = (now: number) => {
        const sim = simRef.current;
        const dt = Math.min(0.05, Math.max(0.008, (now - lastTimestamp) / 1000));
        lastTimestamp = now;

        // Viscous parameter damping (zero bouncy overshoot)
        const paramLerp = 1 - Math.exp(-5.4 * dt);
        const pointerLerp = 1 - Math.exp(-7.2 * dt);
        sim.entropy += (sim.entropyTarget - sim.entropy) * paramLerp;
        sim.gateScale += (sim.gateScaleTarget - sim.gateScale) * paramLerp;
        sim.viscosity += (sim.viscosityTarget - sim.viscosity) * paramLerp;
        sim.lockFactor += (sim.lockTarget - sim.lockFactor) * paramLerp;
        sim.pointerX += (sim.pointerTargetX - sim.pointerX) * pointerLerp;
        sim.pointerY += (sim.pointerTargetY - sim.pointerY) * pointerLerp;
        sim.pointerActive += (sim.pointerActiveTarget - sim.pointerActive) * paramLerp;

        const dpr = window.devicePixelRatio || 1;
        const w = sim.width;
        const h = sim.height;
        const backingW = Math.floor(w * dpr);
        const backingH = Math.floor(h * dpr);
        if (canvas.width !== backingW || canvas.height !== backingH) {
          canvas.width = backingW;
          canvas.height = backingH;
        }

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);

        // Instantaneous surface token resolution if DOM attribute changed before React commit
        const domSurface = document.documentElement.getAttribute('data-surface');
        if (
          (domSurface === 'daylight' || domSurface === 'subterranean') &&
          domSurface !== sim.surface
        ) {
          sim.surface = domSurface;
          sim.palette = readLivePalette(domSurface);
        }

        const palette = sim.palette;
        const gate = computeGateBounds(w, h, sim.gateScale);

        sim.time += dt;
        stepNuclei(sim, gate, w, h, dt);

        const stress = evaluateField(
          sim.field,
          GRID_COLS,
          GRID_ROWS,
          w,
          h,
          sim.nuclei,
          sim.pulses,
          sim.time,
          sim.entropy,
          gate,
          sim.lockFactor
        );
        sim.wallStress = stress;

        // LAYER 0: Architectural Drafting Rulers & 48px Gradient Needles
        renderDraftingRulers(ctx, w, h, palette);
        renderGradientNeedles(ctx, sim.field, w, h, palette);

        // LAYER 1: Two Translucent Filled Polygon Passes (Marching Squares)
        ctx.save();
        ctx.fillStyle = palette.accentOrganicFill;
        for (let i = 0; i < FILL_ISOCONTOURS.length; i++) {
          fillIsocontour(ctx, sim.field, GRID_COLS, GRID_ROWS, w, h, FILL_ISOCONTOURS[i]);
        }
        ctx.restore();

        // LAYER 2: 0.56 Ghost Halo + 5 Elevation Isocontours + Vascular Filaments
        ctx.save();
        ctx.strokeStyle = palette.accentOrganicStroke;
        ctx.lineWidth = 1;
        ctx.globalAlpha = 0.55;
        ctx.setLineDash([4, 5]);
        drawIsocontour(ctx, sim.field, GRID_COLS, GRID_ROWS, w, h, GHOST_HALO_ISO);
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;

        for (let i = 0; i < ELEVATION_ISOCONTOURS.length; i++) {
          const iso = ELEVATION_ISOCONTOURS[i];
          const isPrimaryMembrane = i === 1;
          ctx.strokeStyle = isPrimaryMembrane || i === 4 ? palette.accentOrganic : palette.accentOrganicStroke;
          ctx.lineWidth = isPrimaryMembrane ? 2 : i === 0 ? 1 : 1.15;
          drawIsocontour(ctx, sim.field, GRID_COLS, GRID_ROWS, w, h, iso);
        }
        ctx.restore();

        renderVascularFilaments(ctx, sim, w, h, palette);
        renderPulseRings(ctx, sim, w, h, palette);

        // LAYER 3: Deterministic Containment Gate (Oxblood), Wall-Stress Bars & Breach Tethers
        renderContainmentGate(ctx, sim, gate, stress, w, h, palette);

        // LAYER 4: Telemetry Overlay
        renderTelemetryOverlay(ctx, sim, gate, stress, w, h, palette);

        animId = window.requestAnimationFrame(renderFrame);
      };

      // Draw initial frame synchronously so canvas is immediately populated before 500ms sampling
      renderFrame(performance.now());

      return () => {
        window.cancelAnimationFrame(animId);
        resizeObserver?.disconnect();
        canvas.removeEventListener('pointermove', onPointerMove);
        canvas.removeEventListener('pointerleave', onPointerLeave);
      };
    }, [fallbackMode]);

    const handleCanvasClick = (e: ReactMouseEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = (e.clientX - rect.left) / rect.width;
      const ny = (e.clientY - rect.top) / rect.height;
      injectPulse(nx, ny);
    };

    const customHeightStyle: CSSProperties | undefined =
      height !== undefined
        ? ({ '--ms-chamber-height': `${Math.max(360, height)}px` } as CSSProperties)
        : undefined;

    const rootClasses = ['ms-chamber', className].filter(Boolean).join(' ');

    return (
      <figure className={rootClasses} data-surface-chamber={surface}>
        <div className="ms-slab-header ms-chamber-header">
          <span className="ms-chamber-title">
            <span className="ms-chamber-figure-id">{figureId}</span>
            <span>// {title}</span>
          </span>
          <span className="ms-chamber-status">
            <span className="ms-chamber-meta-tag">76×40 MS // 07 NUCLEI</span>
            <span className="ms-badge" data-tone={gateLocked ? 'organic' : 'signal'}>
              {gateLocked ? 'CONTAINED' : 'UNBOUNDED'}
            </span>
          </span>
        </div>

        {fallbackMode ? (
          <div className="ms-chamber-plate">
            <SpecimenPlateSvg
              gateLocked={gateLocked}
              entropy={entropyTarget}
              gateScale={gateScaleTarget}
              viscosity={viscosityTarget}
              figureId={figureId}
              title={title}
            />
            <figcaption className="ms-chamber-caption">
              {caption ??
                '[ARCHIVAL SVG PLATE] — 76×40 Marching Squares scalar contours and 7 coupled biomorphic nuclei bounded by deterministic Oxblood containment gate.'}
            </figcaption>
          </div>
        ) : (
          <div
            ref={wrapRef}
            className="ms-chamber-canvas-wrap"
            style={customHeightStyle}
          >
            <canvas
              ref={canvasRef}
              className="ms-chamber-canvas"
              onClick={handleCanvasClick}
              aria-label={`${figureId} interactive biomorphic containment simulation — click to inject pulse`}
            />
          </div>
        )}

        <div className="ms-chamber-deck" role="group" aria-label="Specimen chamber controls">
          <div className="ms-chamber-sliders">
            <label className="ms-slider-group">
              <span>ENTROPY</span>
              <input
                className="ms-slider"
                type="range"
                min="0.05"
                max="1"
                step="0.05"
                value={entropyTarget}
                aria-label="Entropy"
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  setEntropyTarget(v);
                  emitTelemetry(`ENTROPY -> ${v.toFixed(2)}`, 'organic');
                }}
              />
              <span className="ms-slider-val">{entropyTarget.toFixed(2)}</span>
            </label>

            <label className="ms-slider-group">
              <span>GATE</span>
              <input
                className="ms-slider"
                type="range"
                min="0.45"
                max="1"
                step="0.05"
                value={gateScaleTarget}
                aria-label="Gate scale"
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  setGateScaleTarget(v);
                  emitTelemetry(`GATE_SCALE -> ${v.toFixed(2)}`, 'signal');
                }}
              />
              <span className="ms-slider-val">{gateScaleTarget.toFixed(2)}</span>
            </label>

            <label className="ms-slider-group">
              <span>VISCOSITY</span>
              <input
                className="ms-slider"
                type="range"
                min="0.1"
                max="0.95"
                step="0.05"
                value={viscosityTarget}
                aria-label="Viscosity"
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  setViscosityTarget(v);
                  emitTelemetry(`VISCOSITY -> ${v.toFixed(2)}`, 'organic');
                }}
              />
              <span className="ms-slider-val">{viscosityTarget.toFixed(2)}</span>
            </label>
          </div>

          <div className="ms-chamber-actions">
            <button
              type="button"
              className="ms-btn"
              data-tone="signal"
              data-active={!gateLocked}
              aria-pressed={!gateLocked}
              onClick={() => {
                const next = !gateLocked;
                setGateLocked(next);
                emitTelemetry(
                  next ? 'GATE_LOCK engaged // CONTAINED' : 'GATE_LOCK released // UNBOUNDED',
                  next ? 'organic' : 'signal'
                );
              }}
            >
              {gateLocked ? 'UNLOCK GATE' : 'LOCK GATE'}
            </button>

            <button
              type="button"
              className="ms-btn"
              onClick={() => injectPulse(0.5, 0.5)}
            >
              INJECT PULSE
            </button>

            <button
              type="button"
              className="ms-btn"
              data-active={fallbackMode}
              aria-pressed={fallbackMode}
              onClick={() => {
                const next = !fallbackMode;
                setFallbackMode(next);
                emitTelemetry(
                  next ? 'RENDER_MODE -> ARCHIVAL SVG PLATE' : 'RENDER_MODE -> LIVE MARCHING SQUARES',
                  'organic'
                );
              }}
            >
              {fallbackMode ? 'LIVE CANVAS' : 'SVG PLATE'}
            </button>

            <button type="button" className="ms-btn" onClick={handleReset}>
              RESET
            </button>
          </div>
        </div>

        {!fallbackMode && caption && (
          <figcaption className="ms-chamber-footnote">{caption}</figcaption>
        )}
      </figure>
    );
  }
);

export default SpecimenChamber;
