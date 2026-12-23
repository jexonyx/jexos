import type {
  GateBounds,
  Nucleus,
  PulseWave,
  SimulationState,
  SpecimenTelemetryTone,
} from './types.js';

const DEFAULT_NUCLEI_COUNT = 7;

/**
 * Deterministically seed 7 coupled biomorphic nuclei in normalized [0..1] chamber coordinates.
 * One central core nucleus + 6 surrounding coupled lobes distributed along golden-ratio orbits.
 */
export function seedNuclei(count = DEFAULT_NUCLEI_COUNT): Nucleus[] {
  const nuclei: Nucleus[] = [];

  for (let i = 0; i < count; i++) {
    const isCore = i === 0;
    const angle = isCore ? 0 : ((i - 1) / Math.max(1, count - 1)) * Math.PI * 2 + 0.28;
    const orbitRadius = isCore ? 0.025 : 0.115 + (i % 2) * 0.042;
    const x = 0.5 + Math.cos(angle) * orbitRadius * 1.18;
    const y = 0.5 + Math.sin(angle) * orbitRadius * 0.92;

    nuclei.push({
      id: i,
      x,
      y,
      vx: 0,
      vy: 0,
      radius: isCore ? 0.165 : 0.125 + ((i * 7) % 4) * 0.011,
      mass: isCore ? 1.24 : 0.88 + ((i * 5) % 3) * 0.12,
      phase: i * 1.17 + 0.4,
      freq: isCore ? 0.58 : 0.72 + (i % 3) * 0.18,
      orbitAngle: angle,
      orbitRadius,
    });
  }

  return nuclei;
}

/**
 * Compute deterministic Oxblood containment gate bounds in pixel coordinates.
 */
export function computeGateBounds(
  width: number,
  height: number,
  gateScale: number
): GateBounds {
  const cx = width * 0.5;
  const cy = height * 0.5;
  const baseW = Math.min(width * 0.78, Math.max(460, width * 0.68));
  const baseH = Math.min(height * 0.8, Math.max(280, height * 0.74));
  const gateW = Math.max(120, baseW * gateScale);
  const gateH = Math.max(120, baseH * gateScale);

  return {
    left: cx - gateW * 0.5,
    right: cx + gateW * 0.5,
    top: cy - gateH * 0.5,
    bottom: cy + gateH * 0.5,
    width: gateW,
    height: gateH,
    cx,
    cy,
  };
}

/**
 * Advance all 7 coupled nuclei and active pulse waves by one damped frame step.
 * Respects viscous damping (zero bouncy overshoot) and smooth lockFactor containment.
 */
export function stepNuclei(
  sim: SimulationState,
  gate: GateBounds,
  width: number,
  height: number,
  dt: number
): void {
  const safeDt = Math.min(0.05, Math.max(0.004, dt));
  const nuclei = sim.nuclei;
  const count = nuclei.length;

  // Higher viscosity => stronger viscous drag & slower orbital drive
  const viscosity = Math.max(0.05, Math.min(0.98, sim.viscosity));
  const damping = Math.exp(-(2.4 + viscosity * 6.8) * safeDt);
  const driveScale = 1.28 - viscosity * 0.78;
  const entropy = sim.entropy;

  // Normalized gate walls with interior clearance margin
  const invW = 1 / Math.max(1, width);
  const invH = 1 / Math.max(1, height);
  const padX = Math.min(0.045, 22 * invW);
  const padY = Math.min(0.07, 22 * invH);

  const gLeft = gate.left * invW + padX;
  const gRight = gate.right * invW - padX;
  const gTop = gate.top * invH + padY;
  const gBottom = gate.bottom * invH - padY;

  // Unbounded expansion factor when gate is unlocked
  const expansion = 1 + (1 - sim.lockFactor) * 0.68;

  for (let i = 0; i < count; i++) {
    const n = nuclei[i];

    // 1. Harmonic orbital attractor around chamber center
    const dynamicAngle =
      n.orbitAngle + sim.time * (0.28 + entropy * 0.55) * n.freq * (i % 2 === 0 ? 1 : -0.82);
    const radialBreath =
      n.orbitRadius *
      expansion *
      (0.85 + entropy * 0.65 + 0.22 * Math.sin(sim.time * n.freq * 1.4 + n.phase));

    const targetX =
      0.5 +
      Math.cos(dynamicAngle) * radialBreath * 1.15 +
      Math.sin(sim.time * 1.3 + n.phase) * (0.018 + entropy * 0.055);
    const targetY =
      0.5 +
      Math.sin(dynamicAngle) * radialBreath * 0.92 +
      Math.cos(sim.time * 1.1 - n.phase * 1.3) * (0.018 + entropy * 0.052);

    let ax = (targetX - n.x) * (4.2 + entropy * 2.4) * driveScale;
    let ay = (targetY - n.y) * (4.2 + entropy * 2.4) * driveScale;

    // 2. Pairwise coupled repulsion + medium-range vascular cohesion
    for (let j = 0; j < count; j++) {
      if (i === j) continue;
      const other = nuclei[j];
      const dx = n.x - other.x;
      const dy = n.y - other.y;
      const dist = Math.hypot(dx, dy) || 0.0001;
      const ux = dx / dist;
      const uy = dy / dist;

      const minSep = 0.095 + (1 - sim.lockFactor) * 0.03;
      if (dist < minSep) {
        const push = ((minSep - dist) / minSep) * 4.8;
        ax += ux * push;
        ay += uy * push;
      } else if (dist < 0.28) {
        const pull = (dist - minSep) * 0.55;
        ax -= ux * pull;
        ay -= uy * pull;
      }
    }

    // 3. Viscous pointer attraction
    if (sim.pointerActive > 0.01) {
      const dx = sim.pointerX - n.x;
      const dy = sim.pointerY - n.y;
      const dist = Math.hypot(dx, dy) || 0.0001;
      if (dist < 0.36) {
        const pull = (1 - dist / 0.36) * 4.6 * sim.pointerActive * driveScale;
        ax += (dx / dist) * pull;
        ay += (dy / dist) * pull;
      }
    }

    // 4. Deterministic Oxblood gate containment restoring force (scaled by lockFactor)
    if (sim.lockFactor > 0.005) {
      const wallStiffness = 28 * sim.lockFactor;
      if (n.x < gLeft) ax += (gLeft - n.x) * wallStiffness;
      if (n.x > gRight) ax += (gRight - n.x) * wallStiffness;
      if (n.y < gTop) ay += (gTop - n.y) * wallStiffness;
      if (n.y > gBottom) ay += (gBottom - n.y) * wallStiffness;
    }

    // 5. Outer chamber safety frame (keeps nuclei inside visible canvas even when unlocked)
    const framePadX = 0.065;
    const framePadY = 0.095;
    if (n.x < framePadX) ax += (framePadX - n.x) * 18;
    if (n.x > 1 - framePadX) ax += (1 - framePadX - n.x) * 18;
    if (n.y < framePadY) ay += (framePadY - n.y) * 18;
    if (n.y > 1 - framePadY) ay += (1 - framePadY - n.y) * 18;

    // Viscous velocity integration
    n.vx = (n.vx + ax * safeDt) * damping;
    n.vy = (n.vy + ay * safeDt) * damping;

    // Clamp peak velocity to prevent numerical overshoot
    const speed = Math.hypot(n.vx, n.vy);
    const maxSpeed = 0.65;
    if (speed > maxSpeed) {
      n.vx = (n.vx / speed) * maxSpeed;
      n.vy = (n.vy / speed) * maxSpeed;
    }

    n.x += n.vx * safeDt;
    n.y += n.vy * safeDt;

    // Softly blend toward locked interior walls when fully engaged
    if (sim.lockFactor > 0.85) {
      const clampedX = Math.max(gLeft - 0.012, Math.min(gRight + 0.012, n.x));
      const clampedY = Math.max(gTop - 0.015, Math.min(gBottom + 0.015, n.y));
      const blend = (sim.lockFactor - 0.85) / 0.15;
      n.x += (clampedX - n.x) * blend * 0.35;
      n.y += (clampedY - n.y) * blend * 0.35;
    }
  }

  // Advance and prune expanding pulse waves
  const speedScale = 1.15 - viscosity * 0.45;
  for (let i = sim.pulses.length - 1; i >= 0; i--) {
    const p = sim.pulses[i];
    p.age += safeDt;
    const progress = Math.min(1, p.age / p.duration);
    // Viscous ease-out expansion curve
    const eased = 1 - Math.pow(1 - progress, 2.4);
    p.radius = p.maxRadius * eased * speedScale + p.maxRadius * progress * (1 - speedScale);
    if (p.age >= p.duration) {
      sim.pulses.splice(i, 1);
    }
  }
}

/**
 * Inject a radial pulse wave at normalized (nx, ny) and impart a coupled radial/swirl impulse
 * onto all 7 biomorphic nuclei.
 */
export function applyPulseImpulse(
  sim: SimulationState,
  nx = 0.5,
  ny = 0.5,
  tone: SpecimenTelemetryTone = 'organic'
): PulseWave {
  const clampedX = Math.max(0.05, Math.min(0.95, nx));
  const clampedY = Math.max(0.05, Math.min(0.95, ny));
  const scale = Math.max(240, Math.min(sim.width || 640, sim.height || 400));

  const pulse: PulseWave = {
    id: sim.nextPulseId++,
    x: clampedX,
    y: clampedY,
    radius: 4,
    maxRadius: scale * 0.88,
    strength: 1.0,
    age: 0,
    duration: 1.55,
    tone,
  };

  // Cap concurrent pulses to keep rendering crisp
  if (sim.pulses.length >= 6) {
    sim.pulses.shift();
  }
  sim.pulses.push(pulse);

  const impulseGain = 0.38 * (1.2 - sim.viscosity * 0.55);
  for (let i = 0; i < sim.nuclei.length; i++) {
    const n = sim.nuclei[i];
    const dx = n.x - clampedX;
    const dy = n.y - clampedY;
    const dist = Math.hypot(dx, dy);
    const angle = dist > 0.001 ? Math.atan2(dy, dx) : n.orbitAngle;
    const falloff = Math.exp(-(dist * dist) / 0.14);

    // Outward radial shock + subtle rotational shear
    const radial = (0.35 + falloff * 0.95) * impulseGain;
    const tangential = 0.18 * falloff * impulseGain * (i % 2 === 0 ? 1 : -1);

    n.vx += Math.cos(angle) * radial - Math.sin(angle) * tangential;
    n.vy += Math.sin(angle) * radial + Math.cos(angle) * tangential;
  }

  return pulse;
}
