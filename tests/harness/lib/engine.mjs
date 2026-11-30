// The run: every site feature on its page, at its viewport, in both colour schemes; then the page-wide checks on every
// page at the three viewports, in both schemes, and in the same page loads the families' drawn counts (D18), the
// style metrics of every surface they count as shown and its element crop (D19). Each check gets a fresh browser
// context, so nothing one check writes
// (`localStorage`, a cookie, the scroll position) reaches another, and on the live sites, which share the origin
// quantecon.github.io, nothing one site writes reaches the other's checks.
//
// This file is the same in QuantEcon/test-lecture-theme-sphinx and QuantEcon/test-lecture-theme-mystmd. What differs
// between the two sites is in theme.mjs: how a page is addressed, how a colour scheme is set and checked, what an
// error marker looks like, and how each feature's behaviour is exercised.
import { createHash } from "node:crypto";
import { chromium } from "@playwright/test";
import { SCHEMES } from "./csv.mjs";
import { PAGE_VIEWPORTS, VIEWPORTS, SiteFault, countDrawn, countParts, describeCounts, fetchUrl, load, oneLine, partsOf, sleep, withTimeout } from "./util.mjs";
import { bodyText, cropReading, fontFile, labelSites, mathsEngines, measureDrawn, metricRow, renderedFonts } from "./visual.mjs";

const HYDRATION = /hydrat|did not match|server rendered HTML|Minified React error #(418|419|421|422|423|425)/i;
// how long a page reading waits for its main frame's font requests before it reads the fonts: 15 s, or what
// HARNESS_FONT_WAIT sets (ms), where it is a finite number of more than 0 and at most 600000 (the self-test sets 1.5 s
// and 3 s); anything else, Infinity or a value a timer cannot hold, falls back to 15 s
export function fontWait(value) {
  const ms = Number(value);
  return Number.isFinite(ms) && ms > 0 && ms <= 600_000 ? ms : 15_000;
}
const FONT_WAIT = fontWait(process.env.HARNESS_FONT_WAIT);

// how long one reading may take, from opening its browser context to closing it (a site feature in one scheme, or a
// page at one viewport in one scheme): 6 minutes, or what HARNESS_READING_LIMIT sets (ms), where it is a finite number
// of more than 0 and at most 2700000 (45 minutes, the job's limit; the self-test sets 30 s); anything else falls back
// to 6 minutes. A Playwright evaluation has no time limit of its own, so a page that stops answering would hold its
// reading, and the run, until the job is cancelled: at its limit a reading is given up, keeps what it had done, and
// the run goes on (featureAtLimit, pageAtLimit)
export function readingLimit(value) {
  const ms = Number(value);
  return Number.isFinite(ms) && ms > 0 && ms <= 2_700_000 ? ms : 360_000;
}
const READING_LIMIT = readingLimit(process.env.HARNESS_READING_LIMIT);
// how long closing a browser context, or the browser, may take: one that does not close in it is left to the process's
// exit, so a browser that stops answering never holds a reading or the run
const CLOSE_LIMIT = 10_000;
/** Close a browser context or the browser, waiting CLOSE_LIMIT ms at most: true when it closed (or threw), false when not. */
const closeWithin = (target) => Promise.race([target.close().then(() => true, () => true), sleep(CLOSE_LIMIT).then(() => false)]);
const AT_LIMIT = Symbol("at its limit");

/**
 * Run one reading, `body(state)`, for READING_LIMIT ms at most. Its result; or, past the limit, `atLimit(state, why)`,
 * made from what `state` holds then (the step the reading was in, and what it had done), after which the reading's
 * browser context is closed (CLOSE_LIMIT ms at most). The reading itself is abandoned: `state.signal.aborted` tells it
 * so, and what it does after is never read. Resolves to { result, limit }, `limit` null or { step, why, closed }.
 */
async function limited(body, atLimit) {
  const state = { step: "opening its browser context", ctx: null, signal: { aborted: false } };
  let timer, out;
  const work = body(state);
  try { out = await Promise.race([work, new Promise((r) => { timer = setTimeout(() => r(AT_LIMIT), READING_LIMIT); })]); }
  finally { clearTimeout(timer); }
  if (out !== AT_LIMIT) return { result: out, limit: null };
  state.signal.aborted = true;
  work.catch(() => {});
  const step = state.step;
  const why = `the reading did not finish in ${READING_LIMIT / 1000} s, its time limit (HARNESS_READING_LIMIT), while ${step}`;
  const result = atLimit(state, why);
  const closed = state.ctx ? await closeWithin(state.ctx) : true;
  return { result, limit: { step, why, closed } };
}

/** Does every promise in `list` settle within `ms`? */
async function within(list, ms) {
  let timer = null;
  const done = await Promise.race([Promise.allSettled(list).then(() => true), new Promise((r) => { timer = setTimeout(() => r(false), ms); })]);
  clearTimeout(timer);
  return done;
}

/**
 * Wait for `list`, which grows while it is waited for (a font asked for when another loaded), against one deadline:
 * every promise in it is waited for, then again for those added since, with a pause of `pause` ms after each round for
 * a request the last answer led to, until a round adds none or the deadline comes. True when every promise in the list
 * has settled by then; false when one has not (a round that timed out, or a list still growing at the deadline).
 */
export async function settleGrowing(list, deadline, pause = 250) {
  const left = () => Math.max(0, deadline - Date.now());
  let seen = -1;
  while (seen < list.length && left() > 0) {
    seen = list.length;
    if (!await within(list.slice(), left())) return false;
    await new Promise((r) => setTimeout(r, Math.min(pause, left())));
  }
  // the deadline came while the list still grew: what came since the last round was not waited for
  if (seen < list.length) return false;
  return within(list.slice(), 0);
}

function watch(page) {
  const log = { console: [], pageErrors: [], failed: [] };
  page.on("console", (m) => log.console.push({ type: m.type(), text: m.text(), url: m.location()?.url ?? "" }));
  page.on("pageerror", (e) => log.pageErrors.push(String(e?.message ?? e)));
  page.on("response", (r) => { if (r.status() >= 400) log.failed.push({ url: r.url(), status: r.status(), type: r.request().resourceType() }); });
  page.on("requestfailed", (q) => log.failed.push({ url: q.url(), status: 0, type: q.resourceType(), error: q.failure()?.errorText ?? "" }));
  return { log, snapshot: () => ({ console: [...log.console], pageErrors: [...log.pageErrors], failed: [...log.failed] }) };
}

/** Console errors, hydration warnings and uncaught page errors, as one list of strings. */
export function consoleProblems(snap) {
  const out = [];
  for (const m of snap.console) {
    if (m.type === "error" || (m.type === "warning" && HYDRATION.test(m.text))) {
      const where = /Failed to load resource/.test(m.text) && m.url ? ` (${m.url})` : "";
      out.push(`${m.type === "error" ? "" : "warning: "}${m.text}${where}`);
    }
  }
  for (const e of snap.pageErrors) out.push(`uncaught: ${e}`);
  return out;
}

async function newContext(browser, theme, viewport, scheme, origin) {
  return browser.newContext({
    viewport: VIEWPORTS[viewport],
    permissions: ["clipboard-read", "clipboard-write"],
    ...theme.contextOptions(scheme, origin),
  });
}

function rowsOf(base, checks, result, detail) {
  return checks.map((check) => ({ ...base, check, result, detail }));
}

/**
 * The page's drawn counts not taken: an empty count for every family, and one `uncounted` entry saying why. No
 * metrics rows: a reading not counted is not measured, and provenance's `uncounted` says why for both.
 */
function notTaken(drawn, where, why) {
  if (!drawn) return { counts: [], uncounted: [] };
  return {
    counts: drawn.counted.map((f) => ({ ...where, family: f.id, drawn: "", shown: "" })),
    uncounted: [{ ...where, family: null, why }],
    metrics: [],
  };
}

const featureChecks = (f) => (f.behaviour ? ["present", "behaviour"] : ["present"]);

// A site feature's checks on its page in one scheme: its rows, `present` and (with a behaviour) `behaviour`. `state`
// (limited's) holds the step the reading is in and the rows it has made, for a reading given up at its time limit.
async function featureTask(browser, run, f, scheme, state = { signal: {} }) {
  const { theme, site } = run;
  const base = { page: f.page, family: f.id, viewport: f.viewport, scheme };
  const checks = featureChecks(f);
  const ctx = await newContext(browser, theme, f.viewport, scheme, site.origin);
  state.ctx = ctx;
  try {
    state.step = "loading its page";
    const page = await ctx.newPage();
    const w = watch(page);
    const url = site.url + theme.pagePath(f.page);
    const nav = await load(page, url);
    if (!nav.ok) return rowsOf(base, checks, "error", `the page did not load: ${nav.detail}`);
    state.step = "settling its page";
    await theme.settle(page);
    state.step = "checking its colour scheme";
    const sch = await theme.verifyScheme(page, scheme);
    if (!sch.ok) return rowsOf(base, checks, "error", `the ${scheme} scheme did not take effect: ${sch.detail}`);
    const rows = state.rows = [];
    let counts = null;
    state.step = "checking the feature is present";
    if (f.locator == null) rows.push({ ...base, check: "present", result: "none", detail: "no locator: this site has no counterpart (null in the locator table)" });
    else {
      try {
        counts = await countParts(page, f.locator);
        rows.push({ ...base, check: "present", result: counts[0].matched ? "pass" : "absent", detail: describeCounts(counts) });
      } catch (e) {
        rows.push({ ...base, check: "present", result: "error", detail: `the locator could not be counted: ${oneLine(e.message, 200)}` });
      }
    }
    if (!f.behaviour) return rows;
    const impl = theme.behaviours[f.id];
    let res;
    if (f.locator == null && !impl?.withoutLocator) res = { result: "none", detail: "no locator: nothing to exercise" };
    else if (!impl) res = { result: "skip", detail: "no automated behaviour for this feature in this run: a person exercises it" };
    else if (counts && !counts[0].matched && !impl.withoutElement) res = { result: "skip", detail: "nothing to exercise: the locator matched nothing" };
    else if (f.locator != null && !counts) res = { result: "error", detail: "the locator could not be counted, so nothing was exercised" };
    else {
      const selectorOf = (name = "") => {
        const hit = (partsOf(f.locator) ?? []).find(([n]) => n === name) ?? (name === "" ? partsOf(f.locator)?.[0] : undefined);
        if (!hit) throw new Error(`the locator has no part "${name}"`);
        return hit[1];
      };
      // the behaviour's time budget: its fetches stop retrying before it, well inside the 120 s limit below
      const deadline = Date.now() + 100_000;
      const c = {
        page, context: ctx, feature: f, scheme, viewport: f.viewport, site, theme, url, counts, deadline,
        load: w.snapshot(),
        selector: selectorOf,
        part: (name = "") => page.locator(selectorOf(name)),
        fetch: (u, o) => fetchUrl(page, u, { ...o, deadline }),
        pageUrl: (stem) => site.url + theme.pagePath(stem),
        reload: async (target = page.url()) => { const n = await load(page, target); if (!n.ok) throw new Error(n.detail); await theme.settle(page); },
      };
      try {
        state.step = "exercising the feature's behaviour";
        res = await withTimeout(120_000, () => impl(c), "the behaviour");
        if (!res || !["pass", "fail", "skip", "error"].includes(res.result)) throw new Error(`the behaviour gave no result (${JSON.stringify(res)})`);
      } catch (e) {
        res = e instanceof SiteFault ? { result: "fail", detail: oneLine(e.message, 400) }
          : { result: "error", detail: `the behaviour threw: ${oneLine(e.message, 240)}` };
      }
    }
    rows.push({ ...base, check: "behaviour", result: res.result, detail: oneLine(res.detail, 600) });
    return rows;
  } finally {
    state.step = "closing its browser context";
    await closeWithin(ctx);
  }
}

/** A feature reading given up at its time limit: its rows made, and an `error` row for each check it had not run. */
function featureAtLimit(f, scheme, state, why) {
  const base = { page: f.page, family: f.id, viewport: f.viewport, scheme };
  const rows = (state.rows ?? []).map((r) => ({ ...r }));
  for (const check of featureChecks(f)) if (!rows.some((r) => r.check === check)) rows.push({ ...base, check, result: "error", detail: `${why}, so this check had not run` });
  return rows;
}

// The page-wide checks on one page at one reading, then the drawn counts in the same load, and with them, when
// `run.metrics`, each shown surface's metrics: { rows, counts, uncounted, metrics, faults, fonts }. A page that does
// not load, or whose scheme does not take effect, gives error rows, empty counts and no metrics; a selector that
// throws gives that family an empty count, no metrics and an `uncounted` entry, which makes the run exit 1. `faults`
// names each metrics problem, a warning that never fails the run, by kind: `measures` (a surface's measures threw: its row is written with them empty),
// `key` (its source threw: its row has no key) and `body text` (the page's body text could not be read: its rows have
// no body measures). A measuring evaluation that throws for any other reason than its selector leaves the count to
// countDrawn, as without metrics, and is a `measures` problem; the count is never lost to the metrics. `fonts` is
// what the measured text rendered with, the font files the page's main frame loaded (each with the SHA-256 of its
// bytes) and those its frames loaded, and the maths engines, for provenance's environment. With `run.crops`, last, each
// shown surface's crop (visual.mjs's cropReading, which fills its rows' `crop` and `sha256`): `crops` is the reading's
// { files, excluded, faults, ms }, its problems a kind of their own (`crop`), never a throw and never a failed run.
// `state` (limited's) holds the step the reading is in and what it has made, for a reading given up at its time limit
// (pageAtLimit): its rows, counts, uncounted, metrics, faults, fonts and crops as they stand.
const PAGE_CHECKS = ["error-marker", "console", "overflow"];
async function pageTask(browser, run, stem, viewport, scheme, state = { signal: {} }) {
  const { theme, site, drawn } = run;
  const base = { page: stem, family: "page", viewport, scheme };
  const where = { page: stem, viewport, scheme };
  const checks = PAGE_CHECKS;
  const ctx = await newContext(browser, theme, viewport, scheme, site.origin);
  state.ctx = ctx;
  try {
    state.step = "loading its page";
    const page = await ctx.newPage();
    const w = watch(page);
    // the font files the page loads, each with a hash of its bytes. A redirect is no font file (the answer it leads to
    // is). In the main frame, whose files the fingerprint takes, one whose bytes cannot be read is listed by its
    // address alone, and one that cannot be read at all is left out, each a fonts problem; an embedded frame's are
    // listed apart, with their hash where there is one, and are never a problem, as the fingerprint leaves them out
    const fontFiles = new Set(), frameFonts = new Set(), fontBodies = [], frameBodies = [], fontFaults = [];
    // each font request, settled when it finishes or fails, is what the waits below wait for: Chrome reports a font's
    // answer only once its bytes are in, so a font whose bytes are still on their way has a request and no answer. A
    // frame's font is listed by its address from its request, so one still on its way when the fonts are read is listed
    // too; its answer's hash replaces it when the bytes come
    const requested = new Map();
    // load()'s retry, a new document: the font requests the first one left pending will never settle, and are no
    // longer this reading's. Only the retry drops them: a navigation the page makes that leaves it in place (a 204 or
    // 205 answer, a download) or a frame's navigation leaves a font still loading pending, to be waited for or named
    const dropPending = () => { for (const [r, x] of requested) if (x.main) { x.resolve(); requested.delete(r); } };
    if (run.metrics) {
      page.on("request", (q) => {
        try {
          if (q.resourceType() !== "font") return;
          const main = q.frame() === page.mainFrame();
          if (!main) frameFonts.add(fontFile(q.url(), site));
          (main ? fontBodies : frameBodies).push(new Promise((resolve) => requested.set(q, { resolve, main, name: fontFile(q.url(), site) })));
        } catch {}
      });
      const settled = (q) => { requested.get(q)?.resolve(); requested.delete(q); };
      page.on("requestfinished", settled);
      page.on("requestfailed", settled);
    }
    if (run.metrics) page.on("response", (r) => {
      let font = false, main = true;
      try {
        const redirect = r.status() >= 300 && r.status() < 400;
        font = r.request().resourceType() === "font" && !redirect;
        main = r.frame() === page.mainFrame();
        if (redirect && !main && r.request().resourceType() === "font") frameFonts.delete(fontFile(r.url(), site));
      } catch (e) { fontFaults.push(`a response could not be read, so a font it may be is left out: ${oneLine(e.message, 160)}`); }
      if (!font) return;
      (main ? fontBodies : frameBodies).push((async () => {
        let name = null;
        try {
          name = fontFile(r.url(), site);
          let body = null, why = "no body";
          try { body = await r.body(); } catch (e) { why = oneLine(e.message, 160); }
          if (!main && body) frameFonts.delete(name);
          (main ? fontFiles : frameFonts).add(body ? `${name} sha256:${createHash("sha256").update(body).digest("hex").slice(0, 12)}` : name);
          if (!body && main) fontFaults.push(`the font ${name} is listed by its address, not its bytes: ${why}`);
        } catch (e) { if (main) fontFaults.push(`a font response could not be read, so it is left out${name ? ` (${name})` : ""}: ${oneLine(e.message, 160)}`); }
      })());
    });
    // a main-frame font requested and never answered (a network failure, a redirect to nowhere): a fonts problem, as
    // the fingerprint lacks it; one that was answered and then failed is the body's problem above (Chrome answers a
    // font that answers 404 and then aborts it: answered, so no problem here). Only a main-frame font's failure is
    // waited for: any other request that fails (a beacon, a fetch that retries) is no font, and never holds the wait
    if (run.metrics) page.on("requestfailed", (q) => {
      let mainFont = false;
      try { mainFont = q.resourceType() === "font" && q.frame() === page.mainFrame(); } catch {}
      if (!mainFont) return;
      fontBodies.push((async () => {
        try {
          if (await q.response().catch(() => null)) return;
          fontFaults.push(`the font ${fontFile(q.url(), site)} was requested and never answered: ${q.failure()?.errorText ?? "no answer"}`);
        } catch {}
      })());
    });
    const nav = await load(page, site.url + theme.pagePath(stem), { beforeRetry: run.metrics ? dropPending : null });
    if (!nav.ok) {
      const why = `the page did not load: ${nav.detail}`;
      return { rows: rowsOf(base, checks, "error", why), ...notTaken(drawn, where, why) };
    }
    state.step = "settling its page";
    await theme.settle(page);
    const snap = w.snapshot();
    state.step = "checking its colour scheme";
    const sch = await theme.verifyScheme(page, scheme);
    if (!sch.ok) {
      const why = `the ${scheme} scheme did not take effect: ${sch.detail}`;
      return { rows: rowsOf(base, checks, "error", why), ...notTaken(drawn, where, why) };
    }
    const rows = state.rows = [];
    try {
      state.step = "checking the error markers";
      const m = await theme.errorMarkers(page);
      rows.push({ ...base, check: "error-marker", result: m.count ? "fail" : "pass", detail: m.count ? oneLine(m.detail, 600) : `none of: ${theme.markerNames}` });
    } catch (e) {
      rows.push({ ...base, check: "error-marker", result: "error", detail: `the markers could not be read: ${oneLine(e.message, 200)}` });
    }
    const problems = consoleProblems(snap);
    rows.push({
      ...base, check: "console", result: problems.length ? "fail" : "pass",
      detail: problems.length ? oneLine(`${problems.length} on load: ${problems.slice(0, 4).map((p) => oneLine(p, 180)).join(" | ")}${problems.length > 4 ? " | …" : ""}`, 900) : "no console error, hydration warning or uncaught error on load",
    });
    try {
      state.step = "checking the overflow";
      const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
      rows.push({ ...base, check: "overflow", result: o.sw > o.cw ? "fail" : "pass", detail: `scrollWidth ${o.sw} ${o.sw > o.cw ? ">" : "<="} clientWidth ${o.cw}` });
    } catch (e) {
      rows.push({ ...base, check: "overflow", result: "error", detail: `the widths could not be read: ${oneLine(e.message, 200)}` });
    }
    // the drawn counts: after settling, the scheme check and the error markers, in this load; one evaluation per
    // family, which with the metrics also measures every surface it counts as shown, so the two always agree
    const counts = state.counts = [], uncounted = state.uncounted = [], metrics = state.metrics = [], faults = state.faults = [], plan = [];
    let body = null;
    if (run.metrics && drawn) {
      state.step = "reading the body text";
      try { body = await bodyText(page, theme); } catch (e) { faults.push({ ...where, kind: "body text", family: null, n: null, why: `the body text could not be read: ${oneLine(e.message, 200)}` }); }
    }
    const labels = labelSites(run.labels?.[stem] ?? [], theme.labelIds);
    for (const f of drawn?.counted ?? []) {
      state.step = `counting ${f.id}`;
      try {
        let c = null, measureError = null;
        if (run.metrics) { try { c = await measureDrawn(page, f.selector, theme); } catch (e) { measureError = e; } }
        // a selector that throws throws here too, as without metrics; then it is the count's fault, not the metrics'
        c ??= await countDrawn(page, f.selector);
        if (measureError) faults.push({ ...where, kind: "measures", family: f.id, n: null, why: `the measuring evaluation threw, so the family's surfaces have no rows: ${oneLine(measureError.message, 200)}` });
        counts.push({ ...where, family: f.id, drawn: c.drawn, shown: c.shown });
        for (const s of c.surfaces ?? []) {
          try { const row = metricRow(where, f.id, s, body, labels); metrics.push(row); plan.push({ row, el: s.el }); }
          catch (e) { faults.push({ ...where, kind: "measures", family: f.id, n: s.n, why: `the row could not be made: ${oneLine(e.message, 200)}` }); continue; }
          if (s.fault) faults.push({ ...where, kind: "measures", family: f.id, n: s.n, why: `the measures threw: ${oneLine(s.fault, 200)}` });
          if (s.keyFault) faults.push({ ...where, kind: "key", family: f.id, n: s.n, why: `the key's source threw: ${oneLine(s.keyFault, 200)}` });
        }
      } catch (e) {
        counts.push({ ...where, family: f.id, drawn: "", shown: "" });
        uncounted.push({ ...where, family: f.id, why: `the selector threw: ${oneLine(e.message, 200)}` });
      }
    }
    // the fonts the measured text rendered with, the font files' bytes (waited for FONT_WAIT ms at most) and the maths
    // engines: each that cannot be read is a fonts problem, as the fingerprint is then incomplete
    let fonts = null;
    if (run.metrics && drawn) {
      state.step = "reading the fonts";
      const font = (why) => faults.push({ ...where, kind: "fonts", family: null, n: null, why });
      // the main frame's font requests, and their answers' bytes, waited for against one deadline, again while more
      // come in (with 250 ms, after each round, for a request the last answer led to: a font asked for when another
      // loaded); each request still pending at the deadline is a fonts problem, named
      const all = await settleGrowing(fontBodies, Date.now() + FONT_WAIT);
      const late = [...requested.values()].filter((x) => x.main).map((x) => x.name);
      for (const name of late) font(`the font ${name} was not read in ${FONT_WAIT / 1000} s, so the fingerprint lacks it`);
      if (!all && !late.length) font(`the font files' bytes were not all read in ${FONT_WAIT / 1000} s, so the fingerprint may lack some`);
      // a frame's fonts, for the listing alone: waited for a little, never a problem
      await within(frameBodies, 2_000);
      for (const why of fontFaults) font(why);
      fonts = { rendered: [], files: [...fontFiles], frames: [...frameFonts], engines: null, error: null };
      try { fonts.rendered = [...await renderedFonts(page)]; } catch (e) { fonts.error = oneLine(e.message, 200); }
      try { fonts.engines = await mathsEngines(page); } catch (e) { fonts.error ??= oneLine(e.message, 200); }
      if (fonts.error) font(`the fonts the text rendered with, or the maths engines, could not be read: ${fonts.error}`);
      state.fonts = fonts;
    }
    // the crops: after the counts, the metrics and the fonts, in this load (D19, decisions 3, 6 and 7)
    let crops = null;
    if (run.crops) {
      state.step = "taking the crops";
      try { crops = await cropReading(page, { plan, where, content: theme.content, dir: run.crops.dir, deadline: run.crops.deadline ?? Infinity, buildInfo: stem === theme.buildInfoPage, signal: state.signal }); }
      catch (e) { crops = { files: [], excluded: [], faults: [{ ...where, kind: "crop", family: null, n: null, why: `the reading's crops could not be taken: ${oneLine(e.message, 200)}` }], ms: 0 }; }
      state.crops = crops;
    }
    return { rows, counts, uncounted, metrics, faults, fonts, crops };
  } finally {
    state.step = "closing its browser context";
    await closeWithin(ctx);
  }
}

/**
 * A page reading given up at its time limit, settled by the step it was in. What it had made is kept: its rows, its
 * counts and their metrics rows, its problems, its fonts and the crops it had written. A check it had not run is an
 * `error` row naming the limit, as a check that could not run is (the run exits 1); a family it had not counted is an
 * empty count, with an `uncounted` entry (the whole reading's, family null, where it had counted none; else each
 * family's), as a count that could not be taken is (exit 1). Where it had counted any, the fonts it had not read are a
 * `fonts` problem, and the crops it had not taken a `crop` problem: warnings, by the owner's ruling ("Warn, don't
 * fail"), never a failed run.
 */
function pageAtLimit(run, stem, viewport, scheme, state, why) {
  const { drawn } = run;
  const base = { page: stem, family: "page", viewport, scheme };
  const where = { page: stem, viewport, scheme };
  const rows = (state.rows ?? []).map((r) => ({ ...r }));
  for (const check of PAGE_CHECKS) if (!rows.some((r) => r.check === check)) rows.push({ ...base, check, result: "error", detail: `${why}, so this check had not run` });
  const counts = (state.counts ?? []).map((c) => ({ ...c }));
  const uncounted = (state.uncounted ?? []).map((u) => ({ ...u }));
  const metrics = (state.metrics ?? []).map((m) => ({ ...m }));
  const faults = (state.faults ?? []).map((f) => ({ ...f }));
  const counted = new Set(counts.map((c) => c.family));
  if (drawn) {
    const rest = drawn.counted.filter((f) => !counted.has(f.id));
    for (const f of rest) counts.push({ ...where, family: f.id, drawn: "", shown: "" });
    if (rest.length && !counted.size) uncounted.push({ ...where, family: null, why });
    else for (const f of rest) uncounted.push({ ...where, family: f.id, why });
  }
  const measured = run.metrics && drawn && counted.size > 0;
  const fonts = state.fonts ?? null;
  if (measured && !fonts) faults.push({ ...where, kind: "fonts", family: null, n: null, why: `${why}, so the fonts its text rendered with were not read` });
  let crops = null;
  if (run.crops && measured) {
    const done = state.crops ?? state.signal.out ?? null;
    crops = {
      files: (done?.files ?? []).map((x) => ({ ...x })),
      excluded: (done?.excluded ?? []).map((x) => ({ ...x })),
      faults: [...(done?.faults ?? []).map((x) => ({ ...x })), ...(state.crops ? [] : [{ ...where, kind: "crop", family: null, n: null, why: `${why}, so ${done ? "the surfaces it had not yet cropped are not" : "none of its surfaces is cropped"}` }])],
      ms: done?.ms ?? 0,
    };
  }
  return { rows, counts, uncounted, metrics, faults, fonts, crops };
}

async function pool(tasks, jobs) {
  const results = new Array(tasks.length);
  let next = 0;
  async function worker() {
    while (next < tasks.length) {
      const i = next++;
      results[i] = await tasks[i]();
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, Math.min(jobs, tasks.length)) }, worker));
  return results;
}

/**
 * Run every check. `site` is { url, origin, publishedBase, mode, base }: `url` the site's base URL, ending in "/".
 * `order` is every page of the site in its order, which the behaviours read (another page, previous and next, the
 * contents); `pages` the pages to give the page-wide checks, by default all of them. `drawn` is the drawn table
 * (table.mjs's readDrawn), or null for no counts; the counts are taken in the page-wide checks' loads, so none are
 * taken without them. `metrics` (default true) measures every surface the counts find shown; none without counts.
 * `labels` is each page's source labels ({ page: [label, …] }, visual.mjs's sourceLabels), the only ids a key takes.
 * `crops` ({ dir, deadline }, or null for none) crops every shown surface into `dir`, after the metrics, which it needs,
 * none past `deadline` (ms since the epoch: the run's crop budget).
 * Resolves to { rows, counts, uncounted, metrics, faults, fonts, crops, browserVersion }, the rows in the order: features in
 * the table's order (light, then dark; present, then behaviour), then pages in the site's order (desktop, tablet,
 * phone; light, then dark); the counts in the pages' order, then the families in the drawn table's order; `uncounted`
 * each reading not taken, {page, viewport, scheme, family (null for the whole page), why}; the metrics in the counts'
 * order, then by `n`; `faults` each metrics problem, {page, viewport, scheme, kind, family, n, why}; `fonts` every
 * page reading's {rendered, files, frames, engines, error}, or null without metrics; `crops` every page reading's
 * {files, excluded, faults, ms}, or null without crops.
 */
export async function runChecks({ theme, table, drawn = null, site, order, pages = order, jobs = 4, only = null, pageChecks = true, metrics = true, labels = {}, crops = null, onTask = () => {} }) {
  const browser = await chromium.launch(process.env.HARNESS_CHROMIUM ? { executablePath: process.env.HARNESS_CHROMIUM } : {});
  site = { ...site, pages: order };
  const run = { theme, site, drawn, metrics: metrics && !!drawn, labels };
  run.crops = run.metrics && crops?.dir ? crops : null;
  const atLimit = [];
  try {
    const tasks = [];
    for (const f of table.features) {
      if (only && !only.has(f.id)) continue;
      for (const scheme of SCHEMES) tasks.push(async () => {
        const { result: rows, limit } = await limited((state) => featureTask(browser, run, f, scheme, state), (state, why) => featureAtLimit(f, scheme, state, why));
        if (limit) atLimit.push({ page: f.page, family: f.id, viewport: f.viewport, scheme, step: limit.step, closed: limit.closed });
        onTask(`${f.id} ${scheme}`, rows, limit);
        return { rows };
      });
    }
    if (pageChecks) {
      for (const stem of pages) for (const viewport of PAGE_VIEWPORTS) for (const scheme of SCHEMES) {
        tasks.push(async () => {
          const { result: r, limit } = await limited((state) => pageTask(browser, run, stem, viewport, scheme, state), (state, why) => pageAtLimit(run, stem, viewport, scheme, state, why));
          if (limit) atLimit.push({ page: stem, family: "page", viewport, scheme, step: limit.step, closed: limit.closed });
          onTask(`${stem} ${viewport} ${scheme}`, r.rows, limit);
          return r;
        });
      }
    }
    const done = await pool(tasks, jobs);
    return {
      rows: done.flatMap((r) => r.rows),
      counts: done.flatMap((r) => r.counts ?? []),
      uncounted: done.flatMap((r) => r.uncounted ?? []),
      metrics: done.flatMap((r) => r.metrics ?? []),
      faults: done.flatMap((r) => r.faults ?? []),
      fonts: run.metrics ? done.map((r) => r.fonts).filter(Boolean) : null,
      crops: run.crops ? done.map((r) => r.crops).filter(Boolean) : null,
      atLimit,
      readingLimit: READING_LIMIT,
      browserVersion: browser.version(),
    };
  } finally {
    await closeWithin(browser);
  }
}
