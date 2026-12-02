// Creature definitions and movement. Pure logic, no drawing.
//
// World: { w, h, floorY } in CSS pixels.
// Swimmers: (x, y) is the sprite centre.
// Crawlers: (x, y) is the middle of the feet; y is always world.floorY.
// size  = sprite height as a fraction of sizeUnit(world) (= world height in
//         landscape, width in portrait: same pixel size either way)
// speed = fraction of world width per second
// aspect = sprite width / height (from the generated assets)

import { nearestPellet, eatPellet } from './feed.js';

export const MAX_DT = 0.1;

export const CREATURES = {
  bubblefish: { name: 'Bubblefish', facing: 'left',  kind: 'swimmer', size: 0.15, aspect: 1.26, speed: 0.060, style: 'fish' },
  clownfish:  { name: 'Clownfish',  facing: 'right', kind: 'swimmer', size: 0.14, aspect: 1.29, speed: 0.070, style: 'fish' },
  pufferfish: { name: 'Pufferfish', facing: 'left',  kind: 'swimmer', size: 0.15, aspect: 1.16, speed: 0.040, style: 'puffer' },
  swordfish:  { name: 'Swordfish',  facing: 'left',  kind: 'swimmer', size: 0.15, aspect: 1.86, speed: 0.140, style: 'sword' },
  stingray:   { name: 'Stingray',   facing: 'left',  kind: 'swimmer', size: 0.17, aspect: 1.65, speed: 0.050, style: 'ray' },
  seahorse:   { name: 'Seahorse',   facing: 'left',  kind: 'swimmer', size: 0.17, aspect: 0.53, speed: 0.025, style: 'seahorse' },
  crab:       { name: 'Crab',       facing: 'none',  kind: 'crawler', size: 0.10, aspect: 2.16, speed: 0.060, style: 'crab' },
  starfish:   { name: 'Starfish',   facing: 'none',  kind: 'crawler', size: 0.10, aspect: 1.13, speed: 0.008, style: 'starfish' },
};
for (const [id, d] of Object.entries(CREATURES)) {
  d.sprite = `assets/creatures/${id}.webp`;
  d.thumb = `assets/creatures/thumbs/${id}.webp`;
}

export const DEFAULT_TANK = { clownfish: 1, bubblefish: 1, pufferfish: 1, seahorse: 1, crab: 1, starfish: 1 };

// Per-style behaviour: rest seconds [min,max], how far a move goes
// (fraction of width; null = anywhere), bob amplitude (fraction of sprite height)
const STYLE = {
  fish:     { rest: [1, 4],     reach: null, bob: 0.04 },
  puffer:   { rest: [1.5, 4],   reach: 0.35, bob: 0.06 },
  sword:    { rest: [0.5, 2],   reach: null, bob: 0.02, long: true },
  ray:      { rest: [1, 3],     reach: null, bob: 0.05 },
  seahorse: { rest: [2, 5],     reach: 0.2,  bob: 0.08 },
  crab:     { rest: [0.5, 2.5], reach: 0.3,  bob: 0 },
  starfish: { rest: [3, 8],     reach: 0.15, bob: 0 },
};

const EAT_BOOST = 1.6;   // swim faster toward food
const ACCEL = 2.5;       // how quickly velocity follows the desired velocity
const ARRIVE = 0.12;     // slow down within this fraction of width
const TOP_MARGIN = 0.04; // keep swimmers this far below the top
const TURN_COOLDOWN = 0.7; // seconds before a creature may turn around again
const DART_SEC = 1.2;      // how long a tapped creature darts
const DART_BOOST = 2.5;    // dart speed vs normal

export function sizeUnit(world) {
  return Math.min(world.h, world.w);
}

export function dims(c, world) {
  const d = CREATURES[c.id];
  const h = d.size * sizeUnit(world);
  return { halfW: (h * d.aspect) / 2, halfH: h / 2 };
}

function bounds(c, world) {
  const { halfW, halfH } = dims(c, world);
  const d = CREATURES[c.id];
  let x0 = halfW, x1 = world.w - halfW;
  if (x0 > x1) x0 = x1 = world.w / 2;
  if (d.kind === 'crawler') return { x0, x1, y0: world.floorY, y1: world.floorY };
  let y0 = halfH + world.h * TOP_MARGIN, y1 = world.floorY - halfH * 0.5;
  if (y0 > y1) y0 = y1 = world.floorY / 2;
  return { x0, x1, y0, y1 };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const rand = (rng, a, b) => a + rng() * (b - a);

export function createCreature(id, world, rng) {
  if (!CREATURES[id]) throw new Error(`unknown creature ${id}`);
  const c = { id, x: 0, y: 0, vx: 0, vy: 0, flip: false, angle: 0,
    state: 'rest', target: null, timer: rand(rng, 0, 2), phase: rng() * Math.PI * 2,
    bob: 0, chomp: 0, spin: 0, turnCooldown: 0, wiggle: 0 };
  const b = bounds(c, world);
  c.x = rand(rng, b.x0, b.x1);
  c.y = rand(rng, b.y0, b.y1);
  c.flip = CREATURES[id].facing !== 'none' && rng() < 0.5;
  return c;
}

/** True when the creature is drawn facing right. */
export function facesRight(c) {
  const f = CREATURES[c.id].facing;
  if (f === 'none') return false;
  return (f === 'right') !== c.flip;
}

function pickTarget(c, world, rng) {
  const d = CREATURES[c.id], s = STYLE[d.style], b = bounds(c, world);
  let x;
  if (s.long) x = c.x < world.w / 2 ? rand(rng, (b.x0 + b.x1) / 2, b.x1) : rand(rng, b.x0, (b.x0 + b.x1) / 2);
  else if (s.reach) x = clamp(c.x + (rng() * 2 - 1) * s.reach * world.w, b.x0, b.x1);
  else x = rand(rng, b.x0, b.x1);
  let y = rand(rng, b.y0, b.y1);
  if (d.style === 'seahorse') y = clamp(c.y + (rng() * 2 - 1) * 0.15 * world.h, b.y0, b.y1);
  return { x, y };
}

/** Crawlers first, then swimmers top to bottom (lower ones drawn in front). */
export function drawOrder(creatures) {
  const crawl = creatures.filter(c => CREATURES[c.id].kind === 'crawler');
  const swim = creatures.filter(c => CREATURES[c.id].kind !== 'crawler').sort((a, b) => a.y - b.y);
  return [...crawl, ...swim];
}

/** Where the sprite's centre is drawn (crawlers stand on their feet). */
export function spriteCentre(c, world) {
  const { halfH } = dims(c, world);
  const y = CREATURES[c.id].kind === 'crawler' ? c.y - halfH * 0.84 : c.y;
  return { x: c.x, y: y + c.bob };
}

/** The creature drawn on top at (x, y), or null. */
export function hitTest(creatures, x, y, world) {
  const order = drawOrder(creatures);
  for (let i = order.length - 1; i >= 0; i--) {
    const c = order[i];
    const { halfW, halfH } = dims(c, world);
    const p = spriteCentre(c, world);
    if (Math.abs(x - p.x) < halfW * 0.85 && Math.abs(y - p.y) < halfH * 0.9) return c;
  }
  return null;
}

/** Tapped: swimmers turn around and dart off; crab scuttles away; starfish wiggles. */
export function startle(c, world, rng) {
  const d = CREATURES[c.id];
  if (d.style === 'starfish') { c.wiggle = 1; return; }
  const b = bounds(c, world);
  let dir;
  if (d.kind === 'crawler') {
    dir = c.x < world.w / 2 ? 1 : -1;            // toward the roomier side
  } else {
    c.flip = !c.flip;
    c.turnCooldown = DART_SEC + 0.3;
    dir = facesRight(c) ? 1 : -1;
  }
  const dist = world.w * (0.25 + rng() * 0.15);
  c.target = {
    x: clamp(c.x + dir * dist, b.x0, b.x1),
    y: d.kind === 'crawler' ? world.floorY : clamp(c.y + (rng() - 0.5) * 0.15 * world.h, b.y0, b.y1),
  };
  c.state = 'dart';
  c.timer = DART_SEC;
  c.vx = dir * d.speed * world.w * 1.5;
}

export function mouthPoint(c, world) {
  if (CREATURES[c.id].kind === 'crawler') return { x: c.x, y: c.y };
  const { halfW } = dims(c, world);
  return { x: c.x + (facesRight(c) ? 1 : -1) * halfW * 0.8, y: c.y };
}

export function stepCreature(c, dt, world, pellets, rng) {
  dt = Math.min(Math.max(dt, 0), MAX_DT);
  const d = CREATURES[c.id], s = STYLE[d.style];
  const crawler = d.kind === 'crawler';
  const { halfH } = dims(c, world);

  // food first
  // swimmers only chase pellets still in the water; crawlers only ones on the sand
  const food = pellets.length
    ? nearestPellet(pellets, c.x, c.y, crawler ? { floorOnly: true } : { sinkingOnly: true }) : null;
  const darting = c.state === 'dart';
  const wantsFood = food && !darting;
  const b0 = bounds(c, world);
  // a crawler can't walk past the screen edge, so aim for the closest spot it can reach
  const foodX = food ? (crawler ? clamp(food.x, b0.x0, b0.x1) : food.x) : 0;
  if (wantsFood) {
    c.state = 'eat';
    c.target = { x: foodX, y: crawler ? world.floorY : food.y };
  } else if (c.state === 'eat') {
    c.state = 'rest'; c.timer = rand(rng, 0.3, 1.2); c.target = null;
  }

  if (darting) {
    c.timer -= dt;
    if (c.timer <= 0) { c.state = 'rest'; c.timer = rand(rng, 0.5, 1.5); c.target = null; }
  }

  if (c.state === 'rest') {
    c.timer -= dt;
    if (c.timer <= 0) { c.state = 'move'; c.target = pickTarget(c, world, rng); }
  }

  // steer toward target (eases in/out), or drift to a stop
  const maxV = d.speed * world.w * (c.state === 'eat' ? EAT_BOOST : c.state === 'dart' ? DART_BOOST : 1);
  let dvx = 0, dvy = 0;
  if (c.target && c.state !== 'rest') {
    let tx, ty;
    if (c.state === 'eat') {
      // line the mouth up with the pellet, not the body centre
      const m = mouthPoint(c, world);
      tx = c.x + (c.target.x - m.x); ty = c.y + (c.target.y - m.y);
    } else { tx = c.target.x; ty = c.target.y; }
    const dx = tx - c.x, dy = crawler ? 0 : ty - c.y;
    const dist = Math.hypot(dx, dy);
    const slow = Math.min(1, dist / (ARRIVE * world.w));
    const v = maxV * Math.max(slow, c.state === 'eat' ? 0.85 : c.state === 'dart' ? 0.3 : 0);
    if (dist > 0.5) { dvx = (dx / dist) * v; dvy = (dy / dist) * v; }
    if ((c.state === 'move' || c.state === 'dart') && dist < Math.max(4, world.w * 0.01)) {
      c.state = 'rest'; c.timer = rand(rng, s.rest[0], s.rest[1]); c.target = null;
    }
  }
  const k = Math.min(1, ACCEL * dt);
  c.vx += (dvx - c.vx) * k;
  c.vy += (dvy - c.vy) * k;
  const sp = Math.hypot(c.vx, c.vy);
  if (sp > maxV) { c.vx *= maxV / sp; c.vy *= maxV / sp; }
  c.x += c.vx * dt;
  c.y += crawler ? 0 : c.vy * dt;
  clampToBounds(c, world, false);

  // eat when the mouth reaches the pellet
  if (c.state === 'eat' && food) {
    const m = mouthPoint(c, world);
    const reach = Math.max(8, halfH * 0.6);
    if (Math.hypot(m.x - foodX, crawler ? 0 : m.y - food.y) < reach) {
      eatPellet(pellets, food);
      c.chomp = 0.25;
    }
  }
  c.chomp = Math.max(0, c.chomp - dt);
  c.wiggle = Math.max(0, c.wiggle - dt);

  // looks: facing, tilt, bob
  c.phase += dt * (d.style === 'crab' ? 9 : 2);
  // Facing: chasing food -> face the pellet (with a dead zone around the body);
  // otherwise face the way it's clearly moving. A short cooldown stops
  // back-and-forth flipping (turning moves the mouth, which moves the aim).
  c.turnCooldown = Math.max(0, c.turnCooldown - dt);
  if (d.facing !== 'none') {
    let wantRight = null;
    const { halfW } = dims(c, world);
    if (c.state === 'dart') {
      // keep facing the way it turned
    } else if (c.state === 'eat' && c.target) {
      const dx = c.target.x - c.x;
      if (Math.abs(dx) > halfW * 0.4) wantRight = dx > 0;
    } else if (Math.abs(c.vx) > maxV * 0.15) {
      wantRight = c.vx > 0;
    }
    if (wantRight !== null && wantRight !== facesRight(c) && c.turnCooldown === 0) {
      c.flip = !c.flip;
      c.turnCooldown = TURN_COOLDOWN;
    }
  }
  if (d.style === 'seahorse' || crawler) {
    c.angle = 0;
    if (d.style === 'starfish') {
      c.spin += (rng() - 0.5) * dt * 0.2;
      c.spin = clamp(c.spin, -0.3, 0.3);
      c.angle = c.spin + Math.sin(c.phase * 12) * 0.3 * c.wiggle;
    }
  } else {
    const dir = facesRight(c) ? 1 : -1;
    const tilt = clamp((c.vy / Math.max(1, maxV)) * 0.35, -0.3, 0.3);
    c.angle = tilt * dir;
  }
  c.bob = Math.sin(c.phase) * s.bob * halfH * 2;
  if (d.style === 'crab') c.bob = c.state !== 'rest' ? Math.abs(Math.sin(c.phase)) * -halfH * 0.08 : 0;
}

/** Keep a creature (and its target) inside the current world, e.g. after rotate. */
export function clampToBounds(c, world, includeTarget = true) {
  const b = bounds(c, world);
  c.x = clamp(c.x, b.x0, b.x1);
  c.y = CREATURES[c.id].kind === 'crawler' ? world.floorY : clamp(c.y, b.y0, b.y1);
  if (includeTarget && c.target) {
    c.target = { x: clamp(c.target.x, b.x0, b.x1), y: clamp(c.target.y, b.y0, b.y1) };
  }
}
