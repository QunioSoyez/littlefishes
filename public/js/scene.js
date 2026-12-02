// Draws the tank on a canvas: background -> creatures -> pellets -> foreground.
// Pictures cover the screen (no stretching), anchored to the bottom so the
// sand stays put. Everything is drawn ~3% zoomed and slowly drifts a few
// pixels every so often so nothing sits still long enough to burn in.

import { CREATURES, dims, drawOrder, spriteCentre } from './creatures.js';

const ZOOM = 1.03;
const MAX_DPR = 2;
const MAX_DRIFT_PX = 10;
const DRIFT_EASE_SEC = 20;

export function createScene(canvas, { driftEverySec = 600 } = {}) {
  const ctx = canvas.getContext('2d');
  let W = 1, H = 1, dpr = 1;
  let bg = null, bgFloor = 0.85, fg = null;
  const drift = { x: 0, y: 0, fromX: 0, fromY: 0, toX: 0, toY: 0, t: 0, next: driftEverySec };
  const world = { w: 1, h: 1, floorY: 1 };

  // where an image goes when it covers the screen, bottom-anchored (no drift)
  function place(img) {
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    const s = Math.max(W / iw, H / ih) * ZOOM;
    const dw = iw * s, dh = ih * s;
    const slackY = dh - dh / ZOOM;
    return { x: (W - dw) / 2, y: H - dh + slackY / 2, w: dw, h: dh };
  }

  function updateWorld() {
    world.w = W; world.h = H;
    world.floorY = bg ? (() => { const p = place(bg); return p.y + bgFloor * p.h; })() : H * 0.85;
    world.floorY = Math.min(world.floorY, H - 4);
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    W = Math.max(1, canvas.clientWidth); H = Math.max(1, canvas.clientHeight);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    updateWorld();
  }

  function setBackground(img, floorY) { bg = img; bgFloor = floorY; updateWorld(); }
  function setForeground(img) { fg = img; }

  function stepDrift(dt) {
    drift.next -= dt;
    if (drift.next <= 0) {
      drift.next = driftEverySec;
      const room = Math.min(MAX_DRIFT_PX, W * (ZOOM - 1) / 2, H * (ZOOM - 1) / 2);
      drift.fromX = drift.x; drift.fromY = drift.y;
      drift.toX = (Math.random() * 2 - 1) * room;
      drift.toY = (Math.random() * 2 - 1) * room;
      drift.t = 0;
    }
    if (drift.t < 1) {
      drift.t = Math.min(1, drift.t + dt / Math.min(DRIFT_EASE_SEC, driftEverySec / 2));
      const e = drift.t * drift.t * (3 - 2 * drift.t);
      drift.x = drift.fromX + (drift.toX - drift.fromX) * e;
      drift.y = drift.fromY + (drift.toY - drift.fromY) * e;
    }
  }

  function drawCover(img) {
    const p = place(img);
    ctx.drawImage(img, p.x, p.y, p.w, p.h);
  }

  function drawCreature(c, img) {
    const d = CREATURES[c.id];
    const { halfW, halfH } = dims(c, world);
    const w = halfW * 2, h = halfH * 2;
    ctx.save();
    const p = spriteCentre(c, world);
    ctx.translate(p.x, p.y);
    ctx.rotate(c.angle);
    let sx = c.flip ? -1 : 1, sy = 1;
    if (d.style === 'puffer') { const k = 1 + 0.03 * Math.sin(c.phase * 1.3); sx *= k; sy *= k; }
    if (d.style === 'ray') sy *= 1 + 0.06 * Math.sin(c.phase * 1.5);
    if (d.style === 'fish' || d.style === 'sword') sx *= 1 + 0.02 * Math.sin(c.phase * 3);
    if (c.chomp > 0) { const k = Math.sin((c.chomp / 0.25) * Math.PI) * 0.08; sx *= 1 + k; sy *= 1 - k; }
    ctx.scale(sx, sy);
    ctx.drawImage(img, -w / 2, -h / 2, w, h);
    ctx.restore();
  }

  function drawPellets(pellets) {
    const r = Math.max(2.5, Math.min(W, H) * 0.009);
    ctx.fillStyle = '#8a5a2b';
    for (const p of pellets) {
      ctx.globalAlpha = p.onFloor ? Math.min(1, (60 - p.floorAge) / 10) : 1;
      ctx.beginPath(); ctx.arc(p.x, p.onFloor ? p.y - r : p.y, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawBubbles(bubbles) {
    ctx.lineWidth = 1.2;
    for (const b of bubbles) {
      if (b.delay > 0) continue;
      const fade = Math.min(1, (b.life - b.age) / 0.4);
      ctx.globalAlpha = 0.85 * fade;
      ctx.strokeStyle = '#e8fbff';
      ctx.fillStyle = 'rgba(200,240,255,0.18)';
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(b.x - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.25, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function draw(dt, creatures, pellets, sprites, bubbles = []) {
    stepDrift(dt);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#0b5f86';
    ctx.fillRect(0, 0, W, H);
    ctx.translate(drift.x, drift.y);
    if (bg) drawCover(bg);
    for (const c of drawOrder(creatures)) if (sprites[c.id]) drawCreature(c, sprites[c.id]);
    drawPellets(pellets);
    drawBubbles(bubbles);
    if (fg) drawCover(fg);
  }

  resize();
  return { resize, setBackground, setForeground, draw, world, drift };
}
