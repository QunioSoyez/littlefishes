// Offline support. Serves from the cache straight away and refreshes the
// cache in the background, so an update shows up on the next launch.
// Bump CACHE when the file list changes; old caches are deleted on activate.

const CACHE = 'lf-v3';
const CREATURES = ['bubblefish', 'clownfish', 'crab', 'pufferfish', 'seahorse', 'starfish', 'stingray', 'swordfish'];
const FILES = [
  './', 'index.html', 'landing.css', 'tank', 'styles.css', 'manifest.webmanifest', 'favicon.ico',
  'assets/logo/littlefishes-logo.webp', 'assets/logo/littlefishes-logo-460.webp',
  'js/main.js', 'js/scene.js', 'js/scenes.js', 'js/creatures.js', 'js/feed.js', 'js/bubbles.js',
  'js/state.js', 'js/ui.js', 'js/uploads.js', 'js/wakelock.js', 'js/sound.js',
  'assets/backgrounds/reef.webp', 'assets/backgrounds/thumbs/reef.webp',
  'assets/foregrounds/reef-coral.webp', 'assets/foregrounds/thumbs/reef-coral.webp',
  'assets/sounds/ocean.mp3', 'assets/sounds/feed.mp3',
  'assets/sounds/react-1.mp3', 'assets/sounds/react-2.mp3', 'assets/sounds/react-3.mp3',
  'assets/icons/icon-192.png', 'assets/icons/icon-512.png', 'assets/icons/maskable-512.png',
  ...CREATURES.flatMap(id => [`assets/creatures/${id}.webp`, `assets/creatures/thumbs/${id}.webp`]),
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(req, { ignoreSearch: true });
    const fresh = fetch(req).then(res => {
      if (res.ok) cache.put(req, res.clone());
      return res;
    }).catch(() => null);
    if (cached) { e.waitUntil(fresh); return cached; }
    return (await fresh) ?? new Response('Offline', { status: 503 });
  })());
});
