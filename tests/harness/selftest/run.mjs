#!/usr/bin/env node
// The self-test: the harness run on two fixture sites whose rows are known, before it is run on the real one.
//
//   node tests/harness/selftest/run.mjs        (npm run selftest)
//
// good/ and bad/ are small static sites in this theme's markup. Each is built twice, for this site's base path and
// for `/`, the base a mystmd pull request's build is made for: copied with every `{{base}}` replaced by the base, as
// a build writes its base into its canonical links, and served at that base. So every check that reads the base
// (page-meta above all) is read at both. Each build is checked with locators.yml, the format of ../locators.yml,
// through the same engine and theme.mjs as the real run, on the pages intro, typography, code_cells, long_cells, math
// and build_info, and its rows are compared with expected-<site>.csv, the same rows at both bases: every row must be there
// with the same result, and where an expected row has a detail, the actual detail must contain it (an empty detail
// matches any). Between them the two sites give every check type a passing and a failing row, and every result: a
// working toggle and a broken one, a copy button that copies and one that copies nothing, a clipboard the harness
// cannot prime (`skip`), a page's canonical link and social cards right and wrong, error markers (MathJax's and
// mystmd's maths errors, an undefined macro, maths left as raw TeX, the "Unknown Directive" text), a console error
// and a hydration warning, an overflowing page, a null locator (`none`), a locator that matches nothing (`absent`), a
// check that could not decide (`skip`), a behaviour that throws, a feature at the `wide` viewport, and `error` rows
// for a page that is missing and for a page whose colour scheme does not take effect. Then run.mjs itself is run on
// each build of the good site, with page-meta: served at the base it was built for, page-meta must pass, so run.mjs's
// own reading of the base is checked, not only this file's; at the other base, its build-base check stops it with
// exit 2.
//
// The drawn counts (D18) are taken in the same runs, with drawn.yml, the format of ../drawn.yml, and compared with
// expected-<site>-counts.csv exactly, number for number and row for row, in order: a visible surface and one inside
// a closed fold (drawn but not shown), one a style hides, a text-matched selector that keeps one box and drops
// another, pages where nothing matches (0), a null family (no rows), a selector that throws (empty), and the missing
// page and the page whose scheme does not take effect (empty). The style metrics (D19) of every surface shown are
// taken in the same loads and compared with expected-<site>-metrics.csv exactly, value for value and row for row, in
// order; the fixtures pin every measured box in px, so the values hold on any platform's fonts. Between them: a
// dominant text that is not the first (a solution's answer under its title, set smaller than its box), a translucent
// background composited over the page's, a translucent text colour, a pair below 4.5:1 (in dark), a heading whose two
// styles tie, maths drawn as its engine draws it (MathJax's glyphs as ::before content, KaTeX's HTML in two fonts)
// with its hidden copy, longer, left out, hidden text in a closed fold left out, content wider than its box (an
// overflow), a surface with no text (its text measures empty), a page with no body text (its paragraph is boxed, in
// a section: its body measures empty), a second body paragraph narrower than the first, an `n` that skips a surface
// drawn and not shown, and a key from each source: TeX (from MathJax's math list, the inline expression first, on
// Sphinx, from KaTeX's annotation on mystmd: the same keys on both, the displays in the other order), code (with line
// numbers on one stack and not the other, and a cell folded whole: the same on both), headings (a page title, the
// book's title on mystmd's first page), a label from the page's source (selftest/labels.yml), and none (pairing
// falls back to `n`), where a generated id and a labelled box round the surface give none. Then the unit cases: the
// key's rules, the theme's ids for a label, the labels a page's source gives and a source missing or unreadable, the
// tie check's failure path, the fingerprint, the writer's rules, the maths engines, and the measures on a small page
// of their own, each pinned. Then run.mjs is run on each build of the good site with that table, on one
// page: it must write the same counts and metrics, record the selector that threw in provenance.json (schema 3), and
// exit 1 for it; with --no-metrics it must write the same counts and no metrics.csv; and its run without page-wide
// checks must write neither counts.csv nor metrics.csv. Last, run.mjs is run four more ways (faultCheck, envCheck,
// lecturesCheck, fontCheck): with a problem of each kind a page reading can have forced on the good site; with a
// labels file that does not parse, no fc-list and a metrics.csv that cannot be written; without --labels, from a
// lectures/ with a source that cannot be read; and five times for the fingerprint. A problem with the metrics warns
// and never fails the run (QuantEcon/project-theme-parity#80), so each must exit 0 (or 1 for the selector that
// throws), print the "Style metrics problems" warning, and record its faults in provenance.json. The self-test itself
// fails on any metrics mismatch, as on any other.
//
// The crops (D19, decisions 3, 6 and 7) are taken in the same runs. The expected metrics' `crop` column names the file
// each surface's row must name (their `sha256` is left empty, as a crop's bytes differ by platform), and every crop is
// checked by structure, not bytes (cropProblems): the file is there, its size is the box's (a clipped crop's, the size
// shown) to within 1 px, or up to 2 px over a fractional size, its SHA-256 is the row's, and no pixel of the fixtures'
// chrome is in it; and every PNG is one a row names. Good long_cells holds their cases: the chrome (a header fixed at
// the top of the window and a bar sticky at the top, outside the content, and a "↑ Top" bar fixed inside it) across a
// cell taller than every viewport; a cell timed by %%time (left out, with its output); a cell with no input whose
// output fills it (two elements on one box, a crop each); a cell whose output a cap clips (cropped to what it shows,
// the owner's ruling of 2026-11-29); and a dropdown solution that solution and solution-dropdown both select (one
// file, under solution). Both sites' build_info pages are left out whole. The unit cases add the crops' own rules on
// pages of their own, with a control shot that shows the header the style hides, a box that contains its paint and a
// bordered box (clipped at its padding box), the marks put back after each shot, a web font held back, a shot that
// times out, a spent budget and a budget spent mid-reading; cropCheck runs run.mjs for the crops' record (provenance, the clipped crops, the
// notices, the digest), --no-crops, a crop problem of each kind it can force, a crops/ that cannot be read and a spent
// budget, which must warn and never fail the run; and brokenFontCheck's first run must skip each reading's crops while
// a font is held, quickly.
//
// The time limits (HARNESS_READING_LIMIT, HARNESS_RUN_LIMIT, HARNESS_JOB_LIMIT from HARNESS_JOB_START): the unit cases
// pin their readings, the run's deadline, and their own rules with stand-in browsers (limitUnits: a reading given up,
// a browser that disconnects, a relaunch waited for, the readings that count towards one, a replaced browser closed, no
// relaunch past the deadline, the time left counted after a relaunch, the metrics breaker); and limitCheck runs run.mjs
// nine times, side by side, on copies of the good site whose long_cells page stops answering (it asks the self-test's
// server for a page that never comes) at a chosen reading and step, or crashes or stops the browser: in the checks, in
// the counts, in each step only the metrics need, a crash (the browser killed, a page's renderer killed, in the counts
// and in the crops; one reading at a time and two), a browser that stops answering, the run's own limit, a stall in a
// step only the metrics need on every page (the metrics breaker), and the job's deadline. Each reading given up must
// keep what it had done, the step it was in settling the rest (exit 1 for a check or a count not taken, 0 else); the
// browser must be relaunched after a crash or a context that does not close; readings not started by the deadline
// must say so; and every run must end and write provenance.json.
//
// The counts not taken (provenance's drawn.uncounted) are compared too, with those the expected counts imply: a page
// reading with none taken one entry, family null, naming its error rows' why; the selector that throws one a reading.
// That selector is the family expected-good-counts.csv leaves empty at every reading, whatever its text.
//
// The self-test's temporary directories (tempDir) are removed as each case ends, and as the self-test exits, however
// it exits; those of a self-test killed outright, by the next.
//
// Exit 1 on any mismatch, so the job fails before the real run. In GitHub Actions each site's mismatches are also an
// ::error:: annotation, so the run's annotations say what CI read.
//
// This file is the same in QuantEcon/test-lecture-theme-sphinx and QuantEcon/test-lecture-theme-mystmd.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { rmSync } from "node:fs";
import { access, chmod, cp, mkdir, mkdtemp, readFile, readdir, rm, stat, symlink, writeFile } from "node:fs/promises";
import { constants as osConstants, tmpdir } from "node:os";
import { delimiter, dirname, extname, join, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { inflateSync } from "node:zlib";
import { METRIC_COLUMNS, countKeyOf, keyOf, metricKeyOf, parseCountsCsv, parseCsv, parseMetricsCsv, sanitiseMetricRows, toCountsCsv, toCsv, toMetricsCsv } from "../lib/csv.mjs";
import { Unanswered, browsers, limited, readingLimit, readings, runChecks, runDeadline, runLimit, stepper, timeLimits } from "../lib/engine.mjs";
import { chromium } from "@playwright/test";
import YAML from "yaml";
import { serve } from "../lib/server.mjs";
import { countDrawn, loadTimeout, oneLine, readyWithin, settleBase } from "../lib/util.mjs";
import { readDrawn, readTable } from "../lib/table.mjs";
import { fontWait, settleGrowing } from "../lib/engine.mjs";
import { docutilsId, mystIdentifier } from "../lib/labels.mjs";
import { CROP_SHOT, VOLATILE, bodyText, clearCrops, cropBudget, cropDigest, cropPath, cropReading, fingerprint, keyOf as surfaceKey, labelSites, labelsIn, mathsEngines, measureDrawn, metricRow, optionLabels, pngSize, renderedFonts, sourceLabels, tieOf } from "../lib/visual.mjs";
import theme from "../theme.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const PAGES = ["intro", "typography", "code_cells", "long_cells", "math", "build_info"];
const BASES = [theme.basePath, "/"];
const write = process.argv.includes("--print"); // print each site's rows as CSV, to write a new expected file by hand
const CI = process.env.GITHUB_ACTIONS === "true";

// The self-test's temporary directories (its sites, their copies and run.mjs's outputs), in the system's temp directory,
// each named harness-selftest-<this process's id>-<what>-…: every case removes its own when it ends, however it ends;
// whatever is left when the self-test exits (an error, Ctrl-C, SIGTERM or SIGHUP) is removed then; and one left by a
// self-test killed outright (SIGKILL, which nothing can catch) is removed by the next self-test, once its process has
// gone. So none piles up.
const temps = new Set();
const TEMP = /^harness-selftest-(\d+)-/;
async function tempDir(what) {
  const dir = await mkdtemp(join(tmpdir(), `harness-selftest-${process.pid}-${what}-`));
  temps.add(dir);
  return dir;
}
async function removeTemp(dir) {
  temps.delete(dir);
  await rm(dir, { recursive: true, force: true });
}
function removeTemps() {
  for (const dir of temps) { try { rmSync(dir, { recursive: true, force: true }); } catch {} }
  temps.clear();
}
process.on("exit", removeTemps);
// the run.mjs runs the self-test starts in the background, stopped with it (Playwright closes each one's browser)
const children = new Set();
const inBackground = (p) => { children.add(p); p.on("close", () => children.delete(p)); return p; };
for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(sig, () => { for (const p of children) p.kill("SIGTERM"); removeTemps(); process.exit(128 + osConstants.signals[sig]); });
/** The directories a self-test killed outright left: those of a process that is no longer running. */
async function sweepTemps() {
  const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; } };
  for (const name of await readdir(tmpdir()).catch(() => [])) {
    const pid = Number(TEMP.exec(name)?.[1]);
    if (pid && pid !== process.pid && !alive(pid)) await rm(join(tmpdir(), name), { recursive: true, force: true }).catch(() => {});
  }
}

/** A workflow command's message: GitHub reads `%`, CR and LF escaped. */
const escape = (s) => String(s).replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
function annotate(level, lines, max = 6000) {
  if (!CI) return;
  let text = lines.join("\n");
  if (text.length > max) text = `${text.slice(0, max)}\n… (cut at ${max} characters; the job's log has the rest)`;
  console.log(`::${level}::${escape(text)}`);
}

/** The site `name` built for `base`: a copy under `into`, with `{{base}}` replaced in every page. */
async function build(name, base, into) {
  const out = join(into, name);
  await cp(join(HERE, name), out, { recursive: true });
  for (const f of await readdir(out, { recursive: true })) {
    if (!f.endsWith(".html")) continue;
    const p = join(out, f);
    await writeFile(p, (await readFile(p, "utf8")).replaceAll("{{base}}", base));
  }
  return out;
}

/** The counts against the expected ones: every row there, in the same place, with the same two numbers. */
function compareCounts(want, counts) {
  const problems = [];
  const got = new Map(counts.map((c) => [countKeyOf(c), c]));
  const shown = (c) => `${c.drawn === "" ? "empty" : c.drawn}/${c.shown === "" ? "empty" : c.shown}`;
  for (const w of want) {
    const g = got.get(countKeyOf(w));
    got.delete(countKeyOf(w));
    if (!g) problems.push(`counts: missing: ${countKeyOf(w)}`);
    else if (String(g.drawn) !== w.drawn || String(g.shown) !== w.shown) problems.push(`counts: ${countKeyOf(w)}: expected drawn/shown ${shown(w)}, got ${shown(g)}`);
  }
  for (const k of got.keys()) problems.push(`counts: unexpected row: ${k} ${shown(got.get(k))}`);
  if (!problems.length && want.map(countKeyOf).join("\n") !== counts.map(countKeyOf).join("\n")) problems.push("counts: the rows are not in the expected order");
  return problems;
}

/**
 * The counts not taken (provenance's drawn.uncounted, which stage 3 reads for its uncounted readings) against those
 * the expected counts imply, in order: a reading with no count taken (the page did not load, or its scheme did not
 * take effect) is one entry for the page, family null, whose why is that reading's error rows' detail; a family whose
 * count alone is empty (its selector threw) is one entry of its own, whose why says so.
 */
function compareUncounted(want, uncounted, rows) {
  const problems = [];
  const reading = (x) => `${x.page}|${x.viewport}|${x.scheme}`;
  const empty = new Map(), families = new Set(want.map((w) => w.family));
  for (const w of want) if (w.drawn === "") (empty.get(reading(w)) ?? empty.set(reading(w), []).get(reading(w))).push(w.family);
  const expected = [...empty].flatMap(([k, fs]) => (fs.length === families.size ? [`${k}|page`] : fs.map((f) => `${k}|${f}`)));
  const got = uncounted.map((u) => `${reading(u)}|${u.family ?? "page"}`);
  if (got.join("\n") !== expected.join("\n")) problems.push(`uncounted: expected ${expected.length} entries (${expected.filter((x) => x.endsWith("|page")).length} for a whole page reading), got ${got.length} (${got.filter((x) => x.endsWith("|page")).length}): first difference at ${expected.find((x, i) => got[i] !== x) ?? got[expected.length]}`);
  for (const u of uncounted) {
    const errors = rows.filter((r) => r.family === "page" && reading(r) === reading(u) && r.result === "error");
    if (u.family === null ? !errors.length || errors.some((r) => r.detail !== u.why) : !/^the selector threw: /.test(u.why)) problems.push(`uncounted: ${reading(u)} ${u.family ?? "(the page)"}: why "${oneLine(u.why, 120)}" is not ${u.family === null ? "its error rows' detail" : "the selector that threw"}`);
  }
  return problems;
}

/** The metrics against the expected ones: every row there, in the same place, with every value the same. */
function compareMetrics(want, metrics) {
  const problems = [];
  const got = new Map(metrics.map((m) => [metricKeyOf(m), m]));
  const text = (v) => (v == null || v === "" ? "empty" : String(v));
  for (const w of want) {
    const g = got.get(metricKeyOf(w));
    got.delete(metricKeyOf(w));
    if (!g) { problems.push(`metrics: missing: ${metricKeyOf(w)}`); continue; }
    // a crop's bytes differ by platform: the expected files leave sha256 empty, and a row with a crop must have one
    // (cropProblems checks it against the file)
    const off = METRIC_COLUMNS.filter((c) => (c === "sha256" ? !!w.crop !== /^[0-9a-f]{64}$/.test(String(g.sha256 ?? "")) || (!w.crop && String(g.sha256 ?? "") !== "") : String(g[c] ?? "") !== w[c]))
      .map((c) => (c === "sha256" ? `sha256 expected ${w.crop ? "a SHA-256" : "empty"}, got ${text(g[c])}` : `${c} expected ${text(w[c])}, got ${text(g[c])}`));
    if (off.length) problems.push(`metrics: ${metricKeyOf(w)}: ${off.join("; ")}`);
  }
  for (const k of got.keys()) problems.push(`metrics: unexpected row: ${k}`);
  if (!problems.length && want.map(metricKeyOf).join("\n") !== metrics.map(metricKeyOf).join("\n")) problems.push("metrics: the rows are not in the expected order");
  return problems;
}

async function check(name, dir, base, table) {
  const server = await serve(dir, base);
  let cropDir = null;
  try {
    cropDir = await tempDir("crops");
    const site = { mode: "dir", base: server.base, url: server.url, origin: new URL(server.url).origin, publishedBase: new URL(server.base, theme.publishedBase).href };
    const { rows, counts, uncounted, metrics, faults, crops } = await runChecks({ theme, table, drawn, site, order: PAGES, jobs: 4, labels, crops: { dir: cropDir } });
    // the expected files hold no SHA-256: --print writes the column empty
    if (write) { process.stdout.write(`--- ${name} at ${base}\n${toCsv(rows)}--- ${name} at ${base}, counts\n${toCountsCsv(counts)}--- ${name} at ${base}, metrics\n${toMetricsCsv(metrics).replace(/,[0-9a-f]{64}$/gm, ",")}`); return []; }
    const want = parseCsv(await readFile(join(HERE, `expected-${name}.csv`), "utf8"));
    const got = new Map(rows.map((r) => [keyOf(r), r]));
    const problems = [];
    for (const w of want) {
      const g = got.get(keyOf(w));
      got.delete(keyOf(w));
      if (!g) problems.push(`missing: ${keyOf(w)}`);
      else if (g.result !== w.result) problems.push(`${keyOf(w)}: expected ${w.result}, got ${g.result} (${g.detail})`);
      else if (w.detail && !g.detail.includes(w.detail)) problems.push(`${keyOf(w)}: the detail "${g.detail}" does not contain "${w.detail}"`);
    }
    for (const k of got.keys()) problems.push(`unexpected row: ${k} ${got.get(k).result} (${got.get(k).detail})`);
    const wantCounts = parseCountsCsv(await readFile(join(HERE, `expected-${name}-counts.csv`), "utf8"));
    problems.push(...compareCounts(wantCounts, counts));
    problems.push(...compareUncounted(wantCounts, uncounted, rows));
    const wantMetrics = parseMetricsCsv(await readFile(join(HERE, `expected-${name}-metrics.csv`), "utf8"));
    problems.push(...compareMetrics(wantMetrics, metrics));
    for (const f of faults) problems.push(`metrics: ${f.page} ${f.family} ${f.viewport} ${f.scheme} ${f.n}: ${f.why}`);
    // the crops: by structure, every one the rows name (a clipped one at the size shown), the exclusions the expected
    // crop column gives, and on the good site the capped output's crops, clipped to the 100 px its cap shows
    const files = crops.flatMap((c) => c.files), excluded = crops.flatMap((c) => c.excluded);
    const clipped = files.filter((f) => f.shown);
    problems.push(...await cropProblems(metrics, cropDir, new Map(clipped.map((f) => [f.path, f.shown]))));
    const wantClipped = name === "good" ? 6 : 0;
    if (clipped.length !== wantClipped || clipped.some((f) => !f.path.startsWith("cell-output/long_cells-") || !/x300$/.test(f.box) || !/x100$/.test(f.shown)))
      problems.push(`crops: expected ${wantClipped} crop(s) clipped to what an ancestor shows (the capped output on long_cells, a 300 px box, 100 px shown), got ${JSON.stringify(clipped.map((f) => `${f.path} ${f.box} ${f.shown}`)).slice(0, 300)}`);
    for (const f of crops.flatMap((c) => c.faults)) problems.push(`crops: ${f.page} ${f.family} ${f.viewport} ${f.scheme} ${f.n}: ${f.why}`);
    const wantExcluded = wantMetrics.filter((m) => !m.crop).length;
    if (excluded.length !== wantExcluded) problems.push(`crops: expected ${wantExcluded} rows left out (build_info's, and those whose visible text is build-varying), got ${excluded.length}`);
    console.log(`${problems.length ? "FAIL" : "ok  "} ${name} at ${base}: ${want.length} expected rows, ${rows.length} written; ${wantCounts.length} expected counts, ${counts.length} taken; ${wantMetrics.length} expected metrics, ${metrics.length} taken; ${files.length} crops (${clipped.length} clipped), ${excluded.length} rows left out${problems.length ? `; ${problems.length} mismatch(es)` : ""}`);
    for (const p of problems) console.log(`       ${p}`);
    return problems;
  } finally {
    await server.close();
    if (cropDir) await removeTemp(cropDir);
  }
}

/**
 * A PNG's pixels, for the crops' structural checks: { width, height, channels, data }, 8-bit RGB or RGBA (what
 * Chromium writes), not interlaced; anything else throws.
 */
function decodePng(buf) {
  const size = pngSize(buf);
  if (!size) throw new Error("not a PNG");
  const [depth, type, interlace] = [buf[24], buf[25], buf[28]];
  if (depth !== 8 || ![2, 6].includes(type) || interlace) throw new Error(`a PNG of bit depth ${depth}, colour type ${type}, interlace ${interlace}, which this reader does not take`);
  const channels = type === 6 ? 4 : 3, stride = size.width * channels, idat = [];
  for (let at = 8; at + 8 <= buf.length;) {
    const len = buf.readUInt32BE(at), kind = buf.toString("latin1", at + 4, at + 8);
    if (kind === "IDAT") idat.push(buf.subarray(at + 8, at + 8 + len));
    if (kind === "IEND") break;
    at += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat)), data = Buffer.alloc(stride * size.height);
  for (let y = 0; y < size.height; y++) {
    const filter = raw[y * (stride + 1)], line = y * (stride + 1) + 1, row = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? data[row + x - channels] : 0, b = y ? data[row - stride + x] : 0, c = x >= channels && y ? data[row - stride + x - channels] : 0;
      const p = a + b - c, [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
      const pred = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][filter];
      if (pred === undefined) throw new Error(`a PNG row with filter ${filter}`);
      data[row + x] = (raw[line + x] + pred) & 255;
    }
  }
  return { ...size, channels, data };
}

// The colour of the fixtures' chrome (good long_cells, and the unit page's: a header fixed at the top, a sticky bar
// outside the content, a "↑ Top" bar fixed inside it): a crop holding any pixel of it has chrome across it
const HEADER = [255, 0, 255];
/** How many of a decoded PNG's pixels are the fixed header's colour. */
function headerPixels(png) {
  let n = 0;
  for (let i = 0; i < png.data.length; i += png.channels) if (Math.abs(png.data[i] - HEADER[0]) <= 4 && png.data[i + 1] <= 4 && Math.abs(png.data[i + 2] - HEADER[2]) <= 4) n++;
  return n;
}

/**
 * The crops by structure, not bytes (the self-test runs on macOS and Linux, whose fonts differ): every row that names
 * a crop has a SHA-256 and the file is there under `dir`, its hash the row's, its size the row's box (or, for a crop
 * its ancestors clip, its shown size, from `shown`: path to "WxH") to within 1 px, or up to 2 px over where that size is
 * fractional (Playwright takes the enclosing whole pixels), and no pixel of the chrome in it; every row with no crop has
 * no hash; and every PNG under `dir` is one a row names. Mismatches, as strings.
 */
const sizeFits = (px, want) => Math.abs(px - want) <= 1 || (!Number.isInteger(want) && px - want >= 0 && px - want <= 2);
async function cropProblems(metrics, dir, shown = new Map()) {
  const problems = [], seen = new Map();
  for (const m of metrics) {
    const where = `crops: ${metricKeyOf(m)}`;
    if (!m.crop) { if (m.sha256) problems.push(`${where}: a SHA-256 and no crop`); continue; }
    if (!/^[0-9a-f]{64}$/.test(m.sha256 ?? "")) { problems.push(`${where}: crop ${m.crop} with no SHA-256`); continue; }
    if (!seen.has(m.crop)) {
      const buf = await readFile(join(dir, m.crop)).catch(() => null);
      let png = null, why = buf ? null : "not there";
      try { if (buf) png = decodePng(buf); } catch (e) { why = e.message; }
      seen.set(m.crop, { sha: buf && createHash("sha256").update(buf).digest("hex"), png, why });
    }
    const f = seen.get(m.crop);
    if (f.why) { problems.push(`${where}: crops/${m.crop}: ${f.why}`); continue; }
    if (f.sha !== m.sha256) problems.push(`${where}: crops/${m.crop}'s SHA-256 is ${f.sha.slice(0, 12)}…, the row's ${m.sha256.slice(0, 12)}…`);
    const [w, h] = shown.has(m.crop) ? shown.get(m.crop).split("x").map(Number) : [Number(m.width), Number(m.height)];
    if (!sizeFits(f.png.width, w) || !sizeFits(f.png.height, h)) problems.push(`${where}: crops/${m.crop} is ${f.png.width}×${f.png.height} px, ${shown.has(m.crop) ? "shown" : "the box"} ${w}×${h}`);
    const header = headerPixels(f.png);
    if (header) problems.push(`${where}: crops/${m.crop} holds ${header} pixel(s) of the fixtures' chrome`);
  }
  const files = (await readdir(dir, { recursive: true }).catch(() => [])).filter((f) => f.endsWith(".png")).map((f) => f.split(sep).join("/"));
  for (const f of files) if (!seen.has(f)) problems.push(`crops: crops/${f} is named by no row`);
  return problems;
}

// run.mjs on a build of the good site, page-meta alone, no page-wide checks: the exit status, what it says on stderr,
// and its page-meta rows. Served at the base the build was made for, run.mjs must pass page-meta, which holds only
// when run.mjs derives the page's address from the base it serves the site at; served at the other, its build-base
// check must stop it with exit 2.
async function baseCheck(dir, built) {
  const out = await tempDir("out");
  const env = quietEnv(); // this run's summary is not the job's, nor are its annotations
  const run = (base) => spawnSync(process.execPath, [join(HERE, "..", "run.mjs"), "--dir", dir, "--base-path", base,
    "--table", join(HERE, "locators.yml"), "--only", "page-meta", "--no-pages", "--quiet", "--out", out], { encoding: "utf8", env });
  const other = BASES.find((b) => b !== built);
  const problems = [];
  try {
    const right = run(built);
    if (right.status !== 0) problems.push(`built for ${built}, at ${built}: expected exit 0, got ${right.status} (${right.stderr.trim().split("\n").pop()})`);
    else {
      const rows = parseCsv(await readFile(join(out, "rendered.csv"), "utf8")).filter((r) => r.family === "page-meta" && r.check === "behaviour");
      if (rows.length !== 2) problems.push(`built for ${built}, at ${built}: expected 2 page-meta behaviour rows, got ${rows.length}`);
      for (const r of rows) if (r.result !== "pass") problems.push(`built for ${built}, at ${built}: run.mjs's page-meta ${r.scheme}: expected pass, got ${r.result} (${r.detail})`);
      // no page-wide checks, no counts and no metrics: neither file, and provenance says none were taken
      const prov = JSON.parse(await readFile(join(out, "provenance.json"), "utf8"));
      for (const f of ["counts.csv", "metrics.csv", "crops"]) if (await access(join(out, f)).then(() => true, () => false)) problems.push(`built for ${built}, at ${built}: run.mjs --no-pages wrote ${f}`);
      if (prov.schema !== 3 || prov.drawn !== null || prov.metrics !== null || prov.environment?.fonts !== null || JSON.stringify(prov.outputs) !== '["rendered.csv"]') problems.push(`built for ${built}, at ${built}: run.mjs --no-pages: expected provenance schema 3, drawn, metrics and environment.fonts null, and outputs ["rendered.csv"], got schema ${prov.schema}, drawn ${JSON.stringify(prov.drawn)?.slice(0, 80)}, metrics ${JSON.stringify(prov.metrics)?.slice(0, 80)}, outputs ${JSON.stringify(prov.outputs)}`);
    }
    const wrong = run(other);
    if (wrong.status !== 2 || !/was not built for the base/.test(wrong.stderr)) problems.push(`built for ${built}, at ${other}: expected exit 2 from the build-base check, got ${wrong.status} (${wrong.stderr.trim().split("\n").pop()})`);
  } finally {
    await removeTemp(out);
  }
  console.log(`${problems.length ? "FAIL" : "ok  "} run.mjs on the good site built for ${built}: page-meta passes at ${built}, and the build-base check stops it at ${other}${problems.length ? `, ${problems.length} mismatch(es)` : ""}`);
  for (const p of problems) console.log(`       ${p}`);
  return problems;
}

// run.mjs on a build of the good site, with this drawn table, on the page typography: its counts.csv and metrics.csv
// must hold the typography rows of expected-good-counts.csv and expected-good-metrics.csv, its provenance.json
// (schema 3) must name the selector that threw at each of the six readings and record the metrics and the fonts
// they rendered with, and it must exit 1 for that alone (no check of its own could not run). Run again with
// --no-metrics, it must write the same counts and no metrics.csv, and say so in provenance.json.
const DRAWN_PAGE = "typography";
async function drawnCheck(dir, base) {
  const env = quietEnv();
  const problems = [];
  const wantCounts = parseCountsCsv(await readFile(join(HERE, "expected-good-counts.csv"), "utf8")).filter((x) => x.page === DRAWN_PAGE);
  const wantMetrics = parseMetricsCsv(await readFile(join(HERE, "expected-good-metrics.csv"), "utf8")).filter((x) => x.page === DRAWN_PAGE);
  const thrower = await throwerOf();
  for (const metrics of [true, false]) {
    const out = await tempDir("out");
    const say = (p) => problems.push(`${metrics ? "" : "--no-metrics: "}${p}`);
    try {
      const r = spawnSync(process.execPath, [join(HERE, "..", "run.mjs"), "--dir", dir, "--base-path", base, "--table", join(HERE, "locators.yml"),
        "--drawn", join(HERE, "drawn.yml"), "--labels", join(HERE, "labels.yml"), "--only", "header-title", "--pages", DRAWN_PAGE,
        ...(metrics ? [] : ["--no-metrics"]), "--quiet", "--out", out], { encoding: "utf8", env });
      if (r.status !== 1) say(`expected exit 1 for the selector that throws, got ${r.status} (${(r.stderr || r.stdout).trim().split("\n").pop()})`);
      const read = async (f) => readFile(join(out, f), "utf8").catch(() => null);
      const [rendered, counts, measured, prov] = [await read("rendered.csv"), await read("counts.csv"), await read("metrics.csv"), JSON.parse((await read("provenance.json")) ?? "null")];
      if (!rendered || !counts || !prov || !measured !== !metrics) {
        say(`expected rendered.csv, counts.csv${metrics ? ", metrics.csv" : ""} and provenance.json, got ${[rendered && "rendered.csv", counts && "counts.csv", measured && "metrics.csv", prov && "provenance.json"].filter(Boolean).join(", ") || "none"}`);
        continue;
      }
      const errors = parseCsv(rendered).filter((x) => x.result === "error");
      if (errors.length) say(`expected no error rows, got ${errors.length} (${errors[0].page} ${errors[0].family} ${errors[0].check}: ${errors[0].detail})`);
      problems.push(...compareCounts(wantCounts, parseCountsCsv(counts)).map((p) => `${metrics ? "" : "--no-metrics: "}${p}`));
      const threw = (prov.drawn?.uncounted ?? []).filter((u) => u.family);
      const outputs = JSON.stringify(["rendered.csv", "counts.csv", ...(metrics ? ["metrics.csv", "crops/"] : [])]);
      if (prov.schema !== 3 || JSON.stringify(prov.outputs) !== outputs) say(`expected provenance schema 3 with outputs ${outputs}, got schema ${prov.schema}, outputs ${JSON.stringify(prov.outputs)}`);
      if (prov.drawn?.rows !== wantCounts.length || prov.drawn?.families !== drawn.counted.length) say(`expected provenance drawn.rows ${wantCounts.length} and drawn.families ${drawn.counted.length}, got ${prov.drawn?.rows} and ${prov.drawn?.families}`);
      if (threw.length !== 6 || threw.some((u) => u.family !== thrower || !/^the selector threw: /.test(u.why))) say(`expected provenance drawn.uncounted to name ${thrower}'s selector at the six readings, got ${JSON.stringify(threw).slice(0, 300)}`);
      if (!/^\d+\.\d+\.\d+/.test(prov.environment?.browser?.build ?? "")) say(`expected provenance environment.browser.build, got ${JSON.stringify(prov.environment?.browser)}`);
      if (metrics) {
        problems.push(...compareMetrics(wantMetrics, parseMetricsCsv(measured)));
        problems.push(...await cropProblems(parseMetricsCsv(measured), join(out, "crops"), shownOf(prov)));
        const m = prov.metrics, f = prov.environment?.fonts;
        if (m?.rows !== wantMetrics.length || m?.tied_to_counts !== true || m?.content !== theme.content || m?.body_text !== theme.bodyText || m?.faults?.length !== 0 || m?.readings?.taken !== 6
          || !String(m?.labels?.from).endsWith("labels.yml") || m?.labels?.pages !== Object.keys(labels).length)
          say(`expected provenance metrics with rows ${wantMetrics.length}, tied to the counts, this theme's content and body text, no faults, 6 readings taken and the labels from selftest/labels.yml, got ${JSON.stringify(m)?.slice(0, 300)}`);
        if (!/^[0-9a-f]{64}$/.test(f?.fingerprint ?? "") || !f?.rendered?.length) say(`expected provenance environment.fonts with a fingerprint and the fonts the text rendered with, got ${JSON.stringify(f)?.slice(0, 200)}`);
      } else if (await access(join(out, "crops")).then(() => true, () => false)) say("expected no crops/ without metrics, and found one");
      else if (prov.metrics !== null || prov.environment?.fonts !== null) say(`expected provenance metrics and environment.fonts null, got ${JSON.stringify(prov.metrics)?.slice(0, 120)}, ${JSON.stringify(prov.environment?.fonts)?.slice(0, 80)}`);
    } finally {
      await removeTemp(out);
    }
  }
  console.log(`${problems.length ? "FAIL" : "ok  "} run.mjs's counts and metrics on the good site built for ${base}, at ${DRAWN_PAGE}: both written, the selector that threw recorded, exit 1; with --no-metrics the counts alone${problems.length ? `, ${problems.length} mismatch(es)` : ""}`);
  for (const p of problems) console.log(`       ${p}`);
  return problems;
}

// The unit cases, each value pinned here: the key's rules (visual.mjs's keyOf), the labels a page's source gives
// (labelsIn), the tie check's failure path (tieOf), the fingerprint, and the measures (measureDrawn, bodyText) on a
// small page of their own, with a stand-in theme. So a rule that changes is caught where no fixture page shows it.
const UNIT_PAGE = `<!doctype html><html><head><meta charset="utf-8"><style>
body{margin:0;font:16px sans-serif;color:#000000;background:#ffffff} .s{display:block;width:300px;height:40px}
.sr{position:absolute;width:1px;height:1px;overflow:hidden} .clip{position:absolute;clip:rect(1px,1px,1px,1px)}
.cp{display:inline-block;clip-path:inset(50%)} i-g{display:inline-block;color:#111111;font-size:20px;font-family:monospace} i-g::before{content:"x"}
</style></head><body>
<div class="s" id="tie"><span style="color:#111111">abcde</span><span style="color:#222222">fghij</span></div>
<div class="s" id="space"><span style="color:#111111">abcdefg</span><span style="color:#222222">a b c d e f</span><span style="color:#333333">\u200b\u200b\u200b\u200b\u200b\u200b\u200b\u200b</span></div>
<div class="s" id="hidden"><span style="color:#111111">abc</span><span style="display:none;color:#a00000">abcdefgh</span><span style="visibility:hidden;color:#a10000">abcdefgh</span><span style="opacity:0;color:#a20000">abcdefgh</span><span class="sr" style="color:#a30000">abcdefgh</span><span class="clip" style="color:#a40000">abcdefgh</span><span class="cp" style="color:#a50000">abcdefgh</span></div>
<div class="s" id="glyph"><i-g></i-g><i-g></i-g><i-g></i-g><span style="color:#222222">ab</span></div>
<div class="s" id="translucent"><span style="color:rgba(0,0,0,0.5)">abc</span></div>
<div class="s" id="size" style="font-size:16px;line-height:20px"><span style="font-size:20px;line-height:30px">abc</span></div>
<p><span id="inline">abc</span></p>
<div style="background:#000080"><div style="background:rgba(255,255,255,0.5)"><div class="s" id="bg"><span style="color:#ffffff">abc</span></div></div></div>
<div class="s n">one</div><div class="s n" style="display:none">two</div><div class="s n">three</div><div class="s n">four</div><div class="s n">five</div>
<div class="s" id="tie2"><span style="color:#111111;line-height:20px">abc</span><span style="color:#111111;line-height:30px">def</span></div>
<h2 class="s u-backref-s" style="font-size:16px;line-height:20px;color:#000000"><a class="toc-backref" href="#"><span class="section-number" style="line-height:30px">12.3. </span>A</a></h2>
<div class="s" id="colour"><span style="color:#111111">abcd</span><span style="color:#222222">efg</span><span style="color:#222222">hij</span></div>
<main id="u-root" style="width:600px"><p class="b" style="width:400px;font-size:17px;line-height:25px">first</p><p class="b" style="width:300px;font-size:13px">second</p></main>
<div id="box-label"><p class="s u-own">in a labelled box</p></div>
<div class="math" id="equation-q"><mjx-container class="u-mjx" jax="CHTML" display="true" style="display:block;height:20px">q</mjx-container></div>
<div id="q"><div><span class="katex-display u-katex" style="display:block;height:20px">q</span></div></div>
<ol><li class="myst-footnotes-item s" id="fn-note-1">a footnote</li></ol>
<div class="s" id="weight"><span style="color:#111111;font-weight:700">abc</span><span style="color:#111111;font-weight:400">defg</span><span style="color:#222222">hijklm</span></div>
<div id="frac" style="width:100.125px;height:20.5px">frac</div>
<div class="cell u-noinput s"><div class="cell_output"><div class="highlight"><pre>out()</pre></div></div></div>
<div id="u-cell" class="myst-jp-nb-block s"><div data-name="outputs-container"><div class="myst-code"><pre><code>out()</code></pre></div></div></div>
<div class="s" id="half"><span style="color:#111111">abc</span><span style="display:inline-block;clip-path:inset(50% 0 0 0);color:#a60000">abcdefgh</span></div>
<div class="s" id="gone"><span style="color:#111111">abc</span><span style="display:inline-block;clip-path:inset(0 0 100% 0);color:#a70000">abcdefgh</span><span style="position:fixed;clip:rect(1px,1px,1px,1px);color:#a80000">abcdefgh</span><span style="display:inline-block;clip-path:inset(0 50%);color:#a90000">abcdefgh</span></div>
<h2 class="s" id="most" style="font-size:16px;font-weight:400;color:#000000"><span class="section-number">2.</span>Lists of things</h2>
<h1 class="u-h1s"><span class="section-number">2. </span>Lists<a class="headerlink" href="#">#</a></h1><h1 class="u-h1s">2. Lists</h1><h1 class="u-h1s">1984 and other books</h1>
<h1 class="u-h1m">2<!-- -->. <!-- -->Lists<a class="select-none" aria-label="Link to this Section" href="#">¶</a></h1><h1 class="u-h1m">2. Lists</h1><h1 class="u-h1m">1984<!-- --> and <!-- -->other books</h1>
<h2 class="s u-short-s" style="font-size:16px;line-height:20px;color:#000000"><span class="section-number" style="line-height:30px">12.3. </span>A</h2>
<h2 class="s u-short-m" style="font-size:16px;color:#000000"><span class="mr-3 select-none" style="line-height:30px">12.3</span><span class="heading-text" style="line-height:20px">A</span></h2>
<div class="s" id="skip-in"><span class="u-skip"><b style="color:#111111">abcdefgh</b></span><span style="color:#222222">ab</span></div>
<div class="s" id="both"><i-g>abcdef</i-g></div>
<div class="s" id="secnum"><span class="section-number" style="color:#111111">abcdefgh</span><span style="color:#222222">ab</span></div>
<h2 class="s" id="selnest" style="font-size:16px;color:#000000"><span class="heading-text"><span class="select-none" style="color:#111111">abcdefgh</span>A</span></h2>
</body></html>`;
const UNIT_THEME = { content: "body", glyphs: "i-g", sourceOf: function sourceOf() { return {}; } };
const THROWING_THEME = { content: "body", glyphs: null, sourceOf: function sourceOf() { throw new Error("a source that throws, deliberately"); } };

async function unitChecks() {
  const problems = [];
  const eq = (what, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) problems.push(`${what}: expected ${JSON.stringify(want)}, got ${JSON.stringify(got)}`); };
  // the key's rules
  const L = labelSites(["Eq:Cagan_Demand"], () => ["equation-eq-cagan-demand"]);
  eq("key: TeX with its wrappers, spacing, \\tag, \\label and \\nonumber, as Sphinx writes it", surfaceKey({ tex: "\\begin{split}\\begin{aligned} ab \\,&= \\bar{c} \\\\ c &= d\\:e \\tag{1}\\label{eq:x}\\nonumber \\end{aligned}\\end{split}" }), "tex:be2a7fa15430");
  eq("key: the same TeX as mystmd writes it", surfaceKey({ tex: "\\begin{aligned} ab &= \\bar{c} \\\\\nc &= d~e \\end{aligned}" }), "tex:be2a7fa15430");
  eq("key: TeX without the line break is other TeX", surfaceKey({ tex: "ab &= \\bar{c} c &= de" }), "tex:dfc0b224d309");
  eq("key: code, its whitespace removed", [surfaceKey({ code: "import numpy as np\n  x = 1\n" }), surfaceKey({ code: "import numpy as np x=1" })], ["code:9b8d047c8724", "code:9b8d047c8724"]);
  eq("key: a heading, its whitespace removed and lower-cased", [surfaceKey({ heading: "Lists ab12c" }), surfaceKey({ heading: " LISTS  AB12C " })], ["heading:6aebc406e6d3", "heading:6aebc406e6d3"]);
  eq("key: a heading's inline maths, its TeX normalised as TeX is, and other than the same text", [surfaceKey({ heading: "Sums over \uE000x_i\\,\uE001" }), surfaceKey({ heading: "Sums over \uE000x_i\uE001" }), surfaceKey({ heading: "Sums over x_i" })], ["heading:29a94ab19d24", "heading:29a94ab19d24", "heading:6f33d42a3850"]);
  eq("key: a label: the source label its site's id stands for, and only an id one of the page's source labels takes", [surfaceKey({ label: "equation-eq-cagan-demand" }, L), surfaceKey({ label: "id1" }, L), surfaceKey({ label: "equation-eq-cagan-demand" })], ["label:5e77fb9063c8", "", ""]);
  eq("key: TeX before code, heading and label", surfaceKey({ tex: "x", code: "y", heading: "z", label: "equation-eq-cagan-demand" }, L), "tex:2d711642b726");
  eq("key: code before heading, and heading before label", [surfaceKey({ code: "y", heading: "z", label: "equation-eq-cagan-demand" }, L), surfaceKey({ heading: "z", label: "equation-eq-cagan-demand" }, L)], ["code:a1fce4363854", "heading:594e519ae499"]);
  eq("key: a source empty once normalised gives way to the next", [surfaceKey({ code: " \n ", label: "equation-eq-cagan-demand" }, L), surfaceKey({ tex: "\\, ~", heading: "Lists" })], ["label:5e77fb9063c8", "heading:4c14c4a453f9"]);
  // this theme's ids for a label, and an id two labels take: the same key on both stacks, and none where it is not sure
  // and a label either stack would give an id another label takes keys on neither: the same key, or none, on both
  const T = labelSites(["2d-plot", "Gr\u00f6\u00dfe", "10-step", "step", "a_b", "a-b", "Note_1", "eq:cagan_demand", "1st-order", "\u0141\u00f3d\u017a", "it's"], theme.labelIds);
  const ids = theme.side === "sphinx"
    ? ["d-plot", "grosze", "step", "10-step", "a-b", "note-1", "equation-eq-cagan-demand", "equation-1st-order", "lodz", "it-s"]
    : ["id-2d-plot", "gr-e", "step", "id-10-step", "a-b", "note_1", "eq-cagan-demand", "id-1st-order", "id-d", "its"];
  eq("labels: this theme's ids for a label with a leading digit, a non-ASCII letter, a footnote's, a display's, a stroked letter and an apostrophe, and none where either stack gives two labels one id",
    ids.map((id) => surfaceKey({ label: id }, T)),
    ["label:c6e87017b838", "label:d353a2671b67", "", "", "", "label:85e3ec00075a", "label:5e77fb9063c8", "label:1944e7a1f23c", "label:61b87354d033", "label:24ceef1cb6b0"]);
  // pairs of labels that one stack alone gives one id, by each of its rules (mystmd: the html id's dropped
  // characters, quotes, `id-`; Sphinx: make_id's digraphs, stroked letters, accents folded to ASCII, a display's
  // `equation-`): no id of either keys, on this stack too
  const U = labelSites(["Gr\u00f6\u00dfe", "Gr\u00fc\u00dfe", "gr-e", "it's", "its", "2d", "id-2d", "Ma\u00dfe", "masze", "\u0141a", "la", "caf\u00e9", "cafe", "x1", "equation-x1"], theme.labelIds);
  eq("labels: labels one stack alone gives one id key on neither stack", [...U.keys()], []);
  // and a display label with a leading digit, whose id is make_id of `equation-` and the label, not `equation-` and
  // make_id of the label (which would be another label's)
  const V = labelSites(["1st-order", "equation-st-order"], theme.labelIds);
  // a # inside a YAML value is the value's (a comment starts only after whitespace): `fig#1`, whose Sphinx id is
  // `fig-1`, as `(fig-1)=`'s is, so neither keys
  eq("labels: a YAML value: a bare one starting with # is a comment, a quoted one is a label, and a # inside a bare one is the label's",
    [...labelsIn(":::{figure} a.png\n---\nname: #x\n---\n:::\n:::{figure} b.png\n---\nname: \"#y\"\n---\n:::\n:::{figure} c.png\n---\nname: fig#1\n---\n:::\n")].sort(), ["#y", "fig#1"]);
  eq("fonts: HARNESS_FONT_WAIT sets the wait only to a finite number of ms in (0, 600000]", ["Infinity", String(2 ** 31), "1500", "0", "abc", undefined, "600000", "600001"].map(fontWait),
    [15000, 15000, 1500, 15000, 15000, 15000, 600000, 15000]);
  eq("load: HARNESS_LOAD_TIMEOUT sets a load's wait only to a finite number of ms in (0, 600000]", ["Infinity", "5000", "0", "abc", undefined, "600000", "600001"].map(loadTimeout),
    [60000, 5000, 60000, 60000, 60000, 600000, 60000]);
  // the wait for a list of font requests that grows while it is waited for (engine.mjs's settleGrowing): a request
  // the last answer led to, 100 ms on, is still waited for (its 250 ms pause; none, or one of 0 ms, misses it); a list
  // that never stops growing ends at the deadline, false; and a request that never settles makes it false there too
  const pauseMs = (ms) => new Promise((r) => setTimeout(r, ms));
  {
    const list = [], led = { settled: false };
    list.push(pauseMs(30).then(() => { setTimeout(() => list.push(pauseMs(10).then(() => { led.settled = true; })), 100); }));
    eq("fonts: the wait waits for a request the last answer led to, 100 ms on", { all: await settleGrowing(list, Date.now() + 2000), led: led.settled, requests: list.length }, { all: true, led: true, requests: 2 });
  }
  {
    const list = [Promise.resolve()], started = Date.now();
    const growing = Array.from({ length: 4 }, () => setInterval(() => list.push(Promise.resolve()), 0));
    const r = await Promise.race([settleGrowing(list, Date.now() + 300).then((all) => [all, Date.now() - started < 1500]), pauseMs(3000).then(() => "still waiting after 3 s")]);
    growing.forEach(clearInterval);
    eq("fonts: a wait whose list never stops growing ends at its deadline, false", r, [false, true]);
  }
  {
    const started = Date.now();
    eq("fonts: a wait with a request that never settles is false at its deadline", [await settleGrowing([new Promise(() => {})], Date.now() + 200), Date.now() - started < 1000], [false, true]);
  }
  // the ids each stack gives a label: docutils' make_id writes ø as o, drops trailing hyphens and folds compatibility
  // forms (NFKD: the ligature ﬁ, a superscript two); mystmd's identifier drops curly quotes as it does straight ones
  eq("labels: docutils' make_id: ø as o, trailing hyphens dropped, compatibility forms folded", [docutilsId("Søren"), docutilsId("Step 2!"), docutilsId("ﬁgure x²")], ["soren", "step-2", "figure-x2"]);
  eq("labels: mystmd's identifier drops curly quotes and straight ones", mystIdentifier("It’s “x” 'y'"), "its x y");
  // a directive's YAML options, read as YAML: a flow list is no label, a block scalar is its text, `name:fig` is no
  // key, and a block that is not YAML gives none
  eq("labels: a directive's YAML options as YAML reads them: a list, a block scalar, no space after the colon, not YAML",
    [optionLabels("label: [a]"), optionLabels("name: >-\n  fig-x\n"), optionLabels("name:fig"), optionLabels("label: [a\n  b: : :")], [[], ["fig-x"], [], []]);
  eq("labels: a directive's YAML options as written: a number is its digits, and a key written twice its last value",
    [optionLabels("name: 2023"), optionLabels("label: 1.50"), optionLabels("name: a\nname: b")], [["2023"], ["1.50"], ["b"]]);
  eq("crops: HARNESS_CROP_BUDGET sets the run's crop budget only to a finite number of ms in (0, 3600000]", ["Infinity", "1", "0", "abc", undefined, "3600000", "3600001"].map(cropBudget),
    [900000, 1, 900000, 900000, 900000, 3600000, 900000]);
  eq("the time limits: HARNESS_READING_LIMIT, HARNESS_RUN_LIMIT and HARNESS_JOB_LIMIT take a whole number of ms from 10000 to 2700000 in decimal digits alone (no hexadecimal, exponent, sign, space or point), and record a value refused",
    { reading: ["Infinity", "30000", "9999", "10000", "30000.5", "-5", "abc", undefined, "2700000", "2700001", "0x2710", "1e4", " 20000 ", "+20000", "20000.0", "020000"].map(readingLimit),
      run: ["1500000", "9999", "abc", undefined, "2700000", "2700001", "0x2710", "1e4"].map(runLimit),
      limits: timeLimits({ HARNESS_READING_LIMIT: "5000", HARNESS_RUN_LIMIT: "600000", HARNESS_JOB_LIMIT: " 60000" }) },
    { reading: [360000, 30000, 360000, 10000, 360000, 360000, 360000, 360000, 2700000, 360000, 360000, 360000, 360000, 360000, 360000, 20000],
      run: [1500000, 1500000, 1500000, 1500000, 2700000, 1500000, 1500000, 1500000],
      limits: { reading: { name: "HARNESS_READING_LIMIT", ms: 360000, refused: "5000" }, run: { name: "HARNESS_RUN_LIMIT", ms: 600000, refused: null }, job: { name: "HARNESS_JOB_LIMIT", ms: 2400000, refused: " 60000" } } });
  // the run's deadline: its own limit from its start, or the job's from the job's start (HARNESS_JOB_START), the nearer;
  // a job start that is not digits alone, or lies more than a minute ahead or 45 minutes back, refused
  {
    const t0 = 1_800_000_000_000;
    const d = (env) => { const x = runDeadline(t0, env, t0); return [x.at - t0, x.by, x.job.start === null ? null : x.job.start - t0, x.job.refused, x.words]; };
    eq("the run's deadline: the run's limit, or the job's from its start where that comes first, and a job start refused",
      [d({}), d({ HARNESS_JOB_START: String(t0 - 1_200_000) }), d({ HARNESS_JOB_START: String(t0 - 60_000) }), d({ HARNESS_JOB_START: String(t0 + 120_000) }),
        d({ HARNESS_JOB_START: String(t0 - 2_800_000) }), d({ HARNESS_JOB_START: "1.8e12" }), d({ HARNESS_JOB_START: String(t0), HARNESS_JOB_LIMIT: "10000", HARNESS_RUN_LIMIT: "20000" })],
      [[1500000, "run", null, null, "its 1500 s time limit (HARNESS_RUN_LIMIT)"], [1200000, "job", -1200000, null, "the job's 2400 s limit from its start (HARNESS_JOB_LIMIT)"],
        [1500000, "run", -60000, null, "its 1500 s time limit (HARNESS_RUN_LIMIT)"], [1500000, "run", null, String(t0 + 120_000), "its 1500 s time limit (HARNESS_RUN_LIMIT)"],
        [1500000, "run", null, String(t0 - 2_800_000), "its 1500 s time limit (HARNESS_RUN_LIMIT)"], [1500000, "run", null, "1.8e12", "its 1500 s time limit (HARNESS_RUN_LIMIT)"],
        [10000, "job", 0, null, "the job's 10 s limit from its start (HARNESS_JOB_LIMIT)"]]);
  }
  await limitUnits(eq);
  eq("labels: a page's directives' YAML options, read as YAML",
    [...labelsIn(":::{figure} a.png\n---\nlabel: [a]\n---\n:::\n:::{figure} b.png\n---\nname: >-\n  fig-x\n---\n:::\n:::{figure} c.png\n---\nname:fig\n---\n:::\n")], ["fig-x"]);
  const W = labelSites([...labelsIn(":::{figure} a.png\n---\nname: fig#1\n---\n:::\n(fig-1)=\n## Head\n")], theme.labelIds);
  eq("labels: a YAML value with a # in it is read whole, and the label it shares an id with keys on neither stack", [...W.keys()], []);
  eq("labels: a display label with a leading digit takes no other label's id", [...new Set(V.values())].sort(), ["1st-order", "equation-st-order"]);
  eq("labels: a MyST page's targets, :label: and :name:, a directive's YAML options, equation labels, \\label and footnotes, not its front matter",
    [...labelsIn("---\nkernelspec:\n  name: python3\n---\n(Sec_One)=\n# Head\n:label: Short_Path_Ex1\n:name: \"flow_fig\"\n$$\nx \\label{a:y0}\n$$ (eq:cagan_demand)\n[^footnote-1]: x\nnot a (label)= here\n"
      + "```{code-cell} ipython3\n---\nmystnb:\n  figure:\n    name: fig-random-walk\ntags: [hide-input]\n---\nx = 1\n```\n:::{figure} a.png\n---\nname: \"fig-b\"\n---\n:::\n"
      + ":::{figure} c.png\r\n---\r\nname: fig-c  # a comment\r\n---\r\n:::\r\n")].sort(),
    ["Sec_One", "Short_Path_Ex1", "a:y0", "eq:cagan_demand", "fig-b", "fig-c", "fig-random-walk", "flow_fig", "footnote-1"]);
  // a page's source: missing, or there and unreadable
  const src = await tempDir("src");
  try {
    await writeFile(join(src, "a.md"), "(top)=\n# A\n");
    await mkdir(join(src, "b.md"));
    const got = await sourceLabels(src, ["a", "b", "c"]);
    eq("labels: a source that is missing, and one that is there and cannot be read", { labels: got.labels, missing: got.missing, unreadable: got.unreadable.map((u) => [u.page, /EISDIR|directory/i.test(u.why)]) },
      { labels: { a: ["top"], b: [], c: [] }, missing: ["c"], unreadable: [["b", true]] });
  } finally {
    await removeTemp(src);
  }
  // the tie check, holding and failing
  const c = (family, shown) => ({ page: "p", family, viewport: "desktop", scheme: "light", drawn: shown, shown });
  const m = (family, n) => ({ page: "p", family, viewport: "desktop", scheme: "light", n });
  eq("tie: rows that number each reading's shown", tieOf([c("f", 2), c("g", "")], [m("f", 1), m("f", 2)]), { ok: true, readings: 1, surfaces: 2, off: [] });
  eq("tie: too few rows, rows for a reading not counted, rows for no count", tieOf([c("f", 2), c("g", "")], [m("f", 1), m("g", 1), m("h", 1)]),
    { ok: false, readings: 1, surfaces: 2, off: ["p|f|desktop|light: 1 rows, shown 2", "p|g|desktop|light: 1 rows, shown empty", "p|h|desktop|light: 1 rows, and no count"] });
  // the fingerprint, and each of its three parts in it
  const R = new Set(["F (F-Regular), web"]), F = new Set(["fonts/a.woff2"]), I = ["DejaVu Sans: style=Book fontversion=1 file=/x.ttf"];
  eq("fingerprint: the installed fonts, the font files and the rendered fonts", [fingerprint(R, F, I), fingerprint(R, new Set(), I), fingerprint(R, F, []), fingerprint(new Set(), F, I)],
    ["c41673c74de7fcaeb5cbe6bf963afc37aab9216358aa61e1c49f43245b4b998e", "064f7ba8039d40c738238b8eb5c858f0b80e3f030c7914f96a4ed6d4498aaf63",
      "051b0140ed88dcd2eb8f510984383a9291f3190b89e185140cdcd6aef5901c84", "964ba3f3156ac910583b5c393d4d304b17bacc6fbfd43bd5797ed951f4a433e9"]);
  // the writer's rules: a value that is not one its column takes is written empty, and a problem, never a throw
  const row = { page: "p", family: "f", viewport: "desktop", scheme: "light", n: 1, key: "", width: 10, height: 5, column: "", overflow: -1, text: "x-odd.tag_1",
    font_size: 16, line_height: "", body_font_size: "", body_line_height: "", colour: "#000000", background: "#ffffff", contrast: "21.00" };
  const clean = sanitiseMetricRows([row, { ...row, n: 2, overflow: 0, font_size: "abc" }, { ...row, n: 3, overflow: 0, text: "", font_size: "", colour: "", background: "", contrast: "", line_height: 20 }]);
  eq("writer: a value its column does not take is written empty and named; an odd tag is a tag",
    { rows: clean.rows.map((x) => [x.overflow, x.text, x.font_size, x.line_height]), problems: clean.problems.map((x) => [x.n, /overflow|font_size|line_height/.exec(x.why)?.[0]]) },
    { rows: [["", "x-odd.tag_1", 16, ""], [0, "", "", ""], [0, "", "", ""]], problems: [[1, "overflow"], [2, "font_size"], [3, "line_height"]] });
  const crops = sanitiseMetricRows([{ ...row, n: 4, overflow: 0, crop: "f/p-desktop-light-4.png", sha256: "" }, { ...row, n: 5, overflow: 0, crop: "../x.png", sha256: "a".repeat(64) }, { ...row, n: 6, overflow: 0, crop: "f/p-desktop-light-6.png", sha256: "b".repeat(64) }]);
  eq("writer: a crop and its SHA-256 both or neither, and only a path the rule takes",
    { rows: crops.rows.map((x) => [x.crop, x.sha256.slice(0, 1)]), problems: crops.problems.map((x) => [x.n, /crop, sha256 taken in part/.test(x.why)]) },
    { rows: [["", ""], ["", ""], ["f/p-desktop-light-6.png", "b"]], problems: [[4, true], [5, true]] });
  // the measures, on a page of their own
  const browser = await chromium.launch(process.env.HARNESS_CHROMIUM ? { executablePath: process.env.HARNESS_CHROMIUM } : {});
  try {
    const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
    await page.setContent(UNIT_PAGE);
    const one = async (sel, t = UNIT_THEME) => (await measureDrawn(page, sel, t)).surfaces[0];
    const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, o?.[k]]));
    eq("measure: two styles with as many characters: the first", pick(await one("#tie"), ["text", "colour"]), { text: "span", colour: "#111111" });
    eq("measure: whitespace and zero-width characters not counted", pick(await one("#space"), ["colour"]), { colour: "#111111" });
    eq("measure: hidden text left out (display, visibility, opacity, a 1px box, a clip, a clip-path)", pick(await one("#hidden"), ["colour"]), { colour: "#111111" });
    eq("measure: glyphs drawn as ::before content (the theme's glyphs), with no line height", pick(await one("#glyph"), ["text", "font_size", "line_height", "colour"]), { text: "i-g", font_size: 20, line_height: "", colour: "#111111" });
    eq("measure: a translucent text colour, composited over its background", pick(await one("#translucent"), ["colour", "background", "contrast"]), { colour: "#808080", background: "#ffffff", contrast: "3.95" });
    eq("measure: the dominant text's size and line height, not the surface's", pick(await one("#size"), ["font_size", "line_height"]), { font_size: 20, line_height: 30 });
    eq("measure: an inline box has no overflow to read", pick(await one("#inline"), ["overflow"]), { overflow: "" });
    eq("measure: translucent backgrounds composited in order over the first opaque one", pick(await one("#bg"), ["colour", "background", "contrast"]), { colour: "#ffffff", background: "#8080c0", contrast: "3.64" });
    const n = await measureDrawn(page, ".n", UNIT_THEME);
    eq("measure: n is the place among the drawn matches, and only the shown are measured", { drawn: n.drawn, shown: n.shown, n: n.surfaces.map((x) => x.n) }, { drawn: 5, shown: 4, n: [1, 3, 4, 5] });
    eq("body text: the first shown match, its width the column", await bodyText(page, { content: "#u-root", bodyText: "p.b" }), { body_font_size: 17, body_line_height: 25, column: 400 });
    // the theme's own label sites, on markup in its own form
    const label = async (sel) => (await measureDrawn(page, sel, theme)).surfaces[0]?.source?.label ?? null;
    eq("theme: a surface with no id of its own takes no label from the box round it", await label(".u-own"), null);
    if (theme.side === "sphinx") eq("theme: a display's label is on its div.math", await label(".u-mjx"), "equation-q");
    else {
      eq("theme: a display's label is on the block mystmd draws round it", await label(".u-katex"), "q");
      eq("theme: a footnote's label, without the fn- mystmd writes before it", await label("#fn-note-1"), "note-1");
    }
    eq("measure: a style is its colour, size, family and weight", [pick(await one("#weight"), ["colour"]), pick(await one("#colour"), ["colour"])], [{ colour: "#222222" }, { colour: "#222222" }]);
    eq("measure: a clip-path's four insets: half left is shown, none left is hidden, as is a fixed box clipped to nothing", [pick(await one("#half"), ["colour"]), pick(await one("#gone"), ["colour"])], [{ colour: "#a60000" }, { colour: "#111111" }]);
    eq("measure: the dominant text read on the element that draws the most of it, not its section number", pick(await one("#most"), ["text"]), { text: "h2" });
    eq("measure: two elements that draw as much of the dominant text: the first", pick(await one("#tie2"), ["line_height"]), { line_height: 20 });
    if (theme.side === "sphinx") eq("theme: a heading's number inside its table-of-contents back-link is left out too", pick(await one(".u-backref-s", theme), ["text", "line_height"]), { text: "a", line_height: 20 });
    const titles = (await measureDrawn(page, theme.side === "sphinx" ? ".u-h1s" : ".u-h1m", theme)).surfaces.map((x) => x.source?.heading?.trim());
    eq("theme: a title's number the build wrote is not its text, and one its author wrote is", titles, ["Lists", "2. Lists", "1984 and other books"]);
    eq("theme: a heading reads as its own text, however short beside its number", pick(await one(theme.side === "sphinx" ? ".u-short-s" : ".u-short-m", theme), ["text", "line_height"]),
      { text: theme.side === "sphinx" ? "h2" : "span", line_height: 20 });
    eq("measure: lengths to 1/100 px", pick(await one("#frac"), ["width", "height"]), { width: 100.13, height: 20.5 });
    eq("measure: text inside an element textSkip names is left out, not only the element's own", pick(await one("#skip-in", { ...UNIT_THEME, textSkip: "span.u-skip" }), ["colour"]), { colour: "#222222" });
    eq("measure: an element's text and its ::before glyphs are counted apart: the text, the larger, has a line height", pick(await one("#both"), ["text", "line_height"]), { text: "i-g", line_height: "normal" });
    eq("theme: a section number outside a heading is text like any other, as is a heading's .select-none that is not its own number",
      [pick(await one("#secnum", theme), ["colour"]), pick(await one("#selnest", theme), ["colour"])], [{ colour: "#111111" }, { colour: "#111111" }]);
    let badGlyphs = null;
    try { badGlyphs = await one("#tie", { content: "body", glyphs: ":::", sourceOf: function sourceOf() { return {}; } }); } catch (e) { badGlyphs = { threw: oneLine(e.message, 80) }; }
    eq("measure: measures that throw keep the surface, with the fault, and no measures", { n: badGlyphs?.n, fault: !!badGlyphs?.fault, width: badGlyphs?.width ?? null, threw: badGlyphs?.threw ?? null }, { n: 1, fault: true, width: null, threw: null });
    eq("theme: a cell with no input has no code, not its output's", (await measureDrawn(page, theme.side === "sphinx" ? ".u-noinput" : "#u-cell", theme)).surfaces[0]?.source?.code ?? null, null);
    // the fonts a glyph's ::before draws in are read with the text's
    const fontsPage = await browser.newPage();
    await fontsPage.setContent(UNIT_PAGE);
    await measureDrawn(fontsPage, "#tie", UNIT_THEME);
    const textFonts = await renderedFonts(fontsPage);
    await measureDrawn(fontsPage, "#glyph", UNIT_THEME);
    const withGlyphs = await renderedFonts(fontsPage);
    eq("fonts: the ones a glyph's ::before is drawn in are read", [...withGlyphs].some((f) => !textFonts.has(f)), true);
    await fontsPage.close();
    // the maths engines: MathJax's version, and KaTeX's from its stylesheet
    const engines = await browser.newPage();
    await engines.setContent(`<style>.katex .katex-version::after{content:"0.16.33"}</style><script>window.MathJax = { version: "3.2.2" };</script>`);
    const plain = await browser.newPage();
    eq("maths: the engines' versions, and none where there is none", [await mathsEngines(engines), await mathsEngines(plain)], [{ mathjax: "3.2.2", katex: "0.16.33" }, { mathjax: null, katex: null }]);
    await engines.close();
    await plain.close();
    const thrown = await one("#tie", THROWING_THEME);
    eq("measure: a source that throws keeps the measures, and says so", { keyFault: /deliberately/.test(thrown?.keyFault ?? ""), text: thrown?.text }, { keyFault: true, text: "span" });
    // a drawn selector's {in}: the text tested is that of the element's first `in` descendant (none: not counted), not
    // its own; without `in`, its own (mystmd's exercise and proof families count by their header)
    const within = await browser.newPage();
    await within.setContent(`<div class="x"><b class="h">Solution 1</b> its text</div><div class="x">Solution text <b class="h">Exercise 2</b></div><div class="x">Solution, and no header</div><div class="x"><i>first</i> <b class="h">Solution 3</b></div><div class="x" style="display:none"><b class="h">Solution 4</b></div>`);
    eq("drawn: {select, in, text} tests the first `in` descendant's text, and {select, text} the element's own", [await countDrawn(within, { select: ".x", in: ".h", text: "^Solution\\b" }), await countDrawn(within, { select: ".x", text: "^Solution\\b" })],
      [{ drawn: 3, shown: 2 }, { drawn: 4, shown: 3 }]);
    await within.close();
    // settling's waits end at their bounds: a page whose web font never comes keeps document.fonts.ready pending, and
    // settling goes on without it (the mystmd_native stall of 2026-11-29 may have been such a wait)
    const held = await browser.newPage();
    await held.route("**/u-settle.woff2", () => {});
    await held.setContent(`<style>@font-face{font-family:USettle;src:url(https://u.invalid/u-settle.woff2)}</style><p style="font-family:USettle">a font whose bytes never come</p>`, { waitUntil: "domcontentloaded" });
    const settleStart = Date.now();
    // each wait raced against a timer of the self-test's own, so a wait with no bound fails here rather than hangs
    const atMost = (p, ms, what) => Promise.race([p, new Promise((r) => setTimeout(() => r(what), ms))]);
    const settled = await atMost(settleBase(held, { idle: 300, fonts: 500, stable: 2000 }).then(() => "settled"), 8000, "still settling after 8 s");
    const ready = await atMost(readyWithin(held, () => document.fonts.ready, 300), 3000, "still waiting after 3 s");
    eq("settling: document.fonts.ready waited for its bound at most, and settling goes on", { settled, ready, quick: Date.now() - settleStart < 6000 },
      { settled: "settled", ready: false, quick: true });
    await held.close();
    await cropUnits(browser, eq);
  } finally {
    await browser.close();
  }
  console.log(`${problems.length ? "FAIL" : "ok  "} the unit cases: the key's rules, the source labels, the tie check, the fingerprint and the measures${problems.length ? `, ${problems.length} mismatch(es)` : ""}`);
  for (const p of problems) console.log(`       ${p}`);
  return problems;
}

// The time limits' own rules, with stand-in browsers (a launch that takes as long as it is told, a browser that
// disconnects when told), so each holds exactly and at once: a reading given up (limited) keeps its step and no
// context, and its body stops at its next step; a reading whose browser disconnects stops then, not at its limit; a
// reading about to start waits for a relaunch under way, and a browser found disconnected is relaunched first; only
// readings on the current browser count towards two in a row, and a replaced browser is closed once its last reading
// ends; no relaunch starts past the deadline, and one waits no longer than the time left; a reading that waited for a
// relaunch starts only with time left after it; and the metrics breaker opens on its second page reading given up in
// a step only the metrics need, and on nothing else.
function standIn(name) {
  const once = new Map();
  return {
    name, connected: true, closed: false, listeners: () => once.size,
    isConnected() { return this.connected; },
    once(event, f) { if (event === "disconnected") once.set(f, true); },
    off(event, f) { once.delete(f); },
    kill() { this.connected = false; for (const f of [...once.keys()]) { once.delete(f); f(); } },
    async close() { this.closed = true; if (this.connected) this.kill(); },
    version() { return "0.0.0"; },
  };
}
/** A stand-in launch: the nth browser comes after delays[n] ms, or the launch fails at its timeout where that is sooner. */
function standInLaunch(delays = []) {
  const made = [], timeouts = [];
  const launch = (timeout) => {
    const x = standIn(`b${timeouts.length + 1}`), delay = delays[timeouts.length] ?? 0;
    timeouts.push(timeout);
    return new Promise((ok, fail) => (delay > timeout ? setTimeout(() => fail(new Error(`Timeout ${timeout}ms exceeded`)), timeout) : setTimeout(() => { made.push(x); ok(x); }, delay)));
  };
  return { launch, made, timeouts };
}
async function limitUnits(eq) {
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  const never = () => new Promise(() => {});
  {
    let aborted = null, after = null;
    const r = await limited(300, false, async (state) => { const at = stepper(state); await pause(600); aborted = state.signal.aborted; try { at("next"); after = "went on"; } catch (e) { after = e.message; } },
      (state, why) => ({ step: state.step, why }));
    await pause(500);
    eq("limits: a reading past its limit before its context opened is given up in its step, with no context (closed null), and its body, told it was given up, stops at its next step",
      { cause: r.givenUp?.cause, step: r.givenUp?.step, closed: r.givenUp?.closed, settled: r.result?.step, why: r.givenUp?.why, aborted, after },
      { cause: "reading limit", step: "opening its browser context", closed: null, settled: "opening its browser context", why: "the reading did not finish in 0.3 s, its time limit (HARNESS_READING_LIMIT), while opening its browser context", aborted: true, after: "the reading was given up" });
  }
  {
    const x = standIn("x"), t = Date.now();
    setTimeout(() => x.kill(), 100);
    const r = await limited(5000, false, never, (state, why) => why, { browser: x });
    const y = standIn("y"), t2 = Date.now();
    y.kill();
    const r2 = await limited(5000, false, never, (state, why) => why, { browser: y });
    const z = standIn("z");
    await limited(5000, false, async () => "done", () => null, { browser: z });
    eq("limits: a reading whose browser disconnects, or had disconnected, stops then, not at its limit, and a reading that ends leaves no listener on its browser",
      { cause: r.givenUp?.cause, why: r.givenUp?.why, quick: Date.now() - t < 2000, cause2: r2.givenUp?.cause, quick2: Date.now() - t2 < 1000, listeners: z.listeners() },
      { cause: "error", why: "the reading stopped (the browser disconnected) while opening its browser context", quick: true, cause2: "error", quick2: true, listeners: 0 });
  }
  {
    const L = standInLaunch([0, 200]), b = browsers(L.launch);
    await b.first();
    const b1 = await b.get();
    b1.kill();
    const relaunch = b.after(b1, { cause: "error" });
    const next = await b.get();
    await relaunch;
    eq("limits: a reading about to start waits for a relaunch under way, and gets its browser", { next: next?.name, relaunches: b.relaunches.map((x) => x.why), closed: b1.closed },
      { next: "b2", relaunches: ["the browser disconnected (it crashed or was closed)"], closed: true });
    await b.close();
  }
  {
    const L = standInLaunch([0, 50]), b = browsers(L.launch);
    await b.first();
    L.made[0].kill();
    const got = await b.get();
    eq("limits: a browser found disconnected as a reading is about to start is relaunched first", { got: got?.name, relaunches: b.relaunches.length, closed: L.made[0].closed }, { got: "b2", relaunches: 1, closed: true });
    await b.close();
  }
  {
    const L = standInLaunch([0, 0, 0]), b = browsers(L.launch);
    await b.first();
    const r1 = await b.get(), r2 = await b.get();
    await b.after(r1, { cause: "reading limit", closed: false });
    const openWhileUsed = !r1.closed;
    await b.after(r2, { cause: "reading limit", closed: true });
    const closedAfter = r1.closed;
    const r3 = await b.get();
    await b.after(r3, { cause: "reading limit", closed: true });
    const r4 = await b.get();
    await b.after(r4, { cause: "reading limit", closed: true });
    eq("limits: a reading on a browser already replaced neither relaunches nor counts towards two in a row, and the replaced browser is closed once its last reading ends",
      { relaunches: b.relaunches.map((x) => x.why), openWhileUsed, closedAfter, r3: r3.name, r4: r4.name },
      { relaunches: ["a reading's browser context did not close in 10 s (the browser stopped answering)", "two readings in a row were given up at their time limit"], openWhileUsed: true, closedAfter: true, r3: "b2", r4: "b2" });
    await b.close();
  }
  {
    // a browser that does not open a reading's context or page in 30 s has stopped answering: the reading stops on it,
    // and the browser is relaunched
    const r = await limited(5000, false, async () => { throw new Unanswered("page"); }, (state, why) => why);
    const L = standInLaunch([0, 0]), b = browsers(L.launch);
    await b.first();
    const x = await b.get();
    await b.after(x, r.givenUp);
    eq("limits: a browser that did not open a reading's page in 30 s: the reading stops on it, and the browser is relaunched",
      { cause: r.givenUp?.cause, unanswered: r.givenUp?.unanswered, why: r.givenUp?.why, relaunches: b.relaunches.map((y) => y.why), closed: x.closed },
      { cause: "error", unanswered: "page", why: "the reading stopped (the browser did not open the reading's page in 30 s) while opening its browser context", relaunches: ["the browser did not open a reading's page in 30 s (it stopped answering)"], closed: true });
    await b.close();
  }
  {
    const L = standInLaunch([0]), b = browsers(L.launch, { deadline: Date.now() + 100 });
    await b.first();
    await pause(150);
    L.made[0].kill();
    const got = await b.get();
    // and no first browser once the deadline has passed
    const L0 = standInLaunch([0]), b0 = browsers(L0.launch, { deadline: Date.now() - 1 });
    await b0.first();
    const none = { got: await b0.get(), launches: L0.timeouts.length, broken: b0.broken };
    const L2 = standInLaunch([0, 5000]), b2 = browsers(L2.launch, { deadline: Date.now() + 300 });
    await b2.first();
    L2.made[0].kill();
    const t = Date.now();
    const got2 = await b2.get();
    eq("limits: no relaunch past the deadline, no first launch either, and a relaunch waits no longer than the time left to it",
      { none, got, launches: L.timeouts.length, got2, bounded: L2.timeouts[1] > 0 && L2.timeouts[1] <= 300, quick: Date.now() - t < 1500, broken: /^the browser could not be relaunched: Timeout/.test(b2.broken ?? "") },
      { none: { got: null, launches: 0, broken: null }, got: null, launches: 1, got2: null, bounded: true, quick: true, broken: true });
    await b.close();
    await b2.close();
  }
  {
    const L = standInLaunch([0, 5000]), deadline = Date.now() + 300, b = browsers(L.launch, { deadline });
    await b.first();
    const R = readings({ b, deadline, words: "its test deadline" });
    L.made[0].kill();
    let ran = false;
    const t = Date.now();
    const rows = await R.reading({ page: "p", family: "page", viewport: "desktop", scheme: "light" }, "p", async () => { ran = true; return []; }, () => [], (why) => [why]);
    eq("limits: a reading that waited for a relaunch takes the time left after the wait, and with none left is not started, naming the deadline",
      { ran, rows, notStarted: R.notStarted.map((x) => x.why), quick: Date.now() - t < 1500 },
      { ran: false, rows: ["not run: the run had reached its test deadline before this reading began"], notStarted: ["not run: the run had reached its test deadline before this reading began"], quick: true });
    await b.close();
  }
  {
    const L = standInLaunch([0, 0, 0, 0]), b = browsers(L.launch);
    await b.first();
    const breaker = { threshold: 2, trippedBy: [], opened: null, skipped: [] };
    const R = readings({ b, readingLimit: 150, breaker });
    const hold = (step) => async (browser, state) => { state.step = step; await never(); };
    const page = (v) => ({ page: "p", family: "page", viewport: v, scheme: "light" });
    const settle = () => ({ rows: [] });
    await R.reading({ page: "p", family: "f", viewport: "desktop", scheme: "light" }, "f", hold("reading the fonts"), settle, () => []);
    await R.reading(page("desktop"), "p1", hold("counting code-cell"), settle, () => []);
    await R.reading(page("tablet"), "p2", hold("reading the fonts"), settle, () => []);
    const one = breaker.opened;
    await R.reading(page("phone"), "p3", hold("taking the crops"), settle, () => []);
    const opened = breaker.opened;
    await R.reading({ ...page("phone"), scheme: "dark" }, "p4", hold("reading the body text"), settle, () => []);
    eq("limits: the metrics breaker opens on the second page reading given up at its limit in a step only the metrics need, not on a feature's or a count's, and records only the readings that opened it",
      { one, opened: /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(breaker.opened ?? ""), same: breaker.opened === opened, tripped: breaker.trippedBy.map((x) => `${x.viewport} ${x.step}`), givenUp: R.givenUp.length },
      { one: null, opened: true, same: true, tripped: ["tablet reading the fonts", "phone taking the crops"], givenUp: 5 });
    await b.close();
  }
}

// The crops' own rules, on a page of their own: a fixed header outside the content, with a child that sets its own
// visibility, and a "↑ Top" bar fixed inside it lie across a surface taller than the window (a control shot without the
// style shows the header); a fixed box holding a surface stays for that surface's shot alone; an element two families
// select, with a sticky element inside it that the content keeps; an element whose visible text is build-varying; a
// family whose id is no path's; an element animated without end (animations disabled: drawn as it is without them); a
// surface an ancestor caps (its crop the part shown); one an ancestor clips whole (left out); and the build_info page. Then a content root inside a sticky
// wrapper, a web font held back (no crop, one problem, quickly), a shot that times out (the reading's crops stop), and a
// run whose crop budget is spent; and the path, the PNG size, the digest and the clearing of an earlier run's crops.
const CROP_PAGE = `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;font:16px sans-serif;background:#ffffff}
.c{display:block;width:300px;height:40px;background:#eeeeee} @keyframes u-flash{from{background:#ff00ff}to{background:#ff00ff}}</style></head><body>
<div style="position:fixed;top:0;left:0;right:0;height:48px;background:#ff00ff;z-index:10"><span style="visibility:visible;position:absolute;top:0;left:0;width:200px;height:48px;background:#ff00ff">a child that sets its own visibility</span></div>
<main id="u-crop-root"><div class="c u-tall" style="height:1500px">tall</div><div class="c u-shared">shared<span style="position:sticky;top:0;display:inline-block;width:20px;height:20px;background:#00ff00"></span></div>
<div class="c u-vol">CPU times: user 1 ms<br>Wall time: 2 ms</div><div class="c u-fold"><details><summary>fold</summary>Wall time: 3 ms</details></div>
<div class="c u-bad">a family whose id is no path's</div>
<div style="position:sticky;top:0;height:10px;background:#00ff00" class="c u-sticky"></div>
<div style="position:fixed;bottom:0;left:0;right:0;height:30px;background:#ff00ff;z-index:10">↑ Top, a bar fixed inside the content</div>
<div style="position:fixed;top:300px;left:100px;width:100px;height:40px;z-index:5"><div class="c u-infixed" style="width:100px;background:#0000ff">a surface in a fixed box</div></div>
<div class="c u-anim" style="animation:u-flash 1s infinite">animated without end</div>
<div style="max-height:30px;overflow:hidden"><div class="c u-capped" style="height:200px">capped</div></div>
<div style="max-height:0;overflow:hidden"><div class="c u-gone">clipped whole</div></div>
<div style="contain:paint;height:25px"><div class="c u-paint" style="height:100px">painted inside a box that contains its paint</div></div>
<div style="overflow:hidden;max-height:40px;border:10px solid #000000"><div class="c u-border" style="height:200px">clipped by a bordered box, at its padding box</div></div></main></body></html>`;
// a decoded PNG's pixels of one colour, to within 4 levels
const pixels = (png, [r, g, b]) => { let n = 0; for (let i = 0; i < png.data.length; i += png.channels) if (Math.abs(png.data[i] - r) <= 4 && Math.abs(png.data[i + 1] - g) <= 4 && Math.abs(png.data[i + 2] - b) <= 4) n++; return n; };
async function cropUnits(browser, eq) {
  const where = { page: "u", viewport: "desktop", scheme: "light" };
  eq("crops: a crop's path", cropPath("code-cell", { page: "code_cells", viewport: "phone", scheme: "dark" }, 3), "code-cell/code_cells-phone-dark-3.png");
  eq("crops: a PNG's size from its header, and none for what is not a PNG", [pngSize(Buffer.from("89504e470d0a1a0a0000000d49484452000003200000004b0806000000", "hex")), pngSize(Buffer.from("not a png at all, not at all"))], [{ width: 800, height: 75 }, null]);
  const pair = [{ path: "b/p-desktop-light-1.png", sha256: "1".repeat(64) }, { path: "a/p-desktop-dark-2.png", sha256: "2".repeat(64) }];
  eq("crops: the digest, in any order", [cropDigest(pair), cropDigest([...pair].reverse())], Array(2).fill("49981ec311849f3e78b9b7b0d7a5eeba322b94eed35b10b2c8a338bf7cc2b702"));
  const work = await tempDir("cropunit");
  // the plan of a page's surfaces: each family's selector's rows, with their elements
  const planOf = async (page, families) => {
    const plan = [];
    for (const [family, sel] of families) for (const sf of (await measureDrawn(page, sel, UNIT_THEME)).surfaces) plan.push({ row: metricRow(where, family, sf, null, new Map()), el: sf.el });
    return plan;
  };
  try {
    // an earlier run's crops cleared: only files named as crops are, in directories named as families
    const old = join(work, "old");
    for (const f of ["code-cell/p-desktop-light-1.png", "code-cell/notes.txt", "Odd_Family/p-desktop-light-1.png", "cell-output/p-wide-light-1.png", "heading-h1/p-tablet-dark-2.png"]) {
      await mkdir(join(old, dirname(f)), { recursive: true });
      await writeFile(join(old, f), "x");
    }
    await clearCrops(old);
    eq("crops: an earlier run's crops cleared, and nothing else", (await readdir(old, { recursive: true })).map((f) => f.split(sep).join("/")).sort(),
      ["Odd_Family", "Odd_Family/p-desktop-light-1.png", "cell-output", "cell-output/p-wide-light-1.png", "code-cell", "code-cell/notes.txt"]);
    await clearCrops(join(work, "none"));
    const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
    await page.setContent(CROP_PAGE);
    const plan = await planOf(page, [["tall", ".u-tall"], ["first", ".u-shared"], ["vol", ".u-vol"], ["second", ".u-shared"], ["fold", ".u-fold"], ["Bad_Id", ".u-bad"], ["infixed", ".u-infixed"], ["anim", ".u-anim"], ["capped", ".u-capped"], ["gone", ".u-gone"], ["paint", ".u-paint"], ["border", ".u-border"]]);
    const dir = join(work, "crops");
    const got = await cropReading(page, { plan, where, content: "#u-crop-root", dir });
    const crop = (f) => `${f}/u-desktop-light-1.png`;
    eq("crops: one file per element (shared under the first family), a build-varying one left out, folded text not read, a refused family id, a capped surface's shown part, one clipped whole left out, and the parts a box that contains its paint and a bordered box (at its padding box) show",
      { files: got.files.map((f) => f.path), rows: plan.map((p) => `${p.row.family} ${p.row.crop}`), excluded: got.excluded.map((x) => `${x.family} ${x.why}`), faults: got.faults.map((f) => `${f.family} ${/refused/.test(f.why)}`),
        clipped: got.files.filter((f) => f.shown).map((f) => `${f.path} ${f.box} ${f.shown}`) },
      { files: ["tall", "first", "fold", "infixed", "anim", "capped", "paint", "border"].map(crop),
        rows: ["tall", "first", "vol", "second", "fold", "Bad_Id", "infixed", "anim", "capped", "gone", "paint", "border"].map((f) => `${f} ${{ vol: "", Bad_Id: "", gone: "", second: crop("first") }[f] ?? crop(f)}`),
        excluded: ["vol volatile: Wall time:", "gone clipped whole: its ancestors show none of it"], faults: ["Bad_Id true"],
        clipped: [`${crop("capped")} 300x200 300x30`, `${crop("paint")} 300x100 300x25`, `${crop("border")} 300x200 300x40`] });
    // a crop not where it should be is a mismatch, never a crash
    const decoded = async (f, at = dir) => { try { return decodePng(await readFile(join(at, f))); } catch { return null; } };
    const tall = await readFile(join(dir, crop("tall"))).catch(() => null), tallPng = await decoded(crop("tall"));
    const control = await page.locator(".u-tall").screenshot(CROP_SHOT);
    eq("crops: the tall surface's crop is its box, with no pixel of the chrome, fixed outside the content or inside it, nor of a fixed box holding another surface; a shot without the style shows the header",
      { size: tall && pngSize(tall), header: tallPng && headerPixels(tallPng), blue: tallPng && pixels(tallPng, [0, 0, 255]), control: headerPixels(decodePng(control)) > 0, sha: !!tall && plan[0].row.sha256 === createHash("sha256").update(tall).digest("hex") },
      { size: { width: 300, height: 1500 }, header: 0, blue: 0, control: true, sha: true });
    const shared = await decoded(crop("first")), infixed = await decoded(crop("infixed")), anim = await decoded(crop("anim")), capped = await decoded(crop("capped"));
    eq("crops: a sticky element inside the content stays in the crop of the surface it is in", !!shared && pixels(shared, [0, 255, 0]) > 0, true);
    eq("crops: a fixed box holding the surface being shot stays for its shot", !!infixed && pixels(infixed, [0, 0, 255]) > 0, true);
    eq("crops: an animation without end is not drawn (animations disabled)", anim && [headerPixels(anim), pixels(anim, [238, 238, 238]) > 0], [0, true]);
    eq("crops: a capped surface's crop is the part its ancestor shows", capped && [capped.width, capped.height, pixels(capped, [238, 238, 238]) > 0], [300, 30, true]);
    eq("crops: the marks are gone after the shots", await page.evaluate(() => document.querySelectorAll("[data-harness-hide], [data-harness-hide-lifted]").length), 0);
    const fresh = () => plan.map((p) => ({ ...p, row: { ...p.row, crop: "", sha256: "" } }));
    const info = await cropReading(page, { plan: fresh(), where, content: "#u-crop-root", dir: join(work, "info"), buildInfo: true });
    eq("crops: none on the build_info page, every row left out", { files: info.files.length, excluded: info.excluded.length, why: [...new Set(info.excluded.map((x) => x.why))] }, { files: 0, excluded: plan.length, why: ["build_info"] });
    const spent = await cropReading(page, { plan: fresh(), where, content: "#u-crop-root", dir: join(work, "spent"), deadline: Date.now() - 1 });
    eq("crops: none once the run's crop budget is spent, one problem for the reading", { files: spent.files.length, faults: spent.faults.map((f) => `${f.family} ${/budget is spent/.test(f.why)}`) }, { files: 0, faults: ["Bad_Id false", "null true"] });
    // the run's crop budget spent in the middle of a reading (a deadline that passes after its first shot): the
    // surfaces after it not cropped, one problem for them
    let looked = 0;
    const midway = { valueOf: () => (++looked <= 2 ? Infinity : 0) };
    const mid = await cropReading(page, { plan: fresh(), where, content: "#u-crop-root", dir: join(work, "mid"), deadline: midway });
    eq("crops: the run's crop budget spent mid-reading, the surfaces after it not cropped, one problem", { files: mid.files.map((f) => f.path), faults: mid.faults.filter((f) => f.family === null).map((f) => /^the run's crop budget is spent, so 8 more of the reading's surface\(s\) are not cropped$/.test(f.why)) },
      { files: [crop("tall")], faults: [true] });
    eq("crops: the build-varying text", VOLATILE, ["Wall time:", "CPU times:", "Run Time (s)"]);
    await page.close();
    // a content root inside a sticky wrapper: the wrapper is marked as chrome, and lifted for the shots of the surfaces
    // inside it
    const wrapped = await browser.newPage({ viewport: { width: 800, height: 600 } });
    await wrapped.setContent(`<!doctype html><html><head><style>body{margin:0} .c{display:block;width:300px;height:40px}</style></head><body><div style="position:sticky;top:0"><main id="u-wrapped"><div class="c u-w" style="background:#0000ff">in a sticky wrapper</div></main></div></body></html>`);
    const w = await cropReading(wrapped, { plan: await planOf(wrapped, [["wrapped", ".u-w"]]), where, content: "#u-wrapped", dir: join(work, "wrapped") });
    const wPng = await decoded(crop("wrapped"), join(work, "wrapped"));
    eq("crops: a surface inside a sticky wrapper round the content is drawn", { files: w.files.length, blue: !!wPng && pixels(wPng, [0, 0, 255]) > 0 }, { files: 1, blue: true });
    await wrapped.close();
    // the marks put back after each shot: a surface in a fixed box is shot with the box shown (its marks lifted), and the
    // next surface, under that box, with the box hidden again
    const restore = await browser.newPage({ viewport: { width: 800, height: 600 } });
    await restore.setContent(`<!doctype html><html><head><style>body{margin:0} .c{display:block;width:300px;height:40px}</style></head><body><div style="position:fixed;top:0;left:0;width:800px;height:600px;background:#ff00ff;z-index:5"><div class="c u-r1" style="background:#0000ff">in a fixed box</div></div><main id="u-restore"><div class="c u-r2" style="height:200px;background:#eeeeee">under the fixed box</div></main></body></html>`);
    const rs = await cropReading(restore, { plan: await planOf(restore, [["inbox", ".u-r1"], ["under", ".u-r2"]]), where, content: "#u-restore", dir: join(work, "restore") });
    const r1 = await decoded(crop("inbox"), join(work, "restore")), r2 = await decoded(crop("under"), join(work, "restore"));
    eq("crops: the marks put back after each shot, so the fixed box a surface was shot in is hidden for the next", { files: rs.files.length, blue: !!r1 && pixels(r1, [0, 0, 255]) > 0, chrome: r2 && headerPixels(r2) },
      { files: 2, blue: true, chrome: 0 });
    await restore.close();
    // a web font held back: Playwright waits for the page's fonts before each shot, so the reading's crops are skipped
    // after 1.5 s, one problem
    const held = await browser.newPage({ viewport: { width: 800, height: 600 } });
    await held.route("**/u-held.woff2", () => {});
    await held.setContent(`<!doctype html><html><head><style>@font-face{font-family:UHeld;src:url(https://u.invalid/u-held.woff2)} .c{display:block;width:300px;height:40px}</style></head><body><main id="u-held"><div class="c u-h1" style="font-family:UHeld">a font held back</div><div class="c u-h2">plain</div></main></body></html>`, { waitUntil: "domcontentloaded" });
    const heldStart = Date.now();
    const h = await cropReading(held, { plan: await planOf(held, [["held", ".u-h1"], ["plain", ".u-h2"]]), where, content: "#u-held", dir: join(work, "held") });
    eq("crops: a web font still loading skips the reading's crops, one problem, quickly", { files: h.files.length, faults: h.faults.map((f) => `${f.family} ${/still loading/.test(f.why)}`), quick: Date.now() - heldStart < 6000 }, { files: 0, faults: ["null true"], quick: true });
    await held.close();
    // a shot that times out (a surface moved at every frame is never stable) stops the reading's crops
    const moving = await browser.newPage({ viewport: { width: 800, height: 600 } });
    await moving.setContent(`<!doctype html><html><head><style>body{margin:0} .c{display:block;width:300px;height:40px;background:#eeeeee}</style></head><body><main id="u-mv"><div class="c u-move" style="position:relative">moving</div><div class="c u-after">after</div></main><script>let frame = 0; (function f() { document.querySelector(".u-move").style.left = (frame++ % 5) + "px"; requestAnimationFrame(f); })();</script></body></html>`);
    const mv = await cropReading(moving, { plan: await planOf(moving, [["move", ".u-move"], ["after", ".u-after"]]), where, content: "#u-mv", dir: join(work, "moving"), shotTimeout: 1000 });
    eq("crops: a shot that times out stops the reading's crops, the rest one problem", { files: mv.files.length, faults: mv.faults.map((f) => `${f.family} ${f.family ? /the shot failed/.test(f.why) : /a shot timed out, so 1 more/.test(f.why)}`) }, { files: 0, faults: ["move true", "null true"] });
    await moving.close();
    // a reading given up while its crops are taken (its signal aborted): no shot after it, and a crop written as it came
    // removed, as no row will name it; the page counts the shots (each puts the crop style in the page)
    const shots = await browser.newPage({ viewport: { width: 800, height: 600 } });
    await shots.setContent(`<!doctype html><html><head><style>body{margin:0} .c{display:block;width:300px;height:40px;background:#eeeeee}</style><script>window.__shots = 0; new MutationObserver((ms) => { for (const m of ms) for (const x of m.addedNodes) if (x.nodeName === "STYLE" && x.textContent.includes("data-harness-hide")) window.__shots++; }).observe(document, { childList: true, subtree: true });</script></head><body><main id="u-sig"><div class="c u-s1">one</div><div class="c u-s2">two</div></main><div style="display:none">${"<i></i>".repeat(3000)}</div></body></html>`);
    // `aborted` read false the first `n` times, then true: the step reads it before each shot and after each crop is written
    const abortsAfter = (n) => { let reads = 0; return { get aborted() { return ++reads > n; } }; };
    const sigRun = async (name, extra) => {
      await shots.evaluate(() => { window.__shots = 0; });
      const r = await cropReading(shots, { plan: await planOf(shots, [["one", ".u-s1"], ["two", ".u-s2"]]), where, content: "#u-sig", dir: join(work, name), ...extra });
      const left = (await readdir(join(work, name), { recursive: true }).catch(() => [])).filter((f) => f.endsWith(".png"));
      return { files: r.files.map((f) => f.path), left: left.length, shots: await shots.evaluate(() => window.__shots), faults: r.faults.map((f) => f.why) };
    };
    eq("crops: a reading given up as its first crop is written: that crop removed, and no further shot", await sigRun("sig-written", { signal: abortsAfter(1) }), { files: [], left: 0, shots: 1, faults: [] });
    eq("crops: a reading given up after its first crop: the crop kept, and no further shot", await sigRun("sig-next", { signal: abortsAfter(2) }), { files: [crop("one")], left: 1, shots: 1, faults: [] });
    // the reading's own budget for its crops (300 s; shortened here to 1 ms, which marking the chrome of the page's 3,000
    // more elements outlasts): spent, no further shot, one problem
    const spentReading = await sigRun("budget", { budget: 1 });
    eq("crops: a reading whose own budget for its crops is spent takes no further shot, one problem", { files: spentReading.files.length, shots: spentReading.shots, faults: spentReading.faults.map((w) => /^the reading's 0\.001 s for its crops are spent, so 2 more of the reading's surface\(s\) are not cropped$/.test(w)) },
      { files: 0, shots: 0, faults: [true] });
    await shots.close();
    // a surface an ancestor clips, below the window: the page is scrolled to it before its shot, as an element shot is
    const below = await browser.newPage({ viewport: { width: 800, height: 600 } });
    await below.setContent(`<!doctype html><html><head><style>body{margin:0} .c{display:block;width:300px;height:200px;background:#eeeeee}</style></head><body><main id="u-below"><div style="height:2000px"></div><div style="max-height:50px;overflow:hidden"><div class="c u-low">capped, below the window</div></div><div style="height:2000px"></div></main></body></html>`);
    const low = await cropReading(below, { plan: await planOf(below, [["low", ".u-low"]]), where, content: "#u-below", dir: join(work, "below") });
    eq("crops: a clipped surface below the window is shot with the page scrolled to it", { files: low.files.map((f) => `${f.path} ${f.shown}`), scrolled: await below.evaluate(() => window.scrollY) >= 1900 },
      { files: [`${crop("low")} 300x50`], scrolled: true });
    await below.close();
  } finally {
    await removeTemp(work);
  }
}

/** A CSV that run.mjs wrote, read with `parse`: its rows, or null and a mismatch where it is missing or malformed. */
async function rowsOf(file, parse, problems, what) {
  const text = await readFile(file, "utf8").catch(() => null);
  if (text == null) { problems.push(`expected ${what}, and found none`); return null; }
  try { return parse(text); } catch (e) { problems.push(`${what} does not parse: ${e.message}`); return null; }
}

/**
 * The self-test drawn table's family whose selector throws: the one family expected-good-counts.csv leaves empty at
 * every reading of the good site, where every page loads, so the lookup is the expected counts', whatever the
 * selector's text; and good's own run (check) shows that each of its empty counts is a selector that threw. Exactly
 * one, or the self-test stops here.
 */
let thrower = null;
async function throwerOf() {
  thrower ??= (async () => {
    const want = parseCountsCsv(await readFile(join(HERE, "expected-good-counts.csv"), "utf8"));
    const ids = [...new Set(want.map((w) => w.family))].filter((f) => want.every((w) => w.family !== f || w.drawn === ""));
    if (ids.length !== 1 || !drawn.counted.some((f) => f.id === ids[0])) throw new Error(`selftest/drawn.yml needs exactly one family whose selector throws (empty at every reading of expected-good-counts.csv), found ${JSON.stringify(ids)}`);
    return ids[0];
  })();
  return thrower;
}

/** The self-test's drawn table less the selector that throws, written into `dir`: a run.mjs run that no count fails. */
async function quietTable(dir) {
  const t = YAML.parse(await readFile(join(HERE, "drawn.yml"), "utf8"));
  const id = await throwerOf();
  t.families = t.families.filter((f) => f.id !== id);
  const file = join(dir, "drawn.yml");
  await writeFile(file, YAML.stringify(t));
  return file;
}

/** A copy of a built site, and the file in it of the page `stem`. */
async function siteCopy(goodDir, dir, stem) {
  await cp(goodDir, dir, { recursive: true });
  const rel = theme.pagePath(stem);
  return join(dir, rel === "" || rel.endsWith("/") ? join(rel, "index.html") : rel);
}

/** The shown size of each clipped crop provenance.json lists: path to "WxH". */
const shownOf = (prov) => new Map((prov?.metrics?.crops?.clipped ?? []).map((x) => [x.path, x.shown]));
const runMjs = (args, env) => spawnSync(process.execPath, [join(HERE, "..", "run.mjs"), ...args], { encoding: "utf8", env });
// the self-test's runs of run.mjs: not the job's summary, nor (unless asked) its annotations, and never the job's own
// deadline or limits, which only the rendered checks take
const RUN_ENV = ["HARNESS_JOB_START", "HARNESS_JOB_LIMIT", "HARNESS_RUN_LIMIT", "HARNESS_READING_LIMIT"];
const quietEnv = (extra = {}) => {
  const env = { ...process.env };
  for (const k of RUN_ENV) delete env[k];
  Object.assign(env, extra);
  delete env.GITHUB_STEP_SUMMARY;
  if (!extra.GITHUB_ACTIONS) delete env.GITHUB_ACTIONS;
  return env;
};

// run.mjs, as in GitHub Actions, on the good site's long_cells and build_info, for the crops' own record. First: crops/
// written, every crop metrics.csv names there by structure, one file for the element two families select and one each
// for the two elements on one box, the rows left out (build_info's, and the %%time cell's and its output's) listed in
// provenance.json with the patterns, the digest recomputed from the rows, the "Element crops" and "Crop digests"
// notices, and crops/ among the outputs. Then into the same --out with --no-crops: the first run's crops cleared,
// metrics.csv's crop columns empty, provenance's crops null. Last, with a crop problem of each kind it can force: a
// file where solution's directory goes (a crop that cannot be written), the cell whose output fills it taken out of
// the page as the shots begin (two shots that fail), and solution-dropdown's id written as no path's (refused): exit 0,
// the "Crop problems" warning, each problem in provenance.json, and the other crops written. By the owner's ruling for
// the metrics ("Warn, don't fail"), applied to the crops. A file where crops/ goes: it cannot be read to clear, so no
// crop is taken (none written, though the page has surfaces to shoot), one crop problem. And a run whose crop budget
// (HARNESS_CROP_BUDGET) is spent at once: no crop, one problem a reading, exit 0. The clipped crops, the capped output
// on long_cells, are listed in provenance.json with their box and shown sizes, and the summary counts them.
const CROP_PAGES = "long_cells,build_info";
const REMOVED_CELL = theme.side === "sphinx" ? "div.cell.tag_remove-input" : "#selftest-cell-out";
async function cropCheck(goodDir, base) {
  const work = await tempDir("crops");
  const problems = [];
  try {
    const table = await quietTable(work);
    const run = (dir, out, drawnFile, extra = []) => runMjs(["--dir", dir, "--base-path", base, "--table", join(HERE, "locators.yml"), "--drawn", drawnFile, "--labels", join(HERE, "labels.yml"),
      "--only", "header-title", "--pages", CROP_PAGES, "--quiet", "--out", out, ...extra], quietEnv({ GITHUB_ACTIONS: "true" }));
    const out = join(work, "out");
    const r = run(goodDir, out, table);
    if (r.status !== 0) problems.push(`expected exit 0, got ${r.status} (${lastLine(r)})`);
    const prov = await provenanceOf(out), c = prov?.metrics?.crops;
    const rows = await rowsOf(join(out, "metrics.csv"), parseMetricsCsv, problems, "metrics.csv") ?? [];
    problems.push(...await cropProblems(rows, join(out, "crops"), shownOf(prov)));
    const clipped = c?.clipped ?? [];
    if (clipped.length !== 6 || clipped.some((x) => x.page !== "long_cells" || x.family !== "cell-output" || !/x300$/.test(x.box) || !/x100$/.test(x.shown)) || !r.stdout.includes("Clipped to what their ancestors show: 6 crop(s)"))
      problems.push(`expected provenance to list the capped output's six crops with a 300 px box and 100 px shown, and the summary to count them, got ${JSON.stringify(clipped).slice(0, 300)}`);
    const named = [...new Set(rows.filter((x) => x.crop).map((x) => `${x.crop} ${x.sha256}`))].sort();
    const digest = createHash("sha256").update(named.join("\n"), "utf8").digest("hex");
    const bytes = (await Promise.all(named.map((x) => stat(join(out, "crops", x.split(" ")[0])).then((s) => s.size, () => 0)))).reduce((a, b) => a + b, 0);
    const on = (page) => rows.filter((x) => x.page === page);
    const got = { files: c?.files, bytes: c?.bytes, digest: c?.digest, patterns: c?.volatile_patterns, by: Object.entries(c?.excluded?.by ?? {}).sort(), faults: c?.fault_count, outputs: prov?.outputs?.includes("crops/") };
    const want = { files: named.length, bytes, digest, patterns: VOLATILE, by: [["build_info", on("build_info").length], ["volatile: Wall time:", 12]], faults: 0, outputs: true };
    if (JSON.stringify(got) !== JSON.stringify(want)) problems.push(`expected provenance's crops ${JSON.stringify(want)}, got ${JSON.stringify(got)}`);
    if (on("build_info").some((x) => x.crop) || !on("build_info").length) problems.push("expected build_info's rows with no crop");
    const at = (family, n) => rows.filter((x) => x.page === "long_cells" && x.family === family && x.n === n);
    const shared = at("solution-dropdown", "1"), own = at("solution", "1"), cell = at("code-cell", "3"), output = at("cell-output", "2");
    if (shared.length !== 6 || shared.some((x, i) => x.crop !== own[i]?.crop || !x.crop.startsWith("solution/"))) problems.push(`expected solution-dropdown's rows to name solution's file, got ${JSON.stringify(shared.map((x) => x.crop))}`);
    if (cell.length !== 6 || cell.some((x, i) => !x.crop || x.crop === output[i]?.crop || x.width !== output[i]?.width || x.height !== output[i]?.height)) problems.push(`expected the cell and the output that fills it, one box, to have a crop each, got ${JSON.stringify([cell[0], output[0]].map((x) => x && `${x.crop} ${x.width}x${x.height}`))}`);
    if (at("code-cell", "2").some((x) => x.crop) || at("cell-output", "1").some((x) => x.crop)) problems.push("expected no crop for the %%time cell or its output");
    if (!r.stdout.includes("::notice title=Element crops::") || !r.stdout.includes(digest) || !r.stdout.includes("::notice title=Crop digests::")) problems.push("expected the \"Element crops\" notice with the digest, and the \"Crop digests\" notice");
    if (r.stdout.includes("title=Crop problems")) problems.push("expected no \"Crop problems\" warning");
    // the same --out with --no-crops: the crops cleared, none named
    const r2 = run(goodDir, out, table, ["--no-crops"]);
    const left = (await readdir(join(out, "crops"), { recursive: true }).catch(() => [])).filter((f) => f.endsWith(".png"));
    const rows2 = await rowsOf(join(out, "metrics.csv"), parseMetricsCsv, problems, "metrics.csv with --no-crops") ?? [];
    const prov2 = await provenanceOf(out);
    if (r2.status !== 0 || left.length || rows2.some((x) => x.crop || x.sha256) || rows2.length !== rows.length || prov2?.metrics?.crops !== null || prov2?.outputs?.includes("crops/") || !r2.stdout.includes("No crops taken (--no-crops)"))
      problems.push(`expected --no-crops to clear the first run's crops and name none, got ${JSON.stringify({ exit: r2.status, left: left.length, named: rows2.filter((x) => x.crop).length, crops: prov2?.metrics?.crops ?? null, outputs: prov2?.outputs })}`);
    // a crop problem of each kind
    const dir = join(work, "site"), page = await siteCopy(goodDir, dir, "long_cells");
    await writeFile(page, (await readFile(page, "utf8")).replace("</body>", `<script>/* the self-test's forced shot failure: the cell taken out of the page as the shots begin */
new MutationObserver(() => { if (document.querySelector("[data-harness-hide]")) document.querySelector(${JSON.stringify(REMOVED_CELL)})?.remove(); }).observe(document.body, { attributes: true, subtree: true, attributeFilter: ["data-harness-hide"] });</script>\n</body>`));
    const renamed = join(work, "renamed.yml"), t = YAML.parse(await readFile(table, "utf8"));
    t.families.find((f) => f.id === "solution-dropdown").id = "Solution_Dropdown";
    await writeFile(renamed, YAML.stringify(t));
    const out3 = join(work, "out3");
    await mkdir(join(out3, "crops"), { recursive: true });
    await writeFile(join(out3, "crops", "solution"), "a file where solution's crops go");
    const r3 = run(dir, out3, renamed);
    const c3 = (await provenanceOf(out3))?.metrics?.crops, f3 = c3?.faults ?? [];
    const kinds = { refused: f3.filter((f) => f.family === "Solution_Dropdown" && /refused/.test(f.why)).length, written: f3.filter((f) => f.family === "solution" && /could not be written/.test(f.why)).length,
      shot: f3.filter((f) => ["code-cell", "cell-output"].includes(f.family) && /the shot failed/.test(f.why)).length };
    const rows3 = await rowsOf(join(out3, "metrics.csv"), parseMetricsCsv, problems, "metrics.csv with crop problems") ?? [];
    if (r3.status !== 0 || !r3.stdout.includes("::warning title=Crop problems::24 problem(s)") || JSON.stringify(kinds) !== JSON.stringify({ refused: 6, written: 6, shot: 12 }) || c3?.fault_count !== 24
      || rows3.filter((x) => x.page === "long_cells" && x.family === "code-cell" && x.n === "1" && x.crop).length !== 6)
      problems.push(`expected exit 0, the "Crop problems" warning, and six problems of each kind (twelve shots), the tall cell still cropped, got ${JSON.stringify({ exit: r3.status, kinds, count: c3?.fault_count, warning: /::warning title=Crop problems::[^%]*/.exec(r3.stdout)?.[0] ?? null, others: f3.filter((f) => !/refused|could not be written|the shot failed/.test(f.why)).map((f) => f.why).slice(0, 3) })}`);
    problems.push(...await cropProblems(rows3, join(out3, "crops"), shownOf(await provenanceOf(out3))));
    // a file where crops/ goes: it cannot be read to clear, so no crop is taken on a page with surfaces to shoot, one
    // crop problem, exit 0
    const one = (out, env = {}) => runMjs(["--dir", goodDir, "--base-path", base, "--table", join(HERE, "locators.yml"), "--drawn", table, "--labels", join(HERE, "labels.yml"),
      "--only", "header-title", "--pages", "long_cells", "--quiet", "--out", out], quietEnv({ GITHUB_ACTIONS: "true", ...env }));
    const out4 = join(work, "out4");
    await mkdir(out4, { recursive: true });
    await writeFile(join(out4, "crops"), "a file where crops/ goes");
    const r4 = one(out4);
    const c4 = (await provenanceOf(out4))?.metrics?.crops, f4 = (c4?.faults ?? []).map((f) => f.why);
    const rows4 = await rowsOf(join(out4, "metrics.csv"), parseMetricsCsv, problems, "metrics.csv with no crops/") ?? [];
    if (r4.status !== 0 || !r4.stdout.includes("::warning title=Crop problems::1 problem(s)") || c4?.files !== 0 || f4.length !== 1 || !/could not be read to clear/.test(f4[0]) || !rows4.length || rows4.some((x) => x.crop))
      problems.push(`expected a file where crops/ goes to be one crop problem (it cannot be read to clear), no crop taken and exit 0, got ${JSON.stringify({ exit: r4.status, files: c4?.files, faults: f4, rows: rows4.length })}`);
    // the run's crop budget spent at once: no crop, one problem a reading, exit 0
    const out5 = join(work, "out5");
    const r5 = one(out5, { HARNESS_CROP_BUDGET: "1" });
    const c5 = (await provenanceOf(out5))?.metrics?.crops, f5 = c5?.faults ?? [];
    if (r5.status !== 0 || c5?.files !== 0 || f5.length !== 6 || f5.some((f) => f.family !== null || !/budget is spent/.test(f.why)) || !r5.stdout.includes("crop: long_cells (the reading) desktop light: the run's crop budget is spent"))
      problems.push(`expected a spent crop budget to take no crop, with one problem a reading, worded for the reading, and exit 0, got ${JSON.stringify({ exit: r5.status, files: c5?.files, faults: f5.map((f) => f.why).slice(0, 2), count: f5.length })}`);
  } finally {
    await removeTemp(work);
  }
  console.log(`${problems.length ? "FAIL" : "ok  "} run.mjs's crops on the good site built for ${base}, at ${CROP_PAGES}: written, named and left out as provenance.json says, its digest recomputed; --no-crops clears them; a crop that cannot be written, a shot that fails, a refused family id, a crops/ that cannot be read and a spent budget are warnings, exit 0; the clipped crops listed${problems.length ? `, ${problems.length} mismatch(es)` : ""}`);
  for (const p of problems) console.log(`       ${p}`);
  return problems;
}

// run.mjs, as in GitHub Actions, on a build of the good site whose typography page forces a problem of each kind a
// page reading can have, and holds two values that once stopped the writer. The content root's own querySelectorAll,
// which only the body text's reading calls, throws (six body-text faults); so does the solution box's scrollWidth,
// which only its measures read (six measure faults); and a call on the Lists heading that only the theme's sourceOf
// makes (Sphinx: cloneNode(), as the error markers' reading calls closest(); mystmd: closest()) (six key faults). The
// page title's second checkVisibility() throws, which is the measuring evaluation's (the first is its family's count,
// taken before), so that family's evaluation throws and its count stands (six measure faults, and six readings that
// do not tie). setAttribute("data-harness-text"), which only the fonts' reading calls, throws (six fonts faults). A
// bordered table, to which Chrome gives a client width past its scroll width, draws its text in an element whose tag
// has a `.` and a `_`, and whose computed line height is forced to a value the column does not take (six measure
// faults, from the writer's rules). With the drawn table less the selector that throws (so no count fails the run),
// run.mjs must exit 0, print the "Style metrics" notice, the "Style metrics problems" warning and the problems in its
// summary, record each fault and the readings not tied in provenance.json, and write every row it measured: the
// solution's without its measures, the Lists heading's without its key, the table's with an overflow of 0, the odd tag
// and no line height, none for the page title, and none with body measures.
const FAULT_BOX = theme.side === "sphinx" ? ".solution" : "#selftest-sol-1";
const KEY_BOX = theme.side === "sphinx" ? "section#lists > h2" : "h2#lists", KEY_CALL = theme.side === "sphinx" ? "cloneNode" : "closest";
const TITLE_BOX = theme.side === "sphinx" ? "main h1" : "article h1";
const ODD_TAG = "x-odd.tag_1";
const FAULT_TABLE = `<table class="docutils" border="1" style="border:2px solid #000000;border-collapse:separate;width:300px;height:40px"><tbody><tr><td><${ODD_TAG}>the text this table draws, in an element whose tag is odd</${ODD_TAG}></td></tr></tbody></table>`;
const FAULT_SCRIPT = `<script>/* the self-test's forced problems with the metrics, one of each kind a page reading can have */
document.querySelector(${JSON.stringify(theme.content)}).querySelectorAll = () => { throw new Error("a body text that cannot be read, forced by the self-test"); };
for (const e of document.querySelectorAll(${JSON.stringify(FAULT_BOX)})) Object.defineProperty(e, "scrollWidth", { get() { throw new Error("a measure that throws, forced by the self-test"); } });
for (const e of document.querySelectorAll(${JSON.stringify(KEY_BOX)})) e.${KEY_CALL} = () => { throw new Error("a key source that throws, forced by the self-test"); };
for (const e of document.querySelectorAll(${JSON.stringify(TITLE_BOX)})) {
  let calls = 0;
  e.checkVisibility = function (o) { if (++calls === 2) throw new Error("a measuring evaluation that throws, forced by the self-test"); return Element.prototype.checkVisibility.call(this, o); };
}
{ const set = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function (n, v) { if (n === "data-harness-text") throw new Error("a font reading that fails, forced by the self-test"); return set.call(this, n, v); }; }
{ const odd = document.querySelector(${JSON.stringify(ODD_TAG.replace(".", "\\."))}), style = window.getComputedStyle;
  window.getComputedStyle = function (e, pseudo) {
    const s = style.call(window, e, pseudo);
    return e !== odd || pseudo ? s : new Proxy(s, { get(t, k) { if (k === "lineHeight") return "forced"; const v = Reflect.get(t, k); return typeof v === "function" ? v.bind(t) : v; } });
  }; }</script>`;
const lastLine = (r) => (r.stderr || r.stdout || "").trim().split("\n").pop();
const provenanceOf = async (out) => JSON.parse(await readFile(join(out, "provenance.json"), "utf8").catch(() => "null"));
async function faultCheck(goodDir, base) {
  const work = await tempDir("fault");
  const problems = [];
  try {
    const dir = join(work, "site");
    const file = await siteCopy(goodDir, dir, DRAWN_PAGE);
    const main = theme.side === "sphinx" ? "</section></main>" : "</main></article>";
    await writeFile(file, (await readFile(file, "utf8")).replace(main, `${FAULT_TABLE}${main}`).replace("</body>", `${FAULT_SCRIPT}\n</body>`));
    const out = join(work, "out");
    const r = runMjs(["--dir", dir, "--base-path", base, "--table", join(HERE, "locators.yml"), "--drawn", await quietTable(work), "--labels", join(HERE, "labels.yml"),
      "--only", "header-title", "--pages", DRAWN_PAGE, "--quiet", "--out", out], quietEnv({ GITHUB_ACTIONS: "true" }));
    if (r.status !== 0) problems.push(`expected exit 0, a problem with the metrics being a warning, got ${r.status} (${lastLine(r)})`);
    if (!r.stdout.includes("::notice title=Style metrics::")) problems.push("expected the \"Style metrics\" notice on stdout, and found none");
    if (!r.stdout.includes("::warning title=Style metrics problems::42 problem(s)")) problems.push(`expected the "Style metrics problems" warning, of 42 problems, got ${JSON.stringify(/::warning title=Style metrics problems::[^%]*/.exec(r.stdout)?.[0] ?? "none")}`);
    if (!/Metrics problems: 36 \(measures 18, key 6, body text 6, fonts 6\)/.test(r.stdout)) problems.push(`expected the summary to give 18 measure, 6 key, 6 body-text and 6 fonts problems, got ${JSON.stringify(r.stdout.split("\n").find((l) => l.startsWith("Metrics problems")) ?? "no such line")}`);
    const prov = await provenanceOf(out);
    if (!prov) problems.push("expected provenance.json, and found none");
    const m = prov?.metrics, faults = (m?.faults ?? []).filter((f) => f.page === DRAWN_PAGE);
    const of = (kind, family, re) => faults.filter((f) => f.kind === kind && f.family === family && re.test(f.why)).length;
    const want = { body: of("body text", null, /body text that cannot be read, forced/), solution: of("measures", "solution", /measure that throws, forced/),
      table: of("measures", "table", /line_height "forced".*written empty/), title: of("measures", "heading-h1", /measuring evaluation threw.*forced/),
      key: of("key", "heading-h2", /key source that throws, forced/), fonts: of("fonts", null, /font reading that fails, forced/) };
    if (Object.values(want).some((n) => n !== 6) || faults.length !== 36 || m?.tied_to_counts !== false || m?.not_tied?.length !== 6 || !m.not_tied.every((x) => x.includes("|heading-h1|") && x.includes(": 0 rows, shown 1")))
      problems.push(`expected provenance metrics to record six faults of each forced kind, and the page title's six readings not tied, got ${JSON.stringify({ want, faults: faults.length, tied: m?.tied_to_counts, not_tied: m?.not_tied?.slice(0, 2) })}`);
    if (prov?.environment?.fonts?.unread !== 6) problems.push(`expected the six font readings unread in provenance, got ${prov?.environment?.fonts?.unread}`);
    const expected = parseMetricsCsv(await readFile(join(HERE, "expected-good-metrics.csv"), "utf8")).filter((x) => x.page === DRAWN_PAGE);
    const rows = await rowsOf(join(out, "metrics.csv"), parseMetricsCsv, problems, "metrics.csv");
    if (rows) {
      const fam = (f) => rows.filter((x) => x.family === f);
      const titles = expected.filter((x) => x.family === "heading-h1").length;
      if (rows.length !== expected.length - titles + 6 || fam("heading-h1").length || rows.some((x) => x.body_font_size !== "" || x.column !== ""))
        problems.push(`expected the page's ${expected.length} rows less the page title's ${titles}, and the table's 6, none with body measures, got ${rows.length} rows (${fam("heading-h1").length} for the title)`);
      if (fam("solution").length !== 6 || fam("solution").some((x) => x.width !== "" || x.text !== "" || !x.key.startsWith("label:")))
        problems.push(`expected the solution's six rows written without their measures and with their key, got ${JSON.stringify(fam("solution")[0] ?? null).slice(0, 200)}`);
      const lists = fam("heading-h2").filter((x) => x.n === "1"), sums = fam("heading-h2").filter((x) => x.n === "2");
      if (lists.length !== 6 || lists.some((x) => x.key !== "" || x.width === "") || sums.some((x) => !x.key.startsWith("heading:")))
        problems.push(`expected the Lists heading's six rows with their measures and no key, and the other heading keyed, got ${JSON.stringify(lists[0] ?? null).slice(0, 200)}`);
      const odd = fam("table").filter((x) => x.n === "2");
      if (odd.length !== 6 || odd.some((x) => x.overflow !== "0" || x.text !== ODD_TAG || x.line_height !== "" || x.font_size === ""))
        problems.push(`expected the bordered table's six rows with an overflow of 0, the text in ${ODD_TAG} and no line height, got ${JSON.stringify(odd[0] ?? null).slice(0, 200)}`);
    }
  } finally {
    await removeTemp(work);
  }
  console.log(`${problems.length ? "FAIL" : "ok  "} run.mjs on the good site built for ${base}, a problem of each kind forced in a page reading, with a bordered table, an odd tag and a value the writer's rules refuse: warnings, recorded in provenance, every row written, exit 0${problems.length ? `, ${problems.length} mismatch(es)` : ""}`);
  for (const p of problems) console.log(`       ${p}`);
  return problems;
}

// run.mjs, as in GitHub Actions, where what the metrics read beside the pages fails: a --labels file that does not
// parse, no fc-list on PATH, and a metrics.csv that cannot be written (a directory where it goes). It must exit 0,
// print the warning, record a labels, a fonts and a writer problem, name the labels file it tried, fingerprint without
// the installed fonts, and write provenance.json with no rows written and no metrics.csv among its outputs.
async function envCheck(goodDir, base) {
  const work = await tempDir("env");
  const problems = [];
  try {
    const labelsFile = join(work, "bad-labels.yml"), bin = join(work, "bin"), out = join(work, "out");
    await writeFile(labelsFile, "typography: [a\n  b: : :\n");
    await mkdir(bin);
    await mkdir(join(out, "metrics.csv"), { recursive: true });
    const r = runMjs(["--dir", goodDir, "--base-path", base, "--table", join(HERE, "locators.yml"), "--drawn", await quietTable(work), "--labels", labelsFile,
      "--only", "header-title", "--pages", DRAWN_PAGE, "--quiet", "--out", out], quietEnv({ GITHUB_ACTIONS: "true", PATH: bin }));
    if (r.status !== 0) problems.push(`expected exit 0, a problem with the metrics being a warning, got ${r.status} (${lastLine(r)})`);
    if (!r.stdout.includes("::warning title=Style metrics problems::")) problems.push("expected the \"Style metrics problems\" warning on stdout, and found none");
    const prov = await provenanceOf(out);
    if (!prov) problems.push("expected provenance.json, and found none");
    const m = prov?.metrics, f = prov?.environment?.fonts, faults = m?.faults ?? [];
    const kinds = { labels: faults.filter((x) => x.kind === "labels" && /could not be read/.test(x.why)).length, fonts: faults.filter((x) => x.kind === "fonts" && /fc-list/.test(x.why)).length,
      writer: faults.filter((x) => x.kind === "writer" && /metrics\.csv could not be written/.test(x.why)).length };
    if (kinds.labels !== 1 || kinds.fonts !== 1 || kinds.writer !== 1 || m?.fault_counts?.labels !== 1 || m?.fault_counts?.writer !== 1)
      problems.push(`expected a labels, a fonts (fc-list) and a writer problem, got ${JSON.stringify({ kinds, fault_counts: m?.fault_counts })}`);
    if (!String(m?.labels?.from).endsWith("bad-labels.yml") || m?.labels?.pages !== 0) problems.push(`expected the labels file tried named, and no pages' labels, got ${JSON.stringify(m?.labels)}`);
    if (m?.rows !== 0 || m?.written !== false || prov?.outputs?.includes("metrics.csv")) problems.push(`expected no rows written and no metrics.csv in the outputs, got ${JSON.stringify({ rows: m?.rows, written: m?.written, outputs: prov?.outputs })}`);
    if (f?.installed !== null || !/^[0-9a-f]{64}$/.test(f?.fingerprint ?? "")) problems.push(`expected a fingerprint without the installed fonts, got ${JSON.stringify({ installed: f?.installed, fingerprint: f?.fingerprint })}`);
  } finally {
    await removeTemp(work);
  }
  console.log(`${problems.length ? "FAIL" : "ok  "} run.mjs on the good site built for ${base}, a labels file that does not parse, no fc-list and a metrics.csv that cannot be written: warnings, recorded in provenance, exit 0${problems.length ? `, ${problems.length} mismatch(es)` : ""}`);
  for (const p of problems) console.log(`       ${p}`);
  return problems;
}

// run.mjs without --labels, as CI runs it: a copy of the harness in a repository of its own, whose lectures/ holds
// this corpus's table of contents, a MyST typography.md with the fixtures' labels (one in a directive's YAML options),
// and an intro.md that cannot be read (a directory). It must read the labels from lectures/typography.md, key the
// typography page's surfaces as the expected metrics do, and record two labels problems: intro's source unreadable,
// and the pages with no source.
async function lecturesCheck(goodDir, base) {
  const work = await tempDir("lectures");
  const problems = [];
  try {
    const root = join(work, "repo"), harness = join(root, "tests", "harness");
    await cp(join(HERE, ".."), harness, { recursive: true, filter: (src) => !/[\\/]node_modules([\\/]|$)/.test(src) });
    await symlink(join(HERE, "..", "node_modules"), join(harness, "node_modules"));
    await mkdir(join(root, "lectures"), { recursive: true });
    for (const f of ["_toc.yml", "myst.yml"]) await cp(join(HERE, "..", "..", "..", "lectures", f), join(root, "lectures", f)).catch(() => {});
    await writeFile(join(root, "lectures", `${DRAWN_PAGE}.md`), ["---", "kernelspec:", "  name: python3", "---", "(typography)=", "# Typography", "", "(lists)=", "## Lists", "",
      ":::{exercise}", ":label: selftest-ex-1", ":::", "", ":::{solution} selftest-ex-1", "---", "label: selftest_sol_1", "---", ":::", "",
      ":::{table} A table", ":name: selftest_tbl_1", "| a |", "|---|", "| b |", ":::", ""].join("\n"));
    const bin = join(work, "bin");
    await mkdir(bin);
    await writeFile(join(bin, "fc-list"), "#!/bin/sh\nexit 0\n");
    await chmod(join(bin, "fc-list"), 0o755);
    await mkdir(join(root, "lectures", "intro.md"));
    const out = join(work, "out");
    const r = spawnSync(process.execPath, [join(harness, "run.mjs"), "--dir", goodDir, "--base-path", base, "--table", join(HERE, "locators.yml"),
      "--drawn", join(HERE, "drawn.yml"), "--only", "header-title", "--pages", DRAWN_PAGE, "--quiet", "--out", out], { encoding: "utf8", env: quietEnv({ PATH: `${bin}${delimiter}${process.env.PATH}` }) });
    if (r.status !== 1) problems.push(`expected exit 1 for the selector that throws, got ${r.status} (${lastLine(r)})`);
    const prov = await provenanceOf(out);
    const l = prov?.metrics?.labels, faults = (prov?.metrics?.faults ?? []).filter((f) => f.kind === "labels");
    if (l?.from !== "lectures/<page>.md" || !l?.no_source?.length || l?.no_source?.includes(DRAWN_PAGE) || l?.no_source?.includes("intro") || l?.labels !== 5 || JSON.stringify(l?.unreadable) !== '["intro"]')
      problems.push(`expected the labels read from lectures/<page>.md (five on ${DRAWN_PAGE}), intro's unreadable, the pages with no source named, got ${JSON.stringify(l).slice(0, 240)}`);
    if (faults.length !== 2 || !faults.some((f) => /intro\.md could not be read/.test(f.why)) || !faults.some((f) => /have no source in lectures/.test(f.why)))
      problems.push(`expected two labels problems, intro's source unreadable and the pages with no source, got ${JSON.stringify(faults.map((f) => f.why)).slice(0, 300)}`);
    if ((prov?.metrics?.faults ?? []).filter((f) => f.kind === "fonts" && /fc-list listed no installed fonts/.test(f.why)).length !== 1)
      problems.push(`expected an fc-list that lists no fonts to be a fonts problem, got ${JSON.stringify((prov?.metrics?.faults ?? []).filter((f) => f.kind === "fonts").map((f) => f.why)).slice(0, 200)}`);
    const want = parseMetricsCsv(await readFile(join(HERE, "expected-good-metrics.csv"), "utf8")).filter((x) => x.page === DRAWN_PAGE);
    const rows = await rowsOf(join(out, "metrics.csv"), parseMetricsCsv, problems, "metrics.csv");
    if (rows && JSON.stringify(rows.map((x) => `${metricKeyOf(x)} ${x.key}`)) !== JSON.stringify(want.map((x) => `${metricKeyOf(x)} ${x.key}`)))
      problems.push(`expected the keys of expected-good-metrics.csv's ${DRAWN_PAGE} rows, got ${rows.filter((x, i) => x.key !== want[i]?.key).slice(0, 2).map((x) => `${metricKeyOf(x)} ${x.key}`).join("; ") || "other rows"}`);
  } finally {
    await removeTemp(work);
  }
  console.log(`${problems.length ? "FAIL" : "ok  "} run.mjs on the good site built for ${base} without --labels: the labels read from lectures/${DRAWN_PAGE}.md, a source that cannot be read and the pages with none recorded${problems.length ? `, ${problems.length} mismatch(es)` : ""}`);
  for (const p of problems) console.log(`       ${p}`);
  return problems;
}

// The fingerprint, through run.mjs: five runs on a build of the good site whose typography page uses a web font of
// the site's own and holds a frame that uses another, with a stand-in fc-list on PATH that lists one installed font,
// a file of the run's own, at the version HARNESS_SELFTEST_FONTVERSION gives. Against the first run: the second moves
// the installed font's version, and the fingerprint must move; the third changes the frame's font, and is served on
// another port, and the fingerprint must not; the fourth changes the site's font file's bytes at the same address, and
// the fifth the installed font file's bytes under the same name and version, and the fingerprint must move for each.
// The main frame's font file is listed by its path under the base with a hash of its bytes, and the frame's apart.
async function fontCheck(goodDir, base) {
  const work = await tempDir("fonts");
  const problems = [];
  try {
    const bin = join(work, "bin"), installedFile = join(work, "selftest-sans.ttf");
    await mkdir(bin);
    // a stand-in fc-list that writes what --format asks for, as fc-list does: so a field not asked for is not there
    await writeFile(join(bin, "fc-list"), [
      "#!/bin/sh", '[ "$1" = "--format" ] || exit 2', 'fmt="$2"',
      'for font in "$HARNESS_SELFTEST_FONTFILE|Selftest Sans|$HARNESS_SELFTEST_FONTVERSION" "$HARNESS_SELFTEST_FONTFILE.gone|Selftest Gone|1.000"; do',
      '  file=${font%%|*}; rest=${font#*|}; family=${rest%%|*}; version=${rest#*|}',
      '  printf "$(printf \'%s\' "$fmt" | sed -e "s|%{file}|$file|g" -e "s|%{family}|$family|g" -e "s|%{style}|Book|g" -e "s|%{fontversion}|$version|g")"',
      "done", ""].join("\n"));
    await chmod(join(bin, "fc-list"), 0o755);
    const dir = join(work, "site");
    const file = await siteCopy(goodDir, dir, DRAWN_PAGE);
    await mkdir(join(dir, "fonts"));
    // the third run's frame also loads a font whose address answers 301: an embedded frame's fonts are never a problem
    const frame = (f) => `<!doctype html><html><head><meta charset="utf-8"><style>@font-face{font-family:SelftestFrame;src:url(${base}fonts/${f}.woff2)}${f === "frame-b" ? `@font-face{font-family:SelftestFrameMoved;src:url(${base}fonts/moved-frame)}` : ""}</style></head><body><p style="font-family:SelftestFrame">a frame's text</p>${f === "frame-b" ? '<p style="font-family:SelftestFrameMoved">and a moved font\'s</p>' : ""}</body></html>`;
    const main = theme.side === "sphinx" ? "</section></main>" : "</main></article>";
    for (const d of ["moved", "moved-frame"]) {
      await mkdir(join(dir, "fonts", d));
      await writeFile(join(dir, "fonts", d, "index.html"), `not a font: ${d}`);
    }
    await writeFile(file, (await readFile(file, "utf8")).replace(main, `<style>@font-face{font-family:SelftestWeb;src:url(${base}fonts/main.woff2)}@font-face{font-family:SelftestMoved;src:url(${base}fonts/moved)}</style><p style="font-family:SelftestWeb">text in the site's web font</p><p style="font-family:SelftestMoved">text in a font whose address answers 301</p><iframe src="${base}frame.html" style="width:200px;height:60px"></iframe>${main}`));
    const table = await quietTable(work);
    let i = 0;
    const once = async ({ version = "1.000", frameFont = "frame-a", site = "main-1", installed = "installed-1" } = {}) => {
      for (const f of ["frame-a", "frame-b"]) await writeFile(join(dir, "fonts", `${f}.woff2`), `not a font: ${f}`);
      await writeFile(join(dir, "fonts", "main.woff2"), `not a font: ${site}`);
      await writeFile(installedFile, `not a font: ${installed}`);
      await writeFile(join(dir, "frame.html"), frame(frameFont));
      const out = join(work, `out-${++i}`);
      const r = runMjs(["--dir", dir, "--base-path", base, "--table", join(HERE, "locators.yml"), "--drawn", table, "--labels", join(HERE, "labels.yml"),
        "--only", "header-title", "--pages", DRAWN_PAGE, "--quiet", "--out", out],
        quietEnv({ PATH: `${bin}${delimiter}${process.env.PATH}`, HARNESS_SELFTEST_FONTVERSION: version, HARNESS_SELFTEST_FONTFILE: installedFile }));
      if (r.status !== 0) problems.push(`fonts, run ${i}: expected exit 0, got ${r.status} (${lastLine(r)})`);
      const prov = await provenanceOf(out);
      const fonts = (prov?.metrics?.faults ?? []).filter((f) => f.kind === "fonts");
      if (fonts.length !== 1 || !/installed font file\(s\) could not be read/.test(fonts[0].why))
        problems.push(`fonts, run ${i}: expected the installed font file that cannot be read as the one fonts problem (a redirect, and a frame's fonts, are none), got ${JSON.stringify(fonts.map((f) => f.why)).slice(0, 300)}`);
      return prov?.environment?.fonts ?? null;
    };
    const one = await once(), version = await once({ version: "2.000" }), framed = await once({ frameFont: "frame-b" }), site = await once({ site: "main-2" }), bytes = await once({ installed: "installed-2" });
    if (![one, version, framed, site, bytes].every(Boolean)) problems.push("fonts: expected environment.fonts in each run's provenance.json");
    else {
      if (one.installed?.count !== 2 || one.installed?.files !== 2 || one.installed?.unread !== 1) problems.push(`fonts: expected the stand-in fc-list's two fonts, one file read and one not, got ${JSON.stringify(one.installed)}`);
      if (one.fingerprint === version.fingerprint) problems.push("fonts: the installed font's version moved, and the fingerprint did not");
      if (one.fingerprint !== framed.fingerprint) problems.push("fonts: only the frame's font and the port moved, and the fingerprint did too");
      if (one.fingerprint === site.fingerprint) problems.push("fonts: the site's font file's bytes moved at the same address, and the fingerprint did not");
      if (one.fingerprint === bytes.fingerprint) problems.push("fonts: the installed font file's bytes moved under the same name and version, and the fingerprint did not");
      if (!one.files.some((f) => /^fonts\/main\.woff2 sha256:[0-9a-f]{12}$/.test(f))) problems.push(`fonts: expected the main frame's font file by its path under the base, with a hash, got ${JSON.stringify(one.files)}`);
      if (!framed.frame_files.some((f) => /fonts\/moved-frame\/ sha256:[0-9a-f]{12}$/.test(f)) || framed.frame_files.some((f) => /fonts\/moved-frame( |$)/.test(f)))
        problems.push(`fonts: expected the frame's font whose address answers 301 listed as the answer it leads to, and the redirect not at all, got ${JSON.stringify(framed.frame_files)}`);
      if (!one.files.some((f) => /^fonts\/moved\/ sha256:[0-9a-f]{12}$/.test(f)) || one.files.some((f) => /^fonts\/moved( |$)/.test(f)))
        problems.push(`fonts: expected the font whose address answers 301 listed as the answer it leads to, with a hash, and the redirect not at all, got ${JSON.stringify(one.files)}`);
      if (one.frame_files.filter((f) => f.includes("frame-a.woff2")).length !== 1 || !one.frame_files.some((f) => /frame-a\.woff2 sha256:[0-9a-f]{12}$/.test(f)))
        problems.push(`fonts: expected the frame's font listed once, by its hash once its bytes came, got ${JSON.stringify(one.frame_files)}`);
      if (!one.frame_files.some((f) => f.includes("frame-a.woff2")) || !framed.frame_files.some((f) => f.includes("frame-b.woff2"))) problems.push(`fonts: expected the frame's font files listed apart, got ${JSON.stringify(one.frame_files)} and ${JSON.stringify(framed.frame_files)}`);
    }
  } finally {
    await removeTemp(work);
  }
  console.log(`${problems.length ? "FAIL" : "ok  "} run.mjs's fingerprint on the good site built for ${base}: it moves with an installed font's version or bytes and a site font's bytes, not with a frame's font or the port${problems.length ? `, ${problems.length} mismatch(es)` : ""}`);
  for (const p of problems) console.log(`       ${p}`);
  return problems;
}

// run.mjs on a site the self-test serves itself (run.mjs --url), so a font's answer can do what a static server's
// never does. On typography: a font whose answer breaks after its headers (its bytes unreadable: listed by its address,
// a fonts problem), one through a 302 that leads to a port that refuses it (requested and never answered: a fonts
// problem), three through a 302, a 307 and a 308 to a real font (the answer they lead to hashed, no problem), and one
// whose bytes are held back, used once the page has settled so its fonts.ready never waits for it (not read within
// the wait, which HARNESS_FONT_WAIT shortens to 3 s here: a fonts problem); and a frame whose font's answer breaks
// and another never answered (no problem). On intro: a frame whose font's bytes are held back (listed by its address,
// no problem, and not waited for in the main frame's wait), a font that answers 404 (answered, then aborted by Chrome:
// listed with a hash, no problem), and a font held back across a frame's navigation and a navigation of the page's
// own that a 204 answers (neither is load()'s retry, so it stays the reading's: a fonts problem). A frame's fonts never
// enter the fingerprint. A second run reads math, whose first load is held (load()'s retry, HARNESS_LOAD_TIMEOUT at
// 5 s), with a chain of two fonts only the wait's pause sees whole, fetches that fail every 100 ms, and a font asked
// for 3 s on, which a wait that ends when its fonts are in never sees; it takes no crops (--no-crops). The first run's
// crops: its fonts held after settling are still loading when each reading's crops begin, so each reading's are skipped,
// one crop problem each, and the run stays quick.
const SITE_TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2" };
// run.mjs, as in GitHub Actions, on copies of the good site served by the self-test (serveBreaking), whose long_cells
// page stops answering at a chosen reading and step: it asks the server for a page that never comes (a synchronous
// request, so the page answers nothing and spends nothing), or for a hook that crashes or stops the browser. Nine runs,
// side by side, each reading's time limit at 30 s unless said. Each must end well within the job's time and write
// provenance.json, its summary and the "Readings given up" warning; every reading not named is as on the good site.
//   A, the checks: at phone, the overflow reading; and the feature's page (code_cells) once loaded. The error-marker
// and console rows kept, the overflow and the feature's `present` `error` rows naming the limit, every count empty
// with the reading's `uncounted` entry (family null), no metrics rows; exit 1.
//   B, the counts: at phone in light, the first family's count; in dark, the count of the first family whose surface
// is the solution. Every check row kept; the families counted before kept; the rest empty counts with an `uncounted`
// entry each (the reading's, family null, where none was counted), none of them summarised as a selector that threw;
// where any was counted, the measures, body text and fonts not taken a problem each and the crops one crop problem;
// exit 1, for the counts alone.
//   C, the steps only the metrics need: at phone in light, the first family's measuring evaluation; in dark, the body
// text; at tablet in light, the fonts; in dark, the second shot. Every row and count kept; the metrics rows kept (none
// in the first, without body columns in the second); each step not taken a problem (measures, body text, fonts, a crop
// problem), the first shot's crop kept and named; exit 0.
//   D, a crash, one reading at a time: at tablet, the browser killed when the first family is counted; at phone, the
// page's renderer killed there; at desktop in dark, the page's renderer killed at the second shot of its crops. Each
// such reading stopped by its error, keeping its check rows, its counts not taken; the one stopped in its crops keeps
// its counts, metrics and first crop, its failed shots a crop problem each and nothing more; the browser relaunched
// after each kill of the browser (not after a renderer's), so the readings after it run (they reach their trap); exit 1.
//   E, a browser that stops answering, one reading at a time, the limit 15 s: at phone in light, every process of the
// browser stopped (SIGSTOP) when the first family is counted. The reading given up at its limit, its context not
// closed; the browser relaunched, so phone in dark runs as on the good site; exit 1.
//   F, the run's limit, one reading at a time, the readings' limit 60 s and the run's 20 s: every long_cells reading
// held once loaded. The first is given up at the run's limit, which comes before its own (its limit cut to what is
// left of the run's), at the deadline; the rest are not started, their checks `error` rows naming the run's limit and
// their counts not taken; the features run; exit 1, within the run's limit and the closes after it.
//   G, a crash with two readings at a time: at tablet in light, the browser killed when the first family is counted.
// The readings on it stopped by the crash (that one and the one beside it); the browser relaunched once, and the
// readings that start while it relaunches wait for it, so the phone readings run as on the good site; none is not
// started; exit 1.
//   H, a stall in a step only the metrics need on every page reading, one reading at a time, the readings' limit 10 s
// and the run's 45 s: every long_cells reading held in its fonts step. The first two given up there at their limit,
// keeping their checks, counts and metrics rows; the metrics breaker opens, so the four after take their checks and
// counts alone, quickly; one metrics problem and one crop problem for the run say so; every check ran and every count
// was taken, so exit 0 (before the breaker, the run's limit came with readings not started: exit 1).
//   J, the job's deadline (HARNESS_JOB_START, from harness.yml, and HARNESS_JOB_LIMIT) already passed as the run starts:
// no browser is launched and no reading starts, each naming the job's limit; provenance records the job's start and
// the deadline it set; exit 1.
const LIMIT_HOLD = (base, hook = "poll") => `(() => { const x = new XMLHttpRequest(); x.open("GET", ${JSON.stringify(base)} + ${JSON.stringify(hook === "poll" ? "poll" : `__selftest/${hook}`)}, false); try { x.send(); } catch {} })()`;
const LIMIT_AT = { phone: "innerWidth < 500", tablet: "innerWidth >= 500 && innerWidth < 1000", desktop: "innerWidth >= 1000", dark: '(localStorage.getItem("setContrast") === "1" || matchMedia("(prefers-color-scheme: dark)").matches)' };
const firstCount = (when, hold) => `{ const cv = Element.prototype.checkVisibility; Element.prototype.checkVisibility = function (o) { if (${when}) ${hold}; return cv.call(this, o); }; }`;
const nthShot = (when, n, hold) => `if (${when}) { let shots = 0; new MutationObserver((ms) => { for (const m of ms) for (const x of m.addedNodes) if (x.nodeName === "STYLE" && x.textContent.includes("data-harness-hide") && ++shots >= ${n}) ${hold}; }).observe(document, { childList: true, subtree: true }); }`;
const LIMIT_RUNS = (base, solution) => {
  const { phone, tablet, desktop, dark } = LIMIT_AT, hold = LIMIT_HOLD(base);
  return {
    A: { env: {}, traps: {
      long_cells: `if (${phone}) Object.defineProperty(document.documentElement, "scrollWidth", { get() { ${hold}; return 0; } });`,
      code_cells: `addEventListener("load", () => setTimeout(() => ${hold}, 0));` } },
    B: { env: {}, traps: { long_cells: `{ const cv = Element.prototype.checkVisibility; Element.prototype.checkVisibility = function (o) {
      if (${phone} && (!${dark} || this.matches(${JSON.stringify(solution)}))) ${hold}; return cv.call(this, o); }; }` } },
    C: { env: {}, traps: { long_cells: `if (${phone} && !${dark}) Object.defineProperty(window, "__harnessSurfaces", { configurable: true, get() { ${hold}; return undefined; }, set(v) {} });
if (${phone} && ${dark}) { const r = document.querySelector(${JSON.stringify(theme.content)}), q = Element.prototype.querySelectorAll; r.querySelectorAll = function (...a) { ${hold}; return q.apply(this, a); }; }
if (${tablet} && !${dark}) { const set = Element.prototype.setAttribute; Element.prototype.setAttribute = function (n, v) { if (n === "data-harness-text") ${hold}; return set.call(this, n, v); }; }
${nthShot(`${tablet} && ${dark}`, 2, hold)}` } },
    D: { env: {}, jobs: 1, traps: { long_cells: `${firstCount(tablet, LIMIT_HOLD(base, "kill"))}\n${firstCount(phone, LIMIT_HOLD(base, "crash"))}\n${nthShot(`${desktop} && ${dark}`, 2, LIMIT_HOLD(base, "crash"))}` } },
    E: { env: { HARNESS_READING_LIMIT: "15000" }, jobs: 1, traps: { long_cells: firstCount(`${phone} && !${dark}`, LIMIT_HOLD(base, "stop")) } },
    F: { env: { HARNESS_READING_LIMIT: "60000", HARNESS_RUN_LIMIT: "20000" }, jobs: 1, traps: { long_cells: `addEventListener("load", () => setTimeout(() => ${hold}, 0));` } },
    G: { env: {}, jobs: 2, traps: { long_cells: firstCount(`${tablet} && !${dark}`, LIMIT_HOLD(base, "kill")) } },
    H: { env: { HARNESS_READING_LIMIT: "10000", HARNESS_RUN_LIMIT: "45000" }, jobs: 1, traps: { long_cells: `{ const set = Element.prototype.setAttribute; Element.prototype.setAttribute = function (n, v) { if (n === "data-harness-text") ${hold}; return set.call(this, n, v); }; }` } },
    J: { env: { HARNESS_JOB_START: String(Date.now() - 15_000), HARNESS_JOB_LIMIT: "10000" }, jobs: 1, traps: {} },
  };
};
/** The processes below `root` (a run.mjs), each { pid, cmd }. */
function processesBelow(root) {
  const rows = execFileSync("ps", ["-axo", "pid=,ppid=,command="], { encoding: "utf8", maxBuffer: 1 << 26 }).split("\n")
    .map((l) => l.trim().match(/^(\d+)\s+(\d+)\s+(.*)$/)).filter(Boolean).map((m) => ({ pid: Number(m[1]), ppid: Number(m[2]), cmd: m[3] }));
  const mine = new Set([root]);
  for (let grew = true; grew;) { grew = false; for (const r of rows) if (mine.has(r.ppid) && !mine.has(r.pid)) { mine.add(r.pid); grew = true; } }
  return rows.filter((r) => r.pid !== root && mine.has(r.pid));
}
const signal = (pids, sig) => { for (const pid of pids) { try { process.kill(pid, sig); } catch {} } };
async function limitCheck(goodDir, base) {
  const work = await tempDir("limit");
  const problems = [], stopped = new Set();
  try {
    const table = await quietTable(work);
    const t = YAML.parse(await readFile(table, "utf8"));
    const families = t.families.filter((f) => f.selector != null).map((f) => f.id);
    const sol = t.families.find((f) => f.id === "solution").selector, solution = typeof sol === "string" ? sol : sol.select;
    const refused = await new Promise((r) => { const x = createServer(); x.listen(0, "127.0.0.1", () => { const p = x.address().port; x.close(() => r(p)); }); });
    const started = Date.now();
    const runs = await Promise.all(Object.entries(LIMIT_RUNS(base, solution)).map(async ([name, spec]) => {
      const dir = join(work, `site-${name}`);
      await cp(goodDir, dir, { recursive: true });
      for (const [stem, trap] of Object.entries(spec.traps)) {
        const rel = theme.pagePath(stem), file = join(dir, rel === "" || rel.endsWith("/") ? join(rel, "index.html") : rel);
        await writeFile(file, (await readFile(file, "utf8")).replace("</body>", `<script>/* the self-test's page that stops answering (limitCheck ${name}) */\n${trap}</script>\n</body>`));
      }
      const child = { pid: 0 };
      const hooks = {
        crash: () => signal(processesBelow(child.pid).filter((x) => x.cmd.includes("--type=renderer")).map((x) => x.pid), "SIGKILL"),
        kill: () => signal(processesBelow(child.pid).filter((x) => !x.cmd.includes("--type=") && !/node/.test(x.cmd.split(" ")[0])).map((x) => x.pid), "SIGKILL"),
        stop: () => { const pids = processesBelow(child.pid).map((x) => x.pid); for (const p of pids) stopped.add(p); signal(pids, "SIGSTOP"); },
      };
      const server = await serveBreaking(dir, base, refused, hooks);
      const out = join(work, `out-${name}`);
      try {
        const r = await new Promise((resolve) => {
          const p = inBackground(spawn(process.execPath, [join(HERE, "..", "run.mjs"), "--url", server.url, "--table", join(HERE, "locators.yml"), "--drawn", table, "--labels", join(HERE, "labels.yml"),
            "--only", "header-title", "--pages", "long_cells", "--jobs", String(spec.jobs ?? 4), "--out", out], { env: quietEnv({ GITHUB_ACTIONS: "true", HARNESS_READING_LIMIT: "30000", ...spec.env }) }));
          child.pid = p.pid;
          let stdout = "", stderr = "";
          p.stdout.on("data", (d) => { stdout += d; });
          p.stderr.on("data", (d) => { stderr += d; });
          p.on("close", (status) => resolve({ status, stdout, stderr }));
        });
        return { name, r, out, seconds: Math.round((Date.now() - started) / 1000) };
      } finally { await server.close(); }
    }));
    signal([...stopped], "SIGKILL");
    const reading = (x) => `${x.viewport} ${x.scheme}`;
    for (const { name, r, out, seconds } of runs) {
      const said = (msg) => problems.push(`${name}: ${msg}`);
      const prov = await provenanceOf(out);
      const rows = await rowsOf(join(out, "rendered.csv"), parseCsv, problems, `rendered.csv (${name})`) ?? [];
      const counts = await rowsOf(join(out, "counts.csv"), parseCountsCsv, problems, `counts.csv (${name})`) ?? [];
      const metrics = await rowsOf(join(out, "metrics.csv"), parseMetricsCsv, problems, `metrics.csv (${name})`) ?? [];
      const given = [...(prov?.reading_limit?.at_limit ?? []), ...(prov?.reading_limit?.stopped ?? [])], notStarted = prov?.run_limit?.not_started ?? [];
      const relaunches = prov?.run_limit?.relaunches ?? [];
      const page = (x) => x.page === "long_cells";
      const at = (v, sc) => (x) => page(x) && x.viewport === v && x.scheme === sc;
      const named = new Set([...given, ...notStarted].filter((x) => x.family === "page").map(reading));
      const why = (limit) => `the reading did not finish in ${limit} s, its time limit (HARNESS_READING_LIMIT), while `;
      // what every run must do: end, write provenance and the summary, warn, and leave every reading it does not name as on the good site
      if (!prov || !r.stdout.includes("::warning title=Readings given up::") || !/reading\(s\) given up|reading\(s\) not started/.test(r.stdout) || seconds > 150)
        said(`expected the run to end within 150 s, write provenance.json and summarise and warn of the readings given up, got ${JSON.stringify({ exit: r.status, seconds, provenance: !!prov, tail: (r.stderr || r.stdout).trim().split("\n").slice(-3) })}`);
      const others = { rows: rows.filter((x) => x.family === "page" && !named.has(reading(x))), counts: counts.filter((x) => !named.has(reading(x))) };
      if (others.rows.some((x) => x.result === "error") || others.counts.some((x) => x.drawn === ""))
        said(`expected the readings it does not name as on the good site, got ${JSON.stringify({ errors: others.rows.filter((x) => x.result === "error").map((x) => `${reading(x)} ${x.check}`), empty: others.counts.filter((x) => x.drawn === "").length })}`);
      const rowsAt = (f) => rows.filter((x) => x.family === "page" && f(x)).map((x) => `${x.check} ${x.result}`).sort();
      const countsAt = (f) => counts.filter(f), metricsAt = (f) => metrics.filter(f);
      const uncountedAt = (f) => (prov?.drawn?.uncounted ?? []).filter(f);
      const faultsAt = (f) => (prov?.metrics?.faults ?? []).filter(f).map((x) => x.kind).sort(), cropFaultsAt = (f) => (prov?.metrics?.crops?.faults ?? []).filter(f);
      const steps = given.map((x) => `${x.family === "page" ? "" : `${x.family} `}${reading(x)} ${x.cause} ${x.step} ${x.closed}`).sort();
      const exit = (want) => { if (r.status !== want) said(`expected exit ${want}, got ${r.status} (${(r.stderr || "").trim().split("\n").at(-1)})`); };
      const pass3 = ["console pass", "error-marker pass", "overflow pass"];
      if (name === "A") {
        exit(1);
        const want = ["dark reading limit checking the overflow true", "header-title desktop dark reading limit settling its page true", "header-title desktop light reading limit settling its page true", "light reading limit checking the overflow true"].map((x) => x.replace(/^(dark|light)/, "phone $1"));
        if (JSON.stringify(steps) !== JSON.stringify(want.sort())) said(`expected the phone readings given up in the overflow and the feature's as it settled, got ${JSON.stringify(steps)}`);
        for (const sc of ["light", "dark"]) {
          const f = at("phone", sc);
          const overflow = rows.find((x) => x.family === "page" && f(x) && x.check === "overflow");
          if (JSON.stringify(rowsAt(f)) !== JSON.stringify(["console pass", "error-marker pass", "overflow error"]) || !overflow?.detail.startsWith(why(30)) || !overflow.detail.endsWith(", so this check had not run")
            || countsAt(f).some((x) => x.drawn !== "") || countsAt(f).length !== families.length || metricsAt(f).length || JSON.stringify(uncountedAt(f).map((u) => u.family)) !== "[null]" || faultsAt(f).length || cropFaultsAt(f).length)
            said(`${sc}: expected the error-marker and console rows kept, the overflow an error naming the limit, every count empty with one uncounted entry, no metrics and no problem, got ${JSON.stringify({ rows: rowsAt(f), detail: overflow?.detail, taken: countsAt(f).filter((x) => x.drawn !== "").length, metrics: metricsAt(f).length, uncounted: uncountedAt(f), faults: faultsAt(f) })}`);
        }
        // the features' two readings given up in a row: the browser relaunched for the readings still to start; the phone
        // readings, given up after, were on the old browser, so that one is not relaunched again
        if (relaunches.length !== 1 || !/two readings in a row/.test(relaunches[0].why)) said(`expected the browser relaunched once, after the features' two readings in a row given up, got ${JSON.stringify(relaunches)}`);
        const feature = rows.filter((x) => x.family === "header-title").map((x) => `${x.scheme} ${x.check} ${x.result} ${x.detail.startsWith(why(30)) && x.detail.includes("while settling its page")}`).sort();
        if (JSON.stringify(feature) !== JSON.stringify(["dark present error true", "light present error true"])) said(`expected the feature's present rows errors naming the limit, got ${JSON.stringify(feature)}`);
      } else if (name === "B") {
        exit(1);
        if (rows.some((x) => x.result === "error") || /the selector threw/.test(r.stdout)) said(`expected no error row and no count summarised as a selector that threw, got ${JSON.stringify(rows.filter((x) => x.result === "error").map((x) => `${reading(x)} ${x.check}`))}`);
        const light = at("phone", "light"), dark = at("phone", "dark");
        const hung = given.find(dark)?.step?.replace(/^counting /, ""), before = families.slice(0, families.indexOf(hung));
        if (JSON.stringify(steps) !== JSON.stringify([`phone dark reading limit counting ${hung} true`, `phone light reading limit counting ${families[0]} true`]) || !before.length)
          said(`expected phone light given up counting ${families[0]} and phone dark counting a later family, got ${JSON.stringify(steps)}`);
        if (countsAt(light).some((x) => x.drawn !== "") || JSON.stringify(uncountedAt(light).map((u) => u.family)) !== "[null]" || metricsAt(light).length || faultsAt(light).length || cropFaultsAt(light).length)
          said(`light: expected every count empty, one uncounted entry for the reading, and no metrics or problem, got ${JSON.stringify({ taken: countsAt(light).filter((x) => x.drawn !== "").length, uncounted: uncountedAt(light).map((u) => u.family), faults: faultsAt(light) })}`);
        const taken = countsAt(dark).filter((x) => x.drawn !== "").map((x) => x.family), empty = countsAt(dark).filter((x) => x.drawn === "").map((x) => x.family);
        if (JSON.stringify(taken) !== JSON.stringify(before) || JSON.stringify(empty) !== JSON.stringify(families.slice(before.length)) || JSON.stringify(uncountedAt(dark).map((u) => u.family)) !== JSON.stringify(families.slice(before.length))
          || JSON.stringify(faultsAt(dark)) !== JSON.stringify(["body text", "fonts", "measures"]) || cropFaultsAt(dark).length !== 1 || !/none of its surfaces is cropped$/.test(cropFaultsAt(dark)[0]?.why ?? "") || metricsAt(dark).length)
          said(`dark: expected the families before ${hung} counted, the rest empty with an uncounted entry each, and a measures, body text, fonts and crop problem, got ${JSON.stringify({ taken, empty, uncounted: uncountedAt(dark).map((u) => u.family), faults: faultsAt(dark), crops: cropFaultsAt(dark).map((f) => f.why) })}`);
      } else if (name === "C") {
        exit(0);
        const want = ["phone dark reading limit reading the body text true", `phone light reading limit measuring ${families[0]} true`, "tablet dark reading limit taking the crops true", "tablet light reading limit reading the fonts true"];
        if (JSON.stringify(steps) !== JSON.stringify(want)) said(`expected the four readings given up in the measures, the body text, the fonts and the crops, got ${JSON.stringify(steps)}`);
        const cases = [["phone", "light", ["body text", "fonts", "measures"]], ["phone", "dark", ["body text", "fonts"]], ["tablet", "light", ["fonts"]], ["tablet", "dark", []]];
        for (const [v, sc, kinds] of cases) {
          const f = at(v, sc), m = metricsAt(f), limitCrops = cropFaultsAt(f).filter((x) => x.why.startsWith(why(30))), shotCrops = cropFaultsAt(f).filter((x) => !x.why.startsWith(why(30)));
          const kept = new Set(m.filter((x) => x.crop).map((x) => x.crop)).size;
          const rowsOk = JSON.stringify(rowsAt(f)) === JSON.stringify(pass3) && countsAt(f).every((x) => x.drawn !== "") && !uncountedAt(f).length;
          const metricsOk = v === "phone" && sc === "light" ? !m.length : m.length > 0 && (v === "phone" ? m.every((x) => x.column === "" && x.body_font_size === "") : m.some((x) => x.column !== ""));
          const faultsOk = JSON.stringify(faultsAt(f).filter((k) => ["measures", "body text", "fonts"].includes(k))) === JSON.stringify(kinds) && limitCrops.length === 1
            && (v === "tablet" && sc === "dark" ? kept === 1 && shotCrops.every((x) => /the shot failed/.test(x.why)) && /the surfaces it had not yet cropped are not$/.test(limitCrops[0].why) : kept === 0 && !shotCrops.length && /none of its surfaces is cropped$/.test(limitCrops[0].why));
          if (!rowsOk || !metricsOk || !faultsOk) said(`${v} ${sc}: expected every row and count kept, ${v === "phone" && sc === "light" ? "no metrics rows" : v === "phone" ? "the metrics rows without body columns" : "the metrics rows"}, ${kinds.join(", ") || "no metrics"} problem(s) and one crop problem${v === "tablet" && sc === "dark" ? ", the first shot kept" : ""}, got ${JSON.stringify({ rows: rowsAt(f), metrics: m.length, column: m[0]?.column, faults: faultsAt(f), crops: cropFaultsAt(f).map((x) => x.why.slice(-60)), kept })}`);
        }
        const namedCrops = [...new Set(metrics.filter((x) => x.crop).map((x) => `${x.crop} ${x.sha256}`))].sort();
        if (prov?.metrics?.crops?.files !== namedCrops.length || prov?.metrics?.crops?.digest !== createHash("sha256").update(namedCrops.join("\n"), "utf8").digest("hex"))
          said(`expected provenance's crops to be the ${namedCrops.length} files the rows name, got ${prov?.metrics?.crops?.files}`);
        const step = (prov?.metrics?.crops?.faults ?? []).find((x) => x.why.startsWith(why(30)) && x.viewport === "tablet");
        // the time the crops took counts the reading given up in them (about 25 s past its first shot)
        if (!(prov?.metrics?.crops?.seconds >= 15)) said(`expected the readings' crop time to count the reading given up in its crops, got ${prov?.metrics?.crops?.seconds} s`);
        problems.push(...(await cropProblems(metrics, join(out, "crops"), shownOf(prov))).map((p) => `${name}: ${p}`));
        if (!step) said("expected the crops' reading's crop problem");
      } else if (name === "D") {
        exit(1);
        const stoppedSteps = (prov?.reading_limit?.stopped ?? []).map((x) => `${reading(x)} ${x.step} ${/^the reading stopped \(/.test(x.why)}`).sort();
        const want = ["desktop dark taking the crops true", ...["phone dark", "phone light", "tablet dark", "tablet light"].map((x) => `${x} counting ${families[0]} true`)];
        if (JSON.stringify(stoppedSteps) !== JSON.stringify(want) || relaunches.length !== 2 || relaunches.some((x) => !/disconnected/.test(x.why)))
          said(`expected desktop dark stopped by its renderer's crash in its crops, the tablet and phone readings stopped by their crash as they counted ${families[0]}, and the browser relaunched after each kill of the browser, got ${JSON.stringify({ stopped: stoppedSteps, relaunches })}`);
        // stopped in its crops: its rows, counts, metrics and first crop kept; each shot that failed a crop problem, and
        // no problem for crops not taken (its crop step had ended)
        const dd = at("desktop", "dark"), shotFaults = cropFaultsAt(dd);
        const ddCrops = new Set(metricsAt(dd).filter((x) => x.crop).map((x) => x.crop)).size;
        if (JSON.stringify(rowsAt(dd)) !== JSON.stringify(pass3) || countsAt(dd).some((x) => x.drawn === "") || uncountedAt(dd).length || !metricsAt(dd).length || ddCrops !== 1
          || !shotFaults.length || shotFaults.some((x) => !x.family || !/^the shot failed/.test(x.why)) || faultsAt(dd).length)
          said(`desktop dark: expected its rows, counts and metrics kept, its first crop kept, and each failed shot a crop problem and nothing more, got ${JSON.stringify({ rows: rowsAt(dd), empty: countsAt(dd).filter((x) => x.drawn === "").length, metrics: metricsAt(dd).length, crops: ddCrops, cropFaults: shotFaults.map((x) => `${x.family}: ${x.why.slice(0, 60)}`).slice(0, 4), faults: faultsAt(dd) })}`);
        for (const v of ["tablet", "phone"]) for (const sc of ["light", "dark"]) {
          const f = at(v, sc);
          if (JSON.stringify(rowsAt(f)) !== JSON.stringify(pass3) || countsAt(f).some((x) => x.drawn !== "") || JSON.stringify(uncountedAt(f).map((u) => u.family)) !== "[null]")
            said(`${v} ${sc}: expected its check rows kept and its counts not taken, got ${JSON.stringify({ rows: rowsAt(f), taken: countsAt(f).filter((x) => x.drawn !== "").length, uncounted: uncountedAt(f).map((u) => u.family) })}`);
        }
      } else if (name === "E") {
        exit(1);
        if (JSON.stringify(steps) !== JSON.stringify([`phone light reading limit counting ${families[0]} false`]) || relaunches.length !== 1 || !/did not close/.test(relaunches[0]?.why ?? ""))
          said(`expected phone light given up at its 15 s limit, its context not closed, and the browser relaunched, got ${JSON.stringify({ steps, relaunches })}`);
        const dark = at("phone", "dark");
        if (JSON.stringify(rowsAt(dark)) !== JSON.stringify(pass3) || countsAt(dark).some((x) => x.drawn === "") || !metricsAt(dark).length)
          said(`expected phone dark, after the relaunch, as on the good site, got ${JSON.stringify({ rows: rowsAt(dark), empty: countsAt(dark).filter((x) => x.drawn === "").length })}`);
        if (!stopped.size) said("expected the browser's processes stopped");
      } else if (name === "F") {
        exit(1);
        const all = ["desktop", "tablet", "phone"].flatMap((v) => ["light", "dark"].map((sc) => `${v} ${sc}`));
        const settledAll = all.every((x) => given.some((g) => page(g) && reading(g) === x && g.cause === "run limit") !== notStarted.some((n) => page(n) && reading(n) === x));
        const cut = given.filter(page);
        const unstarted = notStarted.filter(page);
        const unstartedRows = rows.filter((x) => x.family === "page" && unstarted.some((n) => reading(n) === reading(x)));
        if (!settledAll || !unstarted.length || unstartedRows.length !== unstarted.length * 3 || unstartedRows.some((x) => x.result !== "error" || !/HARNESS_RUN_LIMIT/.test(x.detail))
          || unstarted.some((n) => JSON.stringify(uncountedAt((u) => page(u) && reading(u) === reading(n)).map((u) => u.family)) !== "[null]")
          || rows.filter((x) => x.family === "header-title").some((x) => x.result === "error") || seconds > 20 + 60
          || JSON.stringify(cut.map((g) => `${reading(g)} ${g.cause} ${/^the run reached its 20 s time limit \(HARNESS_RUN_LIMIT\) while this reading was settling its page$/.test(g.why)}`)) !== '["desktop light run limit true"]'
          || !prov?.run_limit?.deadline || given.some((g) => Date.parse(g.at) > Date.parse(prov.run_limit.deadline) + 2000))
          said(`expected the first long_cells reading given up at the run's limit (before its own) at the deadline, the rest not started (their checks errors naming the run's limit, their counts not taken), the features run, and the run over within its limit and the closes, got ${JSON.stringify({ given: steps, at: given.map((g) => g.at), deadline: prov?.run_limit?.deadline, notStarted: unstarted.map(reading), seconds })}`);
      } else if (name === "G") {
        exit(1);
        const stoppedG = (prov?.reading_limit?.stopped ?? []).map((x) => `${x.family === "page" ? reading(x) : x.family} ${/^the reading stopped \(/.test(x.why)}`);
        if (!stoppedG.includes("tablet light true") || stoppedG.length > 2 || stoppedG.some((x) => !x.endsWith(" true")) || (prov?.reading_limit?.at_limit ?? []).length
          || relaunches.length !== 1 || !/disconnected/.test(relaunches[0]?.why ?? "") || notStarted.length)
          said(`expected tablet light and the reading beside it stopped by the crash, the browser relaunched once, and no reading given up at a limit or not started, got ${JSON.stringify({ stopped: stoppedG, atLimit: (prov?.reading_limit?.at_limit ?? []).length, relaunches, notStarted: notStarted.map(reading) })}`);
        for (const sc of ["light", "dark"]) {
          const f = at("phone", sc);
          if (JSON.stringify(rowsAt(f)) !== JSON.stringify(pass3) || countsAt(f).length !== families.length || countsAt(f).some((x) => x.drawn === "") || !metricsAt(f).length)
            said(`phone ${sc}: expected it to run, after the relaunch, as on the good site, got ${JSON.stringify({ rows: rowsAt(f), counts: countsAt(f).length, empty: countsAt(f).filter((x) => x.drawn === "").length, metrics: metricsAt(f).length })}`);
        }
      } else if (name === "H") {
        exit(0);
        const breaker = prov?.reading_limit?.metrics_breaker;
        const tripped = (breaker?.tripped_by ?? []).map((x) => `${reading(x)} ${x.step}`), skipped = (breaker?.skipped ?? []).map(reading);
        const wantSteps = ["desktop dark reading limit reading the fonts true", "desktop light reading limit reading the fonts true"];
        if (JSON.stringify(steps) !== JSON.stringify(wantSteps) || JSON.stringify(tripped) !== JSON.stringify(["desktop light reading the fonts", "desktop dark reading the fonts"])
          || JSON.stringify(skipped) !== JSON.stringify(["tablet light", "tablet dark", "phone light", "phone dark"]) || !/^\d{4}-.*Z$/.test(breaker?.opened ?? "") || breaker?.threshold !== 2 || notStarted.length || seconds > 45)
          said(`expected the two desktop readings given up in their fonts step, the metrics breaker opened by them, and the four after left to their checks and counts, within the run's 45 s, got ${JSON.stringify({ steps, breaker, notStarted: notStarted.length, seconds })}`);
        if (rows.some((x) => x.result === "error") || counts.some((x) => x.drawn === "") || (prov?.drawn?.uncounted ?? []).length)
          said(`expected every check run and every count taken, got ${JSON.stringify({ errors: rows.filter((x) => x.result === "error").length, empty: counts.filter((x) => x.drawn === "").length, uncounted: (prov?.drawn?.uncounted ?? []).length })}`);
        const desk = (x) => page(x) && x.viewport === "desktop", rest = (x) => page(x) && x.viewport !== "desktop";
        const runFaults = (prov?.metrics?.faults ?? []).filter((x) => x.page === null), runCropFaults = (prov?.metrics?.crops?.faults ?? []).filter((x) => x.page === null);
        if (!metricsAt(desk).length || metricsAt(rest).length || faultsAt(rest).length || cropFaultsAt(rest).length
          || runFaults.length !== 1 || runFaults[0].kind !== "measures" || !/^the metrics breaker opened at .*, so 4 page reading\(s\) after took their checks and counts alone: they have no metrics rows, and do not tie to counts\.csv$/.test(runFaults[0].why)
          || runCropFaults.length !== 1 || !/, so 4 page reading\(s\) after took their checks and counts alone: none of their surfaces is cropped$/.test(runCropFaults[0].why)
          || !r.stdout.includes("The metrics breaker opened at") || !r.stdout.includes("::warning title=Style metrics problems::"))
          said(`expected the desktop readings' metrics rows kept, none for the four after, and one metrics problem and one crop problem for the run, named in the summary and warned of, got ${JSON.stringify({ desktop: metricsAt(desk).length, rest: metricsAt(rest).length, restFaults: faultsAt(rest), runFaults: runFaults.map((x) => x.why), runCropFaults: runCropFaults.map((x) => x.why) }).slice(0, 600)}`);
      } else if (name === "J") {
        exit(1);
        const words = "not run: the run had reached the job's 10 s limit from its start (HARNESS_JOB_LIMIT) before this reading began";
        const rl = prov?.run_limit;
        if (notStarted.length !== 8 || notStarted.some((x) => x.why !== words) || rows.some((x) => x.result !== "error" || x.detail !== words) || given.length
          || rl?.deadline_by !== "job" || !rl?.job?.start || rl?.job?.seconds !== 10 || Date.parse(rl.deadline) !== Date.parse(rl.job.start) + 10_000 || seconds > 60
          || prov?.environment?.browser?.build !== null)
          said(`expected no reading started, each naming the job's limit, no browser launched, and provenance to record the job's start and its deadline, got ${JSON.stringify({ notStarted: notStarted.length, why: notStarted[0]?.why, given: given.length, browser: prov?.environment?.browser?.build, runLimit: rl && { by: rl.deadline_by, job: rl.job, deadline: rl.deadline }, seconds })}`);
      }
    }
  } finally {
    signal([...stopped], "SIGKILL");
    await removeTemp(work);
  }
  console.log(`${problems.length ? "FAIL" : "ok  "} run.mjs's readings given up on the good site built for ${base}: a page that stops answering in the checks or the counts (exit 1) or in a step only the metrics need (exit 0, on every page too, past the metrics breaker), a crash (in the counts or the crops, one reading at a time or two), a browser that stops answering, the run's limit and the job's: each reading settled by its step, the browser relaunched, and the run ended${problems.length ? `, ${problems.length} mismatch(es)` : ""}`);
  for (const p of problems) console.log(`       ${p}`);
  return problems;
}

function serveBreaking(dir, base, refused, hooks = {}) {
  let firstHeld = 0;
  const server = createServer(async (req, res) => {
    let path;
    try { path = decodeURIComponent(new URL(req.url, "http://x").pathname); } catch { res.writeHead(400).end(); return; }
    if (!path.startsWith(base)) { res.writeHead(404).end("Not found"); return; }
    const rel = path.slice(base.length);
    // a hook the page calls (limitCheck's): run, and never answered, so the page that asked is held
    const hook = /^__selftest\/([a-z]+)$/.exec(rel);
    if (hook) { try { hooks[hook[1]]?.(); } catch {} return; }
    if (/^fonts\/broken(-frame)?\.woff2$/.test(rel)) {
      // the headers, a few bytes, and the connection dropped: a body that cannot be read
      res.writeHead(200, { "Content-Type": "font/woff2", "Content-Length": "4096", "Cache-Control": "no-store" });
      res.write("not a font, cut short");
      setTimeout(() => res.socket?.destroy(), 50);
      return;
    }
    if (/^fonts\/(held(-frame|-nav)?|late-b)\.woff2$/.test(rel) || (rel === "fonts/first-held.woff2" && !firstHeld++)) {
      // the headers and 2 KB, and the rest held back until the reading's browser goes: Chrome reports a font's answer
      // only with its last byte, so all the harness sees is the request (first-held: only the first time it is asked;
      // after that it is the site's file)
      res.writeHead(200, { "Content-Type": "font/woff2", "Content-Length": "65536", "Cache-Control": "no-store" });
      res.write(Buffer.alloc(2048, 120));
      return;
    }
    const after = { "fonts/late-a.woff2": 1500, "fonts/finish.woff2": 1000, "fonts/late-c.woff2": 1500, "fonts/late-d.woff2": 500, "fonts/chain-a.woff2": 1000 }[rel];
    if (after) {
      // the whole font, after a while: late-a and late-c 1.5 s (late-b and late-d are asked for when they end), finish
      // and chain-a 1 s (chain-b is asked for 100 ms after chain-a ends), late-d 0.5 s
      res.writeHead(200, { "Content-Type": "font/woff2", "Content-Length": "20", "Cache-Control": "no-store" });
      setTimeout(() => res.end(`not a font: ${rel.slice(6, 12).padEnd(8)}`), after);
      return;
    }
    if (rel === "fonts/reset.woff2") { req.socket.destroy(); return; }
    if (rel === "poll") return; // a long-poll: never answered
    if (rel === "nocontent") { res.writeHead(204).end(); return; } // a navigation that leaves the page where it is
    const hop = /^fonts\/r(30[278])\.woff2$/.exec(rel);
    if (hop) { res.writeHead(Number(hop[1]), { Location: `${base}fonts/real.woff2`, "Cache-Control": "no-store" }).end(); return; }
    if (rel === "fonts/refused.woff2") { res.writeHead(302, { Location: `http://127.0.0.1:${refused}/refused.woff2`, "Cache-Control": "no-store" }).end(); return; }
    let file = join(dir, rel);
    try {
      if ((await stat(file)).isDirectory()) file = join(file, "index.html");
      const body = await readFile(file);
      res.writeHead(200, { "Content-Type": SITE_TYPES[extname(file).toLowerCase()] ?? "application/octet-stream", "Content-Length": body.length }).end(body);
    } catch { res.writeHead(404, { "Content-Type": "text/plain" }).end("Not found"); }
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve({
    url: `http://127.0.0.1:${server.address().port}${base}`,
    close: () => new Promise((r) => { server.closeAllConnections?.(); server.close(() => r()); }),
  })));
}
const runMjsAsync = (args, env) => new Promise((resolve) => {
  const p = inBackground(spawn(process.execPath, [join(HERE, "..", "run.mjs"), ...args], { env }));
  let stdout = "", stderr = "";
  p.stdout.on("data", (d) => { stdout += d; });
  p.stderr.on("data", (d) => { stderr += d; });
  p.on("close", (status) => resolve({ status, stdout, stderr }));
});
async function brokenFontCheck(goodDir, base) {
  const work = await tempDir("broken");
  const problems = [];
  let server = null;
  try {
    const dir = join(work, "site");
    const file = await siteCopy(goodDir, dir, DRAWN_PAGE);
    const intro = join(dir, theme.pagePath("intro") === "" ? "index.html" : theme.pagePath("intro"));
    const main = theme.side === "sphinx" ? "</section></main>" : "</main></article>";
    await mkdir(join(dir, "fonts"), { recursive: true });
    await writeFile(join(dir, "fonts", "real.woff2"), "not a font: real");
    // a port that refuses: one a server held a moment ago
    const refused = await new Promise((resolve) => { const t = createServer(); t.listen(0, "127.0.0.1", () => { const { port } = t.address(); t.close(() => resolve(port)); }); });
    const late = (font, where) => `<script>/* used once the harness's settling has begun (its stable-DOM poll), so the page's fonts.ready never waits for it */
(function wait() { if (${where}.__harnessSig === undefined) return setTimeout(wait, 50); const s = document.createElement("style"); s.textContent = "@font-face{font-family:SelftestHeld;src:url(${base}fonts/${font}.woff2)}"; document.head.append(s); const p = document.createElement("p"); p.style.fontFamily = "SelftestHeld"; p.textContent = "text in a font whose bytes are held back"; document.body.append(p); })();</script>`;
    await writeFile(join(dir, "frame-broken.html"), `<!doctype html><html><head><meta charset="utf-8"><style>@font-face{font-family:SelftestFrameBroken;src:url(${base}fonts/broken-frame.woff2)}@font-face{font-family:SelftestFrameRefused;src:url(${base}fonts/refused.woff2)}</style></head><body><p style="font-family:SelftestFrameBroken">a frame's text</p><p style="font-family:SelftestFrameRefused">and a font it never gets</p></body></html>`);
    const mathFile = join(dir, theme.pagePath("math").endsWith("/") ? join(theme.pagePath("math"), "index.html") : theme.pagePath("math"));
    // math, the second run's page: first-held, held on its first request only and the site's own file after that; from
    // when the harness starts measuring, chain-a (1 s), and 100 ms after it ends chain-b, which only the wait's 250 ms
    // pause sees asked for; once the page has settled, a fetch to the refused port every 100 ms, no font, which must
    // never keep the wait going;
    // and late-e, asked for 3 s on, long after a wait that ends when its fonts are in, so never waited for
    for (const f of ["first-held", "chain-b", "late-e"]) await writeFile(join(dir, "fonts", `${f}.woff2`), `not a font: ${f}`);
    const chain = `<script>(function wait() { if (window.__harnessSig === undefined) return setTimeout(wait, 50); setInterval(() => fetch("http://127.0.0.1:${refused}/poll").catch(() => {}), 100); })();
(function wait() { if (window.__harnessText === undefined) return setTimeout(wait, 20);
  const a = new FontFace("SelftestChainA", "url(${base}fonts/chain-a.woff2)"); document.fonts.add(a);
  a.load().catch(() => {}).finally(() => setTimeout(() => { const b = new FontFace("SelftestChainB", "url(${base}fonts/chain-b.woff2)"); document.fonts.add(b); b.load().catch(() => {}); }, 100));
  setTimeout(() => { const e = new FontFace("SelftestLateE", "url(${base}fonts/late-e.woff2)"); document.fonts.add(e); e.load().catch(() => {}); }, 3000); })();</script>`;
    await writeFile(mathFile, (await readFile(mathFile, "utf8")).replace(main, `<style>@font-face{font-family:SelftestFirstHeld;src:url(${base}fonts/first-held.woff2)}</style><p style="font-family:SelftestFirstHeld">text in a font held on its first request</p>${main}`).replace("</body>", `${chain}\n</body>`));
    await writeFile(join(dir, "frame-held.html"), `<!doctype html><html><head><meta charset="utf-8"></head><body><p>a frame's text</p>${late("held-frame", "parent")}</body></html>`);
    const faces = ["broken", "refused", "r302", "r307", "r308"].map((f) => `@font-face{font-family:Selftest-${f};src:url(${base}fonts/${f}.woff2)}`).join("");
    const uses = ["broken", "refused", "r302", "r307", "r308"].map((f) => `<p style="font-family:Selftest-${f}">text in the font ${f}</p>`).join("");
    // from when the harness starts measuring (the body text's reading marks it): late-a, whose end asks for late-b, which
    // is then asked for while the harness waits; and finish, whose bytes come while it waits
    const measuring = `<script>(function wait() { if (window.__harnessText === undefined) return setTimeout(wait, 20);
  const a = new FontFace("SelftestLateA", "url(${base}fonts/late-a.woff2)"); document.fonts.add(a);
  a.load().catch(() => {}).finally(() => { const b = new FontFace("SelftestLateB", "url(${base}fonts/late-b.woff2)"); document.fonts.add(b); b.load().catch(() => {}); });
  const f = new FontFace("SelftestFinish", "url(${base}fonts/finish.woff2)"); document.fonts.add(f); f.load().catch(() => {}); })();</script>`;
    await writeFile(file, (await readFile(file, "utf8")).replace(main, `<style>${faces}</style>${uses}<iframe src="${base}frame-broken.html" style="width:200px;height:60px"></iframe>${main}`).replace("</body>", `${late("held", "window")}\n${measuring}\n</body>`));
    // intro: a frame's font held back; a font whose connection fails, with nothing held; and, once the page has settled,
    // a request that is no font and is never answered
    // and, from when the harness starts measuring, late-c, whose end asks for late-d, which comes within the wait: both
    // waited for (the wait goes on while requests come in) and hashed, with nothing held here to keep the wait going
    const poll = `<script>(function wait() { if (window.__harnessSig === undefined) return setTimeout(wait, 50); fetch("${base}poll").catch(() => {}); })();
(function wait() { if (window.__harnessText === undefined) return setTimeout(wait, 20);
  const c = new FontFace("SelftestLateC", "url(${base}fonts/late-c.woff2)"); document.fonts.add(c);
  c.load().catch(() => {}).finally(() => { const d = new FontFace("SelftestLateD", "url(${base}fonts/late-d.woff2)"); document.fonts.add(d); d.load().catch(() => {}); }); })();</script>`;
    // and a font that answers 404 (Chrome answers it, then aborts it: answered, so listed, with the hash of the body it
    // read, and no problem); and, from when the harness starts measuring, held-nav, whose bytes are held back, then a
    // frame's navigation and a navigation of the page's own that a 204 answers, so the page stays where it is: neither
    // is load()'s retry, so held-nav stays this reading's, not read in the wait, and named
    await writeFile(join(dir, "frame-plain.html"), `<!doctype html><html><head><meta charset="utf-8"></head><body><p>a frame that navigates</p></body></html>`);
    const navs = `<script>(function wait() { if (window.__harnessText === undefined) return setTimeout(wait, 20);
  const h = new FontFace("SelftestHeldNav", "url(${base}fonts/held-nav.woff2)"); document.fonts.add(h); h.load().catch(() => {});
  setTimeout(() => { document.querySelector("#selftest-nav-frame").src = "${base}frame-plain.html?again"; }, 200);
  setTimeout(() => { location.href = "${base}nocontent"; }, 300); })();</script>`;
    await writeFile(intro, (await readFile(intro, "utf8")).replace(main, `<style>@font-face{font-family:SelftestReset;src:url(${base}fonts/reset.woff2)}@font-face{font-family:SelftestMissing;src:url(${base}fonts/missing.woff2)}</style><p style="font-family:SelftestReset">text in a font whose connection fails</p><p style="font-family:SelftestMissing">text in a font that answers 404</p><iframe src="${base}frame-held.html" style="width:200px;height:60px"></iframe><iframe id="selftest-nav-frame" src="${base}frame-plain.html" style="width:200px;height:60px"></iframe>${main}`).replace("</body>", `${poll}\n${navs}\n</body>`));
    server = await serveBreaking(dir, base, refused);
    const out = join(work, "out");
    const started = Date.now();
    const r = await runMjsAsync(["--url", server.url, "--table", join(HERE, "locators.yml"), "--drawn", await quietTable(work), "--labels", join(HERE, "labels.yml"),
      "--only", "header-title", "--pages", `${DRAWN_PAGE},intro`, "--quiet", "--out", out], quietEnv({ GITHUB_ACTIONS: "true", HARNESS_FONT_WAIT: "3000" }));
    const seconds = Math.round((Date.now() - started) / 1000);
    if (r.status !== 0) problems.push(`expected exit 0, got ${r.status} (${lastLine(r)})`);
    // the crops: a font held after settling is still loading at each reading's crops, and Playwright waits for the page's
    // fonts before every shot, so each reading's crops are skipped at once, one crop problem each, and the run is quick
    // (when each shot waited out its 15 s, this run took minutes)
    const cropFaults = (await provenanceOf(out))?.metrics?.crops?.faults ?? [];
    if (cropFaults.length !== 12 || cropFaults.some((f) => f.family !== null || !/still loading/.test(f.why)) || (await provenanceOf(out))?.metrics?.crops?.files !== 0 || seconds > 90)
      problems.push(`expected a font held after settling to skip each of the twelve readings' crops, one crop problem each, quickly, got ${JSON.stringify({ faults: cropFaults.length, why: cropFaults[0]?.why?.slice(0, 120), seconds })}`);
    if (!r.stdout.includes("::warning title=Style metrics problems::")) problems.push("expected the \"Style metrics problems\" warning on stdout, and found none");
    const prov = await provenanceOf(out);
    if (prov?.metrics?.text_skip !== (theme.textSkip ?? null)) problems.push(`expected provenance to name the theme's textSkip, got ${JSON.stringify(prov?.metrics?.text_skip)}`);
    const fonts = (prov?.metrics?.faults ?? []).filter((f) => f.kind === "fonts");
    const on = (page, re) => fonts.filter((x) => x.page === page && re.test(x.why)).length;
    const want = {
      broken: on(DRAWN_PAGE, /the font fonts\/broken\.woff2 is listed by its address, not its bytes/),
      refused: on(DRAWN_PAGE, new RegExp(`the font http://127\\.0\\.0\\.1:${refused}/refused\\.woff2 was requested and never answered`)),
      held: on(DRAWN_PAGE, /the font fonts\/held\.woff2 was not read in 3 s/),
      lateB: on(DRAWN_PAGE, /the font fonts\/late-b\.woff2 was not read in 3 s/),
      reset: on("intro", /the font fonts\/reset\.woff2 was requested and never answered/),
      heldNav: on("intro", /the font fonts\/held-nav\.woff2 was not read in 3 s/),
    };
    if (Object.values(want).some((n) => n !== 6) || fonts.length !== 36)
      problems.push(`expected, in each reading, on ${DRAWN_PAGE} the font whose answer breaks, the one never answered and the two still on their way at the wait's end (one asked for while the harness waited), and on intro the one whose connection fails and the one held across a frame's navigation and one a 204 answers, as fonts problems, and nothing else (no hop, no frame's font, no font that came in time, no 404, no "not all read", nothing for intro's long-poll), got ${JSON.stringify({ want, others: fonts.filter((x) => !/broken\.woff2|refused\.woff2|held(-nav)?\.woff2|late-b\.woff2|reset\.woff2/.test(x.why)).map((x) => `${x.page}: ${x.why}`).slice(0, 4) }).slice(0, 500)}`);
    const f = prov?.environment?.fonts;
    if (!f?.files?.includes("fonts/broken.woff2") || !f?.files?.some((x) => /^fonts\/real\.woff2 sha256:[0-9a-f]{12}$/.test(x)) || f?.files?.some((x) => /^fonts\/r30[278]/.test(x))
      || ["late-a", "finish", "late-c", "late-d", "missing"].some((n) => !f?.files?.some((x) => new RegExp(`^fonts/${n}\\.woff2 sha256:[0-9a-f]{12}$`).test(x))) || f?.files?.some((x) => /held|late-b|reset/.test(x)))
      problems.push(`expected the font whose answer breaks listed by its address, the 302, 307 and 308 as the font they lead to, the fonts that came while the harness waited and the one that answers 404 with their hash, and none still on its way or never answered, got ${JSON.stringify(f?.files).slice(0, 400)}`);
    const frames = ["fonts/broken-frame.woff2", "fonts/held-frame.woff2", `http://127.0.0.1:${refused}/refused.woff2`];
    if (JSON.stringify(f?.frame_files) !== JSON.stringify(frames))
      problems.push(`expected the frames' fonts listed apart, exactly: the one whose answer breaks and the one held by their address, and the one never answered by where it was sent, got ${JSON.stringify(f?.frame_files).slice(0, 300)}`);
    // load()'s retry: math's font is held on its first request, so the reading that asks first loads the page again
    // (HARNESS_LOAD_TIMEOUT shortens the first load's wait to 5 s), and the font the first document left pending is no
    // longer that reading's: no fonts problem, and the font hashed, as the site's own file answers it the second time.
    // With HARNESS_FONT_WAIT at 6 s: chain-b, asked for 100 ms after chain-a ends, is waited for and hashed (the 250 ms
    // pause), and late-e, asked for 3 s on, is not, as neither the failing fetches nor anything else keeps the wait going
    const out2 = join(work, "out-retry"), started2 = Date.now();
    const r2 = await runMjsAsync(["--url", server.url, "--table", join(HERE, "locators.yml"), "--drawn", await quietTable(work), "--labels", join(HERE, "labels.yml"),
      "--only", "header-title", "--pages", "math", "--no-crops", "--quiet", "--out", out2], quietEnv({ HARNESS_FONT_WAIT: "6000", HARNESS_LOAD_TIMEOUT: "5000" }));
    const prov2 = await provenanceOf(out2);
    const fonts2 = (prov2?.metrics?.faults ?? []).filter((x) => x.kind === "fonts"), files2 = prov2?.environment?.fonts?.files ?? [];
    const seconds2 = Math.round((Date.now() - started2) / 1000);
    // the first load's 5 s, against the 60 s it waits without HARNESS_LOAD_TIMEOUT: well apart
    if (seconds2 >= 45) problems.push(`expected the run whose first load is held to take well under the 60 s a load waits by default, HARNESS_LOAD_TIMEOUT shortening it to 5 s, got ${seconds2} s`);
    const hashed = (n) => files2.some((x) => new RegExp(`^fonts/${n}\\.woff2 sha256:[0-9a-f]{12}$`).test(x));
    if (r2.status !== 0 || fonts2.length || !hashed("first-held") || !hashed("chain-a") || !hashed("chain-b") || files2.some((x) => x.includes("late-e")))
      problems.push(`expected the reading whose first load timed out on a held font to load again with no fonts problem and the font hashed, chain-a and chain-b hashed, and late-e not waited for, got ${JSON.stringify({ exit: r2.status, faults: fonts2.map((x) => x.why), files: files2 }).slice(0, 400)}`);
  } finally {
    await server?.close();
    await removeTemp(work);
  }
  console.log(`${problems.length ? "FAIL" : "ok  "} run.mjs on the good site built for ${base}, served by the self-test: fonts whose answer breaks, never comes or is still on its way at the wait's end (a 204 navigation and a frame's leave it the reading's) are fonts problems, named; a 302, 307 or 308, a 404, a font that came while the harness waited (one asked for in its pause too), a frame's fonts, a long-poll, failing fetches and a font left behind by a page loaded again are none, and the wait ends when its fonts are in${problems.length ? `, ${problems.length} mismatch(es)` : ""}`);
  for (const p of problems) console.log(`       ${p}`);
  return problems;
}

const labels = YAML.parse(await readFile(join(HERE, "labels.yml"), "utf8"));
const table = await readTable(join(HERE, "locators.yml"), theme.side);
const drawn = await readDrawn(join(HERE, "drawn.yml"), theme.side);
await sweepTemps();
const work = await tempDir("sites");
let bad = 0;
try {
  if (!write) {
    const problems = await unitChecks();
    bad += problems.length;
    if (problems.length) annotate("error", ["self-test: the unit cases", ...problems]);
  }
  const seen = new Map(); // a site's mismatches at the first base, so the second base's same ones are named once
  for (const base of BASES) {
    const into = join(work, base === "/" ? "root" : "base");
    for (const name of ["good", "bad"]) {
      const dir = await build(name, base, into);
      const problems = await check(name, dir, base, table);
      bad += problems.length;
      if (!problems.length) continue;
      const same = seen.get(name)?.join("\n") === problems.join("\n");
      annotate("error", same ? [`self-test: ${name} at ${base}: the same ${problems.length} mismatch(es) as at ${BASES[0]}`]
        : [`self-test: ${name} at ${base}: ${problems.length} mismatch(es)`, ...problems]);
      seen.set(name, problems);
    }
    if (!write) {
      const problems = await baseCheck(join(into, "good"), base);
      bad += problems.length;
      if (problems.length) annotate("error", [`self-test: run.mjs on the good site built for ${base}`, ...problems]);
      const counted = await drawnCheck(join(into, "good"), base);
      bad += counted.length;
      if (counted.length) annotate("error", [`self-test: run.mjs's counts on the good site built for ${base}`, ...counted]);
      const warned = await faultCheck(join(into, "good"), base);
      bad += warned.length;
      if (warned.length) annotate("error", [`self-test: run.mjs's warning for a problem with the metrics, on the good site built for ${base}`, ...warned]);
      // the source labels and the fingerprint read no base: once is enough
      if (base === BASES[0]) {
        for (const [what, c] of [["run.mjs's crops", cropCheck], ["run.mjs where what the metrics read beside the pages fails", envCheck], ["run.mjs without --labels", lecturesCheck], ["run.mjs's fingerprint", fontCheck], ["run.mjs's fonts whose bytes cannot be read", brokenFontCheck], ["run.mjs's readings past their time limit", limitCheck]]) {
          const found = await c(join(into, "good"), base);
          bad += found.length;
          if (found.length) annotate("error", [`self-test: ${what}, on the good site built for ${base}`, ...found]);
        }
      }
    }
  }
} finally {
  await removeTemp(work);
}
if (!write) console.log(bad ? "the self-test failed: the harness does not read its fixtures as expected" : "the self-test passed");
if (!write && !bad) annotate("notice", [`self-test passed: both fixture sites read as expected at ${BASES.join(" and ")}, their rows, their drawn counts, their metrics and their crops`]);
process.exit(bad ? 1 : 0);
