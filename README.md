<p align="center"><img src="docs/images/littlefishes-logo.png" alt="Little Fishes" width="460"></p>

A cartoon aquarium for a spare phone on your desk. Live at **https://littlefishes.xyz**

- Creatures swim in the water and crawl along the sand, in front of a reef with coral in the foreground.
- **Tap a creature** and it blows bubbles and darts off.
- **Tap the water** for the controls: **Feed** (pellets sink, the fish race for them), **Creatures** (add or remove up to 15), **Scene** (change the background and front coral, or use your own picture / transparent PNG).
- **Add to Home screen** on a phone: opens full screen, keeps the screen on, works offline.
- Your tank is saved on your phone. Nothing is sent anywhere.

## Run locally

Needs Node 21 or newer.

```
npm install
npx wrangler dev
```

Open http://localhost:8787 (the aquarium itself is at http://localhost:8787/tank).

## Tests

```
npm test
```

## Images

The creature, background and coral images in `public/assets/` are generated from the concept art with:

```
pip install -r tools/requirements.txt
python tools/make_assets.py --concepts <folder with the concept art>
```

## Deploy

A Cloudflare Worker serving `public/` as static assets (`wrangler.jsonc`), deployed from GitHub on every push to `main`.

## License

MIT
