# Passport

A private map of everywhere you've been. Countries, Indian states and US states
are places you can mark; each visit can carry a month and a year, so your travels
line up into an order you can actually read.

**There is no backend.** Your passport lives in your browser's local storage and
never leaves your machine — nothing is uploaded, nothing is stored by anyone
else, and the app makes no third-party requests at all. Even the map geometry is
committed into the repo and served from its own origin.

Live at **[travel.siv19.dev](https://travel.siv19.dev)**: `/` explains the
project and plays the 2026 Travel Wrapped reel, `/passport` is the app, and
[`/llms.txt`](public/llms.txt) points AI agents at the right instructions. The
reel is an Instagram embed that loads only when a visitor presses play, so the
landing page makes no third-party request until then.

## Running it

You need [Node.js](https://nodejs.org) 20.19 or newer.

```bash
npm install
npm start
```

That's the whole thing — one command, one process. It opens
**http://localhost:5173** (the landing page; the app is at `/passport`).

## What you can do today

- **Mark any of 236 countries and territories**, plus **36 Indian states and
  union territories** and **51 US states** (including DC). Micro-states are in
  there too — Singapore, Malta, Monaco, the Maldives.
- **Record many visits to the same place**, each with an optional month and
  year, a status, a mode of transport and free-text notes. Going back to Japan
  three times is three visits, not an overwrite.
- **Four statuses** — visited, lived there, transited, want to go. The strongest
  claim on a place wins its colour, so one layover never downgrades somewhere you
  lived. The legend doubles as a filter.
- **Seven modes of transport** — flight, train, car, bus, ship, cycle, walk.
  Each draws its route differently: a flight soars, a walk barely leaves the
  ground.
- **Globe view** — the 3D world. Drag to spin, scroll to zoom, click a place to
  swing the camera round to it. Routes arc between consecutive visits, and the
  globe drifts back into a slow spin when you leave it alone.
- **Map view** — a flat Natural Earth projection with pan and zoom. Better for
  dense grids of states, and for screenshots.
- **Open a country into its states** — India and the US expand in place, and the
  country shape steps aside so a click always lands on exactly one place.
- **Search** by name, ISO code or continent, with `/` to focus it from anywhere.
- **Coverage stats** — countries, share of the world, continents, kilometres
  travelled along your actual route, and how far the furthest place is from home.
- **Five themes** — Aurora, Midnight, Passport, Terrain and Daylight.

### Not built yet

The plan runs to six phases; this is the first three. `.travel` export and
import are in the rail, and *Build with AI* works through a copyable prompt
([`prompts/log-trips.md`](prompts/log-trips.md)) that has any agent write a
`.travel` file to import. Still to come: CSV import, an in-app AI flow, and the
passport-stamp view. The animated journey exists as an offline video engine (below); it
just isn't wired into the web UI yet. The data layer underneath them is
already written and tested — `storage.js` normalizes imports today, it just has
no UI hanging off it yet.

## Places are ISO codes

Every place is identified by its ISO code — `JP` for a country
(ISO 3166-1 alpha-2), `IN-KL` or `US-CA` for a subdivision (ISO 3166-2). Those
codes are the contract with your exported file: they are stable, so a file
written today still opens years from now.

It also means **flags cost nothing** — `🇯🇵` is computed from the letters `J` and
`P`, not shipped as an image.

## Data model

```jsonc
{
  "format": "travel",
  "version": 1,
  "profile": { "name": "…", "home": "IN-KL" },
  "trips":  [ { "id": "t_1", "name": "Japan 2024", "color": null } ],
  "visits": [
    // status: visited | lived | transit | wishlist
    // mode is how you *arrived*, so it styles the route into this place
    { "id": "v_1", "place": "JP", "year": 2024, "month": 11,
      "status": "visited", "mode": "flight", "tripId": "t_1",
      "notes": "", "order": 0 }
  ],
  "settings": { "theme": "aurora" }
}
```

Month and year are both optional. A visit with no year sorts to the end of the
timeline and is left out of distance travelled, because there is no honest place
to put it. A month without a year is dropped — it says nothing on its own.

## Nothing imported is trusted

Every import — from a file, or later from an AI — goes through one door,
`normalizeImport` in [`src/storage.js`](src/storage.js). It drops places it
can't identify, merges visits of the same place in the same month, discards
impossible dates, clears links to trips that aren't in the file, removes trips
with no visits, and truncates oversized text. Then it hands back a report of
everything it changed.

Because an AI names places in prose rather than in ISO codes, an unrecognised
code gets a second chance through the name resolver — which knows aliases
(`UK`→`GB`, `Bombay`→`IN-MH`) and around 400 major cities (`Paris`→`FR`,
`Austin`→`US-TX`). A guessed match is always reported, never silent, and
anything still unmatched is handed back for you to fix rather than dropped on
the floor.

## Where the map comes from

`npm run geo` builds the geometry from
[Natural Earth](https://www.naturalearthdata.com/) — admin-0 at 1:50m for
countries, admin-1 at 1:10m for subdivisions — simplifies it with mapshaper, and
writes TopoJSON plus a region registry into `src/data/`. That output is
**committed**, so the app build never touches the network.

The 1:50m country set is deliberate: the coarser 1:110m one silently omits
micro-states, and a travel map that can't record Singapore is not a travel map.

Centroids use mapshaper's inner-point calculation, which stays inside the
polygon — a true centroid would put Norway's pin in the sea.

To add another country's states, put its code in `SUBDIVIDED` in
[`scripts/build-geo.mjs`](scripts/build-geo.mjs) and re-run. Nothing else changes.

## Checks

```bash
node scripts/smoke.mjs
```

22 checks over the region registry, the geography maths, the domain logic and
the import normalizer — including a hostile-document case and a full
export/import round trip. They bundle the real modules with esbuild rather than
mocking them.

## How the two views are drawn

Both are canvas, and both pick regions by **colour buffer**: every region is
filled into an offscreen canvas with a colour encoding its index, so a pointer
lookup is one pixel read. That's exact for concave shapes like Norway and stays
O(1) as the map gets denser.

The globe reuses that idea for its surface. Regions are painted into an
equirectangular canvas that becomes the sphere's texture, and a raycast returns
a UV that indexes straight into the pick buffer. Recolouring the whole world on
a theme change is a repaint, not a geometry rebuild — and nothing has to
triangulate 280 spherical polygons.

## Video export (offline engine)

`video/` holds **travel_anim**, a Python engine that renders a travel-recap
video — satellite globe, camera zooming between legs, plane/car/bus/train
travelling real routes, cumulative-distance HUD — as a 1080×1920 MP4 ready
for Reels. It reads a route config (`video/configs/*.json`), or convert a
Passport export directly:

```bash
python3 video/tools/passport_to_video.py mine.travel -o video/configs/mine.json
npm run video:dry      # check legs, totals, route coverage
npm run video:frames   # sample frames to eyeball before rendering
npm run video          # full render -> travel-reel-2026.mp4
```

Needs Python 3.10+, numpy, Pillow and ffmpeg. Output is silent on purpose —
add licensed music in Instagram. Details in [`video/README.md`](video/README.md);
repo-wide guidance for agents in [`AGENTS.md`](AGENTS.md).

**Want one for your own trips?** [`video/PROMPT.md`](video/PROMPT.md) has a
copy-paste prompt for Muse or any coding agent: paste it, add your trip
list, and the agent clones this repo, builds your route config, and renders
your video.

## Deploying

A static site: `npm run build` emits `dist/`. It ships configured for
**Cloudflare Workers** static assets ([`wrangler.jsonc`](wrangler.jsonc)),
served on the `travel.siv19.dev` custom domain.

**Automatic (Cloudflare Workers Builds):** the repo is connected to the
`travel` Worker in the Cloudflare dashboard, which builds and deploys every
push to `main`, and uploads a preview version for other branches. Settings:

| Setting | Value |
| --- | --- |
| Git repository | `sivab193/travel` |
| Production branch | `main` |
| Root directory | `/` |
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy` |
| Non-production branch deploy command | `npx wrangler versions upload` |

The Worker's name in the dashboard must match `name` in `wrangler.jsonc`
(`travel`). Node comes from `.node-version`. GitHub Actions
([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) only tests and
builds; it never deploys, so nothing deploys twice.

**By hand:**

```bash
npx wrangler login     # once
npm run deploy
```

Three things that are easy to get wrong:

- **The custom domain lives in `wrangler.jsonc`.** If `travel.siv19.dev` is
  already attached to another Worker or a Pages project, remove it there first,
  or the deploy stops with "already in use".
- **Workers, not Pages.** This is a Worker with static assets. Connecting the
  repo as a Pages project instead would deploy a second copy and fight over
  the domain.
- **Node must be 20.19+.** `.node-version` pins it to 22, which Cloudflare reads
  automatically.
- **Do not add a `_redirects` file.** The Workers assets router already serves
  `index.html` for unknown paths (`not_found_handling: single-page-application`),
  and layering `/* -> /index.html 200` on top of it is rejected as an infinite
  loop.

## Layout

```
src/
  main.jsx             routes "/" to the landing page, "/passport" to the app
  landing/             landing page (styled after music.siv19.dev)
  prompts.js           the copyable agent prompts, read from the .md files
  App.jsx              state, mutations, which place is selected
  regions.js           the ISO registry, lookup, name resolution, flags
  travelData.js        statuses, modes, ordering, geography, derived stats
  storage.js           local storage, .travel export, the import normalizer
  geo.js               TopoJSON -> features, and what to draw at each level
  themes.js            every colour in the app, in five palettes
  data/                committed geometry, region registry, aliases
  components/
    globe/             three.js scene + the equirectangular painter
    flat/              the 2D canvas map
    ui/                rail, detail panel, search
scripts/
  build-geo.mjs        Natural Earth -> committed TopoJSON + registry
  smoke.mjs            headless checks over the pure modules
prompts/log-trips.md   agent prompt: trip list -> .travel file
public/llms.txt        what an AI agent visiting the site should read
video/                 travel_anim video engine (Python) + route configs
.github/workflows/     CI: test and build (Cloudflare deploys)
AGENTS.md              repo map and invariants, for AI agents and humans
```

## License

[MIT](LICENSE). Map geometry is from [Natural Earth](https://www.naturalearthdata.com/)
(public domain); the video engine's earth texture is NASA Blue Marble, fetched
at render time and not redistributed here.
