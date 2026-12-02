# littlefishes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A full-screen cartoon aquarium web app (PWA) for a spare desk phone, hosted on Cloudflare at littlefishes.xyz.

**Architecture:** Static site, no build step. Pure-logic ES modules (creatures, feeding, state) are unit-tested with Node's built-in test runner; a canvas renderer and a small DOM UI sit on top. A one-off Python/Pillow script turns the concept art into web assets.

**Tech Stack:** HTML, CSS, vanilla JS ES modules, Canvas 2D, Screen Wake Lock API, localStorage + IndexedDB, service worker; Node ≥ 20 (`node --test`) for tests; Python 3 + Pillow for assets; Cloudflare Workers static assets (`wrangler`).

**Spec:** `docs/superpowers/specs/2026-12-02-littlefishes-design.md`

## Global Constraints

- Repo root = `C:\01apps\littlefishes\littlefishes`; served files live in `public/`. No framework, no bundler, no runtime npm dependencies.
- Michael commits and pushes himself. "Commit" steps below = Claude stops, gives a suggested commit message, waits for him.
- Art style = the concept illustrations (smooth cartoon), cut out to transparent. Concept originals stay in `C:\01apps\littlefishes\concepts` (never copied into the repo).
- Creatures: bubblefish, clownfish, pufferfish, swordfish, stingray, seahorse (swimmers); crab, starfish (crawlers).
- Max creatures in tank: **15**. Default tank: 1 each of clownfish, bubblefish, pufferfish, seahorse, crab, starfish.
- Feed drops **8–12** pellets; floor pellets fade after **60 s**.
- UI bar hides after **5 s** idle. Burn-in drift: scene zoomed **3%**, new offset every **10 min**.
- Device pixel ratio capped at **2**. Images ≤ **1600 px** wide (backgrounds, uploads); creature sprites long side ≤ **512 px**.
- Background/foreground scale to **cover**, anchored **bottom**.
- License MIT. Hosting: Cloudflare Worker static assets, custom domain **littlefishes.xyz**.

## Review Focus

1. **Phone rotated / window resized mid-run** → creatures and pellets clamp back into the visible water/floor, nothing stuck off-screen. (Test in Task 4: `clampToBounds after resize`.)
2. **Tab hidden for hours, then shown** → no teleporting or pellet burst; frame delta clamped to ≤ 100 ms. (Test in Task 4: `step with huge dt is clamped`.)
3. **Saved state missing, corrupt, or from an older version** → load falls back to defaults instead of a blank tank. (Test in Task 5: `loadState handles garbage`.)
4. **Feed tapped rapidly** → pellet count capped (max **60** live pellets), no slowdown. (Test in Task 3: `addPellets respects cap`.)
5. **Picked photo the browser can't decode (e.g. HEIC on Android) or a huge image** → friendly message, current scene unchanged. (Checked in Task 8 manual step.)

---

### Task 1: Repo scaffold + local preview

**Files:**
- Create: `LICENSE` (MIT, "Michael Barnes", 2026), `README.md`, `.gitignore` (`node_modules/`, `.wrangler/`, `.dev.vars`), `package.json` (`"type": "module"`, script `"test": "node --test tests/"`, devDependency `wrangler`), `wrangler.jsonc`, `public/index.html` (placeholder "littlefishes" page)

**Interfaces:**
- Produces: `wrangler.jsonc` → `{ "name": "littlefishes", "compatibility_date": "2026-12-01", "assets": { "directory": "./public" } }`

- [ ] **Step 1:** Michael clones the empty repo into `C:\01apps\littlefishes\littlefishes` (folder is empty apart from `docs\`; give clone-into-existing-folder commands: `git init`, `git remote add origin`, `git fetch`, `git checkout -b main`).
- [ ] **Step 2:** Create the files above.
- [ ] **Step 3:** Run `npm install` then `npx wrangler dev`. Expected: placeholder page at `http://localhost:8787`.
- [ ] **Step 4: Commit** — suggest `"Scaffold littlefishes: license, wrangler config, placeholder page"`.

### Task 2: Asset pipeline (creatures, background, icons)

**Files:**
- Create: `tools/make_assets.py`, `tools/requirements.txt` (`Pillow`)
- Output: `public/assets/creatures/<id>.webp`, `public/assets/creatures/thumbs/<id>.webp` (128 px), `public/assets/backgrounds/reef.webp` + `thumbs/reef.webp`, `public/assets/icons/icon-192.png`, `icon-512.png`, `maskable-512.png` (clownfish on water blue)

**Interfaces:**
- Produces: `python tools/make_assets.py --concepts C:\01apps\littlefishes\concepts` regenerates everything; prints each output path + size. Creature ids = concept file stems.

- [ ] **Step 1: Cut-out function** `cutout(img) -> RGBA`: flood-fill from all four edges over pixels that are near-white **or** light pale blue (the glow: high brightness, low saturation, blue ≥ red); tolerances as constants at top of file. Then shrink alpha mask 1–2 px and feather 1 px to kill fringe. Trim to bounding box.
- [ ] **Step 2: Background**: detect and crop the white rounded border (scan inward from each edge until the row/column is mostly non-white), save at ≤ 1600 px wide.
- [ ] **Step 3:** Write a contact sheet `tools/out/preview.png` (each creature on dark blue **and** on the background) — not committed (`tools/out/` in `.gitignore`).
- [ ] **Step 4: Verify** — Claude views the contact sheet: no white/blue halo, no holes eaten into light areas (bubblefish's pale fins, swordfish belly, starfish's light underside). Tune tolerances until clean. Show Michael the sheet.
- [ ] **Step 5: Commit** — `"Add asset script and generated creature/background/icon images"`.

### Task 3: Feeding logic

**Files:**
- Create: `public/js/feed.js`, `tests/feed.test.js`

**Interfaces:**
- Produces: `MAX_PELLETS = 60`, `FLOOR_FADE_SEC = 60`, `addPellets(pellets, world, rng, nearX?)` (adds 8–12, respects cap), `stepPellets(pellets, dtSec, world)` (sink with slight drift, settle on `floorY`, age, remove faded), `nearestPellet(pellets, x, y, {floorOnly}) -> Pellet|null`, `eatPellet(pellets, p)`. Pellet = `{ x, y, vy, onFloor, age }`.
- Used by: `stepCreature` (Task 4).

- [ ] **Step 1: Failing tests:** `addPellets adds 8–12`, `addPellets respects cap`, `pellets settle on floor`, `floor pellets removed after 60 s`, `nearestPellet floorOnly ignores sinking pellets`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test` → PASS .
- [ ] **Step 5: Commit** — `"Add pellet feeding logic"`.

### Task 4: Creature definitions + movement logic

**Files:**
- Create: `public/js/creatures.js`, `tests/creatures.test.js`

**Interfaces:**
- Consumes: `nearestPellet`, `eatPellet` (Task 3).
- Produces:
  - `CREATURES: Record<id, { name, sprite, facing: 'left'|'right'|'none', kind: 'swimmer'|'crawler', size, speed, style: 'fish'|'sword'|'ray'|'seahorse'|'puffer'|'crab'|'starfish' }>` — `size` = sprite height as a fraction of screen height; `speed` = fraction of screen width per second.
  - `DEFAULT_TANK = { clownfish:1, bubblefish:1, pufferfish:1, seahorse:1, crab:1, starfish:1 }`
  - `createCreature(id, world, rng) -> Creature` (`{ id, x, y, vx, vy, flip, angle, state: 'move'|'rest'|'eat', target, timer, phase }`)
  - `stepCreature(c, dtSec, world, pellets, rng)` mutates `c`; `world = { w, h, floorY }` in CSS px.
  - `clampToBounds(c, world)`
  - `MAX_DT = 0.1`
- Facing per concept art: bubblefish left, clownfish right, pufferfish left, swordfish left, stingray left, seahorse left, crab none, starfish none.

- [ ] **Step 1: Failing tests** (seeded rng):
  - `swimmer stays in water`: 10 000 steps, always `0 < y < floorY` and `0 ≤ x ≤ w`.
  - `crawler stays on floor`: crab `y === floorY` (± bob) after every step.
  - `swimmer flips toward travel`: target to the right → `flip` makes it face right given its natural facing.
  - `crab never flips`, `seahorse angle stays 0`.
  - `swimmer chases nearest pellet` and `state becomes 'eat'` when food exists.
  - `step with huge dt is clamped`: `stepCreature(c, 3600, …)` moves no more than a `MAX_DT` step.
  - `clampToBounds after resize`: world shrinks → creature back inside.
- [ ] **Step 2:** `npm test` → FAIL (module missing).
- [ ] **Step 3:** Implement. Ease in/out toward target, rest 1–4 s, small bob via `phase`; styles adjust speed/rest/bob as in spec (sword fast & long runs, ray slow wide, seahorse slow upright, puffer slow wobble, crab sideways bursts, starfish very slow with occasional small rotation).
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5: Commit** — `"Add creature definitions and movement logic"`.

### Task 5: Saved state

**Files:**
- Create: `public/js/state.js`, `tests/state.test.js`

**Interfaces:**
- Produces: `MAX_CREATURES = 15`; `defaultState() -> { version: 1, tank, backgroundId: 'reef', foregroundId: 'reef-coral' }`; `loadState(storage) -> State`; `saveState(storage, state)`; `addCreature(state, id) -> boolean`; `removeCreature(state, id) -> boolean`; `totalCreatures(state)`. `storage` = anything with `getItem/setItem` (localStorage in browser, a Map wrapper in tests). Key `littlefishes:v1`.

- [ ] **Step 1: Failing tests:** `defaults on empty storage`, `loadState handles garbage` (invalid JSON, wrong version, unknown creature ids dropped, negative counts → defaults/0), `addCreature stops at 15`, `removeCreature never below 0`, `round-trip save/load`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS.
- [ ] **Step 5: Commit** — `"Add saved tank/scene state"`.

### Task 6: Renderer + main loop (watchable tank)

**Files:**
- Create: `public/js/scene.js`, `public/js/main.js`, `public/js/scenes.js`, `public/styles.css`; Modify: `public/index.html`

**Interfaces:**
- Produces:
  - `scenes.js`: `BACKGROUNDS = [{ id:'reef', name:'Reef', src, thumb, floorY: <tuned fraction> }]`, `FOREGROUNDS = [{ id:'reef-coral', … }]` (foreground entry added in Task 7; `null` foreground must work now).
  - `scene.js`: `createScene(canvas) -> { resize(), setBackground(img, floorY), setForeground(img|null), draw(creatures, pellets, sprites) , world }` — cover-fit bottom-anchored, DPR ≤ 2, 3% zoom + drift offset changing every 10 min (ease over ~20 s).
  - `main.js`: loads state, preloads sprites, builds creatures from `state.tank`, runs `requestAnimationFrame` loop with `dt = min(Δ, MAX_DT)`; exposes `app = { state, creatures, pellets, feed(x?), syncTank(), setScene() }` for the UI.
- [ ] **Step 1:** Implement; `npx wrangler dev`.
- [ ] **Step 2: Verify** in browser at phone sizes (landscape 915×412 and portrait 412×915): default tank moves naturally, draw order bg → creatures → pellets → foreground, crab/starfish on the sand line (tune `floorY`), no edges visible during drift (temporarily set drift to 5 s to check). Claude screenshots via the built-in browser and shows Michael.
- [ ] **Step 3: Commit** — `"Draw the tank: background, creatures, drift"`.

### Task 7: Foreground cut from background

**Files:**
- Modify: `tools/make_assets.py` (add `make_foreground`), `public/js/scenes.js`
- Output: `public/assets/foregrounds/reef-coral.webp` + thumb

- [ ] **Step 1:** Mask the bottom-left and bottom-right coral clumps of the cropped background (hand-tuned polygon regions as constants, then remove water/sand colours inside the regions, feather edges).
- [ ] **Step 2: Verify** on the running tank: creatures pass *behind* the coral cleanly, no sand/water rectangles visible. **If it looks bad, stop and ask Michael for a foreground PNG** (spec).
- [ ] **Step 3: Commit** — `"Add coral foreground"`.

### Task 8: Controls — tap bar, Creatures panel, Scene panel, uploads

**Files:**
- Create: `public/js/ui.js`, `public/js/uploads.js`; Modify: `public/index.html`, `public/styles.css`, `public/js/main.js`

**Interfaces:**
- Consumes: `app` (Task 6), `addCreature/removeCreature/saveState/MAX_CREATURES` (Task 5), `BACKGROUNDS/FOREGROUNDS` (Task 6/7).
- Produces: `uploads.js`: `saveUpload(kind: 'background'|'foreground', file) -> Promise<{id, name}>` (decode via `createImageBitmap`, downscale ≤ 1600 px, store PNG blob in IndexedDB db `littlefishes`, store `uploads`), `listUploads(kind)`, `getUploadImage(id)`, `deleteUpload(id)`. Upload ids prefixed `up:`; state's `backgroundId/foregroundId` may hold them.
- [ ] **Step 1:** Tap anywhere → bar (Feed / Creatures / Scene / fullscreen-if-not-standalone); hides after 5 s idle; panels keep it open. Feed drops pellets near the tap x.
- [ ] **Step 2:** Creatures panel: tile per creature (thumb, name, count, − / +), + disabled at 15, Reset → `DEFAULT_TANK`. Changes apply live and save.
- [ ] **Step 3:** Scene panel: background and foreground thumbnail rows, "None" for foreground, "Use my own…" file picker per row, custom items removable. Selection applies live and saves.
- [ ] **Step 4: Verify** manually at phone size: big touch targets (≥ 44 px); state survives reload; picking an undecodable file shows "Couldn't open that picture" and leaves the scene unchanged (Review Focus 5); a 4000 px photo is downscaled.
- [ ] **Step 5: Commit** — `"Add controls: feed, creatures and scene panels, custom pictures"`.

### Task 9: Wake lock + PWA install/offline

**Files:**
- Create: `public/js/wakelock.js`, `public/manifest.webmanifest`, `public/sw.js`; Modify: `public/index.html`, `public/js/main.js`

**Interfaces:**
- Produces: `keepAwake()` — requests `navigator.wakeLock.request('screen')`, re-requests on `visibilitychange` → visible; if unsupported, shows a one-time toast. Manifest: name "littlefishes", `display: "fullscreen"`, `orientation: "any"`, `background_color`/`theme_color` water blue, icons from Task 2. `sw.js`: cache-first for app files + built-in assets, versioned cache name `lf-v1` (bump on each release, old caches deleted on activate).
- [ ] **Step 1:** Implement.
- [ ] **Step 2: Verify** in Chrome DevTools: manifest valid and installable, service worker active, page loads with network offline, wake lock acquired (console log).
- [ ] **Step 3: Commit** — `"Keep screen awake; installable, works offline"`.

### Task 10: Deploy to Cloudflare + littlefishes.xyz + docs

**Files:**
- Modify: `README.md` (what it is, run locally, regenerate assets, deploy)
- Create/Modify: `C:\0projects\_project_doc_hub\qs-wiki-backup\projects\side-projects\littlefishes.md` (Wiki.js front-matter + sections in the same style as `minipuffer.md`: What it is, Locations, How to use, Requirements, How it works)
- [ ] **Step 1:** Michael pushes `main`. One step at a time: Cloudflare dashboard → Workers & Pages → Create → import `QunioSoyez/littlefishes` (build command none, deploy command `npx wrangler deploy`). Confirm `*.workers.dev` URL works on the phone.
- [ ] **Step 2:** Namecheap: set nameservers to the two Cloudflare ones for littlefishes.xyz; once active, Worker → Settings → Domains & Routes → add custom domain `littlefishes.xyz` (and `www` if wanted).
- [ ] **Step 3: Verify** on the spare phone: open littlefishes.xyz → Add to Home screen → launches full screen, screen stays on for 30+ min, tank persists after reboot.
- [ ] **Step 4:** Write the wiki doc and README.
- [ ] **Step 5: Commit** — `"Deploy notes and project doc"` (wiki repo commit is separate, Michael's).
