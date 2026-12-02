# littlefishes: sound (short design)

## Intent
Give the desk aquarium sound: a quiet ocean loop in the background plus short effects when a creature is tapped and when Feed is pressed. Each can be switched off.

## Goals
- Looping ocean ambience, gap-free.
- Sound when a tapped creature reacts (`app.tap()` hit).
- Pellet-shake sound when Feed is pressed.
- Two switches: **Ocean** and **Effects**, saved on the phone.

## Non-goals
- Bubble-bar / button-tap sounds (dropped by Michael).
- A different sound per creature, volume sliders, music.

## Anti-goals
- Ocean that clicks/gaps at the loop point, or sounds like static.
- Breaking offline mode or the existing saved tank.

## Constraints
- Browsers block audio until a user gesture: ocean starts on the first tap of the tank, not on page load (also after each home-screen launch).
- Must work offline: sound files go in `sw.js` `FILES`, cache bumped `lf-v2` -> `lf-v3` (offline test enforces this).
- No npm packages, no bundler.

## Approaches
- **A. Real recordings supplied by Michael, played with Web Audio** - chosen. Most natural; costs ~15 min finding files and ~0.5-1.5 MB of cache.
- B. All sounds synthesized in code - no files, but the ocean tends to sound like hiss.
- C. Ocean file + synthesized effects - less cartoon-matched effects.

## Decided
- Files (Michael supplies, MP3): `public/assets/sounds/ocean.mp3`, `react-1.mp3`, `react-2.mp3`, `react-3.mp3`, `feed.mp3`.
- Claude's calls (Michael can override):
  - New `public/js/sound.js`: one AudioContext, decoded buffers, separate gain for ocean and effects; unlocked/resumed on first pointerdown; suspended when the page is hidden, resumed when visible.
  - Reaction plays a random `react-*` at a slightly random pitch (0.9-1.1x).
  - Small speaker bubble on the bar opens a Sound panel with two switches (Ocean, Effects). Both default **on**.
  - Saved as `soundOcean` / `soundEffects` booleans in `littlefishes:v1` (missing -> true; no version bump).
  - A sound file that fails to load just stays silent; the tank keeps running.

## Left to the builder
- Exact volumes, fade-in length for the ocean, icon drawing, panel styling (match existing panels).
