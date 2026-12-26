"""Engine entry: load config -> build paths -> stream frames to ffmpeg."""
import json, math, os, subprocess, sys, tempfile
from collections import Counter

from .geo import vec
from .routes import RouteCache, build_path, LAND_MODES
from .globe import Globe
from .hud import Hud, make_font_fn
from .timeline import Timeline


def load_config(path):
    cfg = json.load(open(path))
    base = os.path.dirname(os.path.dirname(os.path.abspath(path))) \
        if os.path.basename(os.path.dirname(os.path.abspath(path))) == "configs" \
        else os.path.dirname(os.path.abspath(path))
    return cfg, base


def prepare(cfg, base, fetch_routes=False):
    """Attach geometry to legs. Returns (legs, totals, coverage dict)."""
    places = cfg["places"]
    cache = RouteCache(os.path.join(base, cfg["assets"]["route_cache"]))
    legs, sources = [], Counter()
    for raw in cfg["legs"]:
        leg = dict(raw)
        a = places[leg["from"]]; b = places[leg["to"]]
        leg["a"] = vec(a["lat"], a["lon"]); leg["b"] = vec(b["lat"], b["lon"])
        leg["sep"] = math.acos(max(-1, min(1, float(leg["a"] @ leg["b"]))))
        mid = leg["a"] + leg["b"]
        leg["mid"] = mid / (mid @ mid) ** 0.5
        leg["path"], leg["source"] = build_path(leg, places, cache, fetch=fetch_routes)
        sources[leg["source"]] += 1
        legs.append(leg)
    if fetch_routes:
        cache.save()
    by_mode = Counter()
    for leg in legs:
        key = "flight" if leg["mode"] == "flight" else "train" if leg["mode"] == "train" else "road"
        by_mode[key] += leg["km"]
    total = sum(l["km"] for l in legs)
    land = [l for l in legs if l["mode"] in LAND_MODES]
    coverage = {
        "sources": dict(sources),
        "land_legs": len(land),
        "land_osrm": sum(1 for l in land if l["source"] == "osrm"),
        "fetched": cache.fetched, "failed": cache.failed,
    }
    return legs, (total, by_mode), coverage


class Engine:
    def __init__(self, config_path, fetch_routes=False, speed=1.0,
                 finale_hold=0.0):
        self.cfg, self.base = load_config(config_path)
        self.legs, self.totals, self.coverage = prepare(self.cfg, self.base, fetch_routes)
        self._globe = self._hud = None
        # finale_hold is extra readable hold in output seconds, after the
        # finale animation completes; deliberately not divided by speed.
        hold_frames = round(finale_hold * self.cfg["style"]["fps"])
        self.timeline = Timeline(self.legs, speed=speed,
                                 finale_hold_frames=hold_frames)

    # The globe (earth texture) and HUD (fonts) are only needed to draw
    # pixels. Building them lazily keeps --dry-run working on a fresh clone,
    # before fetch_assets.py has been run, which is exactly when an agent
    # wants to check legs and totals.
    @property
    def globe(self):
        if self._globe is None:
            tex = os.path.join(self.base, self.cfg["assets"]["earth_texture"])
            if not os.path.exists(tex):
                raise SystemExit(
                    f"earth texture missing: {tex}\n"
                    "fetch it once with: python3 video/tools/fetch_assets.py")
            self._globe = Globe(self.cfg, self.base, self._font_fn())
        return self._globe

    @property
    def hud(self):
        if self._hud is None:
            self._hud = Hud(self.cfg, self.totals, self._font_fn())
        return self._hud

    def _font_fn(self):
        if not hasattr(self, "_fonts"):
            self._fonts = make_font_fn()
        return self._fonts

    def render_frame(self, fr):
        img = self.globe.draw(fr["center"], fr["R"], fr["completed"],
                              fr["leg"], fr["progress"], fr["vehicle"],
                              multicolor=fr["finale_t"] is not None,
                              vehicles=fr.get("vehicles"))
        return self.hud.draw(img, fr["cum"], fr["leg"], fr["hook"],
                             fr["finale_t"], cards=fr.get("cards"),
                             url_alpha=fr.get("finale_url_alpha", 0.0))

    def test_frames(self, out_dir):
        os.makedirs(out_dir, exist_ok=True)
        allf = list(self.timeline.frames())
        print(f"total frames {len(allf)} secs {len(allf)/self.cfg['style']['fps']:.1f}")
        picks = [20]

        def find(pred):
            for i, fr in enumerate(allf):
                if fr["leg"] and pred(fr["leg"]) and fr["progress"] > 0.5:
                    return i
        for pred in [
                lambda l: l["from"] == "Hosur" and "Hogenakkal" in l["to"],
                lambda l: l["from"] == "Hosur" and l["to"] == "Chennai" and l["mode"] == "bus",
                lambda l: l["from"] == "Chennai" and l["to"] == "Coimbatore",
                lambda l: l["from"] == "West Lafayette" and l["to"] == "Chicago",
                lambda l: l["from"] == "Sunnyvale" and l["to"] == "San Francisco" and l["mode"] == "train",
                lambda l: l["from"] == "Perth" and l["to"] == "Singapore",
                lambda l: l["from"] == "Phoenix"]:
            i = find(pred)
            if i is not None:
                picks.append(i)
        picks.append(len(allf) - 10)
        for i in picks:
            p = os.path.join(out_dir, f"f{i}.jpg")
            self.render_frame(allf[i]).save(p, quality=88)
            print("saved", p)
        return picks

    def render(self, out_path):
        st = self.cfg["style"]
        self.globe, self.hud  # fail on missing assets before ffmpeg starts
        log = tempfile.TemporaryFile()
        proc = subprocess.Popen(
            ["ffmpeg", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24",
             "-s", f"{st['width']}x{st['height']}", "-r", str(st["fps"]), "-i", "-",
             "-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=44100",
             "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "21", "-preset", "veryfast",
             "-c:a", "aac", "-shortest", out_path],
            stdin=subprocess.PIPE, stderr=log)
        n = 0
        try:
            for fr in self.timeline.frames():
                proc.stdin.write(self.render_frame(fr).tobytes()); n += 1
                if n % 300 == 0:
                    print(n, flush=True)
            proc.stdin.close()
        except BrokenPipeError:
            pass  # ffmpeg died; its log below says why
        proc.wait()
        # A silent ffmpeg failure used to still print "done", leaving a
        # missing or truncated mp4 behind. Surface it instead.
        if proc.returncode != 0:
            log.seek(0)
            tail = log.read().decode(errors="replace").strip().splitlines()[-15:]
            print("\n".join(tail), file=sys.stderr)
            raise SystemExit(f"ffmpeg failed (exit {proc.returncode}) after {n} frames")
        print(f"done {n} frames {n/st['fps']:.1f}s -> {out_path}")
        return n
