"""Shared helpers for drawing scenes as palette-indexed pixel art and exporting them.

A picture is a list of rows of palette indices (`px[y][x]`); `TRANSPARENT` marks pixels a
layer does not draw. Every scene is W x H, the size the web engine shows.
"""
import json
from pathlib import Path

from PIL import Image

W, H = 320, 180
SCALE = 4  # preview images are enlarged this much

TRANSPARENT = None  # layer pixels that are not drawn (exported as alpha 0)

BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]

ROOT = Path(__file__).resolve().parent.parent
ASSETS_DIR = ROOT / "public" / "assets" / "scenes"
PREVIEW_DIR = Path(__file__).resolve().parent / "out"


def dither(x, y, t):
    """True if pixel should take the 'second' color at blend ratio t (0..1).

    Same as `ditherOn` in src/engine/dither.ts, so transitions in the web version match.
    """
    return t * 16 > BAYER[y % 4][x % 4] + 0.5


def canvas(color=TRANSPARENT):
    """A W x H picture filled with one palette index (or transparent)."""
    return [[color] * W for _ in range(H)]


def rect(px, x0, y0, x1, y1, c):
    """Fills the half-open area [x0, x1) x [y0, y1)."""
    for yy in range(y0, y1):
        for xx in range(x0, x1):
            px[yy][xx] = c


def rect_json(x0, y0, x1, y1):
    """Half-open [x0, x1) x [y0, y1) -> {x, y, w, h}."""
    return {"x": x0, "y": y0, "w": x1 - x0, "h": y1 - y0}


def split_by_light(on, off):
    """Splits a picture drawn with a light on and off: pixels the light does not change go to
    the shared layer, the rest to glow_on / glow_off.

    The glow layers therefore fill exactly the holes in the shared layer, so the web version
    can crossfade between them per pixel (Bayer dither) without any alpha blending.
    """
    shared, glow_on, glow_off = (canvas() for _ in range(3))
    for y in range(H):
        for x in range(W):
            if on[y][x] == off[y][x]:
                shared[y][x] = on[y][x]
            else:
                glow_on[y][x] = on[y][x]
                glow_off[y][x] = off[y][x]
    return shared, glow_on, glow_off


def hex_palette(palette):
    """RGB tuples -> the "#rrggbb" strings scene.json uses."""
    return ["#%02x%02x%02x" % c for c in palette]


def to_image(px, palette):
    """Opaque preview image, enlarged by SCALE."""
    img = Image.new("RGB", (W, H))
    img.putdata([palette[c] for row in px for c in row])
    return img.resize((W * SCALE, H * SCALE), Image.NEAREST)


def to_layer_image(px, palette):
    """Layer PNG for the web version: palette colours, fully opaque or fully transparent."""
    img = Image.new("RGBA", (W, H))
    img.putdata([(0, 0, 0, 0) if c is TRANSPARENT else (*palette[c], 255) for row in px for c in row])
    return img


def check_palette(palette):
    """Stops if two slots share a colour. The web version tells slots apart by the colour of
    a pixel (`Palette.indexOf` in src/engine/palette.ts), so it would mix the two up."""
    slots = {}
    for slot, color in enumerate(palette):
        if color in slots:
            raise ValueError(f"palette slots {slots[color]} and {slot} are both #%02x%02x%02x" % color)
        slots[color] = slot


def write_scene(out_dir, palette, layers, meta):
    """Writes each layer as `<name>.png` and `meta` as scene.json into out_dir."""
    check_palette(palette)
    out_dir.mkdir(parents=True, exist_ok=True)
    for name, px in layers.items():
        to_layer_image(px, palette).save(out_dir / f"{name}.png", optimize=True)
    (out_dir / "scene.json").write_text(json.dumps(meta, indent=2) + "\n")
    print(f"exported layers to {out_dir}")


def write_preview(out_dir, name, frames, frame_ms):
    """Writes the first frame (enlarged and 1x) and an animated GIF of all frames."""
    out_dir.mkdir(parents=True, exist_ok=True)
    frames[0].save(out_dir / f"{name}.png")
    frames[0].resize((W, H), Image.NEAREST).save(out_dir / f"{name}_1x.png")
    frames[0].save(out_dir / f"{name}.gif", save_all=True, append_images=frames[1:],
                   duration=frame_ms, loop=0, disposal=2)
    print(f"wrote preview to {out_dir}")
