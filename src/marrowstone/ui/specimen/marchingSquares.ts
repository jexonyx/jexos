import type { GateBounds, Nucleus, PulseWave, WallStress } from './types.js';

/** Horizontal cell resolution for real-time Marching Squares (v1.3 contract). */
export const GRID_COLS = 76;
/** Vertical cell resolution for real-time Marching Squares (v1.3 contract). */
export const GRID_ROWS = 40;

/**
 * Marching Squares line-segment lookup table (16 cases).
 * Bit convention (clockwise from top-left):
 *   bit 0 (1) = Top-Left, bit 1 (2) = Top-Right,
 *   bit 2 (4) = Bottom-Right, bit 3 (8) = Bottom-Left.
 * Edge convention (clockwise from top):
 *   0 = Top, 1 = Right, 2 = Bottom, 3 = Left.
 */
export const MS_SEGMENTS: readonly (readonly (readonly [number, number])[])[] = [
  [],
  [[3, 0]],
  [[0, 1]],
  [[3, 1]],
  [[1, 2]],
  [
    [3, 0],
    [1, 2],
  ],
  [[0, 2]],
  [[3, 2]],
  [[2, 3]],
  [[2, 0]],
  [
    [0, 1],
    [2, 3],
  ],
  [[2, 1]],
  [[1, 3]],
  [[1, 0]],
  [[0, 3]],
  [],
];

/** Connected saddle variants for cases 5 and 10 when cell center average >= threshold. */
const MS_SEGMENTS_SADDLE_CONNECTED: Readonly<
  Record<number, readonly (readonly [number, number])[]>
> = {
  5: [
    [3, 2],
    [0, 1],
  ],
  10: [
    [0, 3],
    [1, 2],
  ],
};

/**
 * Marching Squares filled polygon lookup table (16 cases, strictly clockwise winding).
 * Vertex indices:
 *   Corners: 0 = TL, 1 = TR, 2 = BR, 3 = BL
 *   Edges:   4 = Top (0-1), 5 = Right (1-2), 6 = Bottom (3-2), 7 = Left (0-3)
 */
export const MS_FILL_POLYS: readonly (readonly (readonly number[])[])[] = [
  [],
  [[0, 4, 7]],
  [[4, 1, 5]],
  [[0, 1, 5, 7]],
  [[5, 2, 6]],
  [
    [0, 4, 7],
    [5, 2, 6],
  ],
  [[4, 1, 2, 6]],
  [[0, 1, 2, 6, 7]],
  [[7, 6, 3]],
  [[0, 4, 6, 3]],
  [
    [4, 1, 5],
    [7, 6, 3],
  ],
  [[0, 1, 5, 6, 3]],
  [[7, 5, 2, 3]],
  [[0, 4, 5, 2, 3]],
  [[4, 1, 2, 3, 7]],
  [[0, 1, 2, 3]],
];

const MS_FILL_POLYS_SADDLE_CONNECTED: Readonly<Record<number, readonly (readonly number[])[]>> = {
  5: [[0, 4, 5, 2, 6, 7]],
  10: [[4, 1, 5, 6, 3, 7]],
};

function interpMu(a: number, b: number, threshold: number): number {
  const denom = b - a;
  if (Math.abs(denom) < 1e-6) return 0.5;
  const mu = (threshold - a) / denom;
  return mu < 0 ? 0 : mu > 1 ? 1 : mu;
}

/**
 * Evaluate the coupled biomorphic scalar field across a (cols + 1) x (rows + 1) lattice
 * and simultaneously measure directional wall stress along the deterministic Oxblood gate.
 */
export function evaluateField(
  field: Float32Array,
  cols: number,
  rows: number,
  width: number,
  height: number,
  nuclei: readonly Nucleus[],
  pulses: readonly PulseWave[],
  time: number,
  entropy: number,
  gate: GateBounds,
  lockFactor: number
): WallStress {
  const stride = cols + 1;
  const scale = Math.max(1, Math.min(width, height));
  const cellW = width / cols;
  const cellH = height / rows;
  const nCount = nuclei.length;
  const pCount = pulses.length;

  // Precompute pixel-space nuclei arrays for inner-loop speed
  const nxPx = new Float64Array(nCount);
  const nyPx = new Float64Array(nCount);
  const invRadSq = new Float64Array(nCount);
  const masses = new Float64Array(nCount);
  for (let i = 0; i < nCount; i++) {
    const n = nuclei[i];
    nxPx[i] = n.x * width;
    nyPx[i] = n.y * height;
    const rPx = n.radius * scale;
    invRadSq[i] = 1 / Math.max(1, rPx * rPx);
    masses[i] = n.mass;
  }

  const pxPx = new Float64Array(pCount);
  const pyPx = new Float64Array(pCount);
  const pRad = new Float64Array(pCount);
  const pAmp = new Float64Array(pCount);
  const pInvTwoBandSq = 1 / (2 * Math.pow(scale * 0.06, 2));
  for (let i = 0; i < pCount; i++) {
    const p = pulses[i];
    pxPx[i] = p.x * width;
    pyPx[i] = p.y * height;
    pRad[i] = p.radius;
    const life = Math.max(0, 1 - p.age / p.duration);
    pAmp[i] = p.strength * life * life;
  }

  let stressTop = 0;
  let stressRight = 0;
  let stressBottom = 0;
  let stressLeft = 0;
  let breachSamples = 0;

  const wallBand = Math.max(10, scale * 0.045);
  const barrierFalloff = Math.max(12, scale * 0.055);
  const harmonicAmp = 0.04 + entropy * 0.14;

  for (let gy = 0; gy <= rows; gy++) {
    const py = gy * cellH;
    const nyNorm = gy / rows;
    const rowOffset = gy * stride;

    const dTop = gate.top - py;
    const dBottom = py - gate.bottom;
    const outY = dTop > 0 ? dTop : dBottom > 0 ? dBottom : 0;

    for (let gx = 0; gx <= cols; gx++) {
      const px = gx * cellW;
      const nxNorm = gx / cols;

      let val = 0;
      for (let i = 0; i < nCount; i++) {
        const dx = px - nxPx[i];
        const dy = py - nyPx[i];
        const r2 = (dx * dx + dy * dy) * invRadSq[i];
        val += (masses[i] * 0.72) / (r2 + 0.42);
      }

      // Organic harmonic turbulence scoped to active mass
      if (val > 0.15) {
        const wave1 = Math.sin(nxNorm * 9.5 + time * 1.15) * Math.cos(nyNorm * 7.4 - time * 0.85);
        const wave2 = Math.sin((nxNorm - nyNorm) * 13.5 + time * 1.5);
        const envelope = val < 1 ? val : 1;
        val += (wave1 + 0.45 * wave2) * harmonicAmp * envelope;
      }

      // Propagating pulse ring crests
      for (let i = 0; i < pCount; i++) {
        const dx = px - pxPx[i];
        const dy = py - pyPx[i];
        const dist = Math.hypot(dx, dy);
        const delta = dist - pRad[i];
        const crest = Math.exp(-(delta * delta) * pInvTwoBandSq) * pAmp[i];
        if (crest > 0.005) {
          val += crest * (0.28 + 0.45 * Math.min(1, val));
        }
      }

      const dLeft = gate.left - px;
      const dRight = px - gate.right;
      const outX = dLeft > 0 ? dLeft : dRight > 0 ? dRight : 0;
      const outsideDist = outX > 0 && outY > 0 ? Math.hypot(outX, outY) : outX + outY;

      // Measure pressure against each gate wall before locked attenuation
      if (val > 0.72) {
        const excess = val - 0.72;
        if (px >= gate.left - wallBand && px <= gate.right + wallBand) {
          if (Math.abs(py - gate.top) <= wallBand) stressTop += excess;
          if (Math.abs(py - gate.bottom) <= wallBand) stressBottom += excess;
        }
        if (py >= gate.top - wallBand && py <= gate.bottom + wallBand) {
          if (Math.abs(px - gate.left) <= wallBand) stressLeft += excess;
          if (Math.abs(px - gate.right) <= wallBand) stressRight += excess;
        }
      }

      // Smooth deterministic gate containment compression when locked
      if (outsideDist > 0) {
        if (val > 0.95 && lockFactor < 0.7) {
          breachSamples++;
        }
        if (lockFactor > 0.001) {
          const damped = Math.exp(-outsideDist / barrierFalloff);
          const factor = 1 - lockFactor * (1 - damped);
          val *= factor;
        }
      } else if (lockFactor > 0.001) {
        // Subtle membrane flattening build-up just inside the locked gate walls
        const distToWall = Math.min(
          px - gate.left,
          gate.right - px,
          py - gate.top,
          gate.bottom - py
        );
        if (distToWall < wallBand && val > 0.65) {
          const proximity = 1 - distToWall / wallBand;
          val += proximity * proximity * 0.16 * lockFactor;
        }
      }

      field[rowOffset + gx] = val;
    }
  }

  const normFactor = 36;
  const top = Math.min(1, stressTop / normFactor);
  const right = Math.min(1, stressRight / normFactor);
  const bottom = Math.min(1, stressBottom / normFactor);
  const left = Math.min(1, stressLeft / normFactor);
  const max = Math.max(top, right, bottom, left);
  const total = Math.min(1, (top + right + bottom + left) * 0.25);

  return {
    top,
    right,
    bottom,
    left,
    total,
    max,
    breachCount: breachSamples,
  };
}

/**
 * Stroke a smooth Marching Squares isocontour line pass at `threshold`.
 */
export function drawIsocontour(
  ctx: CanvasRenderingContext2D,
  field: Float32Array,
  cols: number,
  rows: number,
  width: number,
  height: number,
  threshold: number
): void {
  const stride = cols + 1;
  const cellW = width / cols;
  const cellH = height / rows;

  const ex = new Float64Array(4);
  const ey = new Float64Array(4);

  ctx.beginPath();

  for (let cy = 0; cy < rows; cy++) {
    const row0 = cy * stride;
    const row1 = row0 + stride;
    const y0 = cy * cellH;
    const y1 = y0 + cellH;

    for (let cx = 0; cx < cols; cx++) {
      const v0 = field[row0 + cx];
      const v1 = field[row0 + cx + 1];
      const v2 = field[row1 + cx + 1];
      const v3 = field[row1 + cx];

      const mask =
        (v0 >= threshold ? 1 : 0) |
        (v1 >= threshold ? 2 : 0) |
        (v2 >= threshold ? 4 : 0) |
        (v3 >= threshold ? 8 : 0);

      if (mask === 0 || mask === 15) continue;

      const x0 = cx * cellW;
      const x1 = x0 + cellW;

      ex[0] = x0 + interpMu(v0, v1, threshold) * cellW;
      ey[0] = y0;
      ex[1] = x1;
      ey[1] = y0 + interpMu(v1, v2, threshold) * cellH;
      ex[2] = x0 + interpMu(v3, v2, threshold) * cellW;
      ey[2] = y1;
      ex[3] = x0;
      ey[3] = y0 + interpMu(v0, v3, threshold) * cellH;

      let segs = MS_SEGMENTS[mask];
      if (mask === 5 || mask === 10) {
        const center = (v0 + v1 + v2 + v3) * 0.25;
        if (center >= threshold) {
          segs = MS_SEGMENTS_SADDLE_CONNECTED[mask];
        }
      }

      for (let s = 0; s < segs.length; s++) {
        const [eA, eB] = segs[s];
        ctx.moveTo(ex[eA], ey[eA]);
        ctx.lineTo(ex[eB], ey[eB]);
      }
    }
  }

  ctx.stroke();
}

/**
 * Fill all Marching Squares interior polygons >= `threshold` in a single unified path pass
 * so translucent fills composite smoothly without inter-cell seams.
 */
export function fillIsocontour(
  ctx: CanvasRenderingContext2D,
  field: Float32Array,
  cols: number,
  rows: number,
  width: number,
  height: number,
  threshold: number
): void {
  const stride = cols + 1;
  const cellW = width / cols;
  const cellH = height / rows;

  const vx = new Float64Array(8);
  const vy = new Float64Array(8);

  ctx.beginPath();

  for (let cy = 0; cy < rows; cy++) {
    const row0 = cy * stride;
    const row1 = row0 + stride;
    const y0 = cy * cellH;
    const y1 = y0 + cellH;

    for (let cx = 0; cx < cols; cx++) {
      const v0 = field[row0 + cx];
      const v1 = field[row0 + cx + 1];
      const v2 = field[row1 + cx + 1];
      const v3 = field[row1 + cx];

      const mask =
        (v0 >= threshold ? 1 : 0) |
        (v1 >= threshold ? 2 : 0) |
        (v2 >= threshold ? 4 : 0) |
        (v3 >= threshold ? 8 : 0);

      if (mask === 0) continue;

      const x0 = cx * cellW;
      const x1 = x0 + cellW;

      if (mask === 15) {
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y0);
        ctx.lineTo(x1, y1);
        ctx.lineTo(x0, y1);
        ctx.closePath();
        continue;
      }

      // Corners 0..3
      vx[0] = x0;
      vy[0] = y0;
      vx[1] = x1;
      vy[1] = y0;
      vx[2] = x1;
      vy[2] = y1;
      vx[3] = x0;
      vy[3] = y1;

      // Interpolated edge points 4..7
      vx[4] = x0 + interpMu(v0, v1, threshold) * cellW;
      vy[4] = y0;
      vx[5] = x1;
      vy[5] = y0 + interpMu(v1, v2, threshold) * cellH;
      vx[6] = x0 + interpMu(v3, v2, threshold) * cellW;
      vy[6] = y1;
      vx[7] = x0;
      vy[7] = y0 + interpMu(v0, v3, threshold) * cellH;

      let polys = MS_FILL_POLYS[mask];
      if (mask === 5 || mask === 10) {
        const center = (v0 + v1 + v2 + v3) * 0.25;
        if (center >= threshold) {
          polys = MS_FILL_POLYS_SADDLE_CONNECTED[mask];
        }
      }

      for (let p = 0; p < polys.length; p++) {
        const poly = polys[p];
        ctx.moveTo(vx[poly[0]], vy[poly[0]]);
        for (let k = 1; k < poly.length; k++) {
          ctx.lineTo(vx[poly[k]], vy[poly[k]]);
        }
        ctx.closePath();
      }
    }
  }

  ctx.fill();
}

/**
 * Sample bilinear field value and central-difference gradient at pixel coordinates (x, y)
 * for rendering the 48px architectural gradient needle lattice.
 */
export function sampleFieldGradient(
  field: Float32Array,
  cols: number,
  rows: number,
  width: number,
  height: number,
  x: number,
  y: number
): { gx: number; gy: number; value: number } {
  const stride = cols + 1;
  const fx = (x / Math.max(1, width)) * cols;
  const fy = (y / Math.max(1, height)) * rows;
  const ix = Math.max(1, Math.min(cols - 1, Math.round(fx)));
  const iy = Math.max(1, Math.min(rows - 1, Math.round(fy)));

  const idx = iy * stride + ix;
  const value = field[idx];
  const gx = (field[idx + 1] - field[idx - 1]) * 0.5;
  const gy = (field[idx + stride] - field[idx - stride]) * 0.5;

  return { gx, gy, value };
}
