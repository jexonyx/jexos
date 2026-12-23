import type { SurfaceMode } from '../../tokens/index.js';

export type SpecimenTelemetryTone = 'organic' | 'signal';

export type SpecimenTelemetryCallback = (message: string, tone: SpecimenTelemetryTone) => void;

export interface SpecimenChamberHandle {
  /** Inject a radial pulse impulse at normalized coordinates (defaults to chamber center 0.5, 0.5). */
  injectPulse: (nx?: number, ny?: number) => void;
  /** Reset all simulation parameters and re-seed coupled nuclei to nominal baseline. */
  reset: () => void;
  /** Imperatively lock or unlock the deterministic containment gate. */
  setGateLocked: (locked: boolean) => void;
}

export interface SpecimenChamberProps {
  figureId?: string;
  title?: string;
  caption?: string;
  initialEntropy?: number;
  initialGateScale?: number;
  initialViscosity?: number;
  initialGateLocked?: boolean;
  initialFallbackMode?: boolean;
  /** Canvas height in pixels (minimum 360px enforced). */
  height?: number;
  className?: string;
  /** Preferred telemetry callback invoked on control changes, gate events, and pulse injections. */
  onTelemetry?: SpecimenTelemetryCallback;
  /** Alias for onTelemetry preserving v1.x call-site compatibility. */
  onTelemetryEvent?: SpecimenTelemetryCallback;
  /** Optional declarative pulse trigger counter: incrementing injects a center pulse. */
  pulseTrigger?: number;
  /** Optional declarative reset trigger counter: incrementing resets chamber to nominal baseline. */
  resetTrigger?: number;
}

export interface Nucleus {
  id: number;
  /** Normalized horizontal coordinate [0..1] in chamber space. */
  x: number;
  /** Normalized vertical coordinate [0..1] in chamber space. */
  y: number;
  /** Normalized horizontal velocity. */
  vx: number;
  /** Normalized vertical velocity. */
  vy: number;
  /** Base influence radius relative to min(width, height). */
  radius: number;
  /** Potential mass weight contributing to scalar field. */
  mass: number;
  /** Phase offset for organic harmonic orbit. */
  phase: number;
  /** Angular frequency multiplier for orbital drift. */
  freq: number;
  /** Nominal resting angle around center. */
  orbitAngle: number;
  /** Nominal resting radial offset from center. */
  orbitRadius: number;
}

export interface PulseWave {
  id: number;
  /** Origin normalized X [0..1]. */
  x: number;
  /** Origin normalized Y [0..1]. */
  y: number;
  /** Current radius in pixels. */
  radius: number;
  /** Maximum expansion radius in pixels. */
  maxRadius: number;
  /** Peak impulse amplitude. */
  strength: number;
  /** Elapsed lifetime in seconds. */
  age: number;
  /** Total lifetime in seconds. */
  duration: number;
  tone: SpecimenTelemetryTone;
}

export interface WallStress {
  top: number;
  right: number;
  bottom: number;
  left: number;
  total: number;
  max: number;
  breachCount: number;
}

export interface GateBounds {
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
  cx: number;
  cy: number;
}

export interface ChamberPalette {
  canvas: string;
  slab: string;
  inkPrimary: string;
  inkMuted: string;
  borderDatum: string;
  borderStrong: string;
  accentOrganic: string;
  accentOrganicFill: string;
  accentOrganicStroke: string;
  accentSignal: string;
  accentSignalFill: string;
  accentSignalStroke: string;
}

export interface SimulationState {
  entropy: number;
  entropyTarget: number;
  gateScale: number;
  gateScaleTarget: number;
  viscosity: number;
  viscosityTarget: number;
  /** Continuous damped containment state: 1 = locked, 0 = breached/unbounded. */
  lockFactor: number;
  lockTarget: number;
  gateLocked: boolean;
  pointerX: number;
  pointerY: number;
  pointerTargetX: number;
  pointerTargetY: number;
  pointerActive: number;
  pointerActiveTarget: number;
  nuclei: Nucleus[];
  pulses: PulseWave[];
  nextPulseId: number;
  wallStress: WallStress;
  field: Float32Array;
  time: number;
  width: number;
  height: number;
  surface: SurfaceMode;
  palette: ChamberPalette;
}
