"""Campfire scene - a night clearing with a fire, a tent and a pile of firewood."""
import math
import random

from pixelart import (
    ASSETS_DIR, H, W, canvas, dither, hex_palette, rect_json, to_image,
    write_preview, write_scene,
)

ID = "campfire"
EXPORT_DIR = ASSETS_DIR / ID

PAL = [
    (11, 15, 28),    # 0 night sky, darkest
    (18, 26, 44),    # 1 sky / unlit ground
    (27, 39, 64),    # 2 sky near the horizon
    (40, 58, 88),    # 3 moonlit stone / tent in shadow
    (60, 84, 118),   # 4 dim star, stone highlight
    (176, 192, 214), # 5 moon, bright star
    (74, 26, 20),    # 6 ember, darkest
    (168, 54, 28),   # 7 flame red
    (224, 112, 42),  # 8 flame orange
    (245, 181, 69),  # 9 flame yellow
    (255, 240, 192), # 10 flame core
    (36, 22, 15),    # 11 earth / wood, dark
    (62, 38, 24),    # 12 earth / wood
    (102, 64, 42),   # 13 firelit earth / wood
    (154, 106, 64),  # 14 brightly firelit
    (15, 28, 24),    # 15 pine, dark
    (28, 48, 40),    # 16 pine, firelit
]

HORIZON_Y = 104          # where the far treeline meets the ground
FIRE_X, FIRE_Y = 160, 140  # centre of the ember bed; flames rise from here
LIGHT_RADIUS = 115       # how far the firelight reaches (in light_at's squashed distance)
LIGHT_SQUASH = 2.6       # vertical distance counts this much more, as the ground recedes
TENT_X, TENT_TOP_Y, TENT_BASE_Y, TENT_HALF = 74, 88, 132, 40
WOOD_X, WOOD_Y = 226, 154  # centre of the firewood pile
MOON_X, MOON_Y, MOON_R = 262, 28, 8
# Marshmallow skewer, drawn and swung by the web version (not part of the layers): it stands
# in the ground left of the fire and tips over to hold the marshmallow at the flame's edge.
# The stick is rigid: its length is base -> held-out tip, and the rest tip only sets the
# direction it stands in.
# Sized to the fire ring (about 7 stones across): a stick a little over two stones long,
# stuck in right against the ring's left end.
SKEWER_BASE = (134, 145)      # where the stick meets the ground; it pivots here
SKEWER_REST_TIP = (136, 129)  # marshmallow while the skewer stands
SKEWER_OUT_TIP = (145, 133)   # marshmallow while held out, just off the left edge of the flame so it stays visible
STATIC_SEED = 11
STAR_COUNT = 70
SKY_COLORS = {0, 1, 2}   # stars only show over these (not over trees or the moon)


def light_at(x, y):
    """Firelight 0..1 at a pixel. Vertical distance counts more, as the ground recedes."""
    d = math.hypot(x - FIRE_X, (y - FIRE_Y) * LIGHT_SQUASH)
    return max(0.0, 1 - d / LIGHT_RADIUS) ** 1.5


def ramp(x, y, t, colors, thresholds):
    """Steps through `colors` as light `t` passes each threshold, dithered over 0.12 of t."""
    color = colors[0]
    for nxt, th in zip(colors[1:], thresholds):
        if dither(x, y, min(1.0, max(0.0, (t - th) / 0.12))):
            color = nxt
    return color


def lit_or(x, y, lit, unlit_color, colors, thresholds):
    """`unlit_color` in the dim state; otherwise the firelit ramp at this pixel."""
    if not lit:
        return unlit_color
    return ramp(x, y, light_at(x, y), colors, thresholds)


# ---------------------------------------------------------------------------
# Drawing
# ---------------------------------------------------------------------------

def draw_sky(px):
    for y in range(HORIZON_Y):
        t = y / HORIZON_Y
        for x in range(W):
            if t < 0.55:
                px[y][x] = 1 if dither(x, y, t / 0.55) else 0
            else:
                px[y][x] = 2 if dither(x, y, (t - 0.55) / 0.45) else 1
    # crescent: a disc with an offset disc of sky taken out of it
    for y in range(MOON_Y - MOON_R, MOON_Y + MOON_R + 1):
        for x in range(MOON_X - MOON_R, MOON_X + MOON_R + 1):
            inside = math.hypot(x - MOON_X, y - MOON_Y) <= MOON_R
            bitten = math.hypot(x - MOON_X - 4, y - MOON_Y + 2) <= MOON_R - 1
            if inside and not bitten:
                px[y][x] = 5


def pine(px, cx, base_y, height, half_width, color_at):
    """A layered pine silhouette; `color_at(x, y)` gives each pixel's colour."""
    tiers = max(2, height // 14)
    top = base_y - height
    for y in range(top, base_y):
        p = (y - top) / height
        tier = (p * tiers) % 1
        half = round(half_width * p * (0.55 + 0.45 * tier))
        for x in range(cx - half, cx + half + 1):
            if 0 <= x < W and 0 <= y < H:
                px[y][x] = color_at(x, y)
    trunk_h = max(2, height // 10)
    for y in range(base_y, base_y + trunk_h):
        for x in range(cx - max(1, half_width // 8), cx + max(1, half_width // 8) + 1):
            if 0 <= x < W and 0 <= y < H:
                px[y][x] = color_at(x, y)


def draw_far_trees(px, rng):
    x = -6
    while x < W + 6:
        height = rng.randint(14, 30)
        pine(px, x, HORIZON_Y + 2, height, height // 3, lambda _x, _y: 15)
        x += rng.randint(5, 11)


# Pines standing behind the campsite: (x, base_y, height, half_width). They grow taller
# toward the edges and leave the middle low, so the campsite reads as a clearing the forest
# closes in around while the fire and the sky over it stay open. Drawn before the tent so
# the ones at the edges sit half-hidden behind it and the near pines.
MID_TREES = [
    (30, 114, 62, 20), (52, 110, 48, 16), (100, 108, 36, 12), (122, 107, 28, 9),
    (206, 107, 28, 9), (226, 108, 38, 12), (246, 111, 52, 17), (270, 113, 66, 22),
    (46, 128, 104, 24), (282, 132, 112, 26),
]
# The two big pines framing the picture, in front of everything else.
NEAR_TREES = [(12, 150, 150, 34), (308, 146, 138, 30)]


def firelit_pine_color(lit):
    """Pine green, with the side facing the fire catching a little light."""
    return lambda x, y: lit_or(x, y, lit, 15, [15, 16], [0.03])


def draw_mid_trees(px, lit):
    for x, base_y, height, half_width in MID_TREES:
        pine(px, x, base_y, height, half_width, firelit_pine_color(lit))


def draw_ground(px, lit):
    for y in range(HORIZON_Y, H):
        depth = (y - HORIZON_Y) / (H - HORIZON_Y)
        for x in range(W):
            unlit = 11 if dither(x, y, 0.3 + depth * 0.5) else 1
            px[y][x] = lit_or(x, y, lit, unlit, [unlit, 12, 13, 14], [0.08, 0.35, 0.65])


def draw_near_trees(px, lit):
    for x, base_y, height, half_width in NEAR_TREES:
        pine(px, x, base_y, height, half_width, firelit_pine_color(lit))


def draw_tent(px, lit):
    for y in range(TENT_TOP_Y, TENT_BASE_Y):
        p = (y - TENT_TOP_Y) / (TENT_BASE_Y - TENT_TOP_Y)
        half = round(TENT_HALF * p)
        door_half = round(10 * max(0.0, (y - (TENT_TOP_Y + 14)) / (TENT_BASE_Y - TENT_TOP_Y - 14)))
        for x in range(TENT_X - half, TENT_X + half + 1):
            if abs(x - TENT_X) <= door_half:
                c = 0  # the dark doorway
            elif x < TENT_X:
                c = lit_or(x, y, lit, 2, [2, 12, 13], [0.05, 0.3])
            else:
                c = lit_or(x, y, lit, 3, [3, 13, 14], [0.05, 0.3])
            px[y][x] = c
    # ridge and hem catch the light first
    for y in range(TENT_TOP_Y, TENT_BASE_Y):
        p = (y - TENT_TOP_Y) / (TENT_BASE_Y - TENT_TOP_Y)
        x = TENT_X + round(TENT_HALF * p)
        px[y][x] = lit_or(x, y, lit, 4, [4, 14], [0.1])
    # guy ropes out to the pegs
    for (gx, gy) in [(TENT_X - TENT_HALF - 12, TENT_BASE_Y + 2), (TENT_X + TENT_HALF + 12, TENT_BASE_Y + 2)]:
        steps = max(abs(gx - TENT_X), abs(gy - (TENT_TOP_Y + 4)))
        for i in range(steps + 1):
            x = round(TENT_X + (gx - TENT_X) * i / steps)
            y = round(TENT_TOP_Y + 4 + (gy - TENT_TOP_Y - 4) * i / steps)
            if dither(x, y, 0.6):
                px[y][x] = 3


def stone(px, cx, cy, lit):
    for dy in range(-1, 2):
        for dx in range(-3, 4):
            if abs(dx) == 3 and dy != 0:
                continue
            x, y = cx + dx, cy + dy
            if dy == -1:
                px[y][x] = lit_or(x, y, lit, 4, [4, 13, 14], [0.2, 0.5])
            else:
                px[y][x] = 3 if dy == 0 else 2


def draw_fire_pit(px, lit):
    ring = [(FIRE_X + round(24 * math.cos(a)), FIRE_Y + round(6 * math.sin(a)))
            for a in (i * 2 * math.pi / 14 for i in range(14))]
    back = [s for s in ring if s[1] <= FIRE_Y]
    front = [s for s in ring if s[1] > FIRE_Y]
    for s in sorted(back, key=lambda s: s[1]):
        stone(px, *s, lit)
    # ember bed: glows on its own, so it looks the same whether the light is up or down
    for y in range(FIRE_Y - 3, FIRE_Y + 4):
        for x in range(FIRE_X - 14, FIRE_X + 15):
            d = math.hypot((x - FIRE_X) / 14, (y - FIRE_Y) / 3.5)
            if d <= 1:
                px[y][x] = ramp(x, y, 1 - d, [6, 7, 8], [0.25, 0.6])
    # two logs crossed over the embers, ends charred and glowing
    for (x0, y0, x1, y1) in [(144, 143, 174, 136), (146, 136, 176, 143)]:
        steps = max(abs(x1 - x0), abs(y1 - y0))
        for i in range(steps + 1):
            x = round(x0 + (x1 - x0) * i / steps)
            y = round(y0 + (y1 - y0) * i / steps)
            near_centre = abs(x - FIRE_X) < 5
            for dy in range(-1, 2):
                if near_centre:
                    c = 8 if dy == -1 else 7
                else:
                    c = lit_or(x, y + dy, lit, 11 if dy else 12, [11 if dy else 12, 13 if dy == -1 else 12], [0.3])
                px[y + dy][x] = c
    for s in sorted(front, key=lambda s: s[1]):
        stone(px, *s, lit)


def log_end(px, cx, cy, r, lit):
    """A sawn log end. The bark stays dark even in firelight, so the pale face stands out
    against the lit ground around it."""
    for y in range(cy - r, cy + r + 1):
        for x in range(cx - r, cx + r + 1):
            d = math.hypot(x - cx, y - cy)
            if d > r + 0.3:
                continue
            if d > r - 1:
                c = 11                                        # bark
            elif round(d) % 2 == 0:
                c = lit_or(x, y, lit, 13, [13, 14], [0.0])    # face
            else:
                c = 12                                        # growth ring
            px[y][x] = c


def draw_firewood(px, lit):
    # one log lying lengthways behind the stack: lit top, dark underside
    for y in range(WOOD_Y - 6, WOOD_Y + 1):
        for x in range(WOOD_X - 22, WOOD_X + 16):
            if y == WOOD_Y - 6:
                c = lit_or(x, y, lit, 12, [13, 14], [0.0])
            elif y == WOOD_Y:
                c = 11
            else:
                c = 12
            px[y][x] = c
    log_end(px, WOOD_X - 7, WOOD_Y + 3, 5, lit)
    log_end(px, WOOD_X + 4, WOOD_Y + 3, 5, lit)
    log_end(px, WOOD_X - 2, WOOD_Y - 6, 5, lit)


def draw_scene(lit, rng):
    """The whole static picture, firelit (`lit`) or with the fire at its dimmest."""
    px = canvas(0)
    draw_sky(px)
    draw_far_trees(px, rng)
    draw_ground(px, lit)
    draw_mid_trees(px, lit)
    draw_tent(px, lit)
    draw_fire_pit(px, lit)
    draw_firewood(px, lit)
    draw_near_trees(px, lit)
    return px


def make_stars(rng, sky_px):
    stars = []
    while len(stars) < STAR_COUNT:
        x, y = rng.randint(2, W - 3), rng.randint(2, HORIZON_Y - 12)
        if sky_px[y][x] in SKY_COLORS and math.hypot(x - MOON_X, y - MOON_Y) > MOON_R + 6:
            stars.append((x, y, 5 if rng.random() < 0.25 else 4))
    return stars


def split_by_light(on, off):
    """Pixels the firelight does not change go to base; the rest to glow_on / glow_off."""
    base, glow_on, glow_off = (canvas() for _ in range(3))
    for y in range(H):
        for x in range(W):
            if on[y][x] == off[y][x]:
                base[y][x] = on[y][x]
            else:
                glow_on[y][x] = on[y][x]
                glow_off[y][x] = off[y][x]
    return base, glow_on, glow_off


# ---------------------------------------------------------------------------
# Layer export for the web version
# ---------------------------------------------------------------------------

def build(seed=STATIC_SEED):
    # Each state gets the same seed so the far treeline comes out identical in both.
    on = draw_scene(True, random.Random(seed))
    off = draw_scene(False, random.Random(seed))
    stars = make_stars(random.Random(seed + 1), on)
    return on, off, stars


def scene_meta(stars):
    return {
        "size": {"w": W, "h": H},
        "palette": hex_palette(PAL),
        "background": 0,
        # the web version twinkles these, only where the sky shows (see SKY_COLORS)
        "stars": [{"x": x, "y": y, "color": c} for x, y, c in stars],
        "skyColors": sorted(SKY_COLORS),
        "rects": {
            # hit areas, slightly larger than the drawn objects
            "fire": rect_json(FIRE_X - 26, FIRE_Y - 30, FIRE_X + 27, FIRE_Y + 8),
            "firewood": rect_json(WOOD_X - 24, WOOD_Y - 13, WOOD_X + 18, WOOD_Y + 10),
        },
        "points": {
            # centre of the ember bed, where flames start
            "fire": {"x": FIRE_X, "y": FIRE_Y},
            # marshmallow skewer: its pivot, and where its tip points at rest / held out
            "skewerBase": {"x": SKEWER_BASE[0], "y": SKEWER_BASE[1]},
            "skewerRestTip": {"x": SKEWER_REST_TIP[0], "y": SKEWER_REST_TIP[1]},
            "skewerOutTip": {"x": SKEWER_OUT_TIP[0], "y": SKEWER_OUT_TIP[1]},
        },
    }


def export(out_dir):
    on, off, stars = build()
    base, glow_on, glow_off = split_by_light(on, off)
    write_scene(out_dir, PAL, {"base": base, "glow_on": glow_on, "glow_off": glow_off}, scene_meta(stars))


def preview_flame(px):
    """A rough still flame, only so the preview shows the intended look; the web version animates its own."""
    for y in range(FIRE_Y - 26, FIRE_Y):
        p = (FIRE_Y - y) / 26
        half = round(9 * (1 - p) ** 0.7 * (1 + 0.3 * math.sin(y * 0.9)))
        for x in range(FIRE_X - half, FIRE_X + half + 1):
            core = 1 - abs(x - FIRE_X) / (half + 1)
            heat = core * (1 - p * 0.8)
            px[y][x] = ramp(x, y, heat, [7, 8, 9, 10], [0.15, 0.4, 0.7])


def preview_skewer(px):
    """The skewer standing with a fresh marshmallow. Preview only, like preview_flame."""
    (x0, y0), (x1, y1) = SKEWER_BASE, SKEWER_REST_TIP
    steps = max(abs(x1 - x0), abs(y1 - y0))
    for i in range(steps + 1):
        x = round(x0 + (x1 - x0) * i / steps)
        y = round(y0 + (y1 - y0) * i / steps)
        # dark wood, with its fire-facing side catching the light
        px[y][x] = 11
        px[y][x + 1] = 14
    for dy in range(-1, 2):
        for dx in range(-1, 2):
            px[y1 + dy][x1 + dx] = 5 if dx == 1 or dy == 1 else 10


def preview(out_dir):
    on, off, stars = build()
    frames = []
    for state in (on, off):
        px = [row[:] for row in state]
        for x, y, c in stars:
            if px[y][x] in SKY_COLORS:
                px[y][x] = c
        preview_flame(px)
        preview_skewer(px)
        frames.append(to_image(px, PAL))
    write_preview(out_dir, "campfire", frames, frame_ms=600)
