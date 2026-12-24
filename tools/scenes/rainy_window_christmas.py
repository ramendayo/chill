"""Christmas variant of the rainy window: the same room, shown after clicking the calendar.

Snow falls instead of rain, and the room is decorated: a tree with presents, a garland of
lights over the window, a stocking on the shelf, frost on the glass, cocoa in the mug and
the 25th circled on the calendar.

Palette slots keep their role from rainy_window.PAL (wall, glass, wood, lamp, leaves) so the
web version can share most effect settings between the two looks. The one exception is
slot 7: the room hardly uses that grey, so here it is merged into 8 and becomes red.
"""
import math
import random

from pixelart import ASSETS_DIR, TRANSPARENT, dither, rect, rect_json, to_image, write_preview
from scenes import rainy_window as room
from scenes.rainy_window import (
    CAL_X0, CAL_Y0, CAL_X1, GX0, GX1, GY0, GY1, MUG_X, DESK_Y, SHELF_X0, SHELF_X1, SHELF_Y, WX0, WX1,
    WY0,
    calendar_day, glass_panes,
)

ID = "rainy-window-christmas"
EXPORT_DIR = ASSETS_DIR / ID

RED = 7  # was a mid grey in the rainy room

PAL = [
    (14, 18, 34),    # 0 darkest
    (26, 30, 54),    # 1
    (38, 42, 70),    # 2 wall
    (54, 60, 94),    # 3
    (78, 88, 122),   # 4
    (108, 120, 150), # 5
    (140, 152, 176), # 6
    (196, 52, 60),   # 7 red (ornaments, ribbons, stocking)
    (206, 214, 226), # 8 snow shade
    (240, 242, 246), # 9 snow
    (58, 42, 34),    # 10 dark wood / cocoa / dark red
    (107, 74, 53),   # 11 wood
    (168, 116, 74),  # 12 light wood
    (224, 168, 96),  # 13 lamp, gold
    (245, 216, 152), # 14 lamp light, star
    (34, 84, 58),    # 15 fir green
    (64, 128, 80),   # 16 fir highlight
]

# Light bulbs cycle through these. Each lit colour dims to the one in BULB_DIM; the web
# version reads both from scene.json.
BULB_COLORS = [14, RED, 9, 13]
BULB_DIM = {14: 12, RED: 10, 9: 6, 13: 11}

TREE_X = 30             # trunk centre, in the clear floor left of the desk
TREE_TOP_Y = 96
# (top y, bottom y, half width at the top, half width at the bottom), back to front
TREE_TIERS = [(124, 152, 8, 23), (108, 134, 6, 19), (TREE_TOP_Y, 118, 1, 14)]

GARLAND_SAG = 7

# Snow globe on the desk, in front of the lower left pane
GLOBE_X = 134
GLOBE_R = 12                              # outer radius of the glass dome
GLOBE_BASE_H = 6                          # height of the wooden base it sits on
GLOBE_CY = DESK_Y - GLOBE_BASE_H - GLOBE_R  # dome centre
GLOBE_GROUND_Y = GLOBE_CY + 6             # top of the snow inside, where the flakes settle
GARLAND_SWAGS = 3

WREATH_X, WREATH_Y = 66, 44     # on the wall between the calendar and the window
WREATH_R_OUT, WREATH_R_IN = 9, 5
CANDLE_X = 222                  # on the desk between the mug and the books
CANDLE_TOP_Y = DESK_Y - 14      # top of the wax; the web version draws the flame above it
COCOA_SURFACE_Y = DESK_Y - 13   # top row of the cocoa inside the mug
# Two marshmallows floating to the right of the candy cane, drawn by the web version
COCOA_MARSHMALLOWS = [
    {"x": MUG_X - 2, "w": 3, "h": 2},
    {"x": MUG_X + 2, "w": 2, "h": 2},
]
# paper snowflakes stuck on the upper panes (centres), clear of the garland and the mullion
SNOWFLAKE_STICKERS = [(106, 47), (180, 43), (209, 52)]
MUSIC_BOX_X = 106               # centre; on the desk between the left curtain and the snow globe
MUSIC_BOX_W = 16
MUSIC_BOX_BODY_H = 7
MUSIC_BOX_LID_OPEN_H = 10       # the open lid stands this tall behind the box
# Lights along the near buildings' roofs, just under the snow, one building after another
# in this order of colour runs; None leaves a building dark, so the town is not all lit up.
# Pale gold rather than the windows' gold, so the lights do not read as more windows.
TOWN_LIGHT_STYLES = [[14], None, [RED, 14], [14, 16], None, [14, RED, 13, 16], [14]]
TOWN_LIGHT_SPACING = 2
TOWN_LIGHT_DROP = 8   # how far the strings run down a building's sides from the roof


class Christmas(room.Look):
    # Night: a deep sky that only the town lightens a little near the horizon, buildings
    # standing dark against it, so their windows and the snow on their roofs stand out.
    sky_top, sky_horizon = 1, 3
    far_building, near_building = 2, 1
    snow_caps = (4, 8, 5)
    faint = 6  # slot 7 is red here

    def __init__(self):
        self.bulbs = []  # (x, y, colour), filled in while decorating
        self.town_lights = []  # per lit roof, its bulbs (x, y, colour) from left to right

    def town_built(self, roofs):
        self.town_lights = []
        for i, (x0, x1, top) in enumerate(roofs):
            colors = TOWN_LIGHT_STYLES[i % len(TOWN_LIGHT_STYLES)]
            if colors is None or x1 - x0 < 4:
                continue
            # One path: up the left side, along the roof in the row under the two rows of
            # snow (build_outside's snow caps), down the right side. A side cut off by the
            # window frame gets no drop, as its corner is out of sight.
            y = top + 2
            drop = range(y + TOWN_LIGHT_DROP, y, -TOWN_LIGHT_SPACING)
            path = [(x0, yy) for yy in drop] if x0 > GX0 else []
            path += [(x, y) for x in range(x0, x1 + 1, TOWN_LIGHT_SPACING)]
            if x1 < GX1 - 1:
                path += [(x1, yy) for yy in reversed(drop)]
            self.town_lights.append([(x, yy, colors[k % len(colors)]) for k, (x, yy) in enumerate(path)])

    def decorate_room(self, px):
        self.bulbs = []
        merge_grey_into_snow_shade(px)
        draw_frost(px)
        draw_garland(px, self.bulbs)
        draw_tree(px, self.bulbs)
        draw_presents(px)
        draw_stocking(px)
        draw_calendar_marks(px)
        draw_cocoa(px)
        draw_snow_globe(px)
        draw_wreath(px)
        draw_candle(px)
        draw_snowflake_stickers(px)
        draw_cards(px)
        draw_music_box(px)

    def window_light_color(self, color):
        # The town's cool white windows would turn red with the merged slot
        return 8 if color == RED else color

    def extra_rects(self):
        return {
            "tree": rect_json(TREE_X - 24, TREE_TOP_Y - 5, TREE_X + 24, 167),
            "garland": rect_json(WX0 - 4, WY0 - 4, WX1 + 4, WY0 + GARLAND_SAG + 5),
            # out to the candy cane's hook, which reaches over the mug's left edge
            "mug": rect_json(MUG_X - 12, DESK_Y - 23, MUG_X + 10, DESK_Y + 1),
            "candle": rect_json(CANDLE_X - 5, CANDLE_TOP_Y - 7, CANDLE_X + 6, DESK_Y + 1),
            # the box with its lid open, and the key
            "musicBox": rect_json(MUSIC_BOX_X - MUSIC_BOX_W // 2 - 1,
                                  DESK_Y - MUSIC_BOX_BODY_H - MUSIC_BOX_LID_OPEN_H - 1,
                                  MUSIC_BOX_X + MUSIC_BOX_W // 2 + 3, DESK_Y + 1),
            # the winding key, wider than it is drawn: it is only a few pixels
            "musicBoxKey": rect_json(MUSIC_BOX_X + MUSIC_BOX_W // 2 - 1, DESK_Y - MUSIC_BOX_BODY_H - 2,
                                     MUSIC_BOX_X + MUSIC_BOX_W // 2 + 6, DESK_Y + 1),
            "snowGlobe": rect_json(GLOBE_X - GLOBE_R - 1, GLOBE_CY - GLOBE_R - 1,
                                   GLOBE_X + GLOBE_R + 1, DESK_Y + 1),
        }

    def extra_meta(self):
        # order matters: the web version gives each bulb its blink phase by index
        return {
            "bulbs": [{"x": x, "y": y, "color": c} for x, y, c in self.bulbs],
            "bulbDimColors": [{"lit": lit, "dim": dim} for lit, dim in BULB_DIM.items()],
            # one string per lit roof, left to right: the web version relights a roof from one end
            "townLights": [[{"x": x, "y": y, "color": c} for x, y, c in string]
                           for string in self.town_lights],
            # the box's body as drawn (columns x0..x1 exclusive, top row): the web version
            # draws the lid on it and the fir rising out of it
            "musicBox": {"x0": MUSIC_BOX_X - MUSIC_BOX_W // 2, "x1": MUSIC_BOX_X + MUSIC_BOX_W // 2,
                         "top": DESK_Y - MUSIC_BOX_BODY_H, "lidOpenHeight": MUSIC_BOX_LID_OPEN_H,
                         # middle of the key's wings, beside the shaft on the right side
                         "key": {"x": MUSIC_BOX_X + MUSIC_BOX_W // 2 + 1,
                                 "y": DESK_Y - MUSIC_BOX_BODY_H + 3}},
            # the flame sits on the wick, just above the top of the wax
            "candleFlame": {"x": CANDLE_X, "y": CANDLE_TOP_Y - 2},
            # the flakes inside are drawn by the web version within this circle, above the ground
            # (one pixel inside the rim, so flakes never sit on the glass itself)
            "snowGlobe": {"x": GLOBE_X, "y": GLOBE_CY, "radius": GLOBE_R - 2,
                          "groundY": GLOBE_GROUND_Y},
            # the marshmallows floating in the cocoa, drawn (and bobbed) by the web version
            "cocoaMarshmallows": {"surfaceY": COCOA_SURFACE_Y, "items": COCOA_MARSHMALLOWS},
        }


LOOK = Christmas()


def merge_grey_into_snow_shade(px):
    for row in px:
        for x, c in enumerate(row):
            if c == RED:
                row[x] = 8


def draw_frost(px):
    """Frost creeping in from the corners of each pane, thicker at the bottom."""
    mug_x0, mug_x1, mug_y0 = MUG_X - 8, MUG_X + 10, DESK_Y - 14
    for pane in glass_panes():
        x0, y0, x1, y1 = pane["x"], pane["y"], pane["x"] + pane["w"], pane["y"] + pane["h"]
        corners = [(x0, y0, 4), (x1 - 1, y0, 4), (x0, y1 - 1, 12), (x1 - 1, y1 - 1, 12)]
        for y in range(y0, y1):
            for x in range(x0, x1):
                if mug_x0 <= x < mug_x1 and y >= mug_y0 or room.curtain_covers(x, y):
                    continue  # the mug and the curtains are in front of the glass
                for cx, cy, radius in corners:
                    d = math.hypot(x - cx, (y - cy) * 1.3)
                    if d >= radius:
                        continue
                    t = (1 - d / radius) ** 1.5
                    # sparse and mostly in the shade colour: against the night sky
                    # anything denser reads as lumps of snow rather than frost
                    if dither(x * 3 + y, y * 2 + x, t):
                        px[y][x] = 9 if t > 0.6 else 8
                        break


def garland_y(x):
    """The garland hangs in swags between hooks at the frame's top corners and thirds."""
    swag_width = (WX1 - WX0) / GARLAND_SWAGS
    frac = ((x - WX0) % swag_width) / swag_width
    return WY0 + 1 + round(GARLAND_SAG * math.sin(math.pi * frac))


def draw_garland(px, bulbs):
    for x in range(WX0 - 2, WX1 + 2):
        y = garland_y(min(max(x, WX0), WX1 - 1))
        for dy in (-1, 0, 1):
            px[y + dy][x] = 16 if dy == -1 and dither(x, y, 0.5) else 15
        if dither(x, y + 2, 0.3):           # needles poking out below
            px[y + 2][x] = 15
    for hook_x in (WX0 + round(i * (WX1 - WX0) / GARLAND_SWAGS) for i in range(GARLAND_SWAGS + 1)):
        hx = min(hook_x, WX1 - 2)
        rect(px, hx - 1, WY0 - 1, hx + 2, WY0 + 3, RED)  # bows at the hooks
        px[WY0 - 1][hx] = 10
    for i, x in enumerate(range(WX0 + 4, WX1 - 2, 6)):
        bulbs.append((x, garland_y(x) + 2, BULB_COLORS[i % len(BULB_COLORS)]))


def draw_tree(px, bulbs):
    # pot, wrapped in red with a gold band
    rect(px, TREE_X - 8, 152, TREE_X + 8, 166, RED)
    rect(px, TREE_X + 4, 152, TREE_X + 8, 166, 10)
    rect(px, TREE_X - 9, 150, TREE_X + 9, 153, 13)
    rect(px, TREE_X - 9, 166, TREE_X + 9, 167, 0)
    rect(px, TREE_X - 2, 148, TREE_X + 2, 150, 10)   # trunk between pot and branches

    for top, bottom, half_top, half_bottom in TREE_TIERS:
        for y in range(top, bottom):
            t = (y - top) / (bottom - top)
            half = round(half_top + (half_bottom - half_top) * t)
            # ragged lower edge: every other branch tip hangs one pixel lower
            for x in range(TREE_X - half, TREE_X + half + 1):
                lit_side = x < TREE_X - half * 0.2
                px[y][x] = 16 if lit_side and dither(x, y, 0.35 + 0.3 * (1 - t)) else 15
        for x in range(TREE_X - half_bottom, TREE_X + half_bottom + 1, 3):
            px[bottom][x] = 15
        # bulbs strung across each tier, sagging a little
        for i, x in enumerate(range(TREE_X - half_bottom + 3, TREE_X + half_bottom - 1, 5)):
            frac = (x - (TREE_X - half_bottom)) / (2 * half_bottom)
            y = bottom - 6 + round(2 * math.sin(math.pi * frac)) - round((frac - 0.5) * 4)
            bulbs.append((x, y, BULB_COLORS[(i + top) % len(BULB_COLORS)]))

    # baubles: red and gold, each with a highlight
    for x, y, c in ((22, 140, RED), (37, 128, 13), (26, 116, RED), (34, 108, 13),
                    (16, 146, 13), (41, 144, RED), (30, 124, RED)):
        rect(px, x, y, x + 2, y + 2, c)
        px[y][x] = 9

    # star
    sx, sy = TREE_X, TREE_TOP_Y - 3
    for dx, dy in ((0, -2), (0, -1), (-2, 0), (-1, 0), (1, 0), (2, 0), (0, 1), (-1, 2), (1, 2)):
        px[sy + dy][sx + dx] = 13
    px[sy][sx] = 14


def draw_presents(px):
    def present(x0, y0, x1, y1, box, shade, ribbon):
        rect(px, x0, y0, x1, y1, box)
        rect(px, x1 - 2, y0, x1, y1, shade)
        rect(px, x0, y0, x1, y0 + 1, 9 if box != 9 else 8)  # lid catches the light
        mid = (x0 + x1) // 2
        rect(px, mid, y0, mid + 1, y1, ribbon)
        rect(px, x0, (y0 + y1) // 2, x1, (y0 + y1) // 2 + 1, ribbon)
        px[y0 - 1][mid - 1] = px[y0 - 1][mid + 1] = ribbon  # bow
        rect(px, x0, y1, x1 + 1, y1 + 1, 0)

    present(4, 158, 17, 168, 16, 15, RED)
    present(41, 155, 53, 166, RED, 10, 13)
    present(49, 162, 57, 169, 9, 8, RED)


def draw_stocking(px):
    """A red stocking with a white cuff, hung from the shelf's right end."""
    x = SHELF_X1 - 10
    top = SHELF_Y + 4
    px[top][x + 3] = 6                                   # loop
    rect(px, x, top + 1, x + 7, top + 4, 9)              # cuff
    rect(px, x + 1, top + 4, x + 7, top + 13, RED)       # leg
    rect(px, x + 5, top + 4, x + 7, top + 13, 10)
    rect(px, x - 4, top + 10, x + 7, top + 15, RED)      # foot, toe pointing left
    rect(px, x - 4, top + 14, x + 7, top + 15, 10)
    rect(px, x - 4, top + 10, x - 2, top + 13, 9)        # toe patch


def draw_calendar_marks(px):
    """Red header and the 25th circled."""
    for y in range(CAL_Y0, CAL_Y0 + 9):
        for x in range(CAL_X0, CAL_X1):
            if px[y][x] == 12:
                px[y][x] = RED
    x, y = calendar_day(25)
    for xx in range(x - 1, x + 3):
        px[y - 2][xx] = px[y + 2][xx] = RED
    for yy in range(y - 1, y + 2):
        px[yy][x - 2] = px[yy][x + 3] = RED


def draw_cocoa(px):
    """Restore the mug's shading, add a red band, two marshmallows and a candy cane."""
    # slot 7 was merged into 8, so put the right-side body shade and handle back in grey 6
    rect(px, MUG_X + 3, DESK_Y - 13, MUG_X + 7, DESK_Y, 6)
    rect(px, MUG_X - 6, DESK_Y - 13, MUG_X + 6, DESK_Y - 12, 10)  # cocoa surface
    for yy in range(DESK_Y - 11, DESK_Y - 4):
        px[yy][MUG_X + 9] = 6
    px[DESK_Y - 11][MUG_X + 8] = 6
    px[DESK_Y - 5][MUG_X + 8] = 6
    # Candy cane standing in the cocoa at the left, its hook over the mug's left edge. Two
    # pixels thick with stripes two pixels wide running diagonally: at one pixel with
    # colours alternating pixel by pixel it read as a dotted line, not a cane.
    cane = [
        "..XXX...",
        ".XXXXX..",
        "XX...XX.",
        "XX...XX.",
        ".....XX.",
        ".....XX.",
        ".....XX.",
        "......XX",
        "......XX",
        "......XX",
        "......XX",
    ]
    cane_x0, cane_bottom = MUG_X - 12, DESK_Y - 13  # its foot sinks into the cocoa surface
    for row, line in enumerate(cane):
        cy = cane_bottom - (len(cane) - 1) + row
        for col, mark in enumerate(line):
            if mark == "X":
                cx = cane_x0 + col
                px[cy][cx] = RED if (cx - cy) // 2 % 2 == 0 else 9
    rect(px, MUG_X - 7, DESK_Y - 8, MUG_X + 3, DESK_Y - 6, RED)
    rect(px, MUG_X + 3, DESK_Y - 8, MUG_X + 7, DESK_Y - 6, 10)


def in_globe(x, y, radius):
    """Pixel centres within `radius` of the dome's centre."""
    return math.hypot(x + 0.5 - (GLOBE_X + 0.5), y + 0.5 - (GLOBE_CY + 0.5)) <= radius


def draw_snow_globe(px):
    """A glass dome on a wooden base, with a little house and a fir in the snow inside."""
    base_top = DESK_Y - GLOBE_BASE_H
    # base, with a gold band round it
    rect(px, GLOBE_X - 10, base_top, GLOBE_X + 10, DESK_Y, 11)
    rect(px, GLOBE_X - 10, base_top, GLOBE_X + 10, base_top + 1, 12)
    rect(px, GLOBE_X + 5, base_top + 1, GLOBE_X + 10, DESK_Y, 10)
    rect(px, GLOBE_X - 10, base_top + 3, GLOBE_X + 5, base_top + 4, 13)
    rect(px, GLOBE_X + 5, base_top + 3, GLOBE_X + 10, base_top + 4, 12)
    rect(px, GLOBE_X - 11, DESK_Y, GLOBE_X + 11, DESK_Y + 1, 10)   # contact shadow

    # dome: dark night inside, a pale rim, snow ground at the bottom
    for y in range(GLOBE_CY - GLOBE_R - 1, base_top):
        for x in range(GLOBE_X - GLOBE_R - 1, GLOBE_X + GLOBE_R + 1):
            if not in_globe(x, y, GLOBE_R):
                continue
            if not in_globe(x, y, GLOBE_R - 1):
                px[y][x] = 6
            elif y >= GLOBE_GROUND_Y:
                px[y][x] = 9 if y == GLOBE_GROUND_Y else 8
            else:
                px[y][x] = 2

    # house standing in the snow: two lit windows, a door, red roof with snow on the ridge
    hx, ground = GLOBE_X - 1, GLOBE_GROUND_Y
    rect(px, hx - 4, ground - 6, hx + 5, ground, 12)
    rect(px, hx + 2, ground - 6, hx + 5, ground, 11)
    rect(px, hx - 3, ground - 5, hx - 1, ground - 3, 14)    # windows
    rect(px, hx, ground - 5, hx + 1, ground - 3, 14)
    rect(px, hx + 2, ground - 4, hx + 4, ground, 10)       # door
    rect(px, hx + 3, ground - 12, hx + 5, ground - 8, 11)  # chimney
    for i, y in enumerate(range(ground - 10, ground - 6)):  # roof
        for x in range(hx - 1 - i * 2 + (i > 1), hx + 2 + i * 2 - (i > 1)):
            px[y][x] = RED
    rect(px, hx - 1, ground - 11, hx + 2, ground - 10, 9)  # snow on the ridge
    rect(px, hx + 3, ground - 13, hx + 5, ground - 12, 9)  # and on the chimney

    # a small fir beside it
    fx = GLOBE_X + 7
    for i, y in enumerate(range(ground - 6, ground)):
        half = (i + 1) // 2
        for x in range(fx - half, fx + half + 1):
            px[y][x] = 16 if x < fx and i % 2 else 15
    px[ground - 7][fx] = 9

    # glint on the glass, curving along the top left
    for dx, dy in ((-8, -4), (-8, -5), (-7, -6), (-6, -7), (-5, -8)):
        px[GLOBE_CY + dy][GLOBE_X + dx] = 9


def draw_wreath(px):
    """A fir wreath with red berries and a red bow, hung from a nail on a ribbon."""
    for y in range(WREATH_Y - 15, WREATH_Y - WREATH_R_OUT + 1):   # ribbon up to the nail
        px[y][WREATH_X] = RED
    px[WREATH_Y - 16][WREATH_X] = 6
    for y in range(WREATH_Y - WREATH_R_OUT - 1, WREATH_Y + WREATH_R_OUT + 2):
        for x in range(WREATH_X - WREATH_R_OUT - 1, WREATH_X + WREATH_R_OUT + 2):
            d = math.hypot(x - WREATH_X, y - WREATH_Y)
            # ragged edges: needles poking out on the dither pattern
            ragged = 0.8 if dither(x, y, 0.5) else 0
            if WREATH_R_IN - ragged <= d <= WREATH_R_OUT + ragged:
                upper_left = (x - WREATH_X) + (y - WREATH_Y) < 0
                px[y][x] = 16 if upper_left and dither(x + 1, y, 0.45) else 15
    # berries in clusters of three round the ring
    for angle in (200, 320, 80):
        bx = WREATH_X + round(7 * math.cos(math.radians(angle)))
        by = WREATH_Y + round(7 * math.sin(math.radians(angle)))
        for dx, dy in ((0, 0), (1, 0), (0, 1)):
            px[by + dy][bx + dx] = RED
        px[by][bx] = 9
    # bow at the bottom: two loops and two tails
    bx, by = WREATH_X, WREATH_Y + WREATH_R_OUT - 1
    rect(px, bx - 4, by - 1, bx - 1, by + 2, RED)
    rect(px, bx + 2, by - 1, bx + 5, by + 2, RED)
    rect(px, bx - 1, by, bx + 2, by + 2, 10)                # knot
    px[by - 1][bx - 3] = px[by - 1][bx + 3] = 9             # shine on the loops
    for i in range(1, 5):
        px[by + 1 + i][bx - 1 - i // 2] = RED
        px[by + 1 + i][bx + 1 + i // 2] = RED


def draw_candle(px):
    """A red candle in a brass holder; its flame is the web version's."""
    rect(px, CANDLE_X - 4, DESK_Y - 3, CANDLE_X + 5, DESK_Y, 13)   # holder
    rect(px, CANDLE_X + 2, DESK_Y - 3, CANDLE_X + 5, DESK_Y, 12)
    rect(px, CANDLE_X - 5, DESK_Y, CANDLE_X + 6, DESK_Y + 1, 10)    # contact shadow
    rect(px, CANDLE_X - 2, CANDLE_TOP_Y, CANDLE_X + 3, DESK_Y - 3, RED)
    rect(px, CANDLE_X + 1, CANDLE_TOP_Y, CANDLE_X + 3, DESK_Y - 3, 10)
    for dy in range(3):                                                      # a wax drip
        px[CANDLE_TOP_Y + dy][CANDLE_X - 2] = 9
    px[CANDLE_TOP_Y - 1][CANDLE_X] = 0                                       # wick


SNOWFLAKE = [
    "...#...",
    ".#.#.#.",
    "..###..",
    "#######",
    "..###..",
    ".#.#.#.",
    "...#...",
]


def draw_snowflake_stickers(px):
    for cx, cy in SNOWFLAKE_STICKERS:
        for dy, row in enumerate(SNOWFLAKE):
            for dx, cell in enumerate(row):
                if cell == "#":
                    px[cy - 3 + dy][cx - 3 + dx] = 8 if (dx, dy) == (3, 3) else 9


def draw_cards(px):
    """Two Christmas cards standing on the shelf between the books and the jar."""
    x0 = SHELF_X0 + 31
    rect(px, x0, SHELF_Y - 7, x0 + 6, SHELF_Y, RED)          # red card with a little tree
    rect(px, x0 + 5, SHELF_Y - 7, x0 + 6, SHELF_Y, 10)
    for i, y in enumerate(range(SHELF_Y - 6, SHELF_Y - 2)):
        for x in range(x0 + 2 - i // 2, x0 + 3 + i // 2 + (i % 2)):
            px[y][x] = 16
    px[SHELF_Y - 2][x0 + 2] = 9
    x1 = x0 + 7
    rect(px, x1, SHELF_Y - 8, x1 + 7, SHELF_Y, 9)            # white card with a gold star
    rect(px, x1 + 6, SHELF_Y - 8, x1 + 7, SHELF_Y, 8)
    sx, sy = x1 + 3, SHELF_Y - 5
    for dx, dy in ((0, -1), (-1, 0), (0, 0), (1, 0), (-1, 1), (1, 1)):
        px[sy + dy][sx + dx] = 13
    rect(px, x1, SHELF_Y - 1, x1 + 6, SHELF_Y, RED)          # ribbon along the bottom


def draw_music_box(px):
    """The music box the Silent Night comes from: a wooden box with a gold band and a
    winding key. Its lid, the figure that rises and turns on the turntable inside while it
    plays, and the key's wings are drawn by the web version (src/effects/openingMusicBox.ts)."""
    x0, x1 = MUSIC_BOX_X - MUSIC_BOX_W // 2, MUSIC_BOX_X + MUSIC_BOX_W // 2
    body_top = DESK_Y - MUSIC_BOX_BODY_H
    # darker on the right, as the lamp is off to that side
    rect(px, x0, body_top, x1, DESK_Y, 11)
    rect(px, x1 - 4, body_top, x1, DESK_Y, 10)
    rect(px, x0, body_top + 3, x1, body_top + 4, 13)          # gold band
    px[body_top + 3][x1 - 1] = px[body_top + 3][x1 - 2] = 12
    rect(px, x0 - 1, DESK_Y, x1 + 1, DESK_Y + 1, 10)          # contact shadow
    # the winding key's shaft; its wings are drawn (and turned) by the web version
    px[body_top + 3][x1] = 13


def export(out_dir):
    room.export(out_dir, PAL, LOOK)


def preview_sill_snow(px, sky):
    """The snow already on the sill outside when the scene opens (the `pile` of the web
    version's src/effects/snow.ts), wherever the room does not hide it."""
    in_front = room.room_layer(sky, True, LOOK)
    for x in range(GX0, GX1):
        column = x - GX0
        height = round(2 * (0.75 + 0.15 * math.sin(column * 0.09) + 0.1 * math.sin(column * 0.31)))
        for k in range(height):
            y = GY1 - 1 - k
            if in_front[y][x] is TRANSPARENT:
                px[y][x] = 9 if k == height - 1 else 8


def preview_candle_flame(px):
    """The flame standing upright with its light on the wall (src/effects/candleFlame.ts)."""
    base_y, radius = CANDLE_TOP_Y - 2, 7
    lighten = {1: 2, 2: 3, 3: 4, 10: 11, 11: 12}
    for y in range(base_y - radius, base_y + radius + 1):
        for x in range(CANDLE_X - radius, CANDLE_X + radius + 1):
            closeness = 1 - math.hypot(x - CANDLE_X, (y - base_y) * 0.8) / radius
            if closeness > 0 and dither(x, y, closeness * 0.6):
                px[y][x] = lighten.get(px[y][x], px[y][x])
    for k in range(4):
        px[base_y - k][CANDLE_X] = 13 if k == 3 else 14


def preview(out_dir):
    """A still with the bulbs lit and some snow, as the web version draws them."""
    base, sky, _ = room.build_static(random.Random(room.STATIC_SEED), look=LOOK)
    rng = random.Random(3)
    for _ in range(90):
        x, y = rng.randint(GX0, GX1 - 1), rng.randint(GY0, GY1 - 1)
        if base[y][x] in (LOOK.sky_top, LOOK.sky_horizon, LOOK.far_building, LOOK.near_building):
            base[y][x] = 9 if rng.random() < 0.5 else 8
    for x, y, c in LOOK.bulbs:
        base[y][x] = c
    # the music box's lid, lying shut as the web version starts it
    box_top = DESK_Y - MUSIC_BOX_BODY_H
    rect(base, MUSIC_BOX_X - MUSIC_BOX_W // 2, box_top - 2, MUSIC_BOX_X + MUSIC_BOX_W // 2, box_top, 11)
    rect(base, MUSIC_BOX_X - MUSIC_BOX_W // 2, box_top - 2, MUSIC_BOX_X + MUSIC_BOX_W // 2, box_top - 1, 12)
    # and the key's wings at rest, flat to the front (five tall, as the web version draws them)
    rect(base, MUSIC_BOX_X + MUSIC_BOX_W // 2 + 1, box_top + 1, MUSIC_BOX_X + MUSIC_BOX_W // 2 + 2, box_top + 6, 13)
    # and the marshmallows at rest, peeking above the mug rim
    for m in COCOA_MARSHMALLOWS:
        top = COCOA_SURFACE_Y - m["h"]
        rect(base, m["x"], top, m["x"] + m["w"], top + 1, 9)
        if m["h"] > 1:
            rect(base, m["x"], top + 1, m["x"] + m["w"], COCOA_SURFACE_Y, 8)
    for string in LOOK.town_lights:
        for x, y, c in string:
            if base[y][x] == LOOK.near_building:   # not behind the window frame or the desk
                base[y][x] = c
    preview_sill_snow(base, sky)
    preview_candle_flame(base)
    room.mug_steam(base, 0, LOOK)
    room.plant_leaves(base, 0)
    write_preview(out_dir, "rainy_window_christmas", [to_image(base, PAL)], frame_ms=90)
