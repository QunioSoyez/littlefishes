// Sound: ocean loop + short effects, played through Web Audio so the loop
// has no gap and several effects can overlap. Phones block audio until the
// user touches the screen, so nothing happens until unlock() is called from
// a pointerdown. A file that fails to load just stays silent.

export const SOUNDS = {
  ocean: 'assets/sounds/ocean.mp3',
  feed: 'assets/sounds/feed.mp3',
  react: ['assets/sounds/react-1.mp3', 'assets/sounds/react-2.mp3', 'assets/sounds/react-3.mp3'],
};

const OCEAN_VOLUME = 0.7;
const EFFECTS_VOLUME = 0.9;
const OCEAN_FADE_IN_SEC = 2;
const OCEAN_FADE_OUT_SEC = 0.5;
// Loop the whole file: ocean.mp3's end is crossfaded into its start, and browsers
// strip the MP3 encoder padding (LAME gapless header). If a click/gap is heard at
// the loop point on some phone, try 0.03 here.
const LOOP_TRIM_SEC = 0;
const MAX_EFFECT_VOICES = 6;
const PITCH_MIN = 0.9, PITCH_MAX = 1.1;

/** Which reaction sound to play and how fast (pitch). */
export function pickReaction(rng, count) {
  return {
    index: Math.min(count - 1, Math.floor(rng() * count)),
    rate: PITCH_MIN + rng() * (PITCH_MAX - PITCH_MIN),
  };
}

export function createSound({
  makeContext = () => new (globalThis.AudioContext ?? globalThis.webkitAudioContext)(),
  fetchFn = (...a) => fetch(...a),
  ocean = true,
  effects = true,
} = {}) {
  let ctx = null, broken = false, loading = null;
  let oceanOn = ocean, effectsOn = effects;
  let fxGain = null;
  let oceanSrc = null, oceanFade = null;
  const buffers = { ocean: null, feed: null, react: [] };
  const voices = new Set();

  async function load(url) {
    try {
      const res = await fetchFn(url);
      if (!res.ok) throw new Error(`${url}: ${res.status}`);
      return await ctx.decodeAudioData(await res.arrayBuffer());
    } catch (e) {
      console.warn('sound not loaded', url, e);
      return null;
    }
  }

  function startOcean() {
    if (!ctx || oceanSrc || !oceanOn || !buffers.ocean) return;
    const t = ctx.currentTime;
    oceanFade = ctx.createGain();
    oceanFade.gain.setValueAtTime(0, t);
    oceanFade.gain.linearRampToValueAtTime(OCEAN_VOLUME, t + OCEAN_FADE_IN_SEC);
    oceanFade.connect(ctx.destination);
    oceanSrc = ctx.createBufferSource();
    oceanSrc.buffer = buffers.ocean;
    oceanSrc.loop = true;
    if (LOOP_TRIM_SEC > 0 && buffers.ocean.duration > LOOP_TRIM_SEC * 4) {
      oceanSrc.loopStart = LOOP_TRIM_SEC;
      oceanSrc.loopEnd = buffers.ocean.duration - LOOP_TRIM_SEC;
    }
    oceanSrc.connect(oceanFade);
    oceanSrc.start();
  }

  function stopOcean() {
    if (!oceanSrc) return;
    const t = ctx.currentTime;
    oceanFade.gain.cancelScheduledValues(t);
    oceanFade.gain.setValueAtTime(oceanFade.gain.value, t);
    oceanFade.gain.linearRampToValueAtTime(0, t + OCEAN_FADE_OUT_SEC);
    oceanSrc.stop(t + OCEAN_FADE_OUT_SEC);
    oceanSrc = null; oceanFade = null;
  }

  function playBuffer(buf, rate = 1) {
    // while audio is paused, drop effects rather than letting them pile up and burst out later
    if (!ctx || ctx.state !== 'running' || !effectsOn || !buf || voices.size >= MAX_EFFECT_VOICES) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    src.connect(fxGain);
    voices.add(src);
    src.onended = () => voices.delete(src);
    src.start();
  }

  // pause audio while the app is hidden (screen off, other app)
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (!ctx) return;
      (document.hidden ? ctx.suspend() : ctx.resume()).catch(() => {});
    });
  }

  return {
    /** Call from a user gesture (pointerdown). Safe to call on every touch. */
    async unlock() {
      if (broken) return;
      if (!ctx) {
        try { ctx = makeContext(); } catch (e) { broken = true; console.warn('no Web Audio', e); return; }
        fxGain = ctx.createGain();
        fxGain.gain.value = EFFECTS_VOLUME;
        fxGain.connect(ctx.destination);
        loading = (async () => {
          [buffers.ocean, buffers.feed, ...buffers.react] =
            await Promise.all([SOUNDS.ocean, SOUNDS.feed, ...SOUNDS.react].map(load));
        })();
      }
      // 'suspended', or iOS's 'interrupted' after a call / screen lock
      if (ctx.state !== 'running') await ctx.resume().catch(() => {});
      await loading;
      startOcean();
    },
    setOcean(on) {
      oceanOn = on;
      if (on) startOcean(); else stopOcean();
    },
    setEffects(on) { effectsOn = on; },
    playFeed() { playBuffer(buffers.feed); },
    playReaction(rng = Math.random) {
      const loaded = buffers.react.filter(Boolean);
      if (!loaded.length) return;
      const { index, rate } = pickReaction(rng, loaded.length);
      playBuffer(loaded[index], rate);
    },
  };
}
