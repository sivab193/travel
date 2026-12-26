#!/usr/bin/env python3
"""Bridge: Passport `.travel` export -> travel_anim video config.

Reads a `.travel` JSON document (the web app's format: visits with ISO place
codes, year/month, status, mode), resolves each place to coordinates via the
repo's committed region registry (src/data/regions.json), and writes a video
config the engine can render:

    python3 video/tools/passport_to_video.py my.travel -o video/configs/mine.json
    cd video && python3 -m travel_anim --config configs/mine.json --fetch-routes --out out.mp4

Rules mirror the web app: wishlist visits never animate, undated visits have
no honest place in the route and are skipped (reported), legs connect
consecutive dated visits and take the arrival mode. Distances are
great-circle; edit the config afterwards if you know better numbers.
"""
import argparse
import json
import math
import pathlib
import sys

REPO = pathlib.Path(__file__).resolve().parents[2]
REGIONS = REPO / "src" / "data" / "regions.json"
MODE_MAP = {"flight": "flight", "train": "train", "car": "car",
            "bus": "bus", "ship": "road", "cycle": "road", "walk": "road"}


def haversine_km(a, b):
    r = 6371.0
    la1, lo1, la2, lo2 = map(math.radians, [a["lat"], a["lon"], b["lat"], b["lon"]])
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 2 * r * math.asin(min(1.0, math.sqrt(h)))


def label_for(region, names):
    """Config places are keyed by display name, but names aren't unique:
    Georgia is a country and a US state, and Washington a state and DC.
    Keying by bare name made the second one overwrite the first one's
    coordinates, so a later collision gets its country appended."""
    code = region["id"]
    if code in names:
        return names[code]
    name = region["name"]
    if name in names.values():
        name = f"{name}, {(region.get('parent') or code)[:2]}"
    names[code] = name
    return name


def convert(doc, regions):
    visits = [v for v in doc.get("visits", [])
              if v.get("status") in ("visited", "lived", "transit")]
    dated = [v for v in visits if v.get("year")]
    skipped = len(visits) - len(dated)
    dated.sort(key=lambda v: (v["year"] * 100 + (v.get("month") or 0), v.get("order", 0)))

    places, legs, unknown = {}, [], []
    names = {}  # ISO code -> label used as the config key
    prev = None
    for v in dated:
        region = regions.get(v.get("place"))
        if not region:
            unknown.append(v.get("place"))
            continue
        name = label_for(region, names)
        lon, lat = region["at"]
        places[name] = {"lat": lat, "lon": lon,
                        "country": (region.get("parent") or region["id"])[:2]}
        if prev and prev != name:
            legs.append({"from": prev, "to": name,
                         "mode": MODE_MAP.get(v.get("mode"), "flight"),
                         "km": round(haversine_km(places[prev], places[name]), 1),
                         "pending": False})
        prev = name

    total = sum(l["km"] for l in legs)
    config = {
        "title": "How far did I travel?",
        "subtitle": f"{len(places)} PLACES  ·  {len(legs)} LEGS",
        "finale_tagline": f"{total:,.0f} km. Barely travelled, apparently.",
        "places": places,
        "legs": legs,
        "style": {"width": 1080, "height": 1920, "fps": 30,
                  "colors": {"flight": [56, 189, 248], "road": [251, 146, 60],
                             "car": [251, 146, 60], "bus": [251, 146, 60],
                             "train": [244, 114, 182]}},
        "assets": {"earth_texture": "data/earth_tex.jpg",
                   "borders": "data/countries50.geo.json",
                   "route_cache": "data/osrm_cache.json"},
    }
    return config, {"skipped_undated": skipped, "unknown_places": unknown,
                    "legs": len(legs), "total_km": round(total, 1)}


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("travel_file", help=".travel JSON exported from Passport")
    p.add_argument("-o", "--out", required=True, help="video config JSON to write")
    args = p.parse_args(argv)

    doc = json.loads(pathlib.Path(args.travel_file).read_text())
    regions = json.loads(REGIONS.read_text())
    config, report = convert(doc, regions)
    if not config["legs"]:
        print("no dated legs found — nothing to animate", file=sys.stderr)
        return 1
    pathlib.Path(args.out).write_text(json.dumps(config, indent=1, ensure_ascii=False))
    print(f"wrote {args.out}: {report['legs']} legs, {report['total_km']:,.1f} km, "
          f"skipped {report['skipped_undated']} undated, unknown {report['unknown_places']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
