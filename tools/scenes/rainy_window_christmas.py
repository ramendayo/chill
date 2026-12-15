"""Christmas variant of the rainy window: the same room, shown after clicking the calendar.

For now it only swaps the palette, to try out switching between the two looks. Every
palette slot keeps its role from rainy_window.PAL (wall, glass, wood, lamp, leaves), so the
web version can share effect settings between the variants.
"""
from pixelart import ASSETS_DIR
from scenes import rainy_window

ID = "rainy-window-christmas"
EXPORT_DIR = ASSETS_DIR / ID

PAL = [
    (14, 18, 34),    # 0 darkest
    (26, 30, 54),    # 1
    (38, 42, 70),    # 2 wall
    (54, 60, 94),    # 3
    (78, 88, 122),   # 4
    (108, 120, 150), # 5 snowy sky, lit by the town
    (140, 152, 176), # 6
    (176, 186, 204), # 7
    (212, 218, 228), # 8
    (240, 242, 246), # 9
    (58, 42, 34),    # 10 dark wood / coffee
    (107, 74, 53),   # 11 wood
    (168, 116, 74),  # 12 light wood
    (224, 168, 96),  # 13 lamp
    (245, 216, 152), # 14 lamp light
    (34, 84, 58),    # 15 leaf dark (fir green)
    (64, 128, 80),   # 16 leaf light
]


def export(out_dir):
    rainy_window.export(out_dir, PAL)


def preview(out_dir):
    rainy_window.preview(out_dir, PAL, name="rainy_window_christmas")
