export { SpecimenChamber } from './SpecimenChamber.js';
export { SpecimenPlateSvg } from './SpecimenPlateSvg.js';
export type { SpecimenPlateSvgProps } from './SpecimenPlateSvg.js';
export {
  GRID_COLS,
  GRID_ROWS,
  MS_SEGMENTS,
  MS_FILL_POLYS,
  evaluateField,
  drawIsocontour,
  fillIsocontour,
  sampleFieldGradient,
} from './marchingSquares.js';
export {
  seedNuclei,
  computeGateBounds,
  stepNuclei,
  applyPulseImpulse,
} from './physics.js';
export type {
  SpecimenTelemetryTone,
  SpecimenTelemetryCallback,
  SpecimenChamberHandle,
  SpecimenChamberProps,
  Nucleus,
  PulseWave,
  WallStress,
  GateBounds,
  ChamberPalette,
  SimulationState,
} from './types.js';
