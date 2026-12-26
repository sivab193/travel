# AGENTS.md — working in this repo

Passport: a private, local-only travel map (web app) plus a Python engine
that renders animated travel-recap videos from the same journeys. Read this
first; it is the map. Human-facing docs are in `README.md` (app) and
`video/README.md` (engine).

## Repo map

```
src/                  web app (React 19 + Vite + three.js, no backend)
  main.jsx            "/" landing page, "/passport" app
  landing/            landing page + its CSS
  App.jsx             state, mutations, selection
  regions.js          ISO registry, lookup, name resolution, flags
  travelData.js       statuses, modes, ordering, geography, derived stats
  storage.js          localStorage, .travel export, import normalizer
  geo.js              TopoJSON -> features
  themes.js           five palettes, every colour
  data/               COMMITTED geometry + registry + aliases (generated)
  components/         globe/ (three.js), flat/ (2D canvas), ui/
scripts/
  build-geo.mjs       Natural Earth -> src/data/ (network; rarely run)
  smoke.mjs           headless checks over the pure modules (npm test)
video/                travel_anim engine (Python 3.10+, numpy, Pillow, ffmpeg)
  travel_anim/        geo, routes, camera, globe, vehicles, hud, timeline, render
  configs/            route configs (JSON) — one per video
  data/               borders, OSRM route cache (committed); earth texture
                      is gitignored binary — fetch once with
                      python3 video/tools/fetch_assets.py
  tools/              passport_to_video.py: .travel export -> video config
  tests/              engine smoke test
```

## Commands

```bash
npm install            # Node 20.19+ (.node-version pins 22)
npm start              # dev server, http://localhost:5173
npm test               # 22 smoke checks (scripts/smoke.mjs)
npm run build          # production build -> dist/
npm run geo            # regenerate src/data/ from Natural Earth (network)

npm run video:dry      # engine dry-run on configs/sivaganesh-2026.json
npm run video:frames   # sample frames -> video/check/ (view before rendering)
npm run video          # full render -> travel-reel-2026.mp4 (gitignored)
npm run video:test     # engine smoke test
```

## Invariants — do not break these

- **No backend, no third-party requests.** The app must work offline from
  its own origin. Geometry is committed; `npm run build` never touches the
  network. Do not add analytics, CDNs, or remote fonts (Geist is bundled
  from npm). The one exception is the landing page's Instagram reel, which
  loads only after the visitor presses play.
- **Two pages, one entry.** `src/main.jsx` sends `/passport` to the app
  (lazy chunk with three.js) and everything else to the landing page.
- **Prompts have one source.** `video/PROMPT.md` and
  `prompts/log-trips.md` each hold one fenced `text` block; the site copies
  that block, so edit the markdown, not the component.
- **Cloudflare deploys, CI only checks.** Cloudflare Workers Builds deploys
  `main` to travel.siv19.dev; `.github/workflows/ci.yml` tests and builds
  and must never deploy. Keep `npm test` and `npm run build` green.
- **ISO codes are the contract.** Places are `JP` / `IN-KL` / `US-CA`
  everywhere: storage, `.travel` files, URLs. Never key data by name.
- **One import door.** All untrusted data (file, AI, bridge) goes through
  `normalizeImport` in `src/storage.js`. It reports every change it makes;
  a guessed place match is never silent.
- **Wishlist never counts or animates.** Undated visits sort last and are
  excluded from distance and legs — there is no honest place to put them.
- **Strongest status wins** a place's colour (lived > visited > transit >
  wishlist), including when import merges same-place-same-month duplicates.
- **Do not add a `_redirects` file.** Cloudflare Workers assets already
  serve `index.html` for unknown paths; layering a redirect loops.
- **Video numbers come from the config, not the renderer.** Totals, labels,
  pending flags live in `video/configs/*.json`. The engine only animates.
- **OSRM geometry is cached** in `video/data/osrm_cache.json`. Render
  offline from cache; only pass `--fetch-routes` for new land legs, and be
  polite to the public OSRM demo server.

## Making a video

Users who want their own recap can copy the agent prompt in
`video/PROMPT.md` (clone, config from trip list, verify, render, never
post without approval). If you are an agent handed that prompt, this
section plus `video/README.md` is the procedure.

1. Hand-write a config in `video/configs/` (see `sivaganesh-2026.json`:
   `places` with lat/lon/country, `legs` with from/to/mode/km/pending), or
   convert a Passport export:
   `python3 video/tools/passport_to_video.py mine.travel -o video/configs/mine.json`
   (asset paths in a config resolve from `video/` when the config sits in
   `video/configs/`, otherwise from the config's own directory — keep
   configs in `video/configs/`).
   `--dry-run` needs no assets; frames and renders need the earth texture
   and (for the intended look) Inter, both fetched by
   `python3 video/tools/fetch_assets.py`.
2. `--dry-run` to check legs/totals/route coverage, `--test-frames` and
   actually look at the frames, then render. Full render streams frames to
   ffmpeg; expect minutes, not seconds. Output is silent by design —
   licensed music gets added in Instagram.
3. Modes: `flight` (altitude arc), `car`/`bus`/`road` (real OSRM road
   geometry), `train` (rail curve). Land legs zoom deep; flights stay wide.

## Conventions

- Plain JS modules, no TypeScript. Domain logic stays pure in
  `travelData.js`/`regions.js`/`storage.js` so `scripts/smoke.mjs` can test
  it headlessly — add a smoke check with every domain fix.
- Comments explain *why*, especially where a rule is a product decision
  (undated visits, status ranking, merge behaviour). Match that voice.
- Colours only from `src/themes.js`. Both map views pick by colour buffer;
  don't add per-region DOM/SVG.
- Python engine: modules stay single-purpose (see `video/README.md`
  architecture). Vehicle sprites are drawn, not emoji — keep them readable
  in a still frame.
