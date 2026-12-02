# littlefishes — design

Date: 2026-12-02
Status: approved by Michael 2026-12-02

## Intent

A cartoon aquarium that runs all day, full screen, on a spare phone sitting on Michael's desk. It is a desk toy: mostly watched, occasionally poked (feed the fish, add/remove a creature, change the scene). It's mainly for Michael, but anyone he sends the link to should be able to open and use it with nothing to install.

Success: he props the phone up, opens littlefishes from its home-screen icon, and it just runs — creatures moving naturally, screen never sleeping, no visible UI until he taps — and it comes back exactly as he left it after a reload or reboot.

## Goals

- Simulated tank with several creatures: swimmers in the water, crawlers on the sand.
- Layering: background image → creatures → transparent foreground PNG (plants/coral) on top.
- Preset creature list; add/remove (duplicates allowed).
- Feed: pellets drop, sink, and get eaten.
- Change background and foreground from presets or from the phone's own photos/PNGs.
- Art style = the concept art in `C:\01apps\littlefishes\concepts` (smooth cartoon illustrations, not pixel art).
- Runs for hours without the screen sleeping and without burning in a static image.

## Non-goals

- Sound, accounts, multiplayer, syncing between phones.
- Frame-by-frame creature animation (each concept is a single pose; motion comes from movement, flipping, bob/wobble/squash).
- App-store builds (Android/iOS native).
- Analytics, ads, server-side storage.

## Anti-goals (would make it a failure even if it "works")

- UI chrome sitting on screen while it's just being watched.
- Jerky motion, or the phone getting hot / draining fast because the drawing loop is wasteful.
- Losing his tank setup on reload.
- The screen dimming or sleeping while the app is open.
- Ugly cutouts (white halos/blue glow fringe left around creatures).

## Constraints

- Phone browser (Android Chrome primarily; should also work in iOS Safari since he may share it).
- Static site only — no backend. Hosted on Cloudflare (his standard), Worker connected to the public GitHub repo `QunioSoyez/littlefishes`. Domain: **littlefishes.xyz** (bought on Namecheap 2026-12-02), attached to the Worker as a custom domain (nameservers moved to Cloudflare, same as his other sites).
- Michael commits/pushes himself; Claude changes files only.
- Concept art is RGB on white with a soft light-blue glow — must be cut out to transparent PNG/WebP. Background concept has a white rounded border baked in that must be cropped off.
- License: MIT.

## Approaches considered

1. **Static web app / PWA, plain JavaScript + HTML canvas (chosen).** One page, no build step, "Add to Home screen" for full-screen app feel, Screen Wake Lock to keep the screen on, settings saved on the phone. Shareable by link, updates on push. Picked by Michael.
2. **Expo / React Native Android app.** He knows Expo, but sharing means handing out an APK, and nothing here needs native APIs.
3. **Godot (web or Android export).** Strong for animation, but a heavy download and overkill for one scene.

## Decided design

### Platform and hosting
- Plain HTML/CSS/JS ES modules, no framework, no bundler. Files served as static assets.
- Cloudflare Worker with static assets (`wrangler.jsonc`, assets dir `public/`), connected to the GitHub repo so pushes to `main` deploy. Default `*.workers.dev` URL first, then littlefishes.xyz as the custom domain.
- PWA: `manifest.webmanifest` (`display: fullscreen`, any orientation, icons from the clownfish), and a service worker that caches the app + built-in assets so it starts offline.

### Screen
- One `<canvas>` filling the viewport. Draw order: background → creatures (sorted: swimmers by y, crawlers last-but-under-foreground) → pellets → foreground.
- Background and foreground are scaled to **cover** the screen (no stretching), anchored to the **bottom** so the sand line stays put; extra is cropped from top/sides. Works in portrait and landscape; landscape is the expected desk orientation.
- "Sand line" (how high the floor is) is a per-background value, e.g. `floorY: 0.80` of image height; crawlers walk along it, pellets settle on it.
- Device pixel ratio capped at 2 to keep drawing cheap.
- Keep screen awake with the Screen Wake Lock API; re-request it when the page becomes visible again. If unsupported, show a one-time note.
- Burn-in guard: the whole scene is drawn slightly zoomed (~3%) and slowly drifts a few pixels to a new offset every ~10 minutes, so no edge ever shows.

### Controls
- No visible UI while watching. Tap anywhere → a small bar appears: **Feed**, **Creatures**, **Scene** (and a fullscreen button when not installed). Hides after ~5 s of no touches.
- **Creatures panel:** one tile per preset creature (thumbnail, name, count, − / +). Cap of 15 creatures total; + disabled at the cap. "Reset" restores the default tank.
- **Scene panel:** Background list and Foreground list (thumbnails), each with "Use my own…" (file picker; foreground expects a transparent PNG) and "None" for foreground. Custom picks show in the list and can be removed.
- Default tank on first run: 1 clownfish, 1 bubblefish, 1 pufferfish, 1 seahorse, 1 crab, 1 starfish.

### Creatures
Preset list (from concepts): bubblefish, clownfish, pufferfish, swordfish, stingray, seahorse (swimmers); crab, starfish (crawlers).

Each creature has a definition (data, one place): sprite, natural facing (left/right/none), display size relative to screen height, speed, kind (swimmer/crawler), and motion style.

- **Swimmer behaviour:** pick a random target in the water area (above the floor, inside screen margins), glide to it with ease in/out, pause 1–4 s, repeat. Flips horizontally to face its travel direction (unless facing = none). Gentle vertical bob; slight tilt toward direction of travel.
  - swordfish: fast, long straight runs.
  - stingray: slow, wide glides with a gentle wave (squash/stretch of the sprite).
  - seahorse: slow, stays upright (no tilt), more bob, short moves.
  - pufferfish: slow, rounder wobble.
- **Crawler behaviour:** stays on the floor line. Crab scuttles sideways in short bursts with a little hop/wiggle, pauses; doesn't flip (front-facing). Starfish creeps very slowly, occasionally rotates a few degrees.
- Creatures may overlap one another; no collision avoidance.
- Sizes tuned so a tank of ~6 reads well on a phone; swordfish/stingray largest, seahorse/starfish smallest.

### Tapping a creature (added 2026-12-02, Michael's request)
- Tap/click a creature → it blows a little burst of bubbles from its mouth and reacts:
  - swimmers turn to face the other way and dart off fast (~1 s), then carry on as normal;
  - crab scuttles away sideways fast (toward the roomier side), no flip;
  - starfish does a quick wiggle.
- A darting creature ignores food until the dart ends.
- Tapping open water (no creature) shows the controls bar instead.

### Feeding
- Feed drops 8–12 pellets near a random spot along the top (or where the bar was tapped, builder's call), drifting slightly as they sink.
- Each swimmer, while food exists, targets the pellet nearest its mouth and swims faster to it; reaching it eats it (pellet disappears, tiny "chomp" squash).
- Pellets that land on the floor stay until a crawler reaches them (crawlers head for the nearest floor pellet) or they fade after ~60 s.

### Assets
- Concept originals stay in `C:\01apps\littlefishes\concepts` (outside the repo).
- A one-off script in the repo (`tools/make_assets.py`, Python + Pillow) turns concepts into web assets in `public/assets/`:
  - creatures: remove the white background **and** the light-blue glow (flood-fill from edges with a colour/brightness tolerance, then erode/feather the alpha edge), trim, scale so the long side is ≤ 512 px, save as WebP with alpha (PNG fallback not needed for target browsers). Record natural facing in the creature definitions.
  - background: crop the white rounded border, save WebP at ≤ 1600 px wide.
  - foreground #1: the coral clumps cut from the bottom-left and bottom-right of the background picture into a transparent PNG/WebP (hand-tuned mask regions in the script). If an automatic cut looks bad, stop and ask Michael for a foreground PNG instead of shipping a poor one.
  - thumbnails for panels, and PWA icons.
- Adding a preset later = drop the file in `public/assets/...` and add one line to the preset list.

### Saved state
- Tank (creature counts), selected background/foreground: `localStorage`.
- User-uploaded images: IndexedDB (too large for localStorage). Uploaded images are downscaled on import (≤ 1600 px) to keep storage small.
- Creature positions are not saved — they start at random spots on load.

### Repo layout (proposed)
```
littlefishes/            (repo root = C:\01apps\littlefishes\littlefishes)
  public/
    index.html  styles.css  manifest.webmanifest  sw.js
    js/  main.js  scene.js  creatures.js  feed.js  ui.js  storage.js  wakelock.js
    assets/  creatures/  backgrounds/  foregrounds/  icons/
  tools/make_assets.py
  wrangler.jsonc
  README.md  LICENSE (MIT)
  docs/superpowers/specs/  docs/superpowers/plans/
```

### Docs
- Project notes in Michael's side-project doc style: `C:\0projects\_project_doc_hub\qs-wiki-backup\projects\side-projects\littlefishes.md` (path he gave for this project).

## Left to the builder
- Exact speeds, sizes, timings, and easing curves (tune by eye).
- Glow-removal tolerances; foreground mask regions.
- Panel visual styling (should feel playful and match the cartoon art; big touch targets).
- Testing approach: plain-JS logic (movement targets, feeding, storage) gets small unit tests runnable with Node; visual checks in a phone-sized browser.
