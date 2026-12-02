// littlefishes: wires state, creatures, feeding and the renderer together.

import { CREATURES, MAX_DT, createCreature, stepCreature, clampToBounds } from './creatures.js';
import { addPellets, stepPellets, clampPellets } from './feed.js';
import { loadState, saveState } from './state.js';
import { findBackground, findForeground, DEFAULT_FLOOR_Y, BACKGROUNDS } from './scenes.js';
import { createScene } from './scene.js';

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
  sprites: {},
  // hooks the UI/uploads can replace to resolve custom ("up:") pictures
  resolveBackground: async id => {
    const b = findBackground(id) ?? BACKGROUNDS[0];
    return { img: await loadImage(b.src), floorY: b.floorY };
  },
  resolveForeground: async id => {
    const f = id ? findForeground(id) : null;
    return f ? loadImage(f.src) : null;
  },

  save() { saveState(localStorage, app.state); },

  /** Make the creatures on screen match state.tank. */
  syncTank() {
    for (const id of Object.keys(CREATURES)) {
      const want = app.state.tank[id] ?? 0;
      const have = app.creatures.filter(c => c.id === id);
      for (let i = have.length; i < want; i++) app.creatures.push(createCreature(id, world, rng));
      for (let i = want; i < have.length; i++) app.creatures.splice(app.creatures.lastIndexOf(have[i]), 1);
    }
  },

  feed(x) { addPellets(app.pellets, world, rng, x); },

  async setScene() {
    try {
      const { img, floorY } = await app.resolveBackground(app.state.backgroundId);
      scene.setBackground(img, floorY ?? DEFAULT_FLOOR_Y);
    } catch (e) {
      console.warn(e);
      const b = BACKGROUNDS[0];
      scene.setBackground(await loadImage(b.src), b.floorY);
    }
    try { scene.setForeground(await app.resolveForeground(app.state.foregroundId)); }
    catch (e) { console.warn(e); scene.setForeground(null); }
    onResize();
  },
};
window.littlefishes = app; // handy in the browser console

function onResize() {
  scene.resize();
  for (const c of app.creatures) clampToBounds(c, world);
  clampPellets(app.pellets, world);
}
window.addEventListener('resize', onResize);

let last = performance.now();
function frame(now) {
  const dt = Math.min((now - last) / 1000, MAX_DT);
  last = now;
  stepPellets(app.pellets, dt, world);
  for (const c of app.creatures) stepCreature(c, dt, world, app.pellets, rng);
  scene.draw(dt, app.creatures, app.pellets, app.sprites);
  requestAnimationFrame(frame);
}

async function start() {
  await Promise.all(Object.entries(CREATURES).map(async ([id, d]) => {
    app.sprites[id] = await loadImage(d.sprite);
  }));
  await app.setScene();
  app.syncTank();
  last = performance.now();
  requestAnimationFrame(frame);
}

start();
