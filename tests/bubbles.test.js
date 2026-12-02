import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addBubbles, stepBubbles, MAX_BUBBLES } from '../public/js/bubbles.js';
import { seededRng, WORLD } from './helpers.js';

test('addBubbles adds a small burst at the point', () => {
  const b = [];
  const n = addBubbles(b, 300, 200, seededRng(1));
  assert.ok(n >= 5 && n <= 9, `added ${n}`);
  for (const q of b) assert.ok(Math.abs(q.x - 300) < 30 && Math.abs(q.y - 200) < 30);
});

test('bubbles rise and pop', () => {
  const b = [];
  addBubbles(b, 300, 300, seededRng(2));
  const y0 = Math.max(...b.map(q => q.y));
  for (let i = 0; i < 20; i++) stepBubbles(b, 0.05, WORLD);
  assert.ok(b.every(q => q.y < y0), 'every bubble has risen after 1 s');
  for (let i = 0; i < 300; i++) stepBubbles(b, 0.05, WORLD);
  assert.equal(b.length, 0, 'all popped within 15 s');
});

test('bubbles are capped', () => {
  const b = [];
  const rng = seededRng(3);
  for (let i = 0; i < 40; i++) addBubbles(b, 100, 100, rng);
  assert.equal(b.length, MAX_BUBBLES);
});
