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


def pine(px, cx, base_y, height, half_width, color_at, stub_trunk=True):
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
    if not stub_trunk:
        return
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


# Tall pines around the clearing, seen from below their crowns so the trunks wall the
# campsite in: (x, base_y, trunk_half_width, crown_bottom_y, crown_half_width). The crowns
# run off the top of the picture; a crown_bottom_y near 0 leaves only the trunk in view.
# Behind the fire they are slim spires, so stars and shooting stars still show between the
# crowns; the crowns keep off the moon.
# Behind the tent: thinner and shorter, standing back at the forest's edge.
BACK_TREES = [
    # furthest: slim trunks at the forest's edge, filling the gaps along the treeline
    (20, 110, 1, 62, 12), (50, 108, 1, 66, 10), (82, 107, 1, 70, 9), (132, 105, 1, 82, 7),
    (190, 105, 1, 82, 7), (214, 107, 1, 72, 9), (284, 110, 1, 62, 12), (312, 109, 1, 60, 12),
    (2, 109, 1, 58, 12), (42, 107, 1, 64, 10), (62, 108, 1, 66, 10), (108, 106, 1, 74, 8),
    (126, 105, 1, 80, 7), (196, 105, 1, 80, 7), (232, 108, 1, 68, 9), (276, 110, 1, 62, 10),
    (304, 108, 1, 60, 12),
    # behind the fire: slim spires, with sky showing between their crowns
    (140, 105, 1, 80, 8), (150, 104, 1, 86, 7), (160, 104, 1, 78, 8), (170, 104, 1, 86, 7),
    (180, 105, 1, 80, 8),
    (8, 118, 2, 50, 18), (32, 114, 2, 58, 16), (96, 108, 1, 68, 10), (118, 106, 1, 76, 8),
    (204, 106, 1, 76, 8), (224, 109, 1, 66, 11), (240, 113, 2, 58, 12), (296, 118, 2, 50, 18),
    # a step nearer, at the clearing's edge
    (88, 124, 2, 30, 16), (232, 122, 2, 24, 16), (300, 128, 3, 10, 20),
    (70, 126, 2, 18, 20), (250, 128, 3, 12, 20),
    (20, 130, 2, 22, 18), (112, 118, 2, 40, 12), (144, 110, 2, 56, 12), (178, 110, 2, 52, 12), (210, 116, 2, 40, 12), (278, 126, 2, 14, 16),
    # nearer still: medium trunks at the sides of the clearing
    (24, 150, 3, 6, 22), (238, 144, 3, 6, 20), (316, 152, 3, 6, 22),
]
FRONT_TREES = [
    (-4, 210, 7, 0, 26), (32, 205, 6, 0, 24), (296, 204, 5, 0, 22), (324, 210, 7, 0, 26),
    (12, 200, 7, 26, 34), (50, 190, 4, 8, 24), (280, 186, 4, 10, 22), (306, 200, 6, 28, 30),
]


def rim_light(x, y):
    """Firelight on an upright surface. A trunk faces the fire, so it catches light from
    further off than the flat ground around it does."""
    d = math.hypot(x - FIRE_X, (y - FIRE_Y) * LIGHT_SQUASH)
    return max(0.0, 1 - d / (LIGHT_RADIUS * 1.7)) ** 1.5


def tall_pine(px, cx, base_y, trunk_half, crown_bottom, crown_half, lit):
    crown_height = crown_bottom + 40  # its tip sits well above the picture
    pine(px, cx, crown_bottom, crown_height, crown_half,
         lambda x, y: lit_or(x, y, lit, 15, [15, 16], [0.03]), stub_trunk=False)
    toward_fire = 1 if FIRE_X > cx else -1
    for y in range(max(0, crown_bottom - 2), min(H, base_y)):
        # the trunk flares a little at the roots
        half = trunk_half + (1 if base_y - y <= 2 else 0)
        for dx in range(-half, half + 1):
            x = cx + dx
            if not 0 <= x < W:
                continue
            facing = dx * toward_fire  # how far round toward the fire this pixel is
            if not lit or facing < 0:
                c = 11
            elif facing >= half - 1:
                c = ramp(x, y, rim_light(x, y), [11, 12, 13, 14], [0.0, 0.12, 0.3])
            else:
                c = ramp(x, y, rim_light(x, y), [11, 12], [0.1])
            px[y][x] = c


def draw_trees(px, lit, trees):
    for tree in trees:
        tall_pine(px, *tree, lit)


def draw_deep_forest(px, rng):
    """Tall, slim pines crowded behind the treeline, so little sky shows below the crowns.
    They stand a little lower toward the middle, and stay below the moon."""
    x = -4
    while x < W + 4:
        toward_edge = min(1.0, abs(x - FIRE_X) / 130)
        height = rng.randint(38, 54) + round(toward_edge * rng.randint(20, 50))
        if MOON_X - MOON_R - 14 <= x <= MOON_X + MOON_R + 20:
            height = min(height, HORIZON_Y + 2 - (MOON_Y + MOON_R + 4))
        pine(px, x, HORIZON_Y + 2, height, max(4, height // 6), lambda _x, _y: 15)
        x += rng.randint(3, 7)


# Boughs reaching in over the clearing from both sides: (x, bottom_y, half_width). Their
# tips are above the picture, so only the lowest tiers hang into view, framing an opening
# over the fire and the moon.
CANOPY = [
    (-6, 44, 56), (36, 30, 46), (84, 16, 40), (128, 6, 34),
    (204, 6, 30), (240, 10, 26), (300, 18, 36), (330, 46, 58),
]


def draw_canopy(px, lit):
    for x, bottom, half_width in CANOPY:
        pine(px, x, bottom, bottom + 60, half_width,
             lambda x, y: lit_or(x, y, lit, 15, [15, 16], [0.03]), stub_trunk=False)


# Undergrowth: (x, base_y, half_width, height). The back ones sit at the forest's edge,
# drawn behind the tent; the front ones crowd the bottom corners.
BACK_BUSHES = [
    (6, 122, 14, 8), (40, 118, 12, 6), (98, 112, 10, 5), (124, 109, 8, 4),
    (198, 109, 8, 4), (222, 113, 12, 6), (252, 131, 14, 8), (290, 124, 16, 8), (316, 128, 12, 7),
    (24, 152, 14, 7), (70, 114, 10, 4), (144, 110, 8, 4), (162, 106, 10, 3), (178, 110, 8, 4), (112, 120, 8, 4), (210, 118, 9, 4), (240, 146, 12, 6),
    (276, 130, 10, 5), (316, 154, 14, 8),
]
FRONT_BUSHES = [
    (4, 182, 30, 16), (56, 184, 18, 10), (274, 186, 20, 11), (318, 182, 30, 18),
]


def bush(px, cx, base_y, half_width, height, lit):
    """A low mound of fern and scrub with a ragged top."""
    for x in range(cx - half_width, cx + half_width + 1):
        if not 0 <= x < W:
            continue
        rise = math.sqrt(max(0.0, 1 - ((x - cx) / (half_width + 0.5)) ** 2))
        jag = (x * 7 + cx) % 3  # fronds poking up out of the mound
        top = base_y - round(height * rise) - (jag if rise > 0.3 else 0)
        for y in range(max(0, top), min(H, base_y)):
            px[y][x] = lit_or(x, y, lit, 15, [15, 16], [0.04])


def draw_bushes(px, lit, bushes):
    for b in bushes:
        bush(px, *b, lit)


def draw_ground(px, lit):
    for y in range(HORIZON_Y, H):
        depth = (y - HORIZON_Y) / (H - HORIZON_Y)
        for x in range(W):
            unlit = 11 if dither(x, y, 0.3 + depth * 0.5) else 1
            px[y][x] = lit_or(x, y, lit, unlit, [unlit, 12, 13, 14], [0.08, 0.35, 0.65])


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
    draw_deep_forest(px, rng)
    draw_far_trees(px, rng)
    draw_ground(px, lit)
    draw_trees(px, lit, BACK_TREES)
    draw_bushes(px, lit, BACK_BUSHES)
    draw_tent(px, lit)
    draw_fire_pit(px, lit)
    draw_firewood(px, lit)
    draw_trees(px, lit, FRONT_TREES)
    draw_bushes(px, lit, FRONT_BUSHES)
    draw_canopy(px, lit)
    return px


def make_stars(rng, sky_px):
    stars = {}  # (x, y) -> colour
    while len(stars) < STAR_COUNT:
        x, y = rng.randint(2, W - 3), rng.randint(2, HORIZON_Y - 12)
        if sky_px[y][x] in SKY_COLORS and math.hypot(x - MOON_X, y - MOON_Y) > MOON_R + 6:
            # The colour is drawn even for a spot already taken, so that skipping it leaves
            # the stars after it where they are.
            stars.setdefault((x, y), 5 if rng.random() < 0.25 else 4)
    return [(x, y, c) for (x, y), c in stars.items()]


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
