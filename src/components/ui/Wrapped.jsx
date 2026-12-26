import { useRef, useState } from "react";
import { REEL_PROMPT, TRIPS_PROMPT, copyText } from "../../prompts.js";
import { regionName } from "../../regions.js";
import { download, parseFile, suggestFilename, toFile } from "../../storage.js";

const STATS = [
  ["104,592 km", "travelled in 2026"],
  ["40", "places"],
  ["3", "countries"],
  ["23 / 84 / 13", "flights / drives / trains"],
];

/**
 * Travel Wrapped showcase + the save-your-history actions.
 *
 * This is the reel people arrive from: his numbers up top, then the two
 * things a visitor can do — save their own history here, and copy the
 * agent prompt that renders their own animation. Export/import had
 * storage functions but no UI before this; they live here because this
 * is where a newcomer looks for them.
 */
export default function Wrapped({ doc, onImport }) {
  const [copied, setCopied] = useState(null);
  const [notice, setNotice] = useState(null);
  const fileRef = useRef(null);

  const copyPrompt = async (which) => {
    const ok = await copyText(which === "trips" ? TRIPS_PROMPT : REEL_PROMPT);
    setCopied(ok ? which : `${which}-failed`);
    setTimeout(() => setCopied(null), 2500);
  };
  const label = (which, idle) =>
    copied === which ? "✓ Copied — paste it to your agent"
      : copied === `${which}-failed` ? "Couldn't copy — see the prompt on GitHub"
        : idle;

  const importFile = async (file) => {
    if (!file) return;
    try {
      const { doc: imported, report } = parseFile(await file.text());
      if (doc.visits.length > 0 && !window.confirm(
        `Replace your ${doc.visits.length} saved visit(s) with ${report.visits} from this file? Export first if you want a backup.`,
      )) return;
      onImport(imported);
      const bits = [`Imported ${report.visits} visits.`];
      if (report.merged) bits.push(`${report.merged} duplicate(s) merged.`);
      // A guessed match is never silent (AGENTS.md): say what each name was read as.
      if (report.resolved.length) {
        bits.push(`Read ${report.resolved.map((r) => `"${r.from}" as ${regionName(r.to)}`).join(", ")}.`);
      }
      if (report.unmatched.length) bits.push(`Couldn't place: ${report.unmatched.join(", ")}.`);
      bits.push(...report.notes);
      setNotice(bits.join(" "));
    } catch (e) {
      setNotice(e.message);
    }
  };

  return (
    <section className="wrapped">
      <h2>2026 Travel Wrapped</h2>
      <p className="wrapped__lead">
        How far did I travel in 2026? Every leg mapped on a satellite
        globe — plane, car, bus and train along real routes.
      </p>
      <div className="stats">
        {STATS.map(([value, label]) => (
          <div className="stat" key={label}>
            <div className="stat__value">{value}</div>
            <div className="stat__label">{label}</div>
          </div>
        ))}
      </div>

      <h3 className="wrapped__sub">Save your entire travel history</h3>
      <p className="wrapped__text">
        Mark everywhere you've lived, visited, transited or want to go —
        with dates and how you got there. It all stays in this browser,
        no account, nothing uploaded. Export a <code>.travel</code> file
        to keep or move it. Or let an AI agent write that file from your
        trip list, then import it.
      </p>
      <div className="wrapped__row">
        <button
          className="btn"
          onClick={() => download(suggestFilename(doc), toFile(doc))}
          title="Download your travel history as a .travel file"
        >
          ↓ Export .travel
        </button>
        <button className="btn" onClick={() => fileRef.current?.click()}>
          ↑ Import
        </button>
        <button className="btn" onClick={() => copyPrompt("trips")} title="Copy a prompt that has an AI agent write your .travel file">
          {label("trips", "⧉ Agent prompt")}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".travel,.json,application/json"
          hidden
          onChange={(e) => { importFile(e.target.files[0]); e.target.value = ""; }}
        />
      </div>
      {notice && <p className="wrapped__notice" role="status">{notice}</p>}

      <h3 className="wrapped__sub">Make your reel</h3>
      <p className="wrapped__text">
        Free, open source, no restrictions — no place caps. Copy this
        prompt into Muse or any coding agent, fill in your trips, and it
        renders your own animation. Contributions welcome.
      </p>
      <div className="wrapped__row">
        <button className="btn btn--primary" onClick={() => copyPrompt("reel")}>
          {label("reel", "⧉ Copy agent prompt")}
        </button>
        <a
          className="btn"
          href="https://github.com/sivab193/travel"
          target="_blank"
          rel="noreferrer"
        >
          GitHub ↗
        </a>
      </div>
    </section>
  );
}
