import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addPellets, stepPellets, nearestPellet, eatPellet, clampPellets,
  MAX_PELLETS, FLOOR_FADE_SEC } from '../public/js/feed.js';
import { seededRng, WORLD } from './helpers.js';

test('addPellets adds 8-12 near the top', () => {
  const rng = seededRng(3);
  for (let i = 0; i < 50; i++) {
    const p = [];
    const n = addPellets(p, WORLD, rng);
    assert.ok(n >= 8 && n <= 12, `added ${n}`);
    assert.equal(p.length, n);
    for (const q of p) {
      assert.ok(q.y < WORLD.h * 0.1);
      assert.ok(q.x >= 0 && q.x <= WORLD.w);
      assert.equal(q.onFloor, false);
    }
  }
});

test('addPellets drops near the given x', () => {
  const p = [];
  addPellets(p, WORLD, seededRng(4), 200);
  for (const q of p) assert.ok(Math.abs(q.x - 200) < WORLD.w * 0.1);
});

test('addPellets respects cap', () => {
  const p = [];
  const rng = seededRng(5);
  for (let i = 0; i < 20; i++) addPellets(p, WORLD, rng);
  assert.equal(p.length, MAX_PELLETS);
  assert.equal(addPellets(p, WORLD, rng), 0);
});

test('pellets settle on floor', () => {
  const p = [];
  addPellets(p, WORLD, seededRng(6));
  for (let i = 0; i < 400; i++) stepPellets(p, 0.05, WORLD);
  assert.ok(p.length > 0);
  for (const q of p) {
    assert.equal(q.onFloor, true);
    assert.equal(q.y, WORLD.floorY);
  }
});

test('floor pellets removed after 60 s', () => {
  const p = [];
  addPellets(p, WORLD, seededRng(7));
  let t = 0;
  while (!p.every(q => q.onFloor)) { stepPellets(p, 0.05, WORLD); t += 0.05; }
  for (let s = 0; s < (FLOOR_FADE_SEC - 1) / 0.05; s++) stepPellets(p, 0.05, WORLD);
  assert.ok(p.length > 0, 'still there just before 60 s');
  for (let s = 0; s < 2 / 0.05; s++) stepPellets(p, 0.05, WORLD);
  assert.equal(p.length, 0);
});

test('huge dt does not teleport pellets', () => {
  const p = [];
  addPellets(p, WORLD, seededRng(8));
  const y0 = p.map(q => q.y);
  stepPellets(p, 3600, WORLD);
  p.forEach((q, i) => assert.ok(q.y - y0[i] < WORLD.h * 0.05));
});

test('nearestPellet finds closest; floorOnly ignores sinking pellets', () => {
  const p = [
    { x: 100, y: 100, onFloor: false },
    { x: 500, y: WORLD.floorY, onFloor: true },
  ];
  assert.equal(nearestPellet(p, 110, 110), p[0]);
  assert.equal(nearestPellet(p, 110, 110, { floorOnly: true }), p[1]);
  assert.equal(nearestPellet([], 0, 0), null);
});

test('eatPellet removes it', () => {
  const p = [{ x: 1, y: 1 }, { x: 2, y: 2 }];
  const target = p[0];
  eatPellet(p, target);
  assert.equal(p.length, 1);
  assert.ok(!p.includes(target));
  eatPellet(p, target); // already gone: no error
  assert.equal(p.length, 1);
});

test('clampPellets after resize keeps pellets inside and floor pellets on the floor', () => {
  const p = [
    { x: 880, y: 200, onFloor: false },
    { x: 400, y: 330, onFloor: true },
  ];
  const small = { w: 400, h: 800, floorY: 700 };
  clampPellets(p, small);
  assert.ok(p[0].x <= small.w);
  assert.equal(p[1].y, small.floorY);
});

test('nearestPellet sinkingOnly ignores pellets on the sand', () => {
  const p = [{ x: 100, y: WORLD.floorY, onFloor: true }, { x: 800, y: 50, onFloor: false }];
  assert.equal(nearestPellet(p, 100, WORLD.floorY - 10, { sinkingOnly: true }), p[1]);
});
