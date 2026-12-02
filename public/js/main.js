// littlefishes: wires state, creatures, feeding and the renderer together.

import { CREATURES, MAX_DT, createCreature, stepCreature, clampToBounds,
  hitTest, startle, mouthPoint, sizeUnit } from './creatures.js';
import { addBubbles, stepBubbles } from './bubbles.js';
import { addPellets, stepPellets, clampPellets } from './feed.js';
import { loadState, saveState } from './state.js';
import { findBackground, findForeground, DEFAULT_FLOOR_Y, BACKGROUNDS } from './scenes.js';
import { createScene } from './scene.js';
import { isUploadId, getUploadImage } from './uploads.js';
import { initUI } from './ui.js';
import { keepAwake } from './wakelock.js';
import { createSound } from './sound.js';

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('tank');
const scene = createScene(canvas, { driftEverySec: Number(params.get('drift')) || 600 });
const world = scene.world;
const rng = Math.random;

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`could not load ${src}`));
    img.src = src;
  });
}

export const app = {
  state: loadState(localStorage),
  creatures: [],
  pellets: [],
  bubbles: [],
  sprites: {},
  // hooks the UI/uploads can replace to resolve custom ("up:") pictures
  resolveBackground: async id => {
    if (isUploadId(id)) return { img: await getUploadImage(id), floorY: DEFAULT_FLOOR_Y };
    const b = findBackground(id) ?? BACKGROUNDS[0];
    return { img: await loadImage(b.src), floorY: b.floorY };
  },
  resolveForeground: async id => {
    if (isUploadId(id)) return getUploadImage(id);
    const f = id ? findForeground(id) : null;
    return f ? loadImage(f.src) : null;
  },

  save() { saveState(localStorage, app.state); },

  /** Make the creatures on screen match state.tank. */
  syncTank() {
    for (const id of Object.keys(CREATURES)) {
      // a creature whose picture didn't load stays out (no invisible creatures)
      const want = app.sprites[id] ? app.state.tank[id] ?? 0 : 0;
      const have = app.creatures.filter(c => c.id === id);
      for (let i = have.length; i < want; i++) app.creatures.push(createCreature(id, world, rng));
      for (let i = want; i < have.length; i++) app.creatures.splice(app.creatures.lastIndexOf(have[i]), 1);
    }
  },

  feed(x) { addPellets(app.pellets, world, rng, x); app.sound.playFeed(); },

  /** Screen tap/click at (x, y) in CSS px. Returns true if it hit a creature. */
  tap(x, y) {
    // the whole scene is shifted by the burn-in drift
    const c = hitTest(app.creatures, x - scene.drift.x, y - scene.drift.y, world);
    if (!c) return false;
    startle(c, world, rng);
    const m = mouthPoint(c, world);
    addBubbles(app.bubbles, m.x, m.y - 4, rng, Math.max(0.8, sizeUnit(world) / 400));
    app.sound.playReaction(rng);
    return true;
  },

  async setScene() {
    try {
      const { img, floorY } = await app.resolveBackground(app.state.backgroundId);
      scene.setBackground(img, floorY ?? DEFAULT_FLOOR_Y);
    } catch (e) {
      console.warn(e);
      const b = BACKGROUNDS[0];
      try { scene.setBackground(await loadImage(b.src), b.floorY); }
      catch (e2) { console.warn(e2); scene.setBackground(null, b.floorY); } // plain water, tank still runs
    }
    try { scene.setForeground(await app.resolveForeground(app.state.foregroundId)); }
    catch (e) { console.warn(e); scene.setForeground(null); }
    onResize();
  },
};
app.sound = createSound({ ocean: app.state.soundOcean, effects: app.state.soundEffects });
window.littlefishes = app; // handy in the browser console

// Phones only allow sound after a touch. For finger taps browsers count the
// pointerup (not the pointerdown) as the "user gesture", so listen to both;
// unlock() is cheap to repeat and also resumes sound after the screen was off.
for (const type of ['pointerdown', 'pointerup']) {
  document.addEventListener(type, () => { app.sound.unlock(); }, { capture: true });
}

function onResize() {
  scene.resize();
  for (const c of app.creatures) clampToBounds(c, world);
  clampPellets(app.pellets, world);
}
window.addEventListener('resize', onResize);

// Taps on creatures (the controls bar in ui.js handles taps on open water)
canvas.addEventListener('pointerdown', e => {
  const r = canvas.getBoundingClientRect();
  const x = e.clientX - r.left, y = e.clientY - r.top;
  app.lastTapHitCreature = app.tap(x, y);
  if (!app.lastTapHitCreature) app.onWaterTap?.(x, y);
});

let last = performance.now();
function frame(now) {
  const dt = Math.min((now - last) / 1000, MAX_DT);
  last = now;
  stepPellets(app.pellets, dt, world);
  stepBubbles(app.bubbles, dt, world);
  for (const c of app.creatures) stepCreature(c, dt, world, app.pellets, rng);
  scene.draw(dt, app.creatures, app.pellets, app.sprites, app.bubbles);
  requestAnimationFrame(frame);
}

initUI(app);

async function start() {
  // one picture failing to load (shaky first visit) must not stop the whole tank
  await Promise.allSettled(Object.entries(CREATURES).map(async ([id, d]) => {
    app.sprites[id] = await loadImage(d.sprite);
  }));
  await app.setScene();
  app.syncTank();
  last = performance.now();
  requestAnimationFrame(frame);
  keepAwake({ onUnsupported: () => app.toast?.("This browser can't keep the screen on. Set the phone's screen timeout to its longest.") });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(e => console.warn('offline mode unavailable', e));
}

start();
