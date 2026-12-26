import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import FlatMap from "./components/flat/FlatMap.jsx";
import Globe from "./components/globe/Globe.jsx";
import DetailPanel from "./components/ui/DetailPanel.jsx";
import Rail from "./components/ui/Rail.jsx";
import Search from "./components/ui/Search.jsx";
import { featuresFor } from "./geo.js";
import { countryOf, flagOf, getRegion, regionName } from "./regions.js";
import { load, save } from "./storage.js";
import { THEMES, THEME_IDS, applyTheme, mix, paletteOf } from "./themes.js";
import {
  STATUS_IDS, byPlace, emptyDoc, legsOf, locationOf, newId,
} from "./travelData.js";

export default function App() {
  const [doc, setDoc] = useState(() => load() ?? emptyDoc());
  const [view, setView] = useState("globe");
  const [selected, setSelected] = useState(null);
  const [hovered, setHovered] = useState(null);
  const [hoverAt, setHoverAt] = useState(null);
  const [expanded, setExpanded] = useState([]);
  const [filters, setFilters] = useState(() => new Set(STATUS_IDS));
  const [focus, setFocus] = useState(null);
  const [showArcs, setShowArcs] = useState(true);
  const [askName, setAskName] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const firstRun = useRef(!load());

  const theme = doc.settings.theme;
  const palette = useMemo(() => paletteOf(theme), [theme]);

  useEffect(() => { applyTheme(theme); }, [theme]);
  useEffect(() => { if (firstRun.current) setAskName(true); }, []);

  // Every change goes straight to local storage — there is nowhere else for it
  // to go, so a failed write is something the user has to know about.
  useEffect(() => {
    setSaveFailed(!save(doc));
  }, [doc]);

  // ---- mutations ----------------------------------------------------------
  const update = useCallback((fn) => setDoc((d) => fn(structuredClone(d))), []);

  const addVisit = useCallback((visit) => {
    update((d) => {
      d.visits.push({ ...visit, order: d.visits.length });
      return d;
    });
  }, [update]);

  const removeVisit = useCallback((id) => {
    update((d) => {
      d.visits = d.visits.filter((v) => v.id !== id);
      return d;
    });
  }, [update]);

  const updateVisit = useCallback((id, patch) => {
    update((d) => {
      const v = d.visits.find((x) => x.id === id);
      if (v) Object.assign(v, patch);
      return d;
    });
  }, [update]);

  const setHome = useCallback((place) => {
    update((d) => { d.profile.home = place; return d; });
  }, [update]);

  const setTheme = useCallback((id) => {
    update((d) => { d.settings.theme = id; return d; });
  }, [update]);

  // ---- derived ------------------------------------------------------------
  const places = useMemo(() => byPlace(doc.visits), [doc.visits]);

  const visible = useMemo(
    () => doc.visits.filter((v) => filters.has(v.status)),
    [doc.visits, filters],
  );

  const legs = useMemo(() => legsOf(visible), [visible]);

  const features = useMemo(() => featuresFor(expanded), [expanded]);

  /**
   * A country with no visit of its own still shows as reached if you've marked
   * one of its states — otherwise marking Kerala would leave India blank.
   */
  const colorFor = useCallback((id) => {
    const own = places.get(id);
    if (own && filters.has(own.status)) return palette[own.status];

    if (getRegion(id)?.level === "country") {
      let best = null;
      for (const [place, entry] of places) {
        if (place !== id && countryOf(place) === id && filters.has(entry.status)) {
          if (!best || entry.status === "lived") best = entry;
        }
      }
      // Muted, so "been to two US states" doesn't look like "been to all of it".
      if (best) return mix(palette.land, palette[best.status], 0.55);
    }
    return palette.land;
  }, [places, palette, filters]);

  const pins = useMemo(() => {
    const out = [];
    for (const [place, entry] of places) {
      if (!filters.has(entry.status)) continue;
      const at = locationOf(place);
      if (at) out.push({ id: place, at, color: palette[entry.status] });
    }
    return out;
  }, [places, palette, filters]);

  const marked = useMemo(() => new Set(places.keys()), [places]);

  // ---- navigation ---------------------------------------------------------
  const pick = useCallback((id) => {
    if (!id) { setSelected(null); return; }
    setSelected(id);
    const at = locationOf(id);
    if (at) setFocus({ at, zoom: getRegion(id)?.level === "subdivision" ? 4 : 2.2, key: id + Date.now() });
  }, []);

  const toggleExpand = useCallback((countryId) => {
    setExpanded((e) => (e.includes(countryId) ? e.filter((x) => x !== countryId) : [...e, countryId]));
  }, []);

  const toggleFilter = useCallback((id) => {
    setFilters((f) => {
      const next = new Set(f);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }, []);

  useEffect(() => {
    const key = (e) => {
      if (e.key === "Escape") setSelected(null);
      if (e.key === "g" && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) {
        setView((v) => (v === "globe" ? "flat" : "globe"));
      }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, []);

  const mapProps = {
    palette, colorFor, features, legs, pins, selected, hovered, showArcs, focus,
    onSelect: pick,
    onHover: (id, at) => { setHovered(id); setHoverAt(at ?? null); },
  };

  return (
    <div className="app">
      <header className="brand">
        <svg className="brand__mark" viewBox="0 0 64 64" aria-hidden>
          <circle cx="32" cy="32" r="26" fill="none" stroke="var(--accent)" strokeWidth="3" />
          <ellipse cx="32" cy="32" rx="11" ry="26" fill="none" stroke="var(--accent)" strokeWidth="2.5" />
          <path d="M6 32h52M11 19h42M11 45h42" stroke="var(--accent)" strokeWidth="2.5" fill="none" />
        </svg>
        <span className="brand__name">Passport</span>
        <span className="brand__sub">{marked.size || ""}</span>
      </header>

      <div className="toolbar">
        <div className="segmented">
          <button aria-pressed={view === "globe"} onClick={() => setView("globe")} title="Globe view (G)">
            ◐ Globe
          </button>
          <button aria-pressed={view === "flat"} onClick={() => setView("flat")} title="Flat map (G)">
            ▭ Map
          </button>
        </div>

        <Search onPick={pick} marked={marked} />

        <div className="toolbar__spacer" />

        <button
          className="icon-btn"
          aria-pressed={showArcs}
          onClick={() => setShowArcs((v) => !v)}
          title={showArcs ? "Hide routes" : "Show routes"}
          style={showArcs ? { color: "var(--accent)", borderColor: "var(--accent)" } : undefined}
        >
          ↗
        </button>

        <select
          className="icon-btn"
          style={{ width: "auto", padding: "0 8px", background: "transparent" }}
          value={theme}
          onChange={(e) => setTheme(e.target.value)}
          title="Theme"
          aria-label="Theme"
        >
          {THEME_IDS.map((id) => (
            <option key={id} value={id}>{THEMES[id].label}</option>
          ))}
        </select>
      </div>

      <Rail
        doc={doc}
        palette={palette}
        filters={filters}
        onToggleFilter={toggleFilter}
        onPick={pick}
        onEditProfile={() => setAskName(true)}
        onImport={(imported) => { setDoc(imported); setSelected(null); }}
      />

      <main className="stage">
        {view === "globe" ? <Globe key="globe" {...mapProps} /> : <FlatMap key="flat" {...mapProps} />}

        {hovered && hoverAt && hovered !== selected && (
          <div className="hovercard" style={{ left: hoverAt.x, top: hoverAt.y }}>
            <span>{flagOf(hovered)}</span>
            <span>{regionName(hovered)}</span>
            {places.has(hovered) && (
              <small>{places.get(hovered).count || ""} {places.get(hovered).count === 1 ? "visit" : places.get(hovered).count ? "visits" : "wishlist"}</small>
            )}
          </div>
        )}

        {expanded.length > 0 && (
          <div className="stage__tools">
            {expanded.map((id) => (
              <button
                key={id}
                className="icon-btn"
                style={{ width: "auto", padding: "0 10px", fontSize: 12 }}
                onClick={() => toggleExpand(id)}
                title={`Collapse ${regionName(id)} back to one shape`}
              >
                {flagOf(id)} ✕
              </button>
            ))}
          </div>
        )}

        <div className="stage__hint">
          {view === "globe" ? "Drag to spin · scroll to zoom · click a place" : "Drag to pan · scroll to zoom · click a place"}
        </div>

        {selected && (
          <DetailPanel
            placeId={selected}
            doc={doc}
            palette={palette}
            expanded={expanded}
            onClose={() => setSelected(null)}
            onAddVisit={addVisit}
            onUpdateVisit={updateVisit}
            onRemoveVisit={removeVisit}
            onSetHome={setHome}
            onExpand={toggleExpand}
            onPick={pick}
          />
        )}
      </main>

      {saveFailed && (
        <div
          role="alert"
          style={{
            position: "fixed", bottom: 16, left: "50%", transform: "translateX(-50%)",
            background: "var(--bgRaised)", border: "1px solid var(--lived)",
            padding: "10px 16px", borderRadius: 10, fontSize: 13, zIndex: 200,
          }}
        >
          Couldn't save to this browser's storage — your changes won't survive a refresh.
        </div>
      )}

      {askName && (
        <NameModal
          doc={doc}
          onDone={(name) => {
            update((d) => { d.profile.name = name; return d; });
            firstRun.current = false;
            setAskName(false);
          }}
          onSkip={() => { firstRun.current = false; setAskName(false); }}
        />
      )}
    </div>
  );
}

function NameModal({ doc, onDone, onSkip }) {
  const [name, setName] = useState(doc.profile.name ?? "");
  return (
    <div className="scrim" onClick={onSkip}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h1>Whose passport is this?</h1>
        <p>
          Save your entire travel history — lived, visited, transited, wishlist,
          with dates and transport. Everything lives in this browser and nowhere
          else: no account, no server, nothing uploaded. Then make your own
          Travel Wrapped reel from the panel on the left. Your name just goes
          on the cover.
        </p>
        <form onSubmit={(e) => { e.preventDefault(); onDone(name.trim()); }}>
          <div className="field">
            <label>Name</label>
            <input
              autoFocus
              value={name}
              placeholder="Your name"
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 18 }}>
            <button className="btn btn--primary" type="submit">Start marking</button>
            <button className="btn btn--ghost" type="button" onClick={onSkip}>Skip</button>
          </div>
        </form>
      </div>
    </div>
  );
}
