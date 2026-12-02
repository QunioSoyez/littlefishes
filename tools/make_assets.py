"""Turn the littlefishes concept art into web assets.

Usage (from the repo root):
    python tools/make_assets.py --concepts C:\\01apps\\littlefishes\\concepts

Reads   <concepts>/<creature>.png and <concepts>/background.jpg
Writes  public/assets/creatures/<id>.webp (+ thumbs/)
        public/assets/backgrounds/reef.webp (+ thumbs/)
        public/assets/icons/icon-192.png, icon-512.png, maskable-512.png
        tools/out/preview.png  (contact sheet for checking cut-outs; not committed)
"""
import argparse
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "public" / "assets"
OUT = ROOT / "tools" / "out"

CREATURES = ["bubblefish", "clownfish", "crab", "pufferfish",
             "seahorse", "starfish", "stingray", "swordfish"]

# --- cut-out tuning -------------------------------------------------------
WHITE_MIN_BRIGHT = 200   # mean RGB above this + low colour = white paper
WHITE_MAX_SAT = 28       # max(R,G,B) - min(R,G,B)
GLOW_MIN_BRIGHT = 170    # pale blue glow: fairly bright ...
GLOW_MAX_SAT = 95        # ... not very saturated ...
                         # ... and blue >= red (checked in code)
ERODE_PX = 1             # pull the edge in to drop leftover glow fringe
FEATHER = 0.8            # soft edge (Gaussian radius)
CREATURE_MAX = 512       # long side of creature sprite
THUMB = 128
BG_MAX_W = 1600
WATER_BLUE = (11, 95, 134)
# creatures with no pale blue of their own: glow trapped between legs/claws
# can't be reached from the edge, so remove pale blue everywhere for these
GLOW_EVERYWHERE = {"crab"}


def _dilate(m):
    d = m.copy()
    d[1:, :] |= m[:-1, :]
    d[:-1, :] |= m[1:, :]
    d[:, 1:] |= m[:, :-1]
    d[:, :-1] |= m[:, 1:]
    return d


def _grow(seed, allowed):
    """Flood fill: grow `seed` through 4-connected `allowed` pixels."""
    cur = seed & allowed
    while True:
        nxt = _dilate(cur) & allowed
        if (nxt == cur).all():
            return cur
        cur = nxt


def cutout(img, glow_everywhere=False):
    rgb = np.asarray(img.convert("RGB")).astype(np.int16)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    mx, mn = rgb.max(-1), rgb.min(-1)
    bright, sat = rgb.mean(-1), mx - mn
    whiteish = (bright > WHITE_MIN_BRIGHT) & (sat < WHITE_MAX_SAT)
    glow = (bright > GLOW_MIN_BRIGHT) & (sat < GLOW_MAX_SAT) & (b >= r)
    bg_like = whiteish | glow

    border = np.zeros_like(bg_like)
    border[0, :] = border[-1, :] = border[:, 0] = border[:, -1] = True
    background = _grow(border, bg_like)
    fg = ~background

    # keep only the creature's main body (drops splashes/specks)
    h, w = fg.shape
    seed = np.zeros_like(fg)
    seed[int(h * .35):int(h * .65), int(w * .35):int(w * .65)] = True
    fg = _grow(seed & fg, fg)
    if glow_everywhere:
        fg &= ~(b > r + 30)  # anything clearly bluer than red

    for _ in range(ERODE_PX):  # erode = shrink fg
        fg = ~_dilate(~fg)

    alpha = Image.fromarray((fg * 255).astype(np.uint8))
    if FEATHER:
        alpha = alpha.filter(ImageFilter.GaussianBlur(FEATHER))
    out = img.convert("RGBA")
    out.putalpha(alpha)
    return out.crop(out.getbbox())


def fit(img, long_side):
    img = img.copy()
    img.thumbnail((long_side, long_side), Image.LANCZOS)
    return img


def crop_frame(img):
    """Crop the white rounded frame around the background picture."""
    rgb = np.asarray(img.convert("RGB")).astype(np.int16)
    white = (rgb.mean(-1) > 225) & ((rgb.max(-1) - rgb.min(-1)) < 40)
    rows = np.where(white.mean(1) < 0.2)[0]   # rows/cols that are mostly picture
    cols = np.where(white.mean(0) < 0.2)[0]
    t, btm, l, rt = rows[0], rows[-1], cols[0], cols[-1]
    inset = int(min(img.size) * 0.03)  # clear the rounded corners
    return img.crop((l + inset, t + inset, rt - inset, btm - inset))


def save_webp(img, path, q=88):
    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path, "WEBP", quality=q, method=6)
    print(f"{path.relative_to(ROOT)}  {img.size[0]}x{img.size[1]}  {path.stat().st_size // 1024} KB")


def make_icons(clown):
    d = ASSETS / "icons"
    d.mkdir(parents=True, exist_ok=True)
    for size, pad, name in [(192, .12, "icon-192.png"), (512, .12, "icon-512.png"),
                            (512, .22, "maskable-512.png")]:
        c = Image.new("RGBA", (size, size), WATER_BLUE + (255,))
        f = fit(clown, int(size * (1 - 2 * pad)))
        c.alpha_composite(f, ((size - f.width) // 2, (size - f.height) // 2))
        c.convert("RGB").save(d / name)
        print(f"public/assets/icons/{name}")


def contact_sheet(sprites, bg):
    cell = 260
    sheet = Image.new("RGB", (cell * 4, cell * 4), (255, 255, 255))
    dark = Image.new("RGBA", (cell, cell), (20, 40, 70, 255))
    bgc = fit(bg, cell * 2).resize((cell, cell))
    for i, (cid, s) in enumerate(sprites.items()):
        for row, base in enumerate([dark, bgc.convert("RGBA")]):
            tile = base.copy()
            f = fit(s, cell - 20)
            tile.alpha_composite(f, ((cell - f.width) // 2, (cell - f.height) // 2))
            ImageDraw.Draw(tile).text((6, 4), cid, fill=(255, 255, 0))
            sheet.paste(tile.convert("RGB"), ((i % 4) * cell, ((i // 4) * 2 + row) * cell))
    OUT.mkdir(parents=True, exist_ok=True)
    sheet.save(OUT / "preview.png")
    print(f"tools/out/preview.png")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--concepts", required=True, type=Path)
    a = ap.parse_args()

    sprites = {}
    for cid in CREATURES:
        s = cutout(Image.open(a.concepts / f"{cid}.png"), cid in GLOW_EVERYWHERE)
        s = fit(s, CREATURE_MAX)
        sprites[cid] = s
        save_webp(s, ASSETS / "creatures" / f"{cid}.webp")
        save_webp(fit(s, THUMB), ASSETS / "creatures" / "thumbs" / f"{cid}.webp")

    bg = crop_frame(Image.open(a.concepts / "background.jpg"))
    if bg.width > BG_MAX_W:
        bg = bg.resize((BG_MAX_W, round(bg.height * BG_MAX_W / bg.width)), Image.LANCZOS)
    save_webp(bg.convert("RGB"), ASSETS / "backgrounds" / "reef.webp", q=85)
    save_webp(fit(bg, 256).convert("RGB"), ASSETS / "backgrounds" / "thumbs" / "reef.webp")

    make_icons(sprites["clownfish"])
    contact_sheet(sprites, bg)


if __name__ == "__main__":
    main()
