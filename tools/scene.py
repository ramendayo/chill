"""Rainy window scene - pixel art generated in code (320x180, 17-color palette)."""
import argparse
import json
import math
import random
from pathlib import Path

from PIL import Image

W, H = 320, 180
SCALE = 4

PAL = [
    (14, 20, 32),    # 0 darkest
    (26, 34, 50),    # 1
    (37, 47, 66),    # 2 wall
    (51, 64, 90),    # 3
    (70, 84, 110),   # 4
    (92, 107, 133),  # 5
    (122, 135, 156), # 6
    (154, 165, 181), # 7
    (194, 202, 211), # 8
    (226, 230, 234), # 9
    (58, 42, 34),    # 10 dark wood / coffee
    (107, 74, 53),   # 11 wood
    (168, 116, 74),  # 12 light wood
    (224, 168, 96),  # 13 lamp
    (245, 216, 152), # 14 lamp light
    (74, 94, 78),    # 15 leaf dark
    (111, 138, 106), # 16 leaf light
]

BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]


def dither(x, y, t):
    """True if pixel should take the 'second' color at blend ratio t (0..1)."""
    return t * 16 > BAYER[y % 4][x % 4] + 0.5


# window geometry
WX0, WY0, WX1, WY1 = 40, 16, 220, 128     # outer frame
GX0, GY0, GX1, GY1 = 46, 22, 214, 122     # glass
MX = 128  # vertical mullion x
MY = 70   # horizontal mullion y
DESK_Y = 130
LAMP_X = 268
PULL_X = LAMP_X + 9     # pull chain, inside the shade's right half so the lamp's hit area covers it
PULL_TOP_Y = 99         # first chain pixel, just below the shade's rim
PULL_KNOB_Y = 112       # top of the knob at the chain's end
PLANT_X = 22
MUG_X = 178


TRANSPARENT = None  # layer pixels that are not drawn (exported as alpha 0)


def rect(px, x0, y0, x1, y1, c):
    for yy in range(y0, y1):
        for xx in range(x0, x1):
            px[yy][xx] = c


def draw_wall(lamp_on):
    """Wall background, plus the lamp's glow on it when the lamp is on."""
    px = [[2] * W for _ in range(H)]

    # wall: subtle vertical dither, darker toward the bottom/corners
    for y in range(H):
        for x in range(W):
            t = min(1, abs(x - 140) / 260 + y / 600)
            px[y][x] = 1 if dither(x, y, t * 0.7) else 2

    if not lamp_on:
        return px

    # lamp glow on wall
    gx, gy = LAMP_X, 92
    for y in range(H):
        for x in range(W):
            d = math.hypot((x - gx) * 0.85, y - gy)
            R = 95
            if d < R:
                t = (1 - d / R) ** 2
                if dither(x, y, min(1, t * 1.6)):
                    px[y][x] = 3
                if t > 0.35 and dither(x + 1, y + 2, (t - 0.35) * 1.2):
                    px[y][x] = 4
                if t > 0.6 and dither(x + 2, y + 1, (t - 0.6) * 1.0):
                    px[y][x] = 11
    return px


def build_outside(rng):
    """Sky and buildings seen through the glass. Returns ({(x, y): color}, lit windows)."""
    # sky (gradient, lighter near horizon) + far/near buildings
    sky = {}
    for y in range(GY0, GY1):
        for x in range(GX0, GX1):
            t = (y - GY0) / (GY1 - GY0)
            sky[(x, y)] = 6 if not dither(x, y, t * 1.1) else 5
    # far buildings
    x = GX0
    while x < GX1:
        w = rng.randint(8, 18)
        h = rng.randint(18, 40)
        for yy in range(GY1 - h, GY1):
            for xx in range(x, min(x + w, GX1)):
                sky[(xx, yy)] = 5
        x += w + rng.randint(0, 3)
    # near buildings with lit windows
    lit = []
    x = GX0 - 4
    while x < GX1:
        w = rng.randint(14, 26)
        h = rng.randint(10, 30)
        top = GY1 - h
        for yy in range(top, GY1):
            for xx in range(max(x, GX0), min(x + w, GX1)):
                sky[(xx, yy)] = 4
        for yy in range(top + 3, GY1 - 1, 4):
            for xx in range(x + 2, x + w - 2, 4):
                if GX0 <= xx < GX1 - 1 and rng.random() < 0.3:
                    c = 13 if rng.random() < 0.55 else 7
                    sky[(xx, yy)] = c
                    sky[(xx + 1, yy)] = c
                    lit.append((xx, yy, c))
        x += w + rng.randint(1, 4)
    return sky, lit


def draw_room(px, lamp_on):
    """Everything in front of the outside view: frame, desk, lamp, plant pot, mug, books."""
    # window frame
    rect(px, WX0, WY0, WX1, GY0, 4)
    rect(px, WX0, GY1, WX1, WY1, 4)
    rect(px, WX0, WY0, GX0, WY1, 4)
    rect(px, GX1, WY0, WX1, WY1, 4)
    rect(px, MX - 2, GY0, MX + 2, GY1, 4)
    rect(px, GX0, MY - 1, GX1, MY + 2, 4)
    # highlights / shadows on frame
    rect(px, WX0, WY0, WX1, WY0 + 1, 5)
    rect(px, WX0, WY0, WX0 + 1, WY1, 5)
    rect(px, GX0, GY0, GX1, GY0 + 1, 3)          # inner top shadow
    rect(px, MX + 1, GY0, MX + 2, GY1, 3)
    rect(px, GX0, MY + 1, GX1, MY + 2, 3)
    rect(px, WX0 - 2, WY1 - 2, WX1 + 2, WY1, 5)  # sill lip
    rect(px, WX0 - 2, WY1, WX1 + 2, WY1 + 1, 1)

    # desk
    rect(px, 0, DESK_Y, W, DESK_Y + 2, 12)
    rect(px, 0, DESK_Y + 2, W, DESK_Y + 9, 11)
    rect(px, 0, DESK_Y + 9, W, DESK_Y + 10, 10)
    rect(px, 0, DESK_Y + 10, W, H, 0)
    for y in range(DESK_Y + 10, H):
        for x in range(W):
            if dither(x, y, 0.25):
                px[y][x] = 1
    # warm light pooling on desk under lamp
    if lamp_on:
        for y in range(DESK_Y, DESK_Y + 9):
            for x in range(W):
                d = abs(x - LAMP_X)
                if d < 60 and dither(x, y, (1 - d / 60) * 0.8):
                    px[y][x] = 12 if px[y][x] == 11 else (14 if d < 20 and y < DESK_Y + 2 else px[y][x])

    # lamp (when off, the shade and rim are one palette step darker)
    shade, shade_edge, rim = (13, 12, 14) if lamp_on else (12, 11, 12)
    rect(px, LAMP_X - 8, DESK_Y - 3, LAMP_X + 8, DESK_Y, 3)       # base
    rect(px, LAMP_X - 8, DESK_Y - 3, LAMP_X + 8, DESK_Y - 2, 5)
    rect(px, LAMP_X - 1, 98, LAMP_X + 1, DESK_Y - 3, 4)           # stem
    for i, yy in enumerate(range(80, 99)):                        # shade (trapezoid)
        half = 9 + i // 2
        for xx in range(LAMP_X - half, LAMP_X + half):
            px[yy][xx] = shade if xx < LAMP_X + half - 3 else shade_edge
        px[yy][LAMP_X - half] = shade_edge
    rect(px, LAMP_X - 18, 98, LAMP_X + 18, 99, rim)               # lit rim

    # plant (left)
    rect(px, PLANT_X - 8, DESK_Y - 14, PLANT_X + 8, DESK_Y, 11)
    rect(px, PLANT_X - 9, DESK_Y - 16, PLANT_X + 9, DESK_Y - 13, 12)
    rect(px, PLANT_X + 4, DESK_Y - 13, PLANT_X + 8, DESK_Y, 10)

    # mug
    rect(px, MUG_X - 7, DESK_Y - 14, MUG_X + 7, DESK_Y, 8)
    rect(px, MUG_X + 3, DESK_Y - 14, MUG_X + 7, DESK_Y, 7)
    rect(px, MUG_X - 7, DESK_Y - 14, MUG_X + 7, DESK_Y - 13, 9)
    rect(px, MUG_X - 6, DESK_Y - 13, MUG_X + 6, DESK_Y - 12, 10)  # coffee
    for yy in range(DESK_Y - 11, DESK_Y - 4):
        px[yy][MUG_X + 9] = 7
    px[DESK_Y - 11][MUG_X + 8] = 7
    px[DESK_Y - 5][MUG_X + 8] = 7
    rect(px, MUG_X - 8, DESK_Y, MUG_X + 8, DESK_Y + 1, 10)        # contact shadow

    # books stack near lamp
    rect(px, 226, DESK_Y - 6, 250, DESK_Y, 5)
    rect(px, 228, DESK_Y - 10, 248, DESK_Y - 6, 3)
    rect(px, 226, DESK_Y - 6, 250, DESK_Y - 5, 6)
    rect(px, 228, DESK_Y - 10, 248, DESK_Y - 9, 4)


def draw_pull_chain(px, lamp_on):
    """The lamp's pull chain at rest. Preview only: the web version draws (and swings) it
    itself from the "pullChainTop" / "pullChainKnob" points, so it is not in the layers."""
    # alternating shades read as beads; lit from above when the lamp is on
    link, link_dark, knob = (8, 7, 13) if lamp_on else (6, 5, 11)
    for yy in range(PULL_TOP_Y, PULL_KNOB_Y):
        px[yy][PULL_X] = link if yy % 2 else link_dark
    rect(px, PULL_X, PULL_KNOB_Y, PULL_X + 2, PULL_KNOB_Y + 3, knob)
    px[PULL_KNOB_Y][PULL_X] = link                                # highlight on the knob


def build_static(rng, lamp_on=True):
    """Flattened static frame (wall, outside, room) used by the preview."""
    px = draw_wall(lamp_on)
    sky, lit = build_outside(rng)
    for (x, y), c in sky.items():
        px[y][x] = c
    draw_room(px, lamp_on)
    draw_pull_chain(px, lamp_on)
    return px, sky, lit


def plant_leaves(px, frame):
    sway = math.sin(frame * 2 * math.pi / 48)
    leaves = [(-1, 22, -6), (1, 24, 6), (-1, 16, -10), (1, 18, 10), (0, 26, 1)]
    for side, length, lean in leaves:
        for i in range(length):
            t = i / length
            x = PLANT_X + int(lean * t + sway * 1.5 * t * t + side * t * t * 4)
            y = DESK_Y - 16 - i
            if 0 <= x < W - 1 and 0 <= y < H:
                px[y][x] = 15
                if i % 3 == 0 and 0 < i < length - 2:
                    px[y][x + side if side else x + 1] = 16 if t > 0.3 else 15


def render_frame(base, sky, lit, frame, rng_seed=7):
    px = [row[:] for row in base]
    rng = random.Random(rng_seed)

    # rain streaks inside the glass
    for i in range(70):
        sx = rng.randint(GX0, GX1 + 30)
        sy = rng.randint(GY0, GY1)
        spd = rng.choice([4, 5, 6])
        y = GY0 + (sy - GY0 + frame * spd) % (GY1 - GY0)
        x = sx - (frame * spd) // 3 % 200
        x = GX0 + (x - GX0) % (GX1 - GX0)
        for k in range(4):
            xx, yy = x - k // 3, y - k
            if GX0 <= xx < GX1 and GY0 <= yy < GY1 and px[yy][xx] in (4, 5, 6, 13, 7):
                px[yy][xx] = 7 if k < 2 else 6

    # window light flicker (a few lit windows turn off/on)
    for j, (x, y, c) in enumerate(lit):
        if (j * 7 + frame // 12) % 23 == 0:
            px[y][x] = px[y][x + 1] = 4

    # droplets sliding down the glass with trails
    for i in range(14):
        dx = rng.randint(GX0 + 2, GX1 - 3)
        if abs(dx - MX) < 4:
            continue
        pane_top = GY0 + 2 if rng.random() < 0.5 else MY + 3
        pane_bot = MY - 2 if pane_top < MY else GY1 - 1
        span = pane_bot - pane_top
        speed = rng.choice([0, 0, 1, 1, 2])
        start = rng.randint(0, span)
        dy = pane_top + (start + (frame * speed) // 2) % span
        trail = min(dy - pane_top, 6 if speed else 0)
        for k in range(1, trail):
            if px[dy - k][dx] not in (3, 4):
                px[dy - k][dx] = 7 if px[dy - k][dx] in (5, 6) else px[dy - k][dx]
        px[dy][dx] = 8
        px[dy][dx + 1] = 7
        px[dy + 1][dx] = 7
        px[dy - 1][dx] = 9

    # static condensation dots
    for i in range(60):
        x = rng.randint(GX0, GX1 - 1)
        y = rng.randint(GY0, GY1 - 1)
        if px[y][x] in (5, 6):
            px[y][x] = 7

    # steam from mug
    for s in range(2):
        for i in range(14):
            phase = (i + frame * 0.5 + s * 7) % 14
            y = DESK_Y - 16 - int(phase * 1.6)
            x = MUG_X - 2 + s * 4 + int(math.sin((phase + frame * 0.2 + s * 3) * 0.6) * 2)
            if (i + s) % 2 == 0 and phase < 12:
                px[y][x] = 9 if phase < 5 else (8 if phase < 9 else 7)

    plant_leaves(px, frame)
    return px


def to_image(px):
    img = Image.new("RGB", (W, H))
    img.putdata([PAL[c] for row in px for c in row])
    return img.resize((W * SCALE, H * SCALE), Image.NEAREST)


# ---------------------------------------------------------------------------
# Layer export for the web version
# ---------------------------------------------------------------------------

ROOT = Path(__file__).resolve().parent.parent
EXPORT_DIR = ROOT / "public" / "assets" / "scenes" / "rainy-window"
PREVIEW_DIR = Path(__file__).resolve().parent / "out"
STATIC_SEED = 42


def room_layer(sky, lamp_on):
    """Wall + room with the glass left transparent (pixels where the outside shows through)."""
    px = draw_wall(lamp_on)
    for (x, y) in sky:
        px[y][x] = TRANSPARENT
    draw_room(px, lamp_on)
    return px


def split_by_lamp(on, off):
    """Pixels shared by both lamp states go to the room; the rest go to glow_on / glow_off.

    The glow layers therefore fill exactly the holes in room.png, so the web version can
    crossfade between them per pixel (Bayer dither) without any alpha blending.
    """
    room, glow_on, glow_off = ([[TRANSPARENT] * W for _ in range(H)] for _ in range(3))
    for y in range(H):
        for x in range(W):
            if on[y][x] == off[y][x]:
                room[y][x] = on[y][x]
            else:
                glow_on[y][x] = on[y][x]
                glow_off[y][x] = off[y][x]
    return room, glow_on, glow_off


def to_layer_image(px):
    img = Image.new("RGBA", (W, H))
    img.putdata([(0, 0, 0, 0) if c is TRANSPARENT else (*PAL[c], 255) for row in px for c in row])
    return img


def rect_json(x0, y0, x1, y1):
    """Half-open [x0, x1) x [y0, y1) -> {x, y, w, h}."""
    return {"x": x0, "y": y0, "w": x1 - x0, "h": y1 - y0}


def glass_panes():
    """The four glass panes between frame, mullions and their shadow lines.

    Objects on the desk (the mug) may stand in front of a pane; room.png covers them.
    """
    left, right = (GX0, MX - 2), (MX + 2, GX1)
    top, bottom = (GY0 + 1, MY - 1), (MY + 2, GY1)
    return [rect_json(xs[0], ys[0], xs[1], ys[1]) for ys in (top, bottom) for xs in (left, right)]


def scene_meta(lit):
    return {
        "size": {"w": W, "h": H},
        "palette": ["#%02x%02x%02x" % c for c in PAL],
        "background": 0,
        # rain is clipped to this; room.png hides the mullions on top of it
        "glass": rect_json(GX0, GY0, GX1, GY1),
        "panes": glass_panes(),
        # order matters: the flicker pattern is keyed by index (see render_frame)
        "windowLights": [{"x": x, "y": y, "w": 2, "h": 1, "color": c} for x, y, c in lit],
        "windowLightOffColor": 4,
        "rects": {
            # hit areas, slightly larger than the drawn object
            "lamp": rect_json(LAMP_X - 18, 80, LAMP_X + 18, DESK_Y),
            "mug": rect_json(MUG_X - 8, DESK_Y - 14, MUG_X + 10, DESK_Y + 1),
        },
        "points": {
            # where steam starts rising (render_frame: y = DESK_Y - 16 - phase * 1.6)
            "steam": {"x": MUG_X, "y": DESK_Y - 16},
            # base of the plant stems (plant_leaves: y = DESK_Y - 16 - i)
            "plant": {"x": PLANT_X, "y": DESK_Y - 16},
            # lamp pull chain (draw_pull_chain): first chain pixel, and top-left of the knob
            "pullChainTop": {"x": PULL_X, "y": PULL_TOP_Y},
            "pullChainKnob": {"x": PULL_X, "y": PULL_KNOB_Y},
        },
    }


def export(out_dir):
    sky, lit = build_outside(random.Random(STATIC_SEED))

    outside = [[TRANSPARENT] * W for _ in range(H)]
    for (x, y), c in sky.items():
        outside[y][x] = c
    # lit windows are drawn (and flickered) by the web version
    for x, y, _ in lit:
        outside[y][x] = outside[y][x + 1] = 4

    room, glow_on, glow_off = split_by_lamp(room_layer(sky, True), room_layer(sky, False))

    out_dir.mkdir(parents=True, exist_ok=True)
    for name, px in [("outside", outside), ("room", room), ("glow_on", glow_on), ("glow_off", glow_off)]:
        to_layer_image(px).save(out_dir / f"{name}.png", optimize=True)
    (out_dir / "scene.json").write_text(json.dumps(scene_meta(lit), indent=2) + "\n")
    print(f"exported layers to {out_dir}")


def preview(out_dir):
    base, sky, lit = build_static(random.Random(STATIC_SEED))
    frames = [to_image(render_frame(base, sky, lit, f)) for f in range(48)]
    out_dir.mkdir(parents=True, exist_ok=True)
    frames[0].save(out_dir / "rainy_window.png")
    frames[0].resize((W, H), Image.NEAREST).save(out_dir / "rainy_window_1x.png")
    frames[0].save(out_dir / "rainy_window.gif", save_all=True, append_images=frames[1:],
                   duration=90, loop=0, disposal=2)
    print(f"wrote preview to {out_dir}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)
    p_export = sub.add_parser("export", help="write static layers + scene.json for the web version")
    p_export.add_argument("--out", type=Path, default=EXPORT_DIR)
    p_preview = sub.add_parser("preview", help="write the original PNG/GIF preview")
    p_preview.add_argument("--out", type=Path, default=PREVIEW_DIR)
    args = parser.parse_args()
    (export if args.command == "export" else preview)(args.out)
