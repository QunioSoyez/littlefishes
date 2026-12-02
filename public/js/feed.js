// Food pellets: drop near the top, sink with a little drift, settle on the
// sand and fade out if nothing eats them. Pure logic, no drawing.

export const MAX_PELLETS = 60;
export const FLOOR_FADE_SEC = 60;
const MAX_DT = 0.1;             // seconds; matches creatures.js
const SINK = 0.07;              // fraction of world height per second
const DRIFT = 0.012;            // fraction of world width per second
const SPREAD = 0.12;            // drop spread, fraction of width

/** Drop 8-12 pellets (fewer if at the cap). Returns how many were added. */
export function addPellets(pellets, world, rng, nearX) {
  const want = 8 + Math.floor(rng() * 5);
  const n = Math.max(0, Math.min(want, MAX_PELLETS - pellets.length));
  const cx = nearX ?? world.w * (0.15 + rng() * 0.7);
  for (let i = 0; i < n; i++) {
    pellets.push({
      x: clamp(cx + (rng() - 0.5) * world.w * SPREAD, 0, world.w),
      y: rng() * world.h * 0.05,
      vy: SINK * (0.8 + rng() * 0.4),
      phase: rng() * Math.PI * 2,
      onFloor: false,
      age: 0,
      floorAge: 0,
    });
  }
  return n;
}

/** Move pellets; settle on the floor; remove ones that faded. */
export function stepPellets(pellets, dt, world) {
  dt = Math.min(dt, MAX_DT);
  for (let i = pellets.length - 1; i >= 0; i--) {
    const p = pellets[i];
    p.age += dt;
    if (p.onFloor) {
      p.floorAge += dt;
      if (p.floorAge >= FLOOR_FADE_SEC) pellets.splice(i, 1);
      continue;
    }
    p.y += p.vy * world.h * dt;
    p.x = clamp(p.x + Math.sin(p.age * 2 + p.phase) * DRIFT * world.w * dt, 0, world.w);
    if (p.y >= world.floorY) {
      p.y = world.floorY;
      p.onFloor = true;
    }
  }
}

export function nearestPellet(pellets, x, y, { floorOnly = false, sinkingOnly = false } = {}) {
  let best = null, bestD = Infinity;
  for (const p of pellets) {
    if (floorOnly && !p.onFloor) continue;
    if (sinkingOnly && p.onFloor) continue;
    const d = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

export function eatPellet(pellets, p) {
  const i = pellets.indexOf(p);
  if (i >= 0) pellets.splice(i, 1);
}

/** After a resize/rotate: keep pellets on screen and on the floor. */
export function clampPellets(pellets, world) {
  for (const p of pellets) {
    p.x = clamp(p.x, 0, world.w);
    if (p.onFloor || p.y > world.floorY) { p.y = world.floorY; p.onFloor = true; }
  }
}

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
