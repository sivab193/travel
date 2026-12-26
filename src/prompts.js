// The copyable agent prompts live in markdown files as the single source of
// truth (agents read them on GitHub, people copy them on the site); the site
// extracts each file's fenced text block so the two can never drift.
import reelDoc from "../video/PROMPT.md?raw";
import tripsDoc from "../prompts/log-trips.md?raw";

const block = (doc) => doc.match(/```text\n([\s\S]*?)\n```/)?.[1] ?? "";

export const REEL_PROMPT = block(reelDoc);
export const TRIPS_PROMPT = block(tripsDoc);

/** Clipboard API needs a secure context; fall back to the selection trick. */
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  }
}
