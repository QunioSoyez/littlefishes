import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SOUNDS, pickReaction, createSound } from '../public/js/sound.js';
import { seededRng } from './helpers.js';

// A stand-in for the browser's AudioContext that records what gets played.
function fakeCtx() {
  const ctx = {
    state: 'running', currentTime: 0, destination: {}, sources: [],
    createGain() {
      return { gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {} },
        connect() { return this; } };
    },
    createBufferSource() {
      const s = { buffer: null, loop: false, loopStart: 0, loopEnd: 0, playbackRate: { value: 1 },
        started: false, stopped: false, onended: null,
        connect() { return this; }, start() { s.started = true; }, stop() { s.stopped = true; s.onended?.(); } };
      ctx.sources.push(s);
      return s;
    },
    decodeAudioData: async ab => ({ duration: 40, url: ab.url }),
    resume: async () => { ctx.state = 'running'; },
    suspend: async () => { ctx.state = 'suspended'; },
  };
  return ctx;
}
const okFetch = async url => ({ ok: true, arrayBuffer: async () => ({ url }) });
function make(opts = {}) {
  const ctx = fakeCtx();
  const snd = createSound({ makeContext: () => ctx, fetchFn: okFetch, ...opts });
  return { ctx, snd };
}
const playing = (ctx, url) => ctx.sources.filter(s => s.started && !s.stopped && s.buffer?.url === url);

test('pickReaction stays in range', () => {
  const rng = seededRng(3);
  for (let i = 0; i < 1000; i++) {
    const { index, rate } = pickReaction(rng, 3);
    assert.ok(Number.isInteger(index) && index >= 0 && index < 3, String(index));
    assert.ok(rate >= 0.9 && rate <= 1.1, String(rate));
  }
});

test('nothing plays before unlock', () => {
  const { ctx, snd } = make();
  snd.setOcean(true);
  snd.playFeed();
  snd.playReaction(seededRng(1));
  assert.equal(ctx.sources.length, 0);
});

test('ocean starts looping after unlock and follows the switch', async () => {
  const { ctx, snd } = make();
  await snd.unlock();
  const [o] = playing(ctx, SOUNDS.ocean);
  assert.ok(o, 'ocean playing');
  assert.equal(o.loop, true);
  snd.setOcean(false);
  assert.equal(playing(ctx, SOUNDS.ocean).length, 0);
  snd.setOcean(true);
  assert.equal(playing(ctx, SOUNDS.ocean).length, 1);
  await snd.unlock(); // second unlock must not start a second ocean
  assert.equal(playing(ctx, SOUNDS.ocean).length, 1);
});

test('ocean off at start stays quiet after unlock', async () => {
  const { ctx, snd } = make({ ocean: false });
  await snd.unlock();
  assert.equal(playing(ctx, SOUNDS.ocean).length, 0);
});

test('effects play after unlock, with reaction pitch varied', async () => {
  const { ctx, snd } = make({ ocean: false });
  await snd.unlock();
  snd.playFeed();
  assert.equal(playing(ctx, SOUNDS.feed).length, 1);
  snd.playReaction(seededRng(2));
  const r = ctx.sources.at(-1);
  assert.ok(SOUNDS.react.includes(r.buffer.url));
  assert.ok(r.playbackRate.value >= 0.9 && r.playbackRate.value <= 1.1);
});

test('effects off -> no effect sounds', async () => {
  const { ctx, snd } = make({ ocean: false, effects: false });
  await snd.unlock();
  snd.playFeed(); snd.playReaction(seededRng(1));
  assert.equal(ctx.sources.length, 0);
  snd.setEffects(true);
  snd.playFeed();
  assert.equal(ctx.sources.length, 1);
});

test('a failed file is silent and the rest still works', async () => {
  const ctx = fakeCtx();
  const fetchFn = async url => {
    if (url === SOUNDS.feed) throw new Error('offline');
    if (url === SOUNDS.react[0]) return { ok: false, arrayBuffer: async () => ({ url }) };
    return okFetch(url);
  };
  const snd = createSound({ makeContext: () => ctx, fetchFn });
  await snd.unlock();
  assert.doesNotThrow(() => snd.playFeed());
  assert.equal(playing(ctx, SOUNDS.feed).length, 0);
  assert.equal(playing(ctx, SOUNDS.ocean).length, 1);
  const rng = seededRng(5);
  for (let i = 0; i < 20; i++) snd.playReaction(rng);
  assert.ok(ctx.sources.every(s => s.buffer.url !== SOUNDS.react[0]));
});

test('no audio support -> everything is a silent no-op', async () => {
  const snd = createSound({ makeContext: () => { throw new Error('no AudioContext'); }, fetchFn: okFetch });
  await snd.unlock();
  assert.doesNotThrow(() => { snd.playFeed(); snd.playReaction(seededRng(1)); snd.setOcean(true); });
});

test('at most 6 effect voices at once', async () => {
  const { ctx, snd } = make({ ocean: false });
  await snd.unlock();
  const rng = seededRng(4);
  for (let i = 0; i < 10; i++) snd.playReaction(rng);
  assert.equal(ctx.sources.length, 6);
  ctx.sources[0].onended(); // one finishes -> room for one more
  snd.playFeed();
  assert.equal(ctx.sources.length, 7);
});

test('unlock resumes a suspended context', async () => {
  const { ctx, snd } = make();
  await snd.unlock();
  ctx.state = 'suspended';
  await snd.unlock();
  assert.equal(ctx.state, 'running');
});

test('unlock resumes an iOS "interrupted" context too', async () => {
  const { ctx, snd } = make();
  await snd.unlock();
  ctx.state = 'interrupted';
  await snd.unlock();
  assert.equal(ctx.state, 'running');
});

test('effects are dropped (not queued) while audio is paused', async () => {
  const { ctx, snd } = make({ ocean: false });
  await snd.unlock();
  ctx.state = 'suspended';
  for (let i = 0; i < 5; i++) snd.playReaction(seededRng(i + 1));
  snd.playFeed();
  assert.equal(ctx.sources.length, 0);
});

test('ocean loops the whole crossfaded file (no loop-point trim)', async () => {
  const { ctx, snd } = make();
  await snd.unlock();
  const [o] = playing(ctx, SOUNDS.ocean);
  assert.equal(o.loopStart, 0);
  assert.equal(o.loopEnd, 0);
});
