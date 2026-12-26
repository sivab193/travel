"""CLI: python -m travel_anim --config configs/x.json --out out.mp4 [--fetch-routes]
        python -m travel_anim --config configs/x.json --test-frames dir
        python -m travel_anim --config configs/x.json --dry-run
"""
import argparse, sys
from .render import Engine


def main(argv=None):
    p = argparse.ArgumentParser(prog="travel_anim", description="3D globe travel animation engine")
    p.add_argument("--config", required=True, help="route config JSON")
    p.add_argument("--out", help="output mp4 path")
    p.add_argument("--test-frames", metavar="DIR", help="render sample frames to DIR and exit")
    p.add_argument("--fetch-routes", action="store_true",
                   help="fetch missing OSRM road geometry (cached afterwards)")
    p.add_argument("--dry-run", action="store_true", help="build geometry, print stats, exit")
    p.add_argument("--speed", type=float, default=1.0,
                   help="playback speed multiplier (2.0 = half duration)")
    p.add_argument("--finale-hold", type=float, default=0.0, metavar="SECONDS",
                   help="extra static hold on the completed finale totals, "
                        "in output seconds (not scaled by --speed)")
    args = p.parse_args(argv)

    eng = Engine(args.config, fetch_routes=args.fetch_routes, speed=args.speed,
                 finale_hold=args.finale_hold)
    total, by = eng.totals
    cov = eng.coverage
    print(f"legs={len(eng.legs)} total={total:,.1f} km modes={dict(by)}")
    print(f"route sources={cov['sources']} land OSRM {cov['land_osrm']}/{cov['land_legs']}")
    if cov["failed"]:
        print("OSRM failures (fell back):", cov["failed"])
    if args.dry_run:
        n = sum(1 for _ in eng.timeline.frames())
        print(f"dry-run ok: {n} frames, {n/eng.cfg['style']['fps']:.1f}s")
        return 0
    if args.test_frames:
        eng.test_frames(args.test_frames)
        return 0
    if not args.out:
        p.error("--out is required unless --dry-run/--test-frames")
    eng.render(args.out)
    return 0


if __name__ == "__main__":
    sys.exit(main())
