"""Timeline: hook -> (leg -> transition)* -> finale.

Per frame yields a dict: center, R, completed, leg, progress (eased),
cum, hook, finale_t, vehicle, plus v9 handoff fields:
  vehicles: [{leg, progress, vehicle, alpha}] -- outgoing + incoming
            during a transition, one entry while travelling;
  cards:    [(leg, alpha, dy)] -- HUD card crossfade/slide.

Transitions (v9, fixing sudden cuts between transports): between
every pair of legs there is an explicit transition phase. The camera
zooms out, flies to the next departure and zooms back in (see
camera.transition); the outgoing vehicle decelerates into arrival
then fades/scales down while the incoming fades/scales in at its
origin; the HUD card crossfades. The whole camera track is then
temporally smoothed, so no boundary can spike.

Smoothness (v7, fixing the v6 'shaky car'):
- heading is a chord between points ahead/behind on the path (look-ahead
  window scaled to leg length), never a single polyline segment tangent;
- per-leg headings are precomputed for every frame and temporally
  smoothed (forward+backward exponential pass), so turn rate is gradual;
- banking derives from the smoothed heading change, low gain on land,
  capped, and itself smoothed -- no shear flipping;
- no bob/vibration on car/bus/road (it read as shaking at 30 fps);
  train keeps a barely-there low-frequency sway.
"""
import math
import numpy as np

from .geo import vec, slerp, ease_in_out, ease_cruise
from .camera import Camera


def leg_frames(leg, speed=1.0):
    if leg["mode"] == "flight":
        n = min(52, max(28, 26 + leg["km"] / 170))
    else:
        n = min(54, max(34, 32 + leg["km"] / 200))
    return max(8, round(n / speed))


def transition_frames(prev, nxt, speed=1.0):
    """Handoff length: longer for mode changes, zoom jumps, gaps."""
    n = 9
    if prev["mode"] != nxt["mode"]:
        n += 4
    gap = math.acos(max(-1.0, min(1.0, float(prev["b"] @ nxt["a"]))))
    n += int(min(14, gap * 60))
    n += int(min(6, abs(math.log(nxt["R"] / prev["R"])) * 2))
    return max(4, round(min(28, n) / speed))


def _chord_tangent(path, prog, window):
    """Heading from a chord spanning +/-window of progress: stable even
    where the underlying polyline has a vertex."""
    p0, _, _ = path.position(max(0.0, prog - window))
    p1, _, _ = path.position(min(1.0, prog + window))
    pos, _, _ = path.position(prog)
    t = p1 - p0
    t = t - pos * float(np.dot(t, pos))
    n = np.linalg.norm(t)
    if n < 1e-12:
        return path.position(prog)[2]
    return t / n


def _smooth_series(vecs, alpha):
    """Forward+backward exponential smoothing of a vector series."""
    out = [vecs[0].copy()]
    for v in vecs[1:]:
        out.append(out[-1] * (1 - alpha) + v * alpha)
    for i in range(len(out) - 2, -1, -1):
        out[i] = out[i] * (1 - alpha) + out[i + 1] * alpha
    return [v / max(1e-12, np.linalg.norm(v)) for v in out]


class Timeline:
    def __init__(self, legs, speed=1.0, finale_hold_frames=0):
        # speed scales every phase's frame count (2.0 = half duration);
        # smoothing time-constants and banking gain are rescaled to match,
        # so motion feel is identical, just faster.
        # finale_hold_frames is in OUTPUT frames (not speed-scaled): extra
        # static hold after the finale count-up/bars complete, so viewers
        # can actually read the totals before the video ends.
        self.speed = speed
        self.finale_hold_frames = max(0, int(finale_hold_frames))
        self.legs = legs
        self.camera = Camera(legs)
        for leg in legs:
            leg["frames"] = leg_frames(leg, speed)
            self._precompute_motion(leg)

    def _precompute_motion(self, leg):
        """Smoothed per-frame tangents + banking for one leg (deterministic,
        so test-frame extraction and full render agree)."""
        n = leg["frames"]
        # look-ahead window: ~10 km of travel, clamped to leg fraction
        window = max(0.015, min(0.09, 16.0 / max(leg["km"], 1.0)))
        raw, poss = [], []
        for i in range(n):
            prog = ease_cruise(i / (n - 1)) if n > 1 else 1.0
            raw.append(_chord_tangent(leg["path"], prog, window))
            poss.append(leg["path"].position(prog)[0])
        base = 0.45 if leg["mode"] == "flight" else 0.22
        alpha = 1 - (1 - base) ** self.speed
        tangents = _smooth_series(raw, alpha)
        # re-project smoothed tangents onto the local tangent plane
        clean = []
        for t, pos in zip(tangents, poss):
            t = t - pos * float(np.dot(t, pos))
            clean.append(t / max(1e-12, np.linalg.norm(t)))
        leg["_tangents"] = clean
        # banking from smoothed heading change per frame, low land gain
        gain = {"flight": 14.0, "train": 3.0}.get(leg["mode"], 4.0) / self.speed
        cap = 1.0 if leg["mode"] == "flight" else 0.35
        banks = [0.0] * n
        for i in range(n):
            a = clean[max(0, i - 2)]; b = clean[min(n - 1, i + 2)]
            turn = float(np.dot(np.cross(a, b), poss[i]))
            banks[i] = max(-cap, min(cap, turn * gain))
        # smooth banking series too (scalar forward+backward)
        for _ in range(2):
            banks = [banks[0]] + [banks[i - 1] * 0.5 + banks[i] * 0.5
                                  for i in range(1, n)]
            banks = [banks[i] * 0.5 + banks[i + 1] * 0.5
                     for i in range(n - 1)] + [banks[-1]]
        leg["_banks"] = banks

    def _vehicle(self, leg, prog, frame_i):
        pos, alt, _ = leg["path"].position(prog)
        i = max(0, min(leg["frames"] - 1, frame_i))
        tangent = leg["_tangents"][i]
        bank = leg["_banks"][i]
        speed = math.sin(math.pi * max(0.0, min(1.0, prog))) ** 0.5
        # no vibration on road vehicles (v6 shake); train: faint slow sway
        bob = math.sin(frame_i * 0.35 * self.speed) * 0.4 * speed if leg["mode"] == "train" else 0.0
        if leg["mode"] == "flight":
            scale = 0.82 + min(0.55, alt * 2.6)
        else:
            scale = 1.0 + 0.05 * speed
        return {"pos": pos, "alt": alt, "tangent": tangent,
                "bank": bank, "bob": bob, "scale": scale}

    def frames(self):
        legs = self.legs
        raw = []  # frame dicts with *desired* center/R; smoothed below

        def push(center, R, **kw):
            d = dict(center=center, R=R, completed=[], leg=None, progress=0,
                     cum=0.0, hook=False, finale_t=None, vehicle=None,
                     vehicles=[], cards=[], finale_url_alpha=0.0)
            d.update(kw)
            raw.append(d)

        # hook: far earth, slow rotate, punch in to first leg
        hook_n = max(12, round(72 / self.speed))
        start_c, first = vec(18, 60), legs[0]
        for i in range(hook_n):
            t = i / (hook_n - 1)
            if t < 0.55:
                c = slerp(start_c, vec(16, 72), ease_in_out(t / 0.55))
                push(c, 330 + 40 * ease_in_out(t / 0.55), hook=True)
            else:
                tt = (t - 0.55) / 0.45
                c, R = Camera.blend(vec(16, 72), 370, first["mid"], first["R"], tt)
                # first card + vehicle fade in as the punch-in lands
                a = ease_in_out(max(0.0, (tt - 0.55) / 0.45))
                v = self._vehicle(first, 0.0, 0)
                push(c, R, leg=first,
                     vehicles=[dict(leg=first, progress=0.0, vehicle=v, alpha=a)],
                     cards=[(first, a, int(36 * (1 - a)))] if a > 0 else [])

        cum, completed = 0.0, []
        for idx, leg in enumerate(legs):
            n = leg["frames"]
            for i in range(n):
                t = i / (n - 1) if n > 1 else 1.0
                prog = ease_cruise(t)
                vehicle = self._vehicle(leg, prog, i)
                center, R = self.camera.shot(leg, t, vehicle["pos"])
                push(center, R, completed=list(completed), leg=leg,
                     progress=prog, cum=cum + leg["km"] * prog, vehicle=vehicle,
                     vehicles=[dict(leg=leg, progress=prog, vehicle=vehicle, alpha=1.0)],
                     cards=[(leg, 1.0, 0)])
            cum += leg["km"]
            if idx + 1 >= len(legs):
                completed.append(leg)
                break
            # ---- transition phase: vehicle + card + camera handoff ----
            nxt = legs[idx + 1]
            tn = transition_frames(leg, nxt, self.speed)
            out_v = self._vehicle(leg, 1.0, leg["frames"] - 1)
            in_v = self._vehicle(nxt, 0.0, 0)
            for i in range(tn):
                t = (i + 1) / (tn + 1)  # interior points; ends are leg frames
                e = ease_in_out(t)
                center, R = self.camera.transition(leg, nxt, t)
                # outgoing fades/scales down first, incoming rises late;
                # brief overlap at the hub, never a pop or teleport
                out_a = 1.0 - ease_in_out(min(1.0, t / 0.62))
                in_a = ease_in_out(max(0.0, (t - 0.38) / 0.62))
                ov = dict(out_v); ov["scale"] = out_v["scale"] * (0.68 + 0.32 * out_a)
                iv = dict(in_v); iv["scale"] = in_v["scale"] * (0.68 + 0.32 * in_a)
                vehicles = []
                if out_a > 0.01:
                    vehicles.append(dict(leg=leg, progress=1.0, vehicle=ov, alpha=out_a))
                if in_a > 0.01:
                    vehicles.append(dict(leg=nxt, progress=0.0, vehicle=iv, alpha=in_a))
                card_out = 1.0 - ease_in_out(min(1.0, t / 0.55))
                card_in = ease_in_out(max(0.0, (t - 0.45) / 0.55))
                cards = []
                if card_out > 0.01:
                    cards.append((leg, card_out, int(46 * (1 - card_out))))
                if card_in > 0.01:
                    cards.append((nxt, card_in, int(46 * (1 - card_in))))
                push(center, R, completed=list(completed),
                     leg=leg if t < 0.5 else nxt,
                     progress=1.0 if t < 0.5 else 0.0, cum=cum,
                     vehicle=ov if t < 0.5 else iv,
                     vehicles=vehicles, cards=cards)
            completed.append(leg)

        # finale pull-out to full earth; last card/vehicle fade away
        fin_n = max(24, round(135 / self.speed))
        last = legs[-1]
        last_v = self._vehicle(last, 1.0, last["frames"] - 1)
        for i in range(fin_n):
            t = i / (fin_n - 1)
            c, R = Camera.blend(last["mid"], last["R"], vec(22, 40), 430,
                                min(1, t / 0.62))
            a = 1.0 - ease_in_out(min(1.0, t / 0.30))
            vehicles = ([dict(leg=last, progress=1.0, vehicle=last_v, alpha=a)]
                        if a > 0.01 else [])
            push(c, R, completed=list(completed), cum=cum,
                 finale_t=min(1, t / 0.78), vehicles=vehicles,
                 cards=[(last, a, int(30 * (1 - a)))] if a > 0.01 else [])

        # static finale hold: count-up/bars already complete (finale_t=1),
        # camera settled on full earth; no fade-out, end on the readable
        # totals frame so a story/reel loop point still reads cleanly.
        for i in range(self.finale_hold_frames):
            # site URL fades in over the first ~0.5s of the hold, then
            # stays fully readable for the rest of the end card
            push(vec(22, 40), 430, completed=list(completed), cum=cum,
                 finale_t=1.0, vehicles=[], cards=[],
                 finale_url_alpha=ease_in_out(min(1.0, (i + 1) / 15)))

        # one smoothed camera track for the whole film: no boundary spikes
        alpha = 1 - (1 - 0.30) ** self.speed
        centers, radii = Camera.smooth_track([f["center"] for f in raw],
                                             [f["R"] for f in raw], alpha=alpha)
        for f, c, R in zip(raw, centers, radii):
            f["center"], f["R"] = c, R
            yield f
