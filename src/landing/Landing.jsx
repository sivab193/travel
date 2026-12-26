import { useState } from "react";
import SiteFooter from "../components/ui/SiteFooter.jsx";
import { REEL_PROMPT, TRIPS_PROMPT, copyText } from "../prompts.js";

const REPO = "https://github.com/sivab193/travel";
// The 2026 Travel Wrapped reel this site was made for.
const REEL_URL = "https://www.instagram.com/reel/DhairaStnqf/";

const STATS = [
  ["104,592", "km in 2026"],
  ["40", "places"],
  ["23", "flights"],
  ["84", "drives"],
  ["13", "trains"],
];

const PASSPORT_FEATURES = [
  {
    icon: "pin",
    title: "Mark everywhere you've been",
    body: "236 countries and territories, plus all 36 Indian states and union territories and 51 US states. Each visit keeps a month, a year, how you got there and notes, and going back is a new visit, not an overwrite.",
  },
  {
    icon: "globe",
    title: "See it on a globe or a map",
    body: "Spin a 3D globe or pan a flat Natural Earth map. Routes arc between your visits in date order, styled by transport, and India and the US open up into states with one click.",
  },
  {
    icon: "shield",
    title: "Private by design",
    body: "No account and no server. Your passport lives in this browser's storage, the map geometry ships with the site, and the page makes no third-party requests.",
  },
];

const PASSPORT_DETAILS = [
  ["Four statuses", "Visited, lived, transited and want to go. The strongest claim wins a place's colour, so one layover never downgrades somewhere you lived."],
  ["Seven modes", "Flight, train, car, bus, ship, cycle and walk, each drawn differently on the route."],
  ["Coverage stats", "Countries, share of the world, continents, kilometres along your actual route, and the furthest place from home."],
  ["Search", "By name, ISO code or continent. Press / from anywhere."],
  ["Five themes", "Aurora, Midnight, Passport, Terrain and Daylight."],
  ["Your file, your copy", "Export a .travel file to back up or move your history, and import one back. Every import is checked and every guess is reported."],
];

const ENGINE_STEPS = [
  ["Config", "A JSON file lists places with coordinates and every leg: from, to, mode, kilometres. The totals on screen come from here, never from the renderer."],
  ["Routes", "Drives follow real road geometry from OSRM, cached in the repo. Flights fly a great-circle arc with a climb, cruise and descent. Trains run a smooth rail curve."],
  ["Camera", "One continuous camera looks ahead to the vehicle and destination, zooms deep on drives, stays wide on flights, and is smoothed so no cut ever jumps."],
  ["Globe", "A satellite Blue Marble Earth with borders and an atmosphere, drawn per pixel in numpy. No GPU needed."],
  ["Vehicles and HUD", "Plane, car, bus and train sprites bank with the route. A live kilometre counter, a card per leg, and a finale with totals by mode."],
  ["Output", "Frames stream to ffmpeg as a 1080×1920, 30 fps H.264 file, silent on purpose so you can add a licensed track in Instagram."],
];

export default function Landing() {
  return (
    <div className="landing">
      <header className="l-header">
        <a href="/" className="l-brand" aria-label="Passport home">
          <Mark />
          <span>Passport</span>
        </a>
        <nav className="l-nav">
          <a href="#passport">Passport</a>
          <a href="#engine">Video engine</a>
          <a href="#agent">Use your agent</a>
          <a className="l-btn l-btn--sm" href="/passport">Open Passport <Arrow /></a>
        </nav>
      </header>

      <main>
        <section className="l-hero">
          <div className="l-hero__text">
            <p className="l-eyebrow">Travel Wrapped · free and open source</p>
            <h1>Every trip. One private globe.</h1>
            <p className="l-lead">
              Keep track of everywhere you've been, then turn a year of trips into a reel: a
              satellite globe, real road routes, every layover, every kilometre. No account,
              no upload, no place limits.
            </p>
            <div className="l-cta">
              <a className="l-btn l-btn--lg" href="/passport">Start your passport <Arrow /></a>
              <a className="l-btn l-btn--ghost l-btn--lg" href="#agent">Make your reel</a>
            </div>
            <p className="l-note"><Icon name="shield" /> Your trips stay in this browser</p>

            <dl className="l-stats" aria-label="2026 in numbers">
              {STATS.map(([value, label]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </div>

          <ReelEmbed />
        </section>

        <section className="l-section" id="passport">
          <p className="l-eyebrow">The Passport tool</p>
          <h2>A travel map that's actually yours</h2>
          <p className="l-sub">
            Passport is the web app at <a href="/passport">travel.siv19.dev/passport</a>. Click a
            country to mark it, add dates and transport, and watch your routes draw themselves.
          </p>
          <div className="l-triplet">
            {PASSPORT_FEATURES.map(({ icon, title, body }) => (
              <article key={title}>
                <Icon name={icon} />
                <h3>{title}</h3>
                <p>{body}</p>
              </article>
            ))}
          </div>
          <div className="l-grid">
            {PASSPORT_DETAILS.map(([title, body]) => (
              <article className="l-card" key={title}>
                <h3>{title}</h3>
                <p>{body}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="l-section" id="engine">
          <p className="l-eyebrow">The video engine</p>
          <h2>How the reel is made</h2>
          <p className="l-sub">
            <code>travel_anim</code> is a Python engine in the same repo. It reads your legs, builds
            each route, flies a camera along them and renders the frames itself. The reel above
            is 120 legs of it.
          </p>
          <ol className="l-steps">
            {ENGINE_STEPS.map(([title, body], i) => (
              <li className="l-card" key={title}>
                <span className="l-steps__n">{i + 1}</span>
                <h3>{title}</h3>
                <p>{body}</p>
              </li>
            ))}
          </ol>
          <pre className="l-code" aria-label="Commands">
{`git clone ${REPO}
cd travel
python3 video/tools/fetch_assets.py      # earth texture + font, once
cd video
python3 -m travel_anim --config configs/mine.json --dry-run
python3 -m travel_anim --config configs/mine.json --test-frames check/
python3 -m travel_anim --config configs/mine.json --out my-reel.mp4`}
          </pre>
          <p className="l-fine">
            Needs Python 3.10+, numpy, Pillow and ffmpeg. Already tracking in Passport? Export your
            .travel file and <code>video/tools/passport_to_video.py</code> turns it into a config.
          </p>
        </section>

        <section className="l-section" id="agent">
          <p className="l-eyebrow">Use your agent</p>
          <h2>Let your AI agent do the busywork</h2>
          <p className="l-sub">
            Copy a prompt into Muse, Claude, or any coding agent, add your trips in plain words,
            and send. Agents can also read{" "}
            <a href="/llms.txt">travel.siv19.dev/llms.txt</a> for the whole picture.
          </p>
          <div className="l-prompts">
            <PromptCard
              icon="film"
              title="Make my reel"
              body="The agent clones the repo, builds your route config with every layover and real road distances, checks the totals with you, and renders your video. It never posts anything."
              prompt={REEL_PROMPT}
              source={`${REPO}/blob/main/video/PROMPT.md`}
            />
            <PromptCard
              icon="book"
              title="Log my trips into Passport"
              body="The agent turns your trip list into a .travel file. Open Passport, press Import, and your whole history is on the map, checked place by place."
              prompt={TRIPS_PROMPT}
              source={`${REPO}/blob/main/prompts/log-trips.md`}
            />
          </div>
        </section>

        <section className="l-section l-section--last">
          <div className="l-banner">
            <div>
              <h2>Free, MIT licensed, no restrictions</h2>
              <p>Read the code, run it on your own machine, and send a pull request. Contributions welcome.</p>
            </div>
            <div className="l-cta">
              <a className="l-btn" href={REPO} target="_blank" rel="noopener noreferrer">Code on GitHub <Arrow /></a>
              <a className="l-btn l-btn--ghost" href="/passport">Open Passport</a>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}

/**
 * Instagram's player is a third-party frame, and this site promises no
 * third-party requests until you ask for one. So the reel is a click-to-load
 * facade: nothing touches Instagram until the visitor presses play.
 */
function ReelEmbed() {
  const [load, setLoad] = useState(false);
  return (
    <figure className="l-reel">
      <div className="l-reel__frame">
        {load ? (
          <iframe
            title="2026 Travel Wrapped reel on Instagram"
            src={`${REEL_URL}embed/`}
            allow="autoplay; encrypted-media; picture-in-picture; clipboard-write"
            allowFullScreen
            loading="lazy"
          />
        ) : (
          <button className="l-reel__poster" onClick={() => setLoad(true)} aria-label="Play the reel (loads Instagram)">
            <span className="l-reel__q">How far did I travel in 2026?</span>
            <svg className="l-reel__globe" viewBox="0 0 200 200" aria-hidden>
              <defs>
                <radialGradient id="lg" cx="38%" cy="34%">
                  <stop offset="0" stopColor="#3b6fd8" />
                  <stop offset="0.6" stopColor="#1b3f8f" />
                  <stop offset="1" stopColor="#0b1b44" />
                </radialGradient>
              </defs>
              <circle cx="100" cy="100" r="96" fill="#8b93f8" opacity="0.08" />
              <circle cx="100" cy="100" r="84" fill="url(#lg)" />
              <path d="M44 120 Q90 30 150 70" stroke="#38bdf8" strokeWidth="2.5" fill="none" />
              <path d="M60 140 Q110 110 158 128" stroke="#fb923c" strokeWidth="2.5" fill="none" />
              <path d="M80 70 Q120 90 128 150" stroke="#f472b6" strokeWidth="2.5" fill="none" />
            </svg>
            <span className="l-reel__play"><svg viewBox="0 0 24 24" aria-hidden><path d="M8 5v14l11-7z" fill="currentColor" /></svg></span>
            <span className="l-reel__km">104,592 <small>km</small></span>
          </button>
        )}
      </div>
      <figcaption>
        {load ? "Playing from Instagram." : "Press play to load the reel from Instagram."}{" "}
        <a href={REEL_URL} target="_blank" rel="noopener noreferrer">Open on Instagram ↗</a>
      </figcaption>
    </figure>
  );
}

function PromptCard({ icon, title, body, prompt, source }) {
  const [state, setState] = useState("idle");
  const [open, setOpen] = useState(false);
  const copy = async () => {
    setState((await copyText(prompt)) ? "copied" : "failed");
    setTimeout(() => setState("idle"), 2500);
  };
  return (
    <article className="l-card l-prompt">
      <Icon name={icon} />
      <h3>{title}</h3>
      <p>{body}</p>
      <div className="l-cta">
        <button className="l-btn" onClick={copy}>
          {state === "copied" ? "Copied, paste it to your agent" : state === "failed" ? "Copy failed, select it below" : "Copy prompt"}
        </button>
        <button className="l-btn l-btn--ghost" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
          {open ? "Hide prompt" : "Read prompt"}
        </button>
        <a className="l-link" href={source} target="_blank" rel="noopener noreferrer">On GitHub ↗</a>
      </div>
      {open && <pre className="l-code l-code--prompt">{prompt}</pre>}
    </article>
  );
}

function Mark() {
  return (
    <svg className="l-mark" viewBox="0 0 64 64" aria-hidden>
      <rect width="64" height="64" rx="15" fill="currentColor" />
      <circle cx="32" cy="32" r="19" fill="none" stroke="#0b0d1a" strokeWidth="3" />
      <ellipse cx="32" cy="32" rx="8" ry="19" fill="none" stroke="#0b0d1a" strokeWidth="2.5" />
      <path d="M13 32h38M16 22.5h32M16 41.5h32" stroke="#0b0d1a" strokeWidth="2.5" fill="none" />
    </svg>
  );
}

const Arrow = () => (
  <svg className="l-arrow" viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

const ICONS = {
  pin: <><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z" /><circle cx="12" cy="10" r="3" /></>,
  globe: <><circle cx="12" cy="12" r="10" /><path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20" /></>,
  shield: <><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /><path d="m9 12 2 2 4-4" /></>,
  film: <><rect x="2" y="2" width="20" height="20" rx="2.5" /><path d="M7 2v20M17 2v20M2 12h20M2 7h5M2 17h5M17 17h5M17 7h5" /></>,
  book: <><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V2H6.5A2.5 2.5 0 0 0 4 4.5v15z" /><path d="M8 7h8M8 11h6" /></>,
};

function Icon({ name }) {
  return (
    <svg className="l-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {ICONS[name]}
    </svg>
  );
}
