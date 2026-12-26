"""HUD: hook, cumulative counter, per-leg card, finale. Numbers come from config."""
import os, sys
from PIL import ImageDraw, ImageFont

from .geo import ease_in_out

WHITE = (255, 255, 255); MUTED = (170, 185, 210); AMBER = (250, 204, 21)
MODE_LABEL = {"flight": "FLIGHT", "road": "ROAD", "car": "CAR", "bus": "BUS", "train": "TRAIN"}
_HERE = os.path.dirname(os.path.abspath(__file__))
# First hit wins. fetch_assets.py drops Inter into video/data/fonts/; the
# ~/.fonts path is where the engine was first developed. The system fonts
# are a fallback so a fresh clone renders instead of crashing.
FONT_CANDIDATES = [
    os.environ.get("TRAVEL_ANIM_FONT", ""),
    os.path.join(_HERE, "..", "data", "fonts", "InterVariable.ttf"),
    os.path.expanduser("~/.fonts/Inter-Variable.ttf"),
    os.path.expanduser("~/.fonts/InterVariable.ttf"),
    "/usr/share/fonts/truetype/inter/InterVariable.ttf",
    "/usr/share/fonts/opentype/inter/Inter-Bold.otf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/Library/Fonts/Arial Bold.ttf",
    "C:/Windows/Fonts/arialbd.ttf",
]


def find_font():
    for path in FONT_CANDIDATES:
        if path and os.path.exists(path):
            return path
    return None


def make_font_fn():
    cache = {}
    path = find_font()
    if path is None:
        raise SystemExit("no usable font found; run python3 video/tools/fetch_assets.py "
                         "or set TRAVEL_ANIM_FONT=/path/to/font.ttf")
    if "Inter" not in os.path.basename(path) or "Variable" not in os.path.basename(path):
        print(f"note: Inter Variable not found, using {path} "
              "(run video/tools/fetch_assets.py for the intended look)", file=sys.stderr)

    def font(size, weight=600):
        key = (size, weight)
        if key not in cache:
            f = ImageFont.truetype(path, size)
            try:
                f.set_variation_by_axes([min(size, 32), weight])
            except Exception:
                pass
            cache[key] = f
        return cache[key]
    return font


def places_count(cfg):
    """The PLACES stat. An explicit "places_count" in the config wins (you
    decide what counts, e.g. whether a layover airport is a place); otherwise
    every place a leg touches, minus places marked "transit": true."""
    if isinstance(cfg.get("places_count"), int):
        return cfg["places_count"]
    used = {name for leg in cfg["legs"] for name in (leg["from"], leg["to"])}
    return sum(1 for name in used if not cfg["places"].get(name, {}).get("transit"))


class Hud:
    def __init__(self, cfg, totals, font_fn):
        self.cfg = cfg
        self.W, self.H = cfg["style"]["width"], cfg["style"]["height"]
        self.colors = {k: tuple(v) for k, v in cfg["style"]["colors"].items()}
        self.total, self.by_mode = totals
        self.font = font_fn
        legs = cfg["legs"]
        self.stats = [(str(places_count(cfg)), "PLACES"),
                      (str(sum(1 for l in legs if l["mode"] == "flight")), "FLIGHTS"),
                      (str(sum(1 for l in legs if l["mode"] in ("road", "car", "bus"))), "DRIVES"),
                      (str(sum(1 for l in legs if l["mode"] == "train")), "TRAINS")]

    def _center(self, d, y, s, f, fill=WHITE):
        w = d.textlength(s, font=f)
        d.text(((self.W - w) / 2, y), s, font=f, fill=fill)

    def _stat_row(self, d, y):
        """Reference style: big white numbers, gold labels."""
        gold = (232, 197, 109)
        n = len(self.stats)
        for i, (num, label) in enumerate(self.stats):
            cx = self.W * (i + 0.5) / n
            f = self.font(84, 800)
            w = d.textlength(num, font=f)
            d.text((cx - w / 2, y), num, font=f, fill=WHITE)
            f2 = self.font(30, 800)
            w2 = d.textlength(label, font=f2)
            d.text((cx - w2 / 2, y + 100), label, font=f2, fill=gold)

    def draw(self, img, cum, leg=None, hook=False, finale_t=None, cards=None,
             url_alpha=0.0):
        d = ImageDraw.Draw(img, "RGBA")
        W = self.W
        if hook:
            title = self.cfg.get("title", "How far did I travel in 2026?")
            words = title.rsplit(" in ", 1)
            self._center(d, 300, words[0], self.font(76, 800))
            if len(words) > 1:
                self._center(d, 392, "in " + words[1], self.font(76, 800))
            self._center(d, 510, self.cfg.get("subtitle", ""), self.font(34, 700), MUTED)
            self._stat_row(d, 1480)
            return img
        if finale_t is None:
            s = f"{cum:,.0f}"
            f = self.font(92, 800); w = d.textlength(s, font=f)
            d.text(((W - w) / 2 - 70, 120), s, font=f, fill=WHITE)
            d.text(((W + w) / 2 - 50, 168), "km", font=self.font(44, 700), fill=MUTED)
            self._center(d, 238, "TRAVELLED IN 2026", self.font(28, 700), MUTED)
        card_list = cards if cards is not None else (
            [(leg, 1.0, 0)] if leg is not None else [])
        for cleg, alpha, dy in card_list:
            if alpha <= 0.01:
                continue
            a = int(255 * max(0.0, min(1.0, alpha)))
            y0 = 1560 + dy
            d.rounded_rectangle([60, y0, W - 60, y0 + 250], radius=28,
                                fill=(8, 14, 28, int(205 * alpha)),
                                outline=(70, 95, 140, int(160 * alpha)), width=2)
            dest = cleg["to"].split(" (")[0]
            d.text((100, y0 + 34), dest, font=self.font(56, 800), fill=WHITE + (a,))
            col = self.colors[cleg["mode"]]
            label = MODE_LABEL[cleg["mode"]]
            lw = d.textlength(label, font=self.font(32, 800))
            d.rounded_rectangle([W - 100 - lw - 36, y0 + 40, W - 100, y0 + 96],
                                radius=14, fill=col + (a,))
            d.text((W - 100 - lw - 18, y0 + 50), label,
                   font=self.font(32, 800), fill=(8, 14, 28, a))
            d.text((100, y0 + 122), f'{cleg["from"].split(" (")[0]}  \u2192  {dest}',
                   font=self.font(36, 600), fill=MUTED + (a,))
            d.text((100, y0 + 178), f'+{cleg["km"]:,.0f} km',
                   font=self.font(40, 800), fill=col + (a,))
            if cleg.get("pending"):
                pw = d.textlength("PENDING", font=self.font(28, 800))
                d.rounded_rectangle([W - 100 - pw - 32, y0 + 178, W - 100, y0 + 228],
                                    radius=12, fill=AMBER + (a,))
                d.text((W - 100 - pw - 16, y0 + 186), "PENDING",
                       font=self.font(28, 800), fill=(8, 14, 28, a))
        if finale_t is not None:
            if url_alpha > 0.01 and self.cfg.get("finale_url"):
                # end-card call to action during the finale hold: large
                # pill above the stat row, readable at story size
                a = int(255 * max(0.0, min(1.0, url_alpha)))
                s = "Try it: " + self.cfg["finale_url"]
                f = self.font(46, 800)
                tw = d.textlength(s, font=f)
                x0 = (W - tw) / 2 - 42
                d.rounded_rectangle([x0, 968, W - x0, 1064], radius=48,
                                    fill=(6, 10, 22, int(220 * url_alpha)),
                                    outline=(232, 197, 109, a), width=3)
                d.text(((W - tw) / 2, 990), s, font=f, fill=WHITE + (a,))
            self._stat_row(d, 1120)
            y0 = 1330
            d.rounded_rectangle([70, y0, W - 70, y0 + 470], radius=30,
                                fill=(6, 10, 22, 215), outline=(70, 95, 140, 160), width=2)
            self._center(d, y0 + 30, "TOTAL TRAVELLED IN 2026", self.font(30, 700), MUTED)
            self._center(d, y0 + 74, f"{self.total:,.0f} km", self.font(88, 800))
            bars = [("Flights", self.by_mode["flight"], self.colors["flight"]),
                    ("Road", self.by_mode["road"], self.colors["road"]),
                    ("Trains", self.by_mode["train"], self.colors["train"])]
            y = y0 + 205
            for name, val, col in bars:
                d.text((120, y), name, font=self.font(34, 700), fill=WHITE)
                bw = int(560 * ease_in_out(min(1, finale_t)) * val / self.by_mode["flight"])
                if bw > 8:
                    d.rounded_rectangle([300, y + 4, 300 + bw, y + 34], radius=8, fill=col + (255,))
                d.text((880, y), f"{val:,.0f}", font=self.font(32, 700), fill=MUTED)
                y += 58
            self._center(d, y0 + 392, self.cfg.get("finale_tagline", ""),
                         self.font(30, 600), MUTED)
        return img
