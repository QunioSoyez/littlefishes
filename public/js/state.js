// Saved tank + scene choice. `storage` is anything with getItem/setItem
// (localStorage in the browser). Bad or old saved data falls back to defaults.

import { CREATURES, DEFAULT_TANK } from './creatures.js';

export const MAX_CREATURES = 15;
export const STORAGE_KEY = 'littlefishes:v1';
const VERSION = 1;

export function defaultState() {
  return { version: VERSION, tank: { ...DEFAULT_TANK }, backgroundId: 'reef', foregroundId: 'reef-coral',
    soundOcean: true, soundEffects: true };
}

export function totalCreatures(state) {
  return Object.values(state.tank).reduce((a, n) => a + n, 0);
}

export function loadState(storage) {
  let raw;
  try { raw = JSON.parse(storage.getItem(STORAGE_KEY)); } catch { return defaultState(); }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || raw.version !== VERSION
      || !raw.tank || typeof raw.tank !== 'object' || Array.isArray(raw.tank)) {
    return defaultState();
  }
  const def = defaultState();
  const tank = {};
  let room = MAX_CREATURES;
  for (const [id, n] of Object.entries(raw.tank)) {
    if (!CREATURES[id] || typeof n !== 'number' || !Number.isFinite(n)) continue;
    const count = Math.min(Math.floor(n), room);
    if (count > 0) { tank[id] = count; room -= count; }
  }
  const bg = typeof raw.backgroundId === 'string' && raw.backgroundId ? raw.backgroundId : def.backgroundId;
  const fg = raw.foregroundId === null || (typeof raw.foregroundId === 'string' && raw.foregroundId)
    ? raw.foregroundId : def.foregroundId;
  // sound switches: only real booleans count; anything else (or missing) means on
  const soundOcean = typeof raw.soundOcean === 'boolean' ? raw.soundOcean : def.soundOcean;
  const soundEffects = typeof raw.soundEffects === 'boolean' ? raw.soundEffects : def.soundEffects;
  return { version: VERSION, tank, backgroundId: bg, foregroundId: fg, soundOcean, soundEffects };
}

export function saveState(storage, state) {
  try { storage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* storage full/blocked: keep running */ }
}

export function addCreature(state, id) {
  if (!CREATURES[id] || totalCreatures(state) >= MAX_CREATURES) return false;
  state.tank[id] = (state.tank[id] ?? 0) + 1;
  return true;
}

export function removeCreature(state, id) {
  if (!state.tank[id]) return false;
  state.tank[id] -= 1;
  if (state.tank[id] === 0) delete state.tank[id];
  return true;
}
