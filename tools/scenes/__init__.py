"""Every scene's drawing module, by scene id (the same ids as src/scenes/).

Each module provides EXPORT_DIR, export(out_dir) and preview(out_dir).
"""
from scenes import campfire, rainy_window, rainy_window_christmas

SCENES = {module.ID: module for module in (rainy_window, rainy_window_christmas, campfire)}
