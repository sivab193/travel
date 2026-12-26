/**
 * Headless checks over the pure modules — regions, domain logic, and the
 * import normalizer. Bundled with esbuild first so the JSON imports and
 * browser-shaped module graph resolve the same way Vite resolves them.
 *
 *   node scripts/smoke.mjs
 */
import { build } from "esbuild";
import assert from "node:assert/strict";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { readFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = await mkdtemp(join(tmpdir(), "travel-smoke-"));
const out = join(dir, "bundle.mjs");

// The normalizer reads localStorage only inside load()/save(), but themes.js
// touches `document` at import time via applyTheme's callers — stub the pair.
globalThis.localStorage = {
  _v: new Map(),
  getItem(k) { return this._v.get(k) ?? null; },
  setItem(k, v) { this._v.set(k, String(v)); },
  removeItem(k) { this._v.delete(k); },
};
globalThis.document = { documentElement: { style: { setProperty() {} }, dataset: {} } };

await build({
  entryPoints: [join(root, "scripts/smoke-entry.js")],
  bundle: true,
  format: "esm",
  platform: "node",
  mainFields: ["module", "main"],
  outfile: out,
  loader: { ".json": "json" },
  logLevel: "error",
});

const m = await import(pathToFileURL(out).href);
const { regions, travel, storage, geo } = m;

let passed = 0;
const check = (name, fn) => {
  try {
    fn();
    passed++;
  } catch (err) {
    console.error(`✗ ${name}\n  ${err.message}`);
    process.exitCode = 1;
  }
};

// ---- registry --------------------------------------------------------------
check("registry has countries and both subdivided countries", () => {
  assert.ok(regions.COUNTRIES.length > 180, `only ${regions.COUNTRIES.length} countries`);
  assert.equal(regions.subdivisionsOf("IN").length, 36);
  assert.equal(regions.subdivisionsOf("US").length, 51);
});

check("micro-states survived simplification", () => {
  for (const id of ["SG", "MT", "MC", "MV", "BH", "VA", "AD", "BB"]) {
    assert.ok(regions.getRegion(id), `${id} missing from registry`);
    assert.ok(geo.featureOf(id), `${id} has no geometry`);
  }
});

check("every region has geometry and a plausible centroid", () => {
  for (const id of regions.ALL_IDS) {
    assert.ok(geo.featureOf(id), `${id} has no geometry`);
    const [lon, lat] = regions.getRegion(id).at;
    assert.ok(lon >= -180 && lon <= 180 && lat >= -90 && lat <= 90, `${id} centroid ${lon},${lat}`);
    assert.ok(lon !== 0 || lat !== 0, `${id} centroid fell back to null island`);
  }
});

check("flags are derived from the country code", () => {
  assert.equal(regions.flagOf("JP"), "🇯🇵");
  assert.equal(regions.flagOf("IN-KL"), "🇮🇳", "a state should fly its country's flag");
});

check("name resolution handles aliases, cities and qualified names", () => {
  const cases = [
    ["UK", "GB"], ["Holland", "NL"], ["Bombay", "IN-MH"], ["Paris", "FR"],
    ["Austin", "US-TX"], ["Kerala", "IN-KL"], ["Kerala, India", "IN-KL"],
    ["californ", "US-CA"], ["Ladakh", "IN-LA"], ["  japan  ", "JP"],
  ];
  for (const [input, expected] of cases) {
    assert.equal(regions.resolveRegion(input).id, expected, `"${input}"`);
  }
  assert.equal(regions.resolveRegion("Wakanda").id, null);
});

check("expanding a country swaps it for its states, never both", () => {
  const shown = geo.featuresFor(["IN"]).map((f) => f.id);
  assert.ok(!shown.includes("IN"), "India drawn on top of its own states");
  assert.ok(shown.includes("IN-KL"));
  assert.ok(shown.includes("US"), "an unexpanded country should still be drawn");
});

// ---- domain ----------------------------------------------------------------
check("visits sort chronologically with undated ones last", () => {
  const v = (id, year, month) => ({ id, place: "JP", status: "visited", year, month, order: 0 });
  const order = travel.chronological([
    v("c", null, null), v("a", 2019, 4), v("b", 2019, null), v("d", 2024, 1),
  ]).map((x) => x.id);
  assert.deepEqual(order, ["b", "a", "d", "c"]);
});

check("great-circle distance and interpolation are sane", () => {
  const london = [-0.1, 51.5];
  const tokyo = [139.7, 35.7];
  const km = travel.distanceKm(london, tokyo);
  assert.ok(Math.abs(km - 9560) < 120, `London->Tokyo came out as ${Math.round(km)}km`);
  const mid = travel.interpolateGreatCircle(london, tokyo, 0.5);
  // The great circle bends far north — a naive lerp would sit near 43N.
  assert.ok(mid[1] > 60, `midpoint latitude ${mid[1].toFixed(1)} isn't on a great circle`);
  assert.deepEqual(travel.interpolateGreatCircle(london, tokyo, 0).map(Math.round), london.map(Math.round));
});

check("the strongest status wins a place", () => {
  const mk = (status) => ({ id: status, place: "FR", status, year: 2020, month: 1, order: 0 });
  const entry = travel.byPlace([mk("transit"), mk("lived"), mk("visited")]).get("FR");
  assert.equal(entry.status, "lived");
  assert.equal(entry.count, 3);
});

check("wishlist places never count as travel", () => {
  const s = travel.stats({
    profile: {}, trips: [],
    visits: [
      { id: "1", place: "JP", status: "visited", year: 2020, month: 3, order: 0 },
      { id: "2", place: "BR", status: "wishlist", year: null, month: null, order: 1 },
    ],
  });
  assert.equal(s.countries, 1);
  assert.equal(s.wishlist, 1);
});

check("a state counts towards its country", () => {
  const s = travel.stats({
    profile: {}, trips: [],
    visits: [{ id: "1", place: "IN-KL", status: "visited", year: 2021, month: 2, order: 0 }],
  });
  assert.equal(s.countries, 1, "Kerala should make India a visited country");
  assert.equal(s.subdivisions, 1);
});

check("legs connect consecutive visits and carry the arrival mode", () => {
  const legs = travel.legsOf([
    { id: "1", place: "GB", status: "visited", year: 2020, month: 1, mode: "flight", order: 0 },
    { id: "2", place: "FR", status: "visited", year: 2020, month: 2, mode: "train", order: 1 },
    { id: "3", place: "FR", status: "visited", year: 2020, month: 3, mode: "car", order: 2 },
    { id: "4", place: "JP", status: "wishlist", year: 2021, month: 1, mode: "flight", order: 3 },
  ]);
  assert.equal(legs.length, 1, "same-place and wishlist visits shouldn't make legs");
  assert.equal(legs[0].mode, "train", "the leg takes the mode of its destination");
});

// ---- import ----------------------------------------------------------------
check("import drops junk and keeps what it can", () => {
  const { doc, report } = storage.normalizeImport({
    visits: [
      { place: "JP", year: 2024, month: 11, status: "visited" },
      { place: "Atlantis", year: 2020 },
      { place: "FR", year: 3999, month: 44, status: "nonsense" },
      null, "nope",
    ],
  });
  assert.equal(doc.visits.length, 2);
  assert.deepEqual(report.unmatched, ["Atlantis"]);
  const fr = doc.visits.find((v) => v.place === "FR");
  assert.equal(fr.year, null, "an impossible year should be dropped, not clamped silently");
  assert.equal(fr.month, null, "a month without a year says nothing");
  assert.equal(fr.status, "visited", "an unknown status falls back to visited");
});

check("import merges same-place-same-month duplicates", () => {
  const { doc, report } = storage.normalizeImport({
    visits: [
      { place: "IT", year: 2023, month: 5 },
      { place: "IT", year: 2023, month: 5, notes: "keep me" },
      { place: "IT", year: 2023, month: 6 },
    ],
  });
  assert.equal(doc.visits.length, 2);
  assert.equal(report.merged, 1);
  assert.equal(doc.visits[0].notes, "keep me", "the richer duplicate should win");
});

check("import resolves prose place names and reports how", () => {
  const { doc, report } = storage.normalizeImport({
    visits: [{ place: "Paris", year: 2022 }, { place: "Bombay", year: 2023 }],
  });
  assert.deepEqual(doc.visits.map((v) => v.place), ["FR", "IN-MH"]);
  assert.equal(report.resolved.length, 2, "a guessed match must be reported, not silent");
  assert.equal(report.resolved[0].via, "city");
});

check("import cuts orphaned trip links and empty trips", () => {
  const { doc } = storage.normalizeImport({
    trips: [{ id: "t1", name: "Japan" }, { id: "t2", name: "Unused" }],
    visits: [
      { place: "JP", year: 2024, tripId: "t1" },
      { place: "KR", year: 2024, tripId: "ghost" },
    ],
  });
  assert.deepEqual(doc.trips.map((t) => t.id), ["t1"]);
  assert.equal(doc.visits.find((v) => v.place === "KR").tripId, null);
});

check("a document survives an export/import round trip", () => {
  const original = storage.normalizeImport({
    profile: { name: "Siva", home: "IN-KL" },
    settings: { theme: "passport" },
    trips: [{ id: "t1", name: "Japan 2024" }],
    visits: [
      { place: "JP", year: 2024, month: 11, status: "visited", mode: "flight", tripId: "t1", notes: "hi" },
      { place: "US-CA", year: 2019, month: 6, status: "lived", mode: "car" },
    ],
  }).doc;

  const round = storage.normalizeImport(JSON.parse(storage.toFile(original))).doc;
  assert.deepEqual(round.visits, original.visits);
  assert.deepEqual(round.trips, original.trips);
  assert.deepEqual(round.profile, original.profile);
  assert.equal(round.settings.theme, "passport");
});

check("import never trusts a hostile document", () => {
  const { doc } = storage.normalizeImport({
    profile: { name: "x".repeat(10000), home: "../../etc/passwd" },
    settings: { theme: "javascript:alert(1)" },
    visits: [{ place: "JP", year: "2020", notes: "y".repeat(99999), order: -5 }],
  });
  assert.ok(doc.profile.name.length <= 80);
  assert.equal(doc.profile.home, null);
  assert.equal(doc.settings.theme, "aurora");
  assert.ok(doc.visits[0].notes.length <= 2000);
  assert.ok(doc.visits[0].order >= 0);
});


check("undated visits make no legs", () => {
  const legs = travel.legsOf([
    { id: "1", place: "GB", status: "visited", year: 2020, month: 1, mode: "flight", order: 0 },
    { id: "2", place: "FR", status: "visited", year: null, month: null, mode: "train", order: 1 },
    { id: "3", place: "DE", status: "visited", year: 2020, month: 2, mode: "car", order: 2 },
  ]);
  assert.equal(legs.length, 1, "an undated visit has no honest place in the route");
  assert.equal(legs[0].to, "DE");
});

check("merging duplicates keeps the stronger status and unique ids", () => {
  const { doc } = storage.normalizeImport({
    visits: [
      { id: "same", place: "IT", year: 2023, month: 5, status: "wishlist", mode: "flight" },
      { id: "same", place: "IT", year: 2023, month: 5, status: "visited", mode: "train" },
      { id: "same", place: "FR", year: 2023, month: 6, status: "visited" },
    ],
  });
  assert.equal(doc.visits.length, 2);
  assert.equal(doc.visits[0].status, "visited", "a merge must not downgrade visited to wishlist");
  assert.equal(doc.visits[0].mode, "train");
  assert.notEqual(doc.visits[0].id, doc.visits[1].id, "visit ids must stay unique");
});

check("each agent prompt file has exactly one copyable text block", () => {
  for (const file of ["video/PROMPT.md", "prompts/log-trips.md"]) {
    const doc = readFileSync(join(root, file), "utf8");
    assert.equal(doc.match(/```text\n/g)?.length, 1, `${file} must hold one \`\`\`text block`);
  }
});

check("the example in the trips prompt imports cleanly", () => {
  const doc = readFileSync(join(root, "prompts/log-trips.md"), "utf8");
  const example = doc.slice(doc.indexOf("shaped like this:") + 17, doc.indexOf("Rules:")).trim();
  const { doc: imported, report } = storage.normalizeImport(JSON.parse(example));
  assert.equal(imported.visits.length, 1);
  assert.equal(imported.visits[0].place, "JP");
  assert.equal(imported.visits[0].tripId, "t_1");
  assert.deepEqual(report.unmatched, []);
});

await rm(dir, { recursive: true, force: true });
console.log(`${passed} checks passed${process.exitCode ? " — with failures above" : ""}`);
