"""Draws the scenes' pixel art in code and exports it for the web version.

    python3 tools/scene.py export                 # every scene -> public/assets/scenes/<id>/
    python3 tools/scene.py preview rainy-window   # one scene's PNG / GIF -> tools/out/

The drawing of each scene lives in tools/scenes/<id>.py; shared helpers in tools/pixelart.py.
"""
import argparse
from pathlib import Path

from pixelart import PREVIEW_DIR
from scenes import SCENES


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="command", required=True)
    for name, help_text in (
        ("export", "write static layers + scene.json for the web version"),
        ("preview", "write a PNG / GIF preview of the scene"),
    ):
        command = sub.add_parser(name, help=help_text)
        command.add_argument("ids", nargs="*", metavar="id",
                             help=f"scenes to process (default: all of {', '.join(SCENES)})")
        command.add_argument("--out", type=Path,
                             help="output directory; only with a single scene id")
    args = parser.parse_args()

    unknown = [scene_id for scene_id in args.ids if scene_id not in SCENES]
    if unknown:
        parser.error(f"unknown scene: {', '.join(unknown)} (choose from {', '.join(SCENES)})")
    # Checked against the ids given, not the default list: with only one scene the default
    # would pass, and adding a second scene would silently change what --out means.
    if args.out and len(args.ids) != 1:
        parser.error("--out needs exactly one scene id")
    ids = args.ids or list(SCENES)
    for scene_id in ids:
        scene = SCENES[scene_id]
        if args.command == "export":
            scene.export(args.out or scene.EXPORT_DIR)
        else:
            scene.preview(args.out or PREVIEW_DIR)


if __name__ == "__main__":
    main()
