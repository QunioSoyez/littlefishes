// Bubbles a creature blows when tapped: rise, wobble, grow a little, pop.

export const MAX_BUBBLES = 80;
const MAX_DT = 0.1;

export function addBubbles(bubbles, x, y, rng, scale = 1) {
  const want = 5 + Math.floor(rng() * 5);
  const n = Math.max(0, Math.min(want, MAX_BUBBLES - bubbles.length));
  for (let i = 0; i < n; i++) {
    bubbles.push({
      x: x + (rng() - 0.5) * 16 * scale,
      y: y + (rng() - 0.5) * 12 * scale,
      r: (2 + rng() * 4) * scale,
      rise: (40 + rng() * 40) * scale,     // px per second
      delay: i * 0.08 + rng() * 0.1,       // puff out one after another
      phase: rng() * Math.PI * 2,
      age: 0,
      life: 2.5 + rng() * 2.5,
    });
  }
  return n;
}

export function stepBubbles(bubbles, dt, world) {
  dt = Math.min(dt, MAX_DT);
  for (let i = bubbles.length - 1; i >= 0; i--) {
    const b = bubbles[i];
    if (b.delay > 0) { b.delay -= dt; continue; }
    b.age += dt;
    b.y -= b.rise * dt;
    b.x += Math.sin(b.age * 4 + b.phase) * 12 * dt;
    b.r *= 1 + 0.08 * dt;
    if (b.age >= b.life || b.y < -b.r) bubbles.splice(i, 1);
  }
}
