import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CREATURES, DEFAULT_TANK, MAX_DT, createCreature, stepCreature,
  clampToBounds, facesRight, dims } from '../public/js/creatures.js';
import { addPellets, stepPellets } from '../public/js/feed.js';
import { seededRng, WORLD } from './helpers.js';

const SWIMMERS = ['bubblefish', 'clownfish', 'pufferfish', 'swordfish', 'stingray', 'seahorse'];

test('preset list and default tank match the spec', () => {
  assert.deepEqual(Object.keys(CREATURES).sort(),
    ['bubblefish', 'clownfish', 'crab', 'pufferfish', 'seahorse', 'starfish', 'stingray', 'swordfish']);
  assert.deepEqual(DEFAULT_TANK,
    { clownfish: 1, bubblefish: 1, pufferfish: 1, seahorse: 1, crab: 1, starfish: 1 });
  for (const id of SWIMMERS) assert.equal(CREATURES[id].kind, 'swimmer');
  assert.equal(CREATURES.crab.kind, 'crawler');
  assert.equal(CREATURES.starfish.kind, 'crawler');
  assert.equal(CREATURES.clownfish.facing, 'right');
  assert.equal(CREATURES.crab.facing, 'none');
});

test('swimmer stays in water', () => {
  const rng = seededRng(11);
  for (const id of SWIMMERS) {
    const c = createCreature(id, WORLD, rng);
    for (let i = 0; i < 10000; i++) {
      stepCreature(c, 1 / 30, WORLD, [], rng);
      assert.ok(c.y > 0 && c.y < WORLD.floorY, `${id} y=${c.y}`);
      assert.ok(c.x >= 0 && c.x <= WORLD.w, `${id} x=${c.x}`);
    }
  }
});

test('crawler stays on floor', () => {
  const rng = seededRng(12);
  for (const id of ['crab', 'starfish']) {
    const c = createCreature(id, WORLD, rng);
    for (let i = 0; i < 5000; i++) {
      stepCreature(c, 1 / 30, WORLD, [], rng);
      assert.equal(c.y, WORLD.floorY);
      assert.ok(c.x >= 0 && c.x <= WORLD.w);
    }
  }
});

test('swimmer actually moves around', () => {
  const rng = seededRng(13);
  const c = createCreature('clownfish', WORLD, rng);
  const xs = [];
  for (let i = 0; i < 30 * 60; i++) { stepCreature(c, 1 / 30, WORLD, [], rng); xs.push(c.x); }
  assert.ok(Math.max(...xs) - Math.min(...xs) > WORLD.w * 0.2);
});

test('swimmer flips toward travel', () => {
  for (const id of ['clownfish', 'bubblefish']) { // natural right and natural left
    const rng = seededRng(14);
    const c = createCreature(id, WORLD, rng);
    c.x = 100; c.y = 150; c.vx = 0; c.vy = 0;
    c.state = 'move'; c.target = { x: 800, y: 150 };
    for (let i = 0; i < 20; i++) stepCreature(c, 1 / 30, WORLD, [], rng);
    assert.equal(facesRight(c), true, id);
    c.target = { x: 50, y: 150 };
    for (let i = 0; i < 90; i++) stepCreature(c, 1 / 30, WORLD, [], rng);
    assert.equal(facesRight(c), false, id);
  }
});

test('crab never flips, seahorse angle stays 0', () => {
  const rng = seededRng(15);
  const crab = createCreature('crab', WORLD, rng);
  const sh = createCreature('seahorse', WORLD, rng);
  for (let i = 0; i < 3000; i++) {
    stepCreature(crab, 1 / 30, WORLD, [], rng);
    stepCreature(sh, 1 / 30, WORLD, [], rng);
    assert.equal(crab.flip, false);
    assert.equal(crab.angle, 0);
    assert.equal(sh.angle, 0);
  }
});

test('swimmer chases nearest pellet and eats it', () => {
  const rng = seededRng(16);
  const c = createCreature('clownfish', WORLD, rng);
  const pellets = [{ x: 600, y: 120, vy: 0, phase: 0, onFloor: false, age: 0, floorAge: 0 }];
  c.x = 200; c.y = 200;
  stepCreature(c, 1 / 30, WORLD, pellets, rng);
  assert.equal(c.state, 'eat');
  for (let i = 0; i < 30 * 20 && pellets.length; i++) stepCreature(c, 1 / 30, WORLD, pellets, rng);
  assert.equal(pellets.length, 0, 'pellet eaten');
  stepCreature(c, 1 / 30, WORLD, pellets, rng);
  assert.notEqual(c.state, 'eat');
});

test('swimmers ignore floor pellets; crawlers go for them', () => {
  const rng = seededRng(17);
  const fish = createCreature('clownfish', WORLD, rng);
  const crab = createCreature('crab', WORLD, rng);
  const pellets = [{ x: 700, y: WORLD.floorY, vy: 0, phase: 0, onFloor: true, age: 0, floorAge: 0 }];
  crab.x = 200;
  stepCreature(fish, 1 / 30, WORLD, pellets, rng);
  assert.notEqual(fish.state, 'eat');
  for (let i = 0; i < 30 * 60 && pellets.length; i++) stepCreature(crab, 1 / 30, WORLD, pellets, rng);
  assert.equal(pellets.length, 0, 'crab ate the floor pellet');
});

test('a tank of fish clears a feeding', () => {
  const rng = seededRng(18);
  const fish = ['clownfish', 'bubblefish', 'pufferfish', 'swordfish'].map(id => createCreature(id, WORLD, rng));
  const pellets = [];
  while (pellets.length < 12) addPellets(pellets, WORLD, rng);
  pellets.length = 12;
  for (let i = 0; i < 30 * 30; i++) {
    stepPellets(pellets, 1 / 30, WORLD);
    for (const f of fish) stepCreature(f, 1 / 30, WORLD, pellets, rng);
  }
  const eaten = 12 - pellets.length;
  assert.ok(pellets.every(p => p.onFloor), 'nothing left sinking');
  assert.ok(eaten >= 6, `fish ate ${eaten}`);
});

test('step with huge dt is clamped', () => {
  const rng = seededRng(19);
  const c = createCreature('swordfish', WORLD, rng);
  c.state = 'move'; c.target = { x: WORLD.w - 50, y: 100 }; c.x = 100; c.y = 100;
  c.vx = CREATURES.swordfish.speed * WORLD.w; c.vy = 0;
  const x0 = c.x;
  stepCreature(c, 3600, WORLD, [], rng);
  const maxMove = CREATURES.swordfish.speed * 1.6 * WORLD.w * MAX_DT * 1.01;
  assert.ok(Math.abs(c.x - x0) <= maxMove, `moved ${c.x - x0}`);
});

test('clampToBounds after resize', () => {
  const rng = seededRng(20);
  const fish = createCreature('stingray', WORLD, rng);
  const crab = createCreature('crab', WORLD, rng);
  fish.x = 880; fish.y = 300; crab.x = 880;
  const small = { w: 412, h: 915, floorY: 760 };
  clampToBounds(fish, small);
  clampToBounds(crab, small);
  assert.ok(fish.x <= small.w && fish.y < small.floorY);
  assert.ok(crab.x <= small.w);
  assert.equal(crab.y, small.floorY);
  assert.ok(fish.target === null || fish.target.x <= small.w);
});

test('portrait screens keep creatures a sensible size', () => {
  const portrait = { w: 412, h: 915, floorY: 800 };
  const rng = seededRng(21);
  for (const id of Object.keys(CREATURES)) {
    const c = createCreature(id, portrait, rng);
    const { halfW } = dims(c, portrait);
    assert.ok(halfW * 2 < portrait.w * 0.5, `${id} is ${Math.round(halfW * 2)}px wide`);
  }
});

test('a fish chasing food does not flip back and forth', () => {
  for (const seed of [31, 32, 33, 34, 35]) {
    const rng = seededRng(seed);
    for (const id of ['clownfish', 'bubblefish', 'swordfish', 'pufferfish', 'stingray']) {
      const c = createCreature(id, WORLD, rng);
      const pellets = [];
      addPellets(pellets, WORLD, rng, c.x);   // food right on top of the fish
      let flips = 0, last = c.flip;
      for (let i = 0; i < 30 * 15; i++) {
        stepPellets(pellets, 1 / 30, WORLD);
        stepCreature(c, 1 / 30, WORLD, pellets, rng);
        if (c.flip !== last) { flips++; last = c.flip; }
      }
      // ~10 pellets: turning at most about once per pellet is fine; jitter is dozens
      assert.ok(flips <= 12, `${id} seed ${seed} flipped ${flips} times in 15 s`);
    }
  }
});

// ---- tap reactions -------------------------------------------------------
import { hitTest, startle, drawOrder, mouthPoint } from '../public/js/creatures.js';

test('hitTest finds the creature under the finger, or nothing', () => {
  const rng = seededRng(40);
  const a = createCreature('clownfish', WORLD, rng); a.x = 200; a.y = 150;
  const b = createCreature('bubblefish', WORLD, rng); b.x = 600; b.y = 150;
  assert.equal(hitTest([a, b], 205, 152, WORLD), a);
  assert.equal(hitTest([a, b], 600, 150, WORLD), b);
  assert.equal(hitTest([a, b], 400, 150, WORLD), null);
});

test('hitTest picks the one drawn on top', () => {
  const rng = seededRng(41);
  const back = createCreature('clownfish', WORLD, rng); back.x = 300; back.y = 150;
  const front = createCreature('bubblefish', WORLD, rng); front.x = 300; front.y = 160;
  const order = drawOrder([front, back]);
  assert.equal(order[order.length - 1], front, 'lower swimmer drawn last');
  assert.equal(hitTest([front, back], 300, 155, WORLD), front);
});

test('hitTest finds a crawler on the sand', () => {
  const rng = seededRng(42);
  const crab = createCreature('crab', WORLD, rng); crab.x = 400;
  const { halfH } = dims(crab, WORLD);
  assert.equal(hitTest([crab], 400, WORLD.floorY - halfH, WORLD), crab);
});

test('tapped fish turns around and darts the other way', () => {
  for (const id of ['clownfish', 'bubblefish', 'swordfish', 'seahorse']) {
    const rng = seededRng(43);
    const c = createCreature(id, WORLD, rng);
    c.x = WORLD.w / 2; c.y = 150; c.state = 'rest'; c.timer = 5; c.turnCooldown = 0.5;
    const wasRight = facesRight(c);
    startle(c, WORLD, rng);
    assert.equal(facesRight(c), !wasRight, `${id} turned around (even during turn cooldown)`);
    assert.equal(c.state, 'dart');
    const x0 = c.x;
    for (let i = 0; i < 15; i++) stepCreature(c, 1 / 30, WORLD, [], rng);
    const moved = c.x - x0;
    assert.ok(wasRight ? moved < -5 : moved > 5, `${id} darted the new way (moved ${moved.toFixed(1)})`);
    assert.equal(facesRight(c), !wasRight, `${id} kept facing while darting`);
  }
});

test('a dart is fast and then settles back to normal', () => {
  const rng = seededRng(44);
  const c = createCreature('clownfish', WORLD, rng);
  c.x = WORLD.w / 2; c.y = 150;
  startle(c, WORLD, rng);
  let top = 0;
  for (let i = 0; i < 30 * 4; i++) { stepCreature(c, 1 / 30, WORLD, [], rng); top = Math.max(top, Math.hypot(c.vx, c.vy)); }
  assert.ok(top > CREATURES.clownfish.speed * WORLD.w * 1.5, 'faster than normal swimming');
  assert.notEqual(c.state, 'dart', 'dart finished');
});

test('a darting fish ignores food until it settles, then eats', () => {
  const rng = seededRng(45);
  const c = createCreature('clownfish', WORLD, rng);
  c.x = WORLD.w / 2; c.y = 150;
  startle(c, WORLD, rng);
  const pellets = [{ x: c.x, y: 150, vy: 0, phase: 0, onFloor: false, age: 0, floorAge: 0 }];
  stepCreature(c, 1 / 30, WORLD, pellets, rng);
  assert.equal(c.state, 'dart');
  for (let i = 0; i < 30 * 10 && pellets.length; i++) stepCreature(c, 1 / 30, WORLD, pellets, rng);
  assert.equal(pellets.length, 0);
});

test('tapped crab scuttles away without flipping; starfish wiggles', () => {
  const rng = seededRng(46);
  const crab = createCreature('crab', WORLD, rng); crab.x = WORLD.w / 2;
  startle(crab, WORLD, rng);
  const x0 = crab.x;
  for (let i = 0; i < 30; i++) stepCreature(crab, 1 / 30, WORLD, [], rng);
  assert.equal(crab.flip, false);
  assert.ok(Math.abs(crab.x - x0) > WORLD.w * 0.05, 'crab moved');
  assert.equal(crab.y, WORLD.floorY);
  const star = createCreature('starfish', WORLD, rng);
  startle(star, WORLD, rng);
  assert.ok(star.wiggle > 0);
});

test('mouthPoint is on the facing side', () => {
  const rng = seededRng(47);
  const c = createCreature('clownfish', WORLD, rng); c.x = 300; c.y = 150;
  c.flip = false; // clownfish naturally faces right
  assert.ok(mouthPoint(c, WORLD).x > 300);
  c.flip = true;
  assert.ok(mouthPoint(c, WORLD).x < 300);
});

// ---- final review fixes ----------------------------------------------------
test('review #1: fish go for falling food even when a sand pellet is nearer', () => {
  const rng = seededRng(60);
  const c = createCreature('clownfish', WORLD, rng);
  c.x = 400; c.y = WORLD.floorY - 40;
  const pellets = [
    { x: 410, y: WORLD.floorY, vy: 0, phase: 0, onFloor: true, age: 0, floorAge: 0 },
    { x: 600, y: 40, vy: 0.07, phase: 0, onFloor: false, age: 0, floorAge: 0 },
  ];
  stepCreature(c, 1 / 30, WORLD, pellets, rng);
  assert.equal(c.state, 'eat');
  assert.equal(c.target.x, 600);
});

test('review #2: a crawler can eat a pellet that landed right by the edge', () => {
  const world = { w: 800, h: 400, floorY: 330 };
  for (const x of [2, 798]) {
    const rng = seededRng(61);
    const crab = createCreature('crab', world, rng);
    crab.x = 400;
    const pellets = [{ x, y: world.floorY, vy: 0, phase: 0, onFloor: true, age: 0, floorAge: 0 }];
    for (let i = 0; i < 30 * 30 && pellets.length; i++) stepCreature(crab, 1 / 30, world, pellets, rng);
    assert.equal(pellets.length, 0, `pellet at x=${x} eaten`);
    stepCreature(crab, 1 / 30, world, pellets, rng);
    assert.notEqual(crab.state, 'eat', 'stops chasing once it is gone');
  }
});
