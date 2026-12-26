#!/usr/bin/env python3
"""Fetch binary assets that are not committed to git.

- video/data/earth_tex.jpg: NASA Blue Marble equirectangular earth
  texture (4096x2048), served via the three-globe package CDN. Required.
- video/data/fonts/InterVariable.ttf: the Inter typeface (SIL OFL) the HUD
  is designed around. Optional: without it the engine falls back to a
  system font and prints a note.
Run once before rendering:  python3 video/tools/fetch_assets.py
Safe to re-run; skips the download if the file already exists and
looks like a valid JPEG. Use --force to re-download.
"""
import os
import sys
import urllib.request

DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data")


def looks_like_jpeg(path):
    try:
        with open(path, "rb") as f:
            return f.read(3) == b"\xff\xd8\xff" and os.path.getsize(path) > 100_000
    except OSError:
        return False


def looks_like_font(path):
    try:
        with open(path, "rb") as f:
            return f.read(4) in (b"\x00\x01\x00\x00", b"OTTO", b"true") \
                and os.path.getsize(path) > 100_000
    except OSError:
        return False


ASSETS = [
    {
        "dest": os.path.join(DATA, "earth_tex.jpg"),
        "check": looks_like_jpeg,
        "required": True,
        "urls": [
            "https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-blue-marble.jpg",
            "https://unpkg.com/three-globe/example/img/earth-blue-marble.jpg",
        ],
    },
    {
        "dest": os.path.join(DATA, "fonts", "InterVariable.ttf"),
        "check": looks_like_font,
        "required": False,
        "urls": [
            "https://cdn.jsdelivr.net/gh/rsms/inter@v4.1/docs/font-files/InterVariable.ttf",
            "https://raw.githubusercontent.com/rsms/inter/v4.1/docs/font-files/InterVariable.ttf",
        ],
    },
]


def main():
    status = 0
    for asset in ASSETS:
        ok = fetch(asset["dest"], asset["urls"], asset["check"])
        if not ok and asset["required"]:
            status = 1
        elif not ok:
            print("  (optional; the engine will use a system font instead)")
    return status


def fetch(dest, urls, check):
    dest = os.path.normpath(dest)
    if "--force" not in sys.argv and check(dest):
        print(f"already present: {dest}")
        return True
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    last_err = None
    for url in urls:
        try:
            print(f"downloading {url}")
            req = urllib.request.Request(url, headers={"User-Agent": "travel-video-fetch-assets"})
            with urllib.request.urlopen(req, timeout=60) as r, open(dest + ".tmp", "wb") as out:
                out.write(r.read())
            if not check(dest + ".tmp"):
                raise ValueError("downloaded file is not the expected format")
            os.replace(dest + ".tmp", dest)
            print(f"saved {dest} ({os.path.getsize(dest)} bytes)")
            return True
        except Exception as e:  # try next mirror
            last_err = e
            print(f"  failed: {e}")
    print(f"ERROR: could not fetch {os.path.basename(dest)}: {last_err}", file=sys.stderr)
    return False


if __name__ == "__main__":
    raise SystemExit(main())
