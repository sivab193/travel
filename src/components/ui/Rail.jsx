import { STATUSES, STATUS_IDS, continentBreakdown, stats } from "../../travelData.js";
import { COUNTRIES, flagOf, regionName } from "../../regions.js";
import SiteFooter from "./SiteFooter.jsx";
import Wrapped from "./Wrapped.jsx";

/** Distances get long fast, so round hard — but never so hard it reads "15kkm". */
const km = (n) => {
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M km`;
  if (n >= 1e4) return `${Math.round(n / 1e3).toLocaleString()}k km`;
  return `${Math.round(n).toLocaleString()} km`;
};

/** The left rail: who you are, what you've covered, and the status filter. */
export default function Rail({ doc, palette, filters, onToggleFilter, onPick, onEditProfile, onImport }) {
  const s = stats(doc);
  const breakdown = continentBreakdown(doc.visits);

  const counts = STATUS_IDS.reduce((acc, id) => {
    acc[id] = new Set(doc.visits.filter((v) => v.status === id).map((v) => v.place)).size;
    return acc;
  }, {});

  return (
    <aside className="rail">
      <section>
        <h2>Passport</h2>
        <button className="btn btn--full" onClick={onEditProfile}>
          {doc.profile.name ? `${doc.profile.name}'s travels` : "Set your name"}
        </button>
        {doc.profile.home && (
          <p style={{ margin: "9px 0 0", fontSize: 12, color: "var(--inkDim)" }}>
            Home {flagOf(doc.profile.home)} {regionName(doc.profile.home)}
          </p>
        )}
      </section>

      <Wrapped doc={doc} onImport={onImport} />

      <section>
        <h2>Coverage</h2>
        <div className="stats">
          <Stat value={s.countries} label={`of ${COUNTRIES.length} countries & territories`} />
          <Stat value={`${s.worldPct.toFixed(1)}%`} label="of the world" />
          <Stat value={s.subdivisions} label="states & regions" />
          <Stat value={s.continents} label="continents" />
          <Stat
            wide
            value={km(s.distanceKm)}
            label={
              s.furthest
                ? `Travelled · furthest is ${regionName(s.furthest.place)}, ${km(s.furthest.km)} away`
                : "Travelled — set a home to see how far you've roamed"
            }
          />
          {s.span && (
            <Stat wide value={`${s.span.from} – ${s.span.to}`} label={`${s.visits} visits on record`} />
          )}
        </div>
      </section>

      <section>
        <h2>Show</h2>
        <div className="legend">
          {STATUS_IDS.map((id) => (
            <button
              key={id}
              data-off={!filters.has(id)}
              aria-pressed={filters.has(id)}
              onClick={() => onToggleFilter(id)}
              title={filters.has(id) ? `Hide ${STATUSES[id].label}` : `Show ${STATUSES[id].label}`}
            >
              <span className="dot" style={{ background: palette[id], color: palette[id] }} />
              {STATUSES[id].label}
              <span className="count">{counts[id] || 0}</span>
            </button>
          ))}
        </div>
      </section>

      {breakdown.some((b) => b.visited > 0) && (
        <section>
          <h2>By continent</h2>
          <div className="bars">
            {breakdown.filter((b) => b.visited > 0).map((b) => (
              <div key={b.continent}>
                <div className="bar__head">
                  <span>{b.continent}</span>
                  <span>{b.visited}/{b.total}</span>
                </div>
                <div className="bar__track">
                  <div className="bar__fill" style={{ width: `${(b.visited / b.total) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {s.undated > 0 && (
        <section>
          <p style={{ margin: 0, fontSize: 12, color: "var(--inkFaint)", lineHeight: 1.6 }}>
            {s.undated} visit{s.undated > 1 ? "s have" : " has"} no date, so {s.undated > 1 ? "they sit" : "it sits"}{" "}
            at the end of the timeline and {s.undated > 1 ? "aren't" : "isn't"} counted in distance travelled.
          </p>
        </section>
      )}

      {doc.visits.length === 0 && (
        <section>
          <p className="empty" style={{ padding: 0, textAlign: "left" }}>
            Click any country to mark it. India and the US open up into states —
            zoom in, or use the search box.
          </p>
        </section>
      )}

      <div style={{ padding: "0 18px 12px", marginTop: "auto" }}>
        <SiteFooter compact />
      </div>
    </aside>
  );
}

function Stat({ value, label, wide }) {
  return (
    <div className={`stat${wide ? " stat--wide" : ""}`}>
      <div className="stat__value">{value}</div>
      <div className="stat__label">{label}</div>
    </div>
  );
}
