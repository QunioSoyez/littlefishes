import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { CREATURES } from '../public/js/creatures.js';
import { BACKGROUNDS, FOREGROUNDS } from '../public/js/scenes.js';

const root = new URL('../public/', import.meta.url);
const sw = readFileSync(new URL('sw.js', root), 'utf8');
const listed = [...sw.match(/FILES = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
const swCreatures = [...sw.match(/CREATURES = \[([^\]]*)\]/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
const cached = new Set([...listed,
  ...swCreatures.flatMap(id => [`assets/creatures/${id}.webp`, `assets/creatures/thumbs/${id}.webp`])]);

test('every file the offline cache lists exists', () => {
  // pretty URLs: Cloudflare serves /tank from tank.html
  for (const f of cached) if (f !== './') assert.ok(existsSync(new URL(f, root)) || existsSync(new URL(`${f}.html`, root)), f);
});

test('every app script, creature and scene picture is cached for offline', () => {
  for (const f of readdirSync(new URL('js/', root))) assert.ok(cached.has(`js/${f}`), `js/${f}`);
  for (const f of readdirSync(root).filter(f => /\.(html|css)$/.test(f))) {
    assert.ok(cached.has(f) || cached.has(f.replace(/\.html$/, '')), f);
  }
  for (const d of Object.values(CREATURES)) { assert.ok(cached.has(d.sprite), d.sprite); assert.ok(cached.has(d.thumb), d.thumb); }
  for (const s of [...BACKGROUNDS, ...FOREGROUNDS]) { assert.ok(cached.has(s.src), s.src); assert.ok(cached.has(s.thumb), s.thumb); }
});

test('every sound file is cached for offline', () => {
  for (const f of readdirSync(new URL('assets/sounds/', root))) assert.ok(cached.has(`assets/sounds/${f}`), `assets/sounds/${f}`);
});
