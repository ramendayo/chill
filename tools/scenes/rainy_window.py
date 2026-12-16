"""Rainy window scene - pixel art generated in code (320x180, 17-color palette)."""
import math
import random

from pixelart import (
    ASSETS_DIR, H, TRANSPARENT, W, canvas, dither, hex_palette, rect, rect_json, to_image,
    write_preview, write_scene,
)

ID = "rainy-window"
EXPORT_DIR = ASSETS_DIR / ID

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


# Room layout. The view is pulled back from the window so the whole corner of the room
# shows: ceiling, a calendar on the wall, a shelf above the lamp, a desk on legs and the
# floor with a rug. The floor is left clear on the left for things to stand on later.
CEILING_Y = 6           # bottom of the ceiling band
BASEBOARD_Y = 144       # top of the baseboard; the floor starts 4 px below
FLOOR_Y = BASEBOARD_Y + 4
DESK_Y = 122            # desk top surface
DESK_X0, DESK_X1 = 58, 302
DESK_LEG_BOTTOM = 158   # legs end on the floor a little in front of the baseboard

# window geometry (the sill sits just above the desk, as before)
WX0, WY0, WX1, WY1 = 84, 18, 232, DESK_Y - 2   # outer frame
GX0, GY0, GX1, GY1 = 90, 24, 226, DESK_Y - 8   # glass
MX = 158  # vertical mullion x
MY = 66   # horizontal mullion y

LAMP_X = 274
SHADE_TOP_Y = 72        # the shade is 19 px tall; its lit rim is its last row
SHADE_RIM_Y = SHADE_TOP_Y + 18
PULL_X = LAMP_X + 9     # pull chain, inside the shade's right half so the lamp's hit area covers it
PULL_TOP_Y = SHADE_RIM_Y + 1    # first chain pixel, just below the shade's rim
PULL_KNOB_Y = PULL_TOP_Y + 13   # top of the knob at the chain's end
PLANT_X = 70
MUG_X = 202

CAL_X0, CAL_Y0, CAL_X1, CAL_Y1 = 16, 30, 48, 70  # calendar paper
SHELF_X0, SHELF_X1, SHELF_Y = 246, 310, 44       # wall shelf above the lamp (top of the board)
CAL_FIRST_COLUMN = 2    # December 2026 starts on a Tuesday (Sunday is column 0)
# Curtains at both sides of the window, drawn for the left one and mirrored for the right.
# They hang from a rod above the frame, are tied back partway down and reach the desk.
CURTAIN_ROD_Y = WY0 - 5
CURTAIN_TOP_Y = CURTAIN_ROD_Y + 2
CURTAIN_TIE_Y = 80
CURTAIN_OUTER_X = WX0 - 8   # clear of the wreath on the Christmas wall
# inner edge (exclusive) at the top, at the tie and at the bottom: over the glass's edge
CURTAIN_INNER_TOP, CURTAIN_INNER_TIE, CURTAIN_INNER_BOTTOM = GX0 + 8, WX0 + 3, GX0 + 3
CURTAIN_PLEATS = 4


class Look:
    """What a variant of the room changes. The plain rainy room changes nothing; the
    Christmas variant (rainy_window_christmas.py) overrides these."""

    # Palette slots of the view outside: the sky fades from `sky_top` to `sky_horizon`
    # going down, behind far then near buildings. Lit windows are drawn on the near ones.
    sky_top, sky_horizon = 6, 5
    far_building, near_building = 5, 4
    # Snow on the roofs: (far roof, near roof's top row, near roof's second row), or None.
    snow_caps = None

    def decorate_room(self, px):
        """Draws over the finished room (both lamp states, so it ends up in room.png)."""

    def window_light_color(self, color):
        return color

    def town_built(self, roofs):
        """Called once the town outside is built, with each near building's roof as
        (x0, x1, top): its visible columns x0..x1 inclusive and its top row."""

    def extra_rects(self):
        """Hit areas only this look has, merged into scene.json's "rects"."""
        return {}

    def extra_meta(self):
        return {}


PLAIN = Look()


def draw_wall(lamp_on):
    """Wall background, plus the lamp's glow on it when the lamp is on."""
    px = canvas(2)

    # wall: subtle vertical dither, darker toward the bottom/corners
    for y in range(H):
        for x in range(W):
            t = min(1, abs(x - 140) / 260 + y / 600)
            px[y][x] = 1 if dither(x, y, t * 0.7) else 2

    if not lamp_on:
        return px

    # lamp glow on wall
    gx, gy = LAMP_X, SHADE_TOP_Y + 12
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


def build_outside(rng, look=PLAIN):
    """Sky and buildings seen through the glass. Returns ({(x, y): color}, lit windows).

    The look only picks colours, never random draws, so every look gets the same town."""
    caps = look.snow_caps
    # sky (gradient, lighter near horizon) + far/near buildings
    sky = {}
    for y in range(GY0, GY1):
        for x in range(GX0, GX1):
            t = (y - GY0) / (GY1 - GY0)
            sky[(x, y)] = look.sky_horizon if dither(x, y, t * 1.1) else look.sky_top
    # far buildings
    x = GX0
    while x < GX1:
        w = rng.randint(8, 18)
        h = rng.randint(18, 40)
        for yy in range(GY1 - h, GY1):
            for xx in range(x, min(x + w, GX1)):
                sky[(xx, yy)] = caps[0] if caps and yy == GY1 - h else look.far_building
        x += w + rng.randint(0, 3)
    # near buildings with lit windows
    lit = []
    roofs = []
    x = GX0 - 4
    while x < GX1:
        w = rng.randint(14, 26)
        h = rng.randint(10, 30)
        top = GY1 - h
        roofs.append((max(x, GX0), min(x + w, GX1) - 1, top))
        for yy in range(top, GY1):
            for xx in range(max(x, GX0), min(x + w, GX1)):
                sky[(xx, yy)] = look.near_building
                if caps and yy < top + 2:
                    sky[(xx, yy)] = caps[1] if yy == top else caps[2]
        for yy in range(top + 3, GY1 - 1, 4):
            for xx in range(x + 2, x + w - 2, 4):
                if GX0 <= xx < GX1 - 1 and rng.random() < 0.3:
                    c = 13 if rng.random() < 0.55 else 7
                    sky[(xx, yy)] = c
                    sky[(xx + 1, yy)] = c
                    lit.append((xx, yy, c))
        x += w + rng.randint(1, 4)
    look.town_built(roofs)
    return sky, lit


def mirror_x(x):
    """The column on the other side of the window, for the right-hand curtain."""
    return WX0 + WX1 - 1 - x


def curtain_inner_x(y):
    """Inner edge (exclusive) of the left curtain on row y: gathered in towards the tie,
    falling loose below it."""
    if y <= CURTAIN_TIE_Y:
        t = ((y - CURTAIN_TOP_Y) / (CURTAIN_TIE_Y - CURTAIN_TOP_Y)) ** 1.5
        return round(CURTAIN_INNER_TOP + (CURTAIN_INNER_TIE - CURTAIN_INNER_TOP) * t)
    t = ((y - CURTAIN_TIE_Y) / (DESK_Y - 1 - CURTAIN_TIE_Y)) ** 0.6
    return round(CURTAIN_INNER_TIE + (CURTAIN_INNER_BOTTOM - CURTAIN_INNER_TIE) * t)


def curtain_covers(x, y):
    """Whether either curtain hides (x, y), so things drawn on the glass can skip it."""
    if not CURTAIN_TOP_Y <= y < DESK_Y:
        return False
    left_x = x if x < (WX0 + WX1) // 2 else mirror_x(x)
    return CURTAIN_OUTER_X <= left_x < curtain_inner_x(y)


def draw_curtains(px):
    """A rod with two curtains in the leaves' greens (sage in the rain, fir green at
    Christmas), pleated into folds that gather at a gold tieback."""
    rect(px, CURTAIN_OUTER_X - 3, CURTAIN_ROD_Y, mirror_x(CURTAIN_OUTER_X - 3) + 1, CURTAIN_ROD_Y + 2, 11)
    rect(px, CURTAIN_OUTER_X - 3, CURTAIN_ROD_Y, mirror_x(CURTAIN_OUTER_X - 3) + 1, CURTAIN_ROD_Y + 1, 12)
    for end in (CURTAIN_OUTER_X - 5, mirror_x(CURTAIN_OUTER_X - 5) - 2):       # finials
        rect(px, end, CURTAIN_ROD_Y - 1, end + 3, CURTAIN_ROD_Y + 3, 13)
    for y in range(CURTAIN_TOP_Y, DESK_Y):
        inner = curtain_inner_x(y)
        width = inner - CURTAIN_OUTER_X
        # fold lines spread evenly across the width, so they converge at the tie
        folds = {CURTAIN_OUTER_X + round(width * k / (CURTAIN_PLEATS + 1)) for k in range(1, CURTAIN_PLEATS + 1)}
        for x in range(CURTAIN_OUTER_X, inner):
            edge = x == inner - 1 or y == DESK_Y - 1
            color = 15 if edge or x in folds else 16
            px[y][x] = color
            px[y][mirror_x(x)] = color
    for y in range(CURTAIN_TIE_Y - 1, CURTAIN_TIE_Y + 2):                     # tiebacks
        for x in range(CURTAIN_OUTER_X - 1, curtain_inner_x(y) + 1):
            color = 13 if y < CURTAIN_TIE_Y + 1 else 12
            px[y][x] = color
            px[y][mirror_x(x)] = color


def draw_room(px, lamp_on):
    """Everything in front of the outside view: room shell, window frame, furniture."""
    draw_ceiling_and_floor(px)
    draw_calendar(px)
    draw_shelf(px)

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
    draw_curtains(px)

    draw_desk(px, lamp_on)

    # lamp (when off, the shade and rim are one palette step darker)
    shade, shade_edge, rim = (13, 12, 14) if lamp_on else (12, 11, 12)
    rect(px, LAMP_X - 8, DESK_Y - 3, LAMP_X + 8, DESK_Y, 3)       # base
    rect(px, LAMP_X - 8, DESK_Y - 3, LAMP_X + 8, DESK_Y - 2, 5)
    rect(px, LAMP_X - 1, SHADE_RIM_Y, LAMP_X + 1, DESK_Y - 3, 4)  # stem
    for i, yy in enumerate(range(SHADE_TOP_Y, SHADE_RIM_Y + 1)):  # shade (trapezoid)
        half = 9 + i // 2
        for xx in range(LAMP_X - half, LAMP_X + half):
            px[yy][xx] = shade if xx < LAMP_X + half - 3 else shade_edge
        px[yy][LAMP_X - half] = shade_edge
    rect(px, LAMP_X - 18, SHADE_RIM_Y, LAMP_X + 18, SHADE_RIM_Y + 1, rim)  # lit rim

    # plant (left end of the desk)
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

    # books stack between the window and the lamp
    rect(px, 234, DESK_Y - 6, 256, DESK_Y, 5)
    rect(px, 236, DESK_Y - 10, 254, DESK_Y - 6, 3)
    rect(px, 234, DESK_Y - 6, 256, DESK_Y - 5, 6)
    rect(px, 236, DESK_Y - 10, 254, DESK_Y - 9, 4)


def draw_ceiling_and_floor(px):
    """Ceiling band with a moulding, baseboard, and a plank floor with a rug."""
    rect(px, 0, 0, W, CEILING_Y, 1)
    for y in range(CEILING_Y):
        for x in range(W):
            if dither(x, y, 1 - y / CEILING_Y):
                px[y][x] = 0
    rect(px, 0, CEILING_Y, W, CEILING_Y + 1, 3)       # moulding catches a little light
    rect(px, 0, CEILING_Y + 1, W, CEILING_Y + 2, 1)   # and casts a thin shadow

    rect(px, 0, BASEBOARD_Y, W, FLOOR_Y, 2)
    rect(px, 0, BASEBOARD_Y, W, BASEBOARD_Y + 1, 3)

    # planks: rows getting taller toward the viewer, staggered seams, darker further down
    # and to the right so the speaker and next-scene buttons stay easy to read there
    y, row, height = FLOOR_Y, 0, 4
    while y < H:
        bottom = min(H, y + height)
        # long planks, seams further apart toward the viewer, staggered row to row
        spacing = 72 + row * 12
        offset = (row * 37) % spacing
        for yy in range(y, bottom):
            for x in range(W):
                dark = (yy - FLOOR_Y) / (H - FLOOR_Y) * 0.6 + x / W * 0.3
                px[yy][x] = 0 if dither(x, yy, dark) else 10
        rect(px, 0, y, W, y + 1, 0)                   # seam between rows
        for x in range(offset, W, spacing):
            rect(px, x, y, x + 1, bottom, 0)          # seams between planks
        y, row, height = bottom, row + 1, height + 2
    rect(px, 0, FLOOR_Y, W, FLOOR_Y + 1, 0)          # shadow under the baseboard

    # rug under the desk, in the room's blue-greys so it does not compete with the lamp
    rx0, rx1, ry0, ry1 = 92, 248, 160, 175
    for yy in range(ry0, ry1):
        inset = (ry1 - yy) // 3                        # narrower at the back: lies flat on the floor
        for xx in range(rx0 + inset, rx1 - inset):
            border = yy in (ry0 + 2, ry1 - 3) or xx in (rx0 + inset + 3, rx1 - inset - 4)
            if border:
                px[yy][xx] = 5
            elif (xx // 4 + yy // 2) % 2 and dither(xx, yy, 0.5):
                px[yy][xx] = 4
            else:
                px[yy][xx] = 3
    for yy in range(ry0 + 1, ry1, 2):                  # fringe at both ends
        inset = (ry1 - yy) // 3
        px[yy][rx0 + inset - 1] = 6
        px[yy][rx1 - inset] = 6


def draw_desk(px, lamp_on):
    """Desk top and apron on two legs, with its shadow on the wall and floor below."""
    # shadow under the desk, falling on the wall, baseboard and floor between the legs
    for y in range(DESK_Y + 10, DESK_LEG_BOTTOM):
        for x in range(DESK_X0 + 4, DESK_X1 - 4):
            if dither(x, y, 0.55 - (y - DESK_Y - 10) / 80):
                px[y][x] = 0

    rect(px, DESK_X0, DESK_Y, DESK_X1, DESK_Y + 2, 12)
    rect(px, DESK_X0, DESK_Y + 2, DESK_X1, DESK_Y + 9, 11)
    rect(px, DESK_X0, DESK_Y + 9, DESK_X1, DESK_Y + 10, 10)
    for leg_x in (DESK_X0 + 4, DESK_X1 - 8):
        rect(px, leg_x, DESK_Y + 10, leg_x + 4, DESK_LEG_BOTTOM, 11)
        rect(px, leg_x + 3, DESK_Y + 10, leg_x + 4, DESK_LEG_BOTTOM, 10)
        rect(px, leg_x - 1, DESK_LEG_BOTTOM, leg_x + 5, DESK_LEG_BOTTOM + 1, 0)  # on the floor

    # warm light pooling on the desk under the lamp
    if lamp_on:
        for y in range(DESK_Y, DESK_Y + 9):
            for x in range(DESK_X0, DESK_X1):
                d = abs(x - LAMP_X)
                if d < 60 and dither(x, y, (1 - d / 60) * 0.8):
                    px[y][x] = 12 if px[y][x] == 11 else (14 if d < 20 and y < DESK_Y + 2 else px[y][x])


# 3x5 digits for the calendar's month
DIGITS = {
    "1": ["010", "110", "010", "010", "111"],
    "2": ["110", "001", "010", "100", "111"],
}


def draw_calendar(px):
    """A wall calendar open at December, hung from a nail by a string."""
    nail_x, nail_y = (CAL_X0 + CAL_X1) // 2, CAL_Y0 - 5
    for i in range(1, 5):                              # string to both top corners
        px[nail_y + i][nail_x - i * 3] = 5
        px[nail_y + i][nail_x + i * 3 - 1] = 5
    px[nail_y][nail_x] = 6

    rect(px, CAL_X0 + 1, CAL_Y0 + 1, CAL_X1 + 1, CAL_Y1 + 1, 1)  # shadow on the wall
    rect(px, CAL_X0, CAL_Y0, CAL_X1, CAL_Y1, 9)
    rect(px, CAL_X1 - 1, CAL_Y0, CAL_X1, CAL_Y1, 8)
    rect(px, CAL_X0, CAL_Y1 - 1, CAL_X1, CAL_Y1, 8)

    # header band with "12"
    rect(px, CAL_X0, CAL_Y0, CAL_X1, CAL_Y0 + 9, 12)
    for i, ch in enumerate("12"):
        for dy, row in enumerate(DIGITS[ch]):
            for dx, bit in enumerate(row):
                if bit == "1":
                    px[CAL_Y0 + 2 + dy][(CAL_X0 + CAL_X1) // 2 - 4 + i * 4 + dx] = 9
    for x in (CAL_X0 + 4, CAL_X1 - 5):                 # binding rings
        px[CAL_Y0][x] = 4

    # day grid: a 2 px mark per day, Sundays in the warm accent
    for day in range(1, 32):
        x, y = calendar_day(day)
        color = 12 if (CAL_FIRST_COLUMN + day - 1) % 7 == 0 else 6
        px[y][x] = px[y][x + 1] = color


def calendar_day(day):
    """Left pixel of the 2 px mark for a day (1..31) on the calendar."""
    cell = CAL_FIRST_COLUMN + day - 1
    return CAL_X0 + 3 + (cell % 7) * 4, CAL_Y0 + 12 + (cell // 7) * 5


def draw_shelf(px):
    """Wall shelf above the lamp with books and a small jar."""
    # books standing on the shelf (bottom at SHELF_Y), varied heights
    x = SHELF_X0 + 4
    for width, height, color in ((4, 14, 15), (3, 12, 5), (4, 15, 11), (3, 11, 3), (4, 13, 16)):
        rect(px, x, SHELF_Y - height, x + width, SHELF_Y, color)
        rect(px, x, SHELF_Y - height, x + 1, SHELF_Y, 1)  # gap between spines
        x += width
    rect(px, x + 1, SHELF_Y - 10, x + 4, SHELF_Y, 4)       # a short one set a little apart
    # small jar
    jx = SHELF_X1 - 16
    rect(px, jx, SHELF_Y - 9, jx + 8, SHELF_Y, 7)
    rect(px, jx + 5, SHELF_Y - 9, jx + 8, SHELF_Y, 6)
    rect(px, jx + 1, SHELF_Y - 11, jx + 7, SHELF_Y - 9, 11)
    # board and brackets
    rect(px, SHELF_X0, SHELF_Y, SHELF_X1, SHELF_Y + 1, 12)
    rect(px, SHELF_X0, SHELF_Y + 1, SHELF_X1, SHELF_Y + 3, 11)
    rect(px, SHELF_X0, SHELF_Y + 3, SHELF_X1, SHELF_Y + 4, 1)
    for bx in (SHELF_X0 + 6, SHELF_X1 - 8):
        for i in range(6):
            rect(px, bx, SHELF_Y + 3 + i, bx + 2 - (i // 3), SHELF_Y + 4 + i, 4)


def draw_pull_chain(px, lamp_on):
    """The lamp's pull chain at rest. Preview only: the web version draws (and swings) it
    itself from the "pullChainTop" / "pullChainKnob" points, so it is not in the layers."""
    # alternating shades read as beads; lit from above when the lamp is on
    link, link_dark, knob = (8, 7, 13) if lamp_on else (6, 5, 11)
    for yy in range(PULL_TOP_Y, PULL_KNOB_Y):
        px[yy][PULL_X] = link if yy % 2 else link_dark
    rect(px, PULL_X, PULL_KNOB_Y, PULL_X + 2, PULL_KNOB_Y + 3, knob)
    px[PULL_KNOB_Y][PULL_X] = link                                # highlight on the knob


def build_static(rng, lamp_on=True, look=PLAIN):
    """Flattened static frame (wall, outside, room) used by the preview."""
    px = draw_wall(lamp_on)
    sky, lit = build_outside(rng, look)
    for (x, y), c in sky.items():
        px[y][x] = c
    draw_room(px, lamp_on)
    # before decorating, so a look that recolours the room recolours the chain with it
    draw_pull_chain(px, lamp_on)
    look.decorate_room(px)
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


# ---------------------------------------------------------------------------
# Layer export for the web version
# ---------------------------------------------------------------------------

STATIC_SEED = 42


def room_layer(sky, lamp_on, look=PLAIN):
    """Wall + room with the glass left transparent (pixels where the outside shows through)."""
    px = draw_wall(lamp_on)
    for (x, y) in sky:
        px[y][x] = TRANSPARENT
    draw_room(px, lamp_on)
    look.decorate_room(px)
    return px


def split_by_lamp(on, off):
    """Pixels shared by both lamp states go to the room; the rest go to glow_on / glow_off.

    The glow layers therefore fill exactly the holes in room.png, so the web version can
    crossfade between them per pixel (Bayer dither) without any alpha blending.
    """
    room, glow_on, glow_off = (canvas() for _ in range(3))
    for y in range(H):
        for x in range(W):
            if on[y][x] == off[y][x]:
                room[y][x] = on[y][x]
            else:
                glow_on[y][x] = on[y][x]
                glow_off[y][x] = off[y][x]
    return room, glow_on, glow_off


def glass_panes():
    """The four glass panes between frame, mullions and their shadow lines.

    Objects on the desk (the mug) may stand in front of a pane; room.png covers them.
    """
    left, right = (GX0, MX - 2), (MX + 2, GX1)
    top, bottom = (GY0 + 1, MY - 1), (MY + 2, GY1)
    return [rect_json(xs[0], ys[0], xs[1], ys[1]) for ys in (top, bottom) for xs in (left, right)]


def scene_meta(lit, palette, look=PLAIN):
    return {
        "size": {"w": W, "h": H},
        "palette": hex_palette(palette),
        "background": 0,
        # rain is clipped to this; room.png hides the mullions on top of it
        "glass": rect_json(GX0, GY0, GX1, GY1),
        "panes": glass_panes(),
        # order matters: the flicker pattern is keyed by index (see render_frame)
        "windowLights": [
            {"x": x, "y": y, "w": 2, "h": 1, "color": look.window_light_color(c)} for x, y, c in lit
        ],
        "windowLightOffColor": look.near_building,
        "rects": {
            # hit areas, slightly larger than the drawn object
            "lamp": rect_json(LAMP_X - 18, SHADE_TOP_Y, LAMP_X + 18, DESK_Y),
            "mug": rect_json(MUG_X - 8, DESK_Y - 14, MUG_X + 10, DESK_Y + 1),
            # paper and string, so the click lands wherever the calendar looks to be
            "calendar": rect_json(CAL_X0, CAL_Y0 - 5, CAL_X1 + 1, CAL_Y1 + 1),
            **look.extra_rects(),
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
        **look.extra_meta(),
    }


def export(out_dir, palette=PAL, look=PLAIN):
    """Writes the layers in `palette`. The Christmas variant (rainy_window_christmas.py)
    reuses this with its own palette and look, so both share every position in scene.json."""
    sky, lit = build_outside(random.Random(STATIC_SEED), look)

    outside = canvas()
    for (x, y), c in sky.items():
        outside[y][x] = c
    # lit windows are drawn (and flickered) by the web version
    for x, y, _ in lit:
        outside[y][x] = outside[y][x + 1] = look.near_building

    room, glow_on, glow_off = split_by_lamp(room_layer(sky, True, look), room_layer(sky, False, look))

    layers = {"outside": outside, "room": room, "glow_on": glow_on, "glow_off": glow_off}
    write_scene(out_dir, palette, layers, scene_meta(lit, palette, look))


def preview(out_dir, palette=PAL, name="rainy_window"):
    base, sky, lit = build_static(random.Random(STATIC_SEED))
    frames = [to_image(render_frame(base, sky, lit, f), palette) for f in range(48)]
    write_preview(out_dir, name, frames, frame_ms=90)
