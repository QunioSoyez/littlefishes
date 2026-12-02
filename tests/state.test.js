import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_CREATURES, STORAGE_KEY, defaultState, loadState, saveState,
  addCreature, removeCreature, totalCreatures } from '../public/js/state.js';
import { DEFAULT_TANK } from '../public/js/creatures.js';

function memStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m };
}

test('defaults on empty storage', () => {
  const s = loadState(memStorage());
  assert.deepEqual(s, defaultState());
  assert.equal(s.version, 1);
  assert.deepEqual(s.tank, DEFAULT_TANK);
  assert.equal(s.backgroundId, 'reef');
  assert.equal(s.foregroundId, 'reef-coral');
});

test('defaultState returns a fresh copy each time', () => {
  const a = defaultState(); a.tank.crab = 9;
  assert.equal(defaultState().tank.crab, 1);
});

test('loadState handles garbage', () => {
  const bad = ['not json', '"a string"', 'null', '[]', '{"version":0,"tank":{}}',
    '{"version":1,"tank":"x"}'];
  for (const raw of bad) {
    assert.deepEqual(loadState(memStorage({ [STORAGE_KEY]: raw })), defaultState(), raw);
  }
  const mixed = loadState(memStorage({ [STORAGE_KEY]: JSON.stringify({
    version: 1, tank: { crab: 2, kraken: 3, clownfish: -4, seahorse: 2.7, starfish: 'lots' },
    backgroundId: 42, foregroundId: null }) }));
  assert.deepEqual(mixed.tank, { crab: 2, seahorse: 2 });
  assert.equal(mixed.backgroundId, 'reef');
  assert.equal(mixed.foregroundId, null, 'null = no foreground is valid');
});

test('loadState trims a tank over the cap', () => {
  const s = loadState(memStorage({ [STORAGE_KEY]: JSON.stringify({
    version: 1, tank: { clownfish: 20, crab: 5 }, backgroundId: 'reef', foregroundId: 'reef-coral' }) }));
  assert.equal(totalCreatures(s), MAX_CREATURES);
});

test('a throwing storage does not crash', () => {
  const boom = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('full'); } };
  assert.deepEqual(loadState(boom), defaultState());
  assert.doesNotThrow(() => saveState(boom, defaultState()));
});

test('addCreature stops at 15', () => {
  const s = defaultState();
  assert.equal(MAX_CREATURES, 15);
  while (totalCreatures(s) < 15) assert.equal(addCreature(s, 'clownfish'), true);
  assert.equal(addCreature(s, 'crab'), false);
  assert.equal(totalCreatures(s), 15);
  assert.equal(addCreature(defaultState(), 'kraken'), false);
});

test('removeCreature never below 0', () => {
  const s = defaultState();
  assert.equal(removeCreature(s, 'crab'), true);
  assert.equal(s.tank.crab ?? 0, 0);
  assert.equal(removeCreature(s, 'crab'), false);
  assert.equal(removeCreature(s, 'swordfish'), false);
});

test('round-trip save/load', () => {
  const st = memStorage();
  const s = defaultState();
  addCreature(s, 'swordfish');
  s.backgroundId = 'up:123';
  s.foregroundId = null;
  saveState(st, s);
  assert.deepEqual(loadState(st), s);
});

test('sound settings default on', () => {
  const s = defaultState();
  assert.equal(s.soundOcean, true);
  assert.equal(s.soundEffects, true);
});

test('sound settings survive a save/load', () => {
  const st = memStorage();
  const s = defaultState();
  s.soundOcean = false; s.soundEffects = false;
  saveState(st, s);
  const back = loadState(st);
  assert.equal(back.soundOcean, false);
  assert.equal(back.soundEffects, false);
});

test('old or bad sound values fall back to on', () => {
  const old = loadState(memStorage({ [STORAGE_KEY]: JSON.stringify({
    version: 1, tank: { crab: 2 }, backgroundId: 'up:7', foregroundId: null }) }));
  assert.equal(old.soundOcean, true);
  assert.equal(old.soundEffects, true);
  assert.deepEqual(old.tank, { crab: 2 });
  assert.equal(old.backgroundId, 'up:7');
  for (const bad of ['no', 0, null, 1]) {
    const s = loadState(memStorage({ [STORAGE_KEY]: JSON.stringify({
      version: 1, tank: {}, soundOcean: bad, soundEffects: bad }) }));
    assert.equal(s.soundOcean, true, String(bad));
    assert.equal(s.soundEffects, true, String(bad));
  }
});
