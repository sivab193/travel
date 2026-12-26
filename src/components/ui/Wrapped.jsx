import { useRef, useState } from "react";
import promptDoc from "../../../video/PROMPT.md?raw";
import { download, parseFile, suggestFilename, toFile } from "../../storage.js";

// The copyable prompt lives in video/PROMPT.md as the single source of
// truth; the site extracts its fenced block so the two can never drift.
const AGENT_PROMPT = promptDoc.match(/```text\n([\s\S]*?)\n```/)?.[1] ?? "";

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
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState(null);
  const fileRef = useRef(null);

  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(AGENT_PROMPT);
    } catch {
      // Clipboard API needs a secure context + permission; fall back to
      // the old selection trick so the button still works everywhere.
      const ta = document.createElement("textarea");
      ta.value = AGENT_PROMPT;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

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
        to keep or move it.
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
        <button className="btn btn--primary" onClick={copyPrompt}>
          {copied ? "✓ Copied — paste it to your agent" : "⧉ Copy agent prompt"}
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
