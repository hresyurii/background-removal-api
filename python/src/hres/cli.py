"""``hres`` command line: remove backgrounds, make white-background photos and scenes."""

from __future__ import annotations

import argparse
import os
import sys
from typing import List, Optional
from urllib.parse import parse_qsl, urlsplit

from ._version import __version__
from .client import Client, HresError

COMMANDS = ("remove", "white", "scene", "account", "scenes")
SUFFIX = {"remove": "-no-bg", "white": "-white", "scene": "-scene"}
OUTPUT_EXT = {"white": ".jpg", "scene": ".png"}

EPILOG = """examples:
  hres photo.jpg                          remove the background -> photo-no-bg.png
  hres white *.jpg --output-directory out white background for a folder of photos
  hres scene mug.jpg --scene auto         the product in a ready-made scene (8 credits)
  hres scene mug.jpg --prompt "on a wooden table by a window"
  hres account                            balance and free photos

API key: --api-key or HRES_API_KEY (get one at https://api.hresyurii.com/keys)"""


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="hres", description="HRES API command line (compatible with the remove.bg API)",
                                epilog=EPILOG, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("command", choices=COMMANDS)
    p.add_argument("inputs", nargs="*", help="image files or http(s) URLs")
    p.add_argument("--api-key", help="HRES API key (default: HRES_API_KEY)")
    p.add_argument("-o", "--output", help="output file (one input only)")
    p.add_argument("--output-directory", help="directory for the results")
    p.add_argument("--reprocess-existing", "--overwrite", action="store_true",
                   help="process again even if the output file exists (existing outputs are skipped by default)")
    p.add_argument("--confirm-batch-over", type=int, default=50,
                   help="ask before a batch larger than this (default 50; -1: never ask)")
    r = p.add_argument_group("background removal (remove.bg parameters)")
    r.add_argument("--size", default="auto")
    r.add_argument("--format", default=None, help="png (default), jpg, webp, zip")
    r.add_argument("--type")
    r.add_argument("--channels")
    r.add_argument("--bg-color")
    r.add_argument("--crop", action="store_true")
    r.add_argument("--crop-margin")
    r.add_argument("--extra-api-options", help="more parameters, e.g. 'scale=80%%&position=center'")
    s = p.add_argument_group("scene")
    s.add_argument("--scene", default="auto", help="scene id from 'hres scenes' (default: auto)")
    s.add_argument("--prompt", help="describe your own scene (3-240 characters)")
    p.add_argument("--version", action="version", version="hres " + __version__)
    return p


def _is_url(value: str) -> bool:
    return value.lower().startswith(("http://", "https://"))


def _stem(value: str) -> str:
    if _is_url(value):
        value = urlsplit(value).path.rstrip("/").rsplit("/", 1)[-1] or "image"
    return os.path.splitext(os.path.basename(value))[0] or "image"


def _output_path(args, command: str, source: str) -> str:
    if args.output:
        return args.output
    ext = OUTPUT_EXT.get(command)
    if ext is None:
        fmt = (args.format or "").lower()
        ext = {"jpg": ".jpg", "jpeg": ".jpg", "webp": ".webp", "zip": ".zip"}.get(fmt, ".png")
        if not fmt and args.bg_color and not args.channels:
            ext = ".jpg"
    if args.output_directory:
        return os.path.join(args.output_directory, _stem(source) + ext)
    folder = "" if _is_url(source) else os.path.dirname(source)
    return os.path.join(folder, _stem(source) + SUFFIX[command] + ext)


def _remove_params(args) -> dict:
    params = {"size": args.size, "format": args.format, "type": args.type, "channels": args.channels,
              "bg_color": args.bg_color, "crop_margin": args.crop_margin}
    if args.crop or args.crop_margin:
        params["crop"] = True
    if args.extra_api_options:
        params.update(dict(parse_qsl(args.extra_api_options, keep_blank_values=True)))
    return {k: v for k, v in params.items() if v is not None}


def main(argv: Optional[List[str]] = None) -> int:
    argv = list(sys.argv[1:] if argv is None else argv)
    if argv and argv[0] not in COMMANDS and argv[0] not in ("-h", "--help", "--version"):
        argv.insert(0, "remove")  # "hres photo.jpg" removes the background
    parser = build_parser()
    if not argv:
        parser.print_help()
        return 2
    args = parser.parse_args(argv)
    try:
        client = Client(args.api_key)
    except ValueError as error:
        print("hres: %s" % error, file=sys.stderr)
        return 2

    try:
        if args.command == "account":
            credits = client.account()["credits"]
            print("credits: %s (1 credit = $0.01)\nfree photos: %s" % (credits["balance"], credits["free_photos"]))
            return 0
        if args.command == "scenes":
            catalog = client.scenes()
            for item in catalog.get("data", []) + catalog.get("apparel", []):
                print(item["id"])
            return 0
    except HresError as error:
        print("hres: %s" % error, file=sys.stderr)
        return 1

    if not args.inputs:
        parser.error("give at least one image file or URL")
    if args.output and len(args.inputs) > 1:
        parser.error("--output takes one input; use --output-directory for several")
    if args.output_directory:
        os.makedirs(args.output_directory, exist_ok=True)

    todo, planned = [], set()
    for source in args.inputs:
        out = _output_path(args, args.command, source)
        if os.path.abspath(out) == os.path.abspath(source):
            print("skipped %s: the output would overwrite the input" % source, file=sys.stderr)
            continue
        base, ext = os.path.splitext(out)
        n = 2
        while out in planned:  # two inputs with the same name
            out = "%s-%d%s" % (base, n, ext)
            n += 1
        planned.add(out)
        if os.path.exists(out) and not args.reprocess_existing:
            print("skipped %s: %s exists (--reprocess-existing to make it again)" % (source, out))
            continue
        todo.append((source, out))

    limit = args.confirm_batch_over
    if limit >= 0 and len(todo) > limit:
        if not sys.stdin.isatty():
            print("hres: %d images is more than --confirm-batch-over %d; pass --confirm-batch-over -1" %
                  (len(todo), limit), file=sys.stderr)
            return 2
        if input("Process %d images? [y/N] " % len(todo)).strip().lower() != "y":
            return 1

    failed = 0
    for source, out in todo:
        try:
            if args.command == "remove":
                result = client.remove_background(source, **_remove_params(args))
            elif args.command == "white":
                result = client.white_background(source)
            elif args.prompt:
                result = client.scene_text(source, prompt=args.prompt)
            else:
                result = client.scene(source, scene_id=args.scene)
            result.save(out)
            cost = "free photo" if result.free else "%g credit(s)" % result.credits_charged
            print("%s -> %s (%s)" % (source, out, cost))
        except (HresError, OSError, ValueError) as error:
            failed += 1
            print("failed %s: %s" % (source, error), file=sys.stderr)
            if isinstance(error, HresError) and error.status in (401, 402, 403):
                break
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
