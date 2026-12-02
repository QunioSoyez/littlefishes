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


# Foreground: coral clumps in the bottom corners of the cropped background.
# Polygons are fractions of the cropped background (x, y); tuned by eye.
FG_REGIONS = [  # traced on the 1285x683 cropped reef background
    [(0.0000, 0.6999), (0.0724, 0.7028), (0.0724, 0.7833), (0.0856, 0.7862), (0.1012, 0.7848), (0.1245, 0.7950), (0.1401, 0.8053), (0.1556, 0.8155), (0.1673, 0.8419), (0.1805, 0.8682), (0.1946, 0.8858), (0.2086, 0.9004), (0.2163, 0.9297), (0.2195, 0.9663), (0.2210, 1.0000), (0.0000, 1.0000)],  # bottom-left
    [(0.8428, 1.0000), (0.8444, 0.9663), (0.8599, 0.9195), (0.8716, 0.9107), (0.8405, 0.9180), (0.8016, 0.9180), (0.7626, 0.9034), (0.7432, 0.8814), (0.7346, 0.8375), (0.7455, 0.7906), (0.7689, 0.7672), (0.7767, 0.7321), (0.7860, 0.7086), (0.8132, 0.7013), (0.8405, 0.6925), (0.8482, 0.6706), (0.8677, 0.6501), (0.8911, 0.6413), (0.9105, 0.6325), (0.9152, 0.6120), (0.9183, 0.5681), (0.9339, 0.5447), (0.9572, 0.5403), (0.9805, 0.5300), (1.0000, 0.5271), (1.0000, 1.0000)],  # bottom-right
]


FG_TRIM_PX = 8


def make_foreground(bg):
    """Cut the corner coral out of the background into a transparent layer."""
    w, h = bg.size
    region = Image.new("L", (w, h), 0)
    draw = ImageDraw.Draw(region)
    for poly in FG_REGIONS:
        draw.polygon([(x * w, y * h) for x, y in poly], fill=255)
    inside = np.asarray(region) > 0

    rgb = np.asarray(bg.convert("RGB")).astype(np.int16)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    water = (b > r + 40) & (g > r + 30) & (rgb.mean(-1) < 125)
    sand = (r > 150) & (g > 135) & (b > 95) & (r - b < 90) & (abs(r - g) < 40)

    # only trim sand/water in a thin band just inside the traced outline,
    # so light or blue coral further in is never eaten
    core = inside.copy()
    for _ in range(FG_TRIM_PX):
        core = ~_dilate(~core)
    band = inside & ~core
    outside = ~inside
    loose = _grow(outside, outside | (band & (water | sand)))  # trimmable bits touching the outside
    keep = inside & ~loose

    # fill holes: anything not reachable from outside the shape is kept
    edge = np.zeros_like(keep)
    edge[0, :] = edge[-1, :] = edge[:, 0] = edge[:, -1] = True
    keep = ~_grow(edge & ~keep, ~keep)

    alpha = Image.fromarray((keep * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))
    out = bg.convert("RGBA")
    out.putalpha(alpha)
    return out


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

    fg = make_foreground(bg)
    save_webp(fg, ASSETS / "foregrounds" / "reef-coral.webp", q=88)
    save_webp(fit(fg, 256), ASSETS / "foregrounds" / "thumbs" / "reef-coral.webp")
    check = Image.new("RGBA", fg.size, (255, 0, 255, 255))
    check.alpha_composite(fg)
    check.convert("RGB").save(OUT / "foreground-check.png")
    print("tools/out/foreground-check.png")

    make_icons(sprites["clownfish"])
    contact_sheet(sprites, bg)


if __name__ == "__main__":
    main()
