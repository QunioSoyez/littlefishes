// Keep the phone screen on while littlefishes is showing.
// The browser drops the lock whenever the page is hidden, so ask again when
// it comes back, and on the first touch (some browsers want one).

const NOTE_KEY = 'littlefishes:wakelock-note';

export function keepAwake({ onUnsupported } = {}) {
  if (!('wakeLock' in navigator)) {
    try {
      if (!localStorage.getItem(NOTE_KEY)) {
        localStorage.setItem(NOTE_KEY, '1');
        onUnsupported?.();
      }
    } catch { onUnsupported?.(); }
    return;
  }
  let lock = null;
  async function request() {
    if (lock || document.visibilityState !== 'visible') return;
    try {
      lock = await navigator.wakeLock.request('screen');
      lock.addEventListener('release', () => { lock = null; });
      console.info('littlefishes: screen wake lock on');
    } catch (e) {
      console.info('littlefishes: wake lock not granted yet', e.message);
    }
  }
  document.addEventListener('visibilitychange', request);
  window.addEventListener('pointerdown', request, { passive: true });
  request();
}
