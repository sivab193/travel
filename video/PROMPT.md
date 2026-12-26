# Make your own travel-recap animation with an AI agent

Copy the prompt below into Muse (or any coding agent with shell access),
fill in your trips where marked, and send. The agent will clone this repo,
build a route config from your trips, and render a 1080×1920 vertical
video: satellite globe, camera zooming leg to leg, plane/car/bus/train
travelling along real routes, cumulative km counter, hook + finale totals.
Output is silent on purpose — add licensed music in Instagram/TikTok.

---

```text
Make me a travel-recap animation video using the open-source engine in
this repo: https://github.com/sivab193/travel

1. Clone the repo and read AGENTS.md and video/README.md first. Follow
   their invariants (offline render from cached geometry, numbers come
   from the config not the renderer, be polite to the OSRM demo server).

2. Install/check deps: Python 3.10+, numpy, Pillow, ffmpeg on PATH.
   Fetch the earth texture once:
     python3 video/tools/fetch_assets.py

3. Build my route config at video/configs/mine.json, modelled on
   video/configs/sivaganesh-2026.json. My trips are listed at the end
   of this prompt. For the config:
   - "places": every place with lat/lon (and country code for flag pills).
   - "legs": one entry per one-way journey leg, in chronological order,
     each with from, to, mode, km. Modes: flight, car, bus, road
     (unspecified land), train. Use the exact mode I state — bus vs car
     matters, the vehicle sprite changes.
   - Flights: include every layover as its own leg (A -> layover ->
     B), distance = great-circle km per hop.
   - Road legs: distance from a real driving route (OSRM), not
     straight-line. Train legs: known rail distance or a labelled
     estimate.
   - Round trips are two legs. A place I only passed through (airport,
     highway stop) is a node, not a destination — ask me if unsure
     whether it counts in the places total.
   - Anything I mark unsure (mode, layover, distance, exact place)
     gets "pending": true so it shows a PENDING pill, and you list
     every pending item back to me. Never silently invent a route,
     mode, or distance.
   - Set title/subtitle/finale_tagline to fit my year, and
     "finale_url" only if I give you a site to credit at the end
     (shown as a "Try it: <url>" pill during the finale hold).

   Alternative if I give you a Passport export (.travel file) instead
   of a trip list: convert it with
     python3 video/tools/passport_to_video.py mine.travel -o video/configs/mine.json
   then still verify modes/distances with me (wishlist and undated
   visits are skipped by design).

4. Verify before rendering:
     cd video
     python3 -m travel_anim --config configs/mine.json --fetch-routes --dry-run
   (--fetch-routes only the first time, to cache road geometry; after
   that render offline.) Check the printed leg count, total km and
   per-mode totals against my list and show me the numbers.
   Then render sample frames and actually look at them:
     python3 -m travel_anim --config configs/mine.json --test-frames check/
   Confirm: vehicles match modes (a train must read as a train, not a
   ship), labels sit on the right places, counter and finale totals
   are correct, no map streaks or clipped text.

5. Render the full video, 1080x1920, 30 fps, silent:
     python3 -m travel_anim --config configs/mine.json --out travel-recap.mp4
   Options I may ask for:
   - --speed 2        same film at half duration (motion feel preserved)
   - --finale-hold 3  extra 3 seconds of static hold on the completed
                      finale totals so people can read them (output
                      seconds, not scaled by --speed); the finale_url
                      pill fades in during this hold
   A full render takes minutes, not seconds. Run the smoke test too:
     python3 tests/test_smoke.py

6. Deliver the mp4 to me with its duration/size and the totals it
   shows. Do NOT post it anywhere, and do not add music — I will add
   a licensed track in the app myself. If anything in my trip list is
   ambiguous, ask me before rendering, not after.

My trips (replace this section — chronological, one leg per line,
mode and layovers included; mark anything unsure with "?"):

- 2026-01-01 Hosur -> Hogenakkal -> Hosur, car
- 2026-01-10 Bangalore -> Frankfurt -> Chicago, flight (layover Frankfurt)
- 2026-02-14 Chicago -> Madison -> Chicago, car
- ... (your trips here)
```

---

## Tips for better results

- **Destinations vs nodes:** say which places count. Passing through an
  airport or driving through a town usually should not inflate the
  places total, but the distance still counts.
- **Bus vs car:** state it per leg. The engine draws different vehicles,
  and "road" is only for legs where you genuinely don't remember.
- **Layovers count:** a flight with a layover is two legs and more km
  than the direct great-circle. Give the routing you actually flew.
- **Pending is honest:** flag unsure legs instead of guessing; the
  PENDING pill makes the uncertainty visible and easy to fix later.
- **Length:** ~120 legs at `--speed 2` is about 100 seconds. Fewer legs
  or `--speed 1` for a slower, more cinematic cut. Always consider
  `--finale-hold 3` so the totals are readable before the loop.
- **Music:** the file is silent by design. Add a trending/licensed
  track in Instagram; start it at the chorus for short cuts.

Engine details, config schema and architecture: [`README.md`](README.md).
Repo-wide rules for agents: [`../AGENTS.md`](../AGENTS.md).
