# travel-anim

Reusable engine for 3D-globe travel map animations (Instagram-reel style):
satellite Earth, rotating/zooming camera, vehicles that actually travel
along real routes, cumulative distance HUD, hook + finale.

Built Dec 2026 for Sivaganesh's 2026 travel recap; lives in `video/` of
the Passport repo. See `../AGENTS.md` for the repo-wide map.

**Make your own with an AI agent:** [`PROMPT.md`](PROMPT.md) is a
copy-paste prompt (Muse or any coding agent) that clones this repo,
builds a config from your trip list, and renders your video.

## Quick start

```bash
cd video
python3 -m travel_anim --config configs/sivaganesh-2026.json --dry-run
python3 -m travel_anim --config configs/sivaganesh-2026.json --test-frames check/
python3 -m travel_anim --config configs/sivaganesh-2026.json \
    --out out.mp4
# --speed 2 renders the same film at half duration (motion feel preserved)
# --finale-hold 3 adds 3 output-seconds of static hold on the completed
# finale totals (readable end; not scaled by --speed)
python3 tests/test_smoke.py
```

Deps: Python 3.10+, numpy, Pillow, ffmpeg on PATH. Output is 1080×1920,
30 fps, H.264 + silent AAC (add licensed music in Instagram).

## Architecture

```
travel_anim/
  geo.py       lat/lon <-> unit vectors, slerp, haversine, easing curves,
               Path: arc-length-parameterised route on the sphere
  routes.py    route geometry per mode (see below) + OSRM cache
  camera.py    continuous camera: look-ahead, zoom anticipation, flight drift
  globe.py     texture-mapped orthographic Earth, atmosphere, borders/labels,
               progressive fading trails, pins, vehicle compositing
  vehicles.py  plane/car/bus/train sprites (semi-3D extruded, banking shear)
  hud.py       hook, km counter, per-leg card (mode pill, PENDING), finale bars
  timeline.py  hook -> legs -> finale; per-frame vehicle state (bank/bob/scale)
  render.py    Engine: config -> geometry -> frames streamed to ffmpeg
  __main__.py  CLI (--config/--out/--test-frames/--fetch-routes/--dry-run)
configs/       route configs (JSON, see below)
data/          country borders, osrm_cache.json (committed);
               earth_tex.jpg is gitignored — run
               python3 video/tools/fetch_assets.py once to download it
tests/         smoke tests
```

## Route geometry (the animation quality core)

- **car / bus / road** — real road geometry from the public OSRM demo
  server, cached in `data/osrm_cache.json` (`"A|B" -> [[lon,lat],...]`,
  reverse legs reuse the reversed polyline). Fetch missing routes with
  `--fetch-routes` (polite 0.35 s delay; failures fall back to
  great-circle and are printed, never silent). Vehicles follow the
  polyline by arc length, heading = path tangent.
- **flight** — great-circle arc with a climb/cruise/descent altitude
  profile; plane scale and shadow separation follow altitude.
- **train** — smooth bowed curve (public OSRM has no rail profile).

Motion feel: `ease_cruise` per leg (accelerate, cruise, decelerate into
arrival), banking derived from path curvature, camera look-ahead toward
vehicle+destination, slow orbit drift on long flights, progressive trail
with fading tail, origin label fade-out, destination label fade-in +
arrival pin pulse.

Transitions (v9): no cuts between transports. Between every pair of
legs is an explicit transition phase (longer for mode changes / zoom
jumps): the camera zooms out, flies to the next departure and zooms
back in; the outgoing vehicle fades/scales down at arrival while the
incoming fades/scales in at its origin; the HUD card crossfades. The
whole camera track (centre + log-radius) is temporally smoothed
forward+backward, so per-frame camera deltas cannot spike at leg
boundaries.

## Adding a trip / new config

Copy `configs/sivaganesh-2026.json` and edit:

```json
{
  "title": "How far did I travel in 2026?",
  "subtitle": "40 PLACES  ·  3 COUNTRIES  ·  120 LEGS",
  "finale_tagline": "One year. Three countries. Barely travelled, apparently.",
  "finale_url": "travel.siv19.dev",   // optional; shown as "Try it: <url>"
                                      // pill during the --finale-hold end card
  "places_count": 40,                 // optional; the PLACES stat. Without it,
                                      // every place a leg touches counts,
                                      // except places with "transit": true
  "places": { "Hosur": {"lat": 12.74, "lon": 77.83}, "...": {} },
  "legs": [
    {"from": "Hosur", "to": "Chennai", "mode": "bus", "km": 314, "pending": false}
  ],
  "style": {"width": 1080, "height": 1920, "fps": 30,
            "colors": {"flight": [56,189,248], "road": [251,146,60],
                       "car": [251,146,60], "bus": [251,146,60],
                       "train": [244,114,182]}},
  "assets": {"earth_texture": "data/earth_tex.jpg",
             "borders": "data/countries50.geo.json",
             "route_cache": "data/osrm_cache.json"}
}
```

Modes: `flight`, `car`, `bus`, `road` (unknown vehicle, car sprite),
`train`. `km` drives the counter/finale (geometry is visual; distances
stay whatever the config says — e.g. layover-inclusive flight km).
`pending: true` shows the amber PENDING pill on the leg card.
Mark a layover airport `"transit": true` in `places` to keep it out of
the PLACES stat, or set `places_count` to decide the number yourself.
Totals and mode bars are computed from legs, never hardcoded.
Asset paths are relative to the repo root (parent of `configs/`).

Then: `--fetch-routes --dry-run` once (fills the OSRM cache), check
`--test-frames`, render.

## Design decisions / limits

- Orthographic globe with per-pixel inverse projection + bilinear
  texture sample (numpy, pixel-capped + upscale) — no GPU needed,
  frames stream to ffmpeg so RAM stays flat.
- Deep zoom on all land legs (arc fills frame), wide framing on
  flights; texture softens at deepest zoom (4096×2048 source).
- Vehicles are detailed semi-3D sprites, not true 3D models; banking
  is shear+squash. No photo pins.
- OSRM demo server is for light use: always cache, fetch once.

## Style (v6, from user reference)

Dark pill city labels with tiny drawn flags (IN/US/AU/SG/AE/DE; country
per place in config), hook/finale stat row (big white numbers, gold
labels: PLACES/FLIGHTS/DRIVES/TRAINS computed from legs), multicolor
completed arcs in the finale while the active leg keeps its mode color.

## v7 fixes (Dec 25, 2026)

- **Smooth land motion**: OSRM polylines are arc-length subdivided +
  Chaikin corner-cut (`routes._smooth_path`); heading is a look-ahead
  chord, precomputed per frame and temporally smoothed
  (`timeline._precompute_motion`); banking is low-gain, capped and
  smoothed; road-vehicle bob/vibration removed. Heading jerk dropped
  from tens of degrees/frame to ~1 deg/frame^2 on TN/US legs.
- **Train sprite** redrawn square-nosed (locomotive + 3 cars, side
  window bands, pantograph, rail track with sleepers under it) -- the
  v6 pointed nose read as a ship.
- Render CRF 19 -> 21 (smaller file, no visible loss at reel scale).
