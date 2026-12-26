"""Smoke tests: python -m pytest tests/  (or run directly)."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import numpy as np
from travel_anim.geo import vec, slerp, Path, ease_cruise
from travel_anim.render import Engine

ROOT = os.path.join(os.path.dirname(__file__), "..")

def test_geo():
    a, b = vec(12.74, 77.83), vec(13.08, 80.27)
    mid = slerp(a, b, 0.5)
    assert abs(np.linalg.norm(mid) - 1) < 1e-9
    path = Path(np.array([slerp(a, b, t) for t in np.linspace(0, 1, 50)]))
    pos, alt, tan = path.position(0.5)
    assert abs(float(pos @ mid)) > 0.999
    assert ease_cruise(0) == 0 and abs(ease_cruise(1) - 1) < 1e-9
    assert ease_cruise(0.5) == 0.5

def test_engine_dry():
    eng = Engine(os.path.join(ROOT, "configs", "sivaganesh-2026.json"))
    total, by = eng.totals
    assert len(eng.legs) == 120
    assert abs(total - 104592.5) < 1.0
    fr = next(iter(eng.timeline.frames()))
    img = eng.render_frame(fr)
    assert img.size == (1080, 1920)

def test_places_count():
    from travel_anim.hud import places_count
    cfg = {"places": {"A": {}, "B": {"transit": True}, "C": {}, "D": {}},
           "legs": [{"from": "A", "to": "B"}, {"from": "B", "to": "C"}]}
    assert places_count(cfg) == 2            # D is unused, B is a layover
    assert places_count({**cfg, "places_count": 7}) == 7


def test_passport_names_unique():
    import json
    sys.path.insert(0, os.path.join(ROOT, "tools"))
    import passport_to_video as bridge
    regions = json.load(open(os.path.join(ROOT, "..", "src", "data", "regions.json")))
    doc = {"visits": [
        {"place": "GE", "year": 2024, "month": 1, "status": "visited", "mode": "flight"},
        {"place": "US-GA", "year": 2024, "month": 2, "status": "visited", "mode": "flight"}]}
    cfg, _ = bridge.convert(doc, regions)
    assert len(cfg["places"]) == 2 and len(cfg["legs"]) == 1


if __name__ == "__main__":
    test_geo(); test_places_count(); test_passport_names_unique(); test_engine_dry()
    print("smoke ok")
