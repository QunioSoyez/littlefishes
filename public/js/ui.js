// Controls: tap open water -> bubble bar (Feed / Creatures / Scene / Sound).
// Panels slide up from the bottom. The bar hides after 5 s with no touches.

import { CREATURES, DEFAULT_TANK } from './creatures.js';
import { MAX_CREATURES, addCreature, removeCreature, totalCreatures } from './state.js';
import { BACKGROUNDS, FOREGROUNDS } from './scenes.js';
import { saveUpload, listUploads, deleteUpload } from './uploads.js';

const HIDE_AFTER_MS = 5000;
const $ = sel => document.querySelector(sel);

export function initUI(app) {
  const bar = $('#bar'), toastEl = $('#toast');
  const panels = { creatures: $('#panel-creatures'), scene: $('#panel-scene'), sound: $('#panel-sound') };
  let hideTimer = null, openPanel = null, lastWaterX = null;

  // ---- bar ----------------------------------------------------------------
  function showBar() {
    bar.hidden = false;
    requestAnimationFrame(() => bar.classList.add('shown'));
    armHide();
  }
  function hideBar() {
    if (openPanel) return;
    bar.classList.remove('shown');
    clearTimeout(hideTimer);
  }
  function armHide() {
    clearTimeout(hideTimer);
    if (!openPanel) hideTimer = setTimeout(hideBar, HIDE_AFTER_MS);
  }
  bar.addEventListener('pointerdown', armHide);

  app.onWaterTap = x => {
    if (openPanel) { closePanel(); return; }
    lastWaterX = x;
    if (bar.classList.contains('shown')) armHide(); else showBar();
  };

  $('#btn-feed').addEventListener('click', () => { app.feed(lastWaterX ?? undefined); armHide(); });
  $('#btn-creatures').addEventListener('click', () => togglePanel('creatures'));
  $('#btn-scene').addEventListener('click', () => togglePanel('scene'));
  $('#btn-sound').addEventListener('click', () => togglePanel('sound'));

  const fsBtn = $('#btn-fullscreen');
  const standalone = matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;
  if (!standalone && document.documentElement.requestFullscreen) {
    fsBtn.hidden = false;
    fsBtn.addEventListener('click', () => {
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen().catch(() => {});
      armHide();
    });
  }

  // ---- panels -------------------------------------------------------------
  function togglePanel(name) { openPanel === name ? closePanel() : showPanel(name); }
  function showPanel(name) {
    if (openPanel) panels[openPanel].classList.remove('open');
    openPanel = name;
    clearTimeout(hideTimer);
    if (name === 'creatures') renderCreatures();
    else if (name === 'scene') renderScene();
    else renderSound();
    panels[name].hidden = false;
    requestAnimationFrame(() => panels[name].classList.add('open'));
    for (const b of bar.querySelectorAll('[data-panel]')) b.classList.toggle('active', b.dataset.panel === name);
  }
  function closePanel() {
    if (!openPanel) return;
    panels[openPanel].classList.remove('open');
    openPanel = null;
    for (const b of bar.querySelectorAll('[data-panel]')) b.classList.remove('active');
    armHide();
  }
  for (const btn of document.querySelectorAll('.panel .close')) btn.addEventListener('click', closePanel);

  // ---- creatures panel ----------------------------------------------------
  const grid = $('#creature-grid'), countEl = $('#creature-count');
  function renderCreatures() {
    const total = totalCreatures(app.state);
    countEl.textContent = `${total} of ${MAX_CREATURES} in the tank`;
    grid.replaceChildren(...Object.entries(CREATURES).map(([id, d]) => {
      const n = app.state.tank[id] ?? 0;
      const tile = document.createElement('div');
      tile.className = 'tile' + (n ? ' in-tank' : '');
      tile.innerHTML = `
        <img src="${d.thumb}" alt="">
        <span class="name">${d.name}</span>
        <div class="stepper">
          <button class="minus" aria-label="Remove a ${d.name.toLowerCase()}" ${n ? '' : 'disabled'}>−</button>
          <span class="count" aria-live="polite">${n}</span>
          <button class="plus" aria-label="Add a ${d.name.toLowerCase()}" ${total < MAX_CREATURES ? '' : 'disabled'}>+</button>
        </div>`;
      tile.querySelector('.minus').addEventListener('click', () => change(() => removeCreature(app.state, id)));
      tile.querySelector('.plus').addEventListener('click', () => change(() => addCreature(app.state, id)));
      return tile;
    }));
  }
  function change(fn) {
    if (fn()) { app.syncTank(); app.save(); }
    renderCreatures();
  }
  $('#btn-reset').addEventListener('click', () => {
    app.state.tank = { ...DEFAULT_TANK };
    app.syncTank(); app.save(); renderCreatures();
  });

  // ---- scene panel --------------------------------------------------------
  // thumbnails of your own pictures are object URLs: release the old ones on every redraw
  let thumbUrls = [];
  function thumbUrl(blob) {
    const u = URL.createObjectURL(blob);
    thumbUrls.push(u);
    return u;
  }

  async function renderScene() {
    for (const u of thumbUrls) URL.revokeObjectURL(u);
    thumbUrls = [];
    const [bgUps, fgUps] = await Promise.all([
      listUploads('background').catch(() => []), listUploads('foreground').catch(() => [])]);
    fillRow($('#bg-row'), 'background', [
      ...BACKGROUNDS.map(b => ({ id: b.id, name: b.name, thumb: b.thumb })),
      ...bgUps.map(u => ({ id: u.id, name: u.name, blob: u.thumb, mine: true })),
    ]);
    fillRow($('#fg-row'), 'foreground', [
      { id: null, name: 'None' },
      ...FOREGROUNDS.map(f => ({ id: f.id, name: f.name, thumb: f.thumb })),
      ...fgUps.map(u => ({ id: u.id, name: u.name, blob: u.thumb, mine: true })),
    ]);
  }

  function fillRow(row, kind, items) {
    const key = kind === 'background' ? 'backgroundId' : 'foregroundId';
    // if the saved choice is gone (e.g. a deleted picture), the first item is what's showing
    const current = items.some(i => i.id === app.state[key]) ? app.state[key]
      : kind === 'background' ? BACKGROUNDS[0].id : null;
    const els = items.map(item => {
      const el = document.createElement('div');
      el.className = 'pick' + (item.id === current ? ' selected' : '');
      const btn = document.createElement('button');
      btn.className = 'pick-btn';
      btn.setAttribute('aria-pressed', String(item.id === current));
      btn.setAttribute('aria-label', `Use ${item.name}`);
      if (item.thumb || item.blob) {
        const img = document.createElement('img');
        img.alt = '';
        img.src = item.thumb ?? thumbUrl(item.blob);
        btn.append(img);
      } else {
        btn.classList.add('none');
      }
      const label = document.createElement('span');
      label.className = 'pick-name'; label.textContent = item.name;
      btn.addEventListener('click', async () => {
        app.state[key] = item.id; app.save();
        await app.setScene(); renderScene();
      });
      el.append(btn, label);
      if (item.mine) {
        const del = document.createElement('button');
        del.className = 'pick-del'; del.textContent = '×';
        del.setAttribute('aria-label', `Delete ${item.name}`);
        del.addEventListener('click', async () => {
          await deleteUpload(item.id);
          if (app.state[key] === item.id) {
            app.state[key] = kind === 'background' ? BACKGROUNDS[0].id : null;
            app.save(); await app.setScene();
          }
          renderScene();
        });
        el.append(del);
      }
      return el;
    });
    const add = document.createElement('label');
    add.className = 'pick add';
    add.innerHTML = `<span class="pick-btn plus-tile" aria-hidden="true">+</span>
      <span class="pick-name">${kind === 'background' ? 'My picture' : 'My PNG'}</span>
      <input type="file" accept="image/*" hidden>`;
    add.title = kind === 'background' ? 'Use a picture from this phone' : 'Use a transparent PNG from this phone';
    add.querySelector('input').addEventListener('change', async e => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      try {
        const { id } = await saveUpload(kind, file);
        app.state[key] = id; app.save();
        await app.setScene();
      } catch (err) {
        toast(err.message === 'decode'
          ? "Couldn't open that picture. Try a JPG or PNG."
          : "Couldn't save that picture on this phone.");
      }
      renderScene();
    });
    row.replaceChildren(...els, add);
  }

  // ---- sound panel --------------------------------------------------------
  const swOcean = $('#sw-ocean'), swEffects = $('#sw-effects');
  function renderSound() {
    swOcean.checked = app.state.soundOcean;
    swEffects.checked = app.state.soundEffects;
  }
  swOcean.addEventListener('change', () => {
    app.state.soundOcean = swOcean.checked; app.save();
    app.sound.setOcean(swOcean.checked);
  });
  swEffects.addEventListener('change', () => {
    app.state.soundEffects = swEffects.checked; app.save();
    app.sound.setEffects(swEffects.checked);
  });

  // ---- toast --------------------------------------------------------------
  let toastTimer;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    requestAnimationFrame(() => toastEl.classList.add('shown'));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('shown'), 3500);
  }
  app.toast = toast;
}
