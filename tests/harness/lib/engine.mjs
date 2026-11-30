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
import { bodyColumns, bodyText, cropReading, fontFile, labelSites, mathsEngines, measureDrawn, metricRow, renderedFonts } from "./visual.mjs";

const HYDRATION = /hydrat|did not match|server rendered HTML|Minified React error #(418|419|421|422|423|425)/i;
// how long a page reading waits for its main frame's font requests before it reads the fonts: 15 s, or what
// HARNESS_FONT_WAIT sets (ms), where it is a finite number of more than 0 and at most 600000 (the self-test sets 1.5 s
// and 3 s); anything else, Infinity or a value a timer cannot hold, falls back to 15 s
export function fontWait(value) {
  const ms = Number(value);
  return Number.isFinite(ms) && ms > 0 && ms <= 600_000 ? ms : 15_000;
}
const FONT_WAIT = fontWait(process.env.HARNESS_FONT_WAIT);

// The time limits (HARNESS_READING_LIMIT, HARNESS_RUN_LIMIT): a whole number of ms from 10000 to 2700000 (45 minutes,
// the job's limit), else the default, and the value refused is recorded (provenance's reading_limit and run_limit).
// A Playwright evaluation has no time limit of its own, so a page that stops answering would hold its reading, and
// the run, until the job is cancelled; and a theme that freezes many readings, or a browser that stops answering,
// would outrun the job one limited reading at a time. So each reading has a limit, and the run a deadline.
//   A reading (a site feature in one scheme, or a page at one viewport in one scheme), from opening its browser
// context to closing it: 6 minutes, or the time left to the run's deadline where that is less. Past it, the reading is
// given up and keeps what it had done, and the step it was in settles the rest (featureGivenUp, pageGivenUp); so does
// a reading that throws (a page or browser that crashes).
//   The run: 25 minutes from its start (run.mjs). A reading not started by then is not started: its checks are
// `error` rows and its counts not taken, naming the run's limit. 25 minutes, as the job's 45 hold, at most: about 3
// minutes to set up (checkout, the engine's comparison, Node, npm ci and the browser), the self-test (7 minutes on the
// mystmd corpus, 12 allowed), the run, then at most about a minute to settle the readings at the deadline, close the
// browser (10 s each), write the files and upload them, and 4 minutes to spare. A normal run takes 3 to 4 minutes.
const SETTINGS = { reading: ["HARNESS_READING_LIMIT", 360_000], run: ["HARNESS_RUN_LIMIT", 1_500_000] };
function msSetting(value, fallback) {
  if (value === undefined || value === "") return { ms: fallback, refused: null };
  const ms = Number(value);
  return Number.isInteger(ms) && ms >= 10_000 && ms <= 2_700_000 ? { ms, refused: null } : { ms: fallback, refused: String(value) };
}
/** Each time limit as set: { reading, run }, each { ms, refused } (the value given and refused, or null). */
export function timeLimits(env = process.env) {
  return Object.fromEntries(Object.entries(SETTINGS).map(([k, [name, fallback]]) => [k, { name, ...msSetting(env[name], fallback) }]));
}
export const readingLimit = (value) => msSetting(value, SETTINGS.reading[1]).ms;
export const runLimit = (value) => msSetting(value, SETTINGS.run[1]).ms;
const LIMITS = timeLimits();
const READING_LIMIT = LIMITS.reading.ms, RUN_LIMIT = LIMITS.run.ms;
// how long closing a browser context, or the browser, may take: one that does not close in it is left to the process's
// exit, so a browser that stops answering never holds a reading or the run
const CLOSE_LIMIT = 10_000;
/** Close a browser context or the browser, waiting CLOSE_LIMIT ms at most: true when it closed (or threw), false when not. */
const closeWithin = (target) => Promise.race([target.close().then(() => true, () => true), sleep(CLOSE_LIMIT).then(() => false)]);
const AT_LIMIT = Symbol("at its limit");
/** Thrown by a reading's step once the reading has been given up: nothing it does after is read. */
const ABANDONED = new Error("the reading was given up");

/**
 * Run one reading, `body(state)`, for `ms` at most (`byRun`: the run's deadline is the nearer). Its result; or, past
 * the limit or when the body throws (a page or browser that crashed), `settle(state, why)`, made from what `state`
 * holds then: the step the reading was in, and what it had done. Then the reading's browser context is closed
 * (CLOSE_LIMIT ms at most). The body is abandoned: `state.signal.aborted` tells it so, each of its steps stops on it,
 * and what it does after is never read. Resolves to { result, givenUp }, `givenUp` null or { cause ("reading limit",
 * "run limit" or "error"), step, why, closed (null when no context had been opened) }.
 */
async function limited(ms, byRun, body, settle) {
  const state = { step: "opening its browser context", ctx: null, signal: { aborted: false } };
  let timer, out, error = null;
  const work = body(state);
  try { out = await Promise.race([work, new Promise((r) => { timer = setTimeout(() => r(AT_LIMIT), ms); })]); }
  catch (e) { error = e; }
  finally { clearTimeout(timer); }
  if (!error && out !== AT_LIMIT) return { result: out, givenUp: null };
  state.signal.aborted = true;
  work.catch(() => {});
  const step = error ? state.failedAt ?? state.step : state.step;
  const why = error ? `the reading stopped (${oneLine(error?.message ?? error, 200)}) while ${step}`
    : byRun ? `the run reached its ${RUN_LIMIT / 1000} s time limit (HARNESS_RUN_LIMIT) while this reading was ${step}`
    : `the reading did not finish in ${READING_LIMIT / 1000} s, its time limit (HARNESS_READING_LIMIT), while ${step}`;
  const result = settle(state, why);
  const closed = state.ctx ? await closeWithin(state.ctx) : null;
  return { result, givenUp: { cause: error ? "error" : byRun ? "run limit" : "reading limit", step, why, closed } };
}

/** A reading's step, `name`: stops (ABANDONED) once the reading has been given up, or (its error) once its page or
 * browser has gone (fatal), else names the step. */
const stepper = (state) => (name) => { if (state.signal.aborted) throw ABANDONED; if (state.gone) throw state.gone; state.step = name; };

// A call that failed because the page crashed, or its context or browser went, is no failed check, count or measure:
// the reading stops on it (limited settles it, by its step), rather than going on to fail every call after it.
const GONE = /Target crashed|Target closed|has been closed|Browser closed|browser has disconnected/i;
/** Watch the reading's page for a crash; `fatal(e)`: is `e` (a call's failure) the page's or browser's end? */
function watchGone(state, browser, page) {
  page.on("crash", () => { state.gone ??= new Error("the page crashed"); });
  return (e) => {
    if (state.gone || GONE.test(String(e?.message ?? e)) || !browser.isConnected() || page.isClosed()) { state.gone ??= e instanceof Error ? e : new Error(String(e)); return true; }
    return false;
  };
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
// (limited's) holds the step the reading is in and the rows it has made, for a reading given up (featureGivenUp).
async function featureTask(browser, run, f, scheme, state = { signal: {} }) {
  const { theme, site } = run;
  const base = { page: f.page, family: f.id, viewport: f.viewport, scheme };
  const checks = featureChecks(f);
  const at = stepper(state);
  const ctx = await newContext(browser, theme, f.viewport, scheme, site.origin);
  state.ctx = ctx;
  try {
    at("loading its page");
    const page = await ctx.newPage();
    const fatal = watchGone(state, browser, page);
    const w = watch(page);
    const url = site.url + theme.pagePath(f.page);
    const nav = await load(page, url);
    if (!nav.ok) return rowsOf(base, checks, "error", `the page did not load: ${nav.detail}`);
    at("settling its page");
    await theme.settle(page);
    at("checking its colour scheme");
    const sch = await theme.verifyScheme(page, scheme);
    if (!sch.ok) return rowsOf(base, checks, "error", `the ${scheme} scheme did not take effect: ${sch.detail}`);
    const rows = state.rows = [];
    let counts = null;
    at("checking the feature is present");
    if (f.locator == null) rows.push({ ...base, check: "present", result: "none", detail: "no locator: this site has no counterpart (null in the locator table)" });
    else {
      try {
        counts = await countParts(page, f.locator);
        rows.push({ ...base, check: "present", result: counts[0].matched ? "pass" : "absent", detail: describeCounts(counts) });
      } catch (e) {
        if (fatal(e)) throw state.gone;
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
        at("exercising the feature's behaviour");
        res = await withTimeout(120_000, () => impl(c), "the behaviour");
        if (!res || !["pass", "fail", "skip", "error"].includes(res.result)) throw new Error(`the behaviour gave no result (${JSON.stringify(res)})`);
      } catch (e) {
        if (e === ABANDONED || fatal(e)) throw state.gone ?? e;
        res = e instanceof SiteFault ? { result: "fail", detail: oneLine(e.message, 400) }
          : { result: "error", detail: `the behaviour threw: ${oneLine(e.message, 240)}` };
      }
    }
    rows.push({ ...base, check: "behaviour", result: res.result, detail: oneLine(res.detail, 600) });
    if (state.gone) throw state.gone;
    return rows;
  } catch (e) {
    state.failedAt ??= state.step;
    throw e;
  } finally {
    if (!state.signal.aborted) state.step = "closing its browser context";
    await closeWithin(ctx);
  }
}

/** A feature reading given up (at a time limit, or stopped by an error): its rows made, and an `error` row for each check it had not run. */
function featureGivenUp(f, scheme, state, why) {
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
// no body measures). Every family is counted first, each in an evaluation of its own (countDrawn), and only then
// measured (measureDrawn), and the body text is read after that, so a step only the metrics need (a measuring
// evaluation, the body text, the fonts, the crops) never costs a count: a measuring evaluation that throws is a
// `measures` problem, and its family's count stands. `fonts` is
// what the measured text rendered with, the font files the page's main frame loaded (each with the SHA-256 of its
// bytes) and those its frames loaded, and the maths engines, for provenance's environment. With `run.crops`, last, each
// shown surface's crop (visual.mjs's cropReading, which fills its rows' `crop` and `sha256`): `crops` is the reading's
// { files, excluded, faults, ms }, its problems a kind of their own (`crop`), never a throw and never a failed run.
// `state` (limited's) holds the step the reading is in and what it has made, for a reading given up (pageGivenUp): its
// rows, counts, uncounted, metrics, faults, fonts and crops as they stand, and which of its steps it had finished.
const PAGE_CHECKS = ["error-marker", "console", "overflow"];
async function pageTask(browser, run, stem, viewport, scheme, state = { signal: {} }) {
  const { theme, site, drawn } = run;
  const base = { page: stem, family: "page", viewport, scheme };
  const where = { page: stem, viewport, scheme };
  const checks = PAGE_CHECKS;
  const at = stepper(state);
  const ctx = await newContext(browser, theme, viewport, scheme, site.origin);
  state.ctx = ctx;
  try {
    at("loading its page");
    const page = await ctx.newPage();
    const fatal = watchGone(state, browser, page);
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
    at("settling its page");
    await theme.settle(page);
    const snap = w.snapshot();
    at("checking its colour scheme");
    const sch = await theme.verifyScheme(page, scheme);
    if (!sch.ok) {
      const why = `the ${scheme} scheme did not take effect: ${sch.detail}`;
      return { rows: rowsOf(base, checks, "error", why), ...notTaken(drawn, where, why) };
    }
    const rows = state.rows = [];
    at("checking the error markers");
    try {
      const m = await theme.errorMarkers(page);
      rows.push({ ...base, check: "error-marker", result: m.count ? "fail" : "pass", detail: m.count ? oneLine(m.detail, 600) : `none of: ${theme.markerNames}` });
    } catch (e) {
      if (fatal(e)) throw state.gone;
      rows.push({ ...base, check: "error-marker", result: "error", detail: `the markers could not be read: ${oneLine(e.message, 200)}` });
    }
    const problems = consoleProblems(snap);
    rows.push({
      ...base, check: "console", result: problems.length ? "fail" : "pass",
      detail: problems.length ? oneLine(`${problems.length} on load: ${problems.slice(0, 4).map((p) => oneLine(p, 180)).join(" | ")}${problems.length > 4 ? " | …" : ""}`, 900) : "no console error, hydration warning or uncaught error on load",
    });
    at("checking the overflow");
    try {
      const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
      rows.push({ ...base, check: "overflow", result: o.sw > o.cw ? "fail" : "pass", detail: `scrollWidth ${o.sw} ${o.sw > o.cw ? ">" : "<="} clientWidth ${o.cw}` });
    } catch (e) {
      if (fatal(e)) throw state.gone;
      rows.push({ ...base, check: "overflow", result: "error", detail: `the widths could not be read: ${oneLine(e.message, 200)}` });
    }
    // the drawn counts: after settling, the scheme check and the error markers, in this load; one evaluation per
    // family, before anything only the metrics need, so a stall there never costs a count
    const counts = state.counts = [], uncounted = state.uncounted = [], metrics = state.metrics = [], faults = state.faults = [], plan = [];
    const taken = state.taken = [];
    for (const f of drawn?.counted ?? []) {
      at(`counting ${f.id}`);
      try {
        const c = await countDrawn(page, f.selector);
        counts.push({ ...where, family: f.id, drawn: c.drawn, shown: c.shown });
        taken.push(f);
      } catch (e) {
        if (fatal(e)) throw state.gone;
        counts.push({ ...where, family: f.id, drawn: "", shown: "" });
        uncounted.push({ ...where, family: f.id, why: `the selector threw: ${oneLine(e.message, 200)}` });
      }
    }
    // the metrics: each counted family's shown surfaces measured, one evaluation a family (which records each surface's
    // element, for the crops), as the counting evaluation finds them shown, so the two agree (tieOf checks it); then the
    // body text, whose columns every row takes
    if (run.metrics) {
      const labels = labelSites(run.labels?.[stem] ?? [], theme.labelIds);
      state.measured = 0;
      for (const f of taken) {
        at(`measuring ${f.id}`);
        let c;
        try { c = await measureDrawn(page, f.selector, theme); }
        catch (e) { if (fatal(e)) throw state.gone; faults.push({ ...where, kind: "measures", family: f.id, n: null, why: `the measuring evaluation threw, so the family's surfaces have no rows: ${oneLine(e.message, 200)}` }); state.measured++; continue; }
        for (const s of c.surfaces ?? []) {
          try { const row = metricRow(where, f.id, s, null, labels); metrics.push(row); plan.push({ row, el: s.el }); }
          catch (e) { faults.push({ ...where, kind: "measures", family: f.id, n: s.n, why: `the row could not be made: ${oneLine(e.message, 200)}` }); continue; }
          if (s.fault) faults.push({ ...where, kind: "measures", family: f.id, n: s.n, why: `the measures threw: ${oneLine(s.fault, 200)}` });
          if (s.keyFault) faults.push({ ...where, kind: "key", family: f.id, n: s.n, why: `the key's source threw: ${oneLine(s.keyFault, 200)}` });
        }
        state.measured++;
      }
      at("reading the body text");
      let body = null;
      try { body = await bodyText(page, theme); } catch (e) { if (fatal(e)) throw state.gone; faults.push({ ...where, kind: "body text", family: null, n: null, why: `the body text could not be read: ${oneLine(e.message, 200)}` }); }
      for (const row of metrics) Object.assign(row, bodyColumns(body));
      state.bodyRead = true;
    }
    // the fonts the measured text rendered with, the font files' bytes (waited for FONT_WAIT ms at most) and the maths
    // engines: each that cannot be read is a fonts problem, as the fingerprint is then incomplete
    let fonts = null;
    if (run.metrics) {
      at("reading the fonts");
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
      try { fonts.rendered = [...await renderedFonts(page)]; } catch (e) { if (fatal(e)) throw state.gone; fonts.error = oneLine(e.message, 200); }
      try { fonts.engines = await mathsEngines(page); } catch (e) { if (fatal(e)) throw state.gone; fonts.error ??= oneLine(e.message, 200); }
      if (fonts.error) font(`the fonts the text rendered with, or the maths engines, could not be read: ${fonts.error}`);
      state.fonts = fonts;
    }
    // the crops: after the counts, the metrics and the fonts, in this load (D19, decisions 3, 6 and 7)
    let crops = null;
    if (run.crops) {
      at("taking the crops");
      state.cropsStarted = Date.now();
      try { crops = await cropReading(page, { plan, where, content: theme.content, dir: run.crops.dir, deadline: run.crops.deadline ?? Infinity, buildInfo: stem === theme.buildInfoPage, signal: state.signal }); }
      catch (e) { crops = { files: [], excluded: [], faults: [{ ...where, kind: "crop", family: null, n: null, why: `the reading's crops could not be taken: ${oneLine(e.message, 200)}` }], ms: 0 }; }
      state.crops = crops;
    }
    // a page or browser that went during the crops (each shot a problem): the reading stopped on it, its crops kept
    if (state.gone || page.isClosed() || !browser.isConnected()) throw state.gone ?? new Error("the page or browser went");
    return { rows, counts, uncounted, metrics, faults, fonts, crops };
  } catch (e) {
    state.failedAt ??= state.step;
    throw e;
  } finally {
    if (!state.signal.aborted) state.step = "closing its browser context";
    await closeWithin(ctx);
  }
}

/**
 * A page reading given up (at a time limit, or stopped by an error), settled by the step it was in. What it had made is
 * kept: its rows, its counts, its metrics rows, its problems, its fonts and the crops it had written. A check it had not
 * run is an `error` row naming why, as a check that could not run is (the run exits 1); a family it had not counted is
 * an empty count, with an `uncounted` entry (the whole reading's, family null, where it had counted none; else each
 * family's), as a count that could not be taken is (exit 1). Where it had counted any, each step only the metrics need
 * that it had not finished is a problem of its kind: the families not measured (`measures`), the body text not read
 * (`body text`), the fonts not read (`fonts`) and the crops not taken (`crop`); warnings, by the owner's ruling ("Warn,
 * don't fail"), never a failed run.
 */
function pageGivenUp(run, stem, viewport, scheme, state, why) {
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
  const measured = run.metrics && counted.size > 0;
  const problem = (kind, words) => faults.push({ ...where, kind, family: null, n: null, why: `${why}, so ${words}` });
  if (measured) {
    const taken = state.taken?.length ?? 0, left = taken - (state.measured ?? 0);
    if (!state.taken || left > 0) problem("measures", state.measured ? `the surfaces of ${left} of its ${taken} counted families were not measured` : "none of its surfaces was measured");
    if (!state.bodyRead) problem("body text", "its body text was not read");
    if (!state.fonts) problem("fonts", "the fonts its text rendered with were not read");
  }
  let crops = null;
  if (run.crops && measured) {
    const done = state.crops ?? state.signal.out ?? null;
    crops = {
      files: (done?.files ?? []).map((x) => ({ ...x })),
      excluded: (done?.excluded ?? []).map((x) => ({ ...x })),
      faults: [...(done?.faults ?? []).map((x) => ({ ...x })), ...(state.crops ? [] : [{ ...where, kind: "crop", family: null, n: null, why: `${why}, so ${done ? "the surfaces it had not yet cropped are not" : "none of its surfaces is cropped"}` }])],
      // the time the step had taken, where it had begun
      ms: state.crops ? state.crops.ms : state.cropsStarted ? Date.now() - state.cropsStarted : 0,
    };
  }
  return { rows, counts, uncounted, metrics, faults, fonts: state.fonts ?? null, crops };
}

/** A page reading not started (the run's deadline passed, or no browser): its checks `error` rows, its counts not taken. */
function pageNotStarted(run, stem, viewport, scheme, why) {
  const base = { page: stem, family: "page", viewport, scheme };
  return { rows: rowsOf(base, PAGE_CHECKS, "error", why), ...notTaken(run.drawn, { page: stem, viewport, scheme }, why) };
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
 * The run's browser, relaunched for the readings still to start when the one they would use is no longer to be
 * trusted: it has disconnected (it crashed), a reading's context did not close in CLOSE_LIMIT ms (it stopped
 * answering), or two readings in a row were given up at their limit. The readings already on the old browser go on
 * there, each to its own limit. A browser that cannot be relaunched starts no further reading (`broken`).
 */
function browsers(launch) {
  const all = [], relaunches = [];
  let current = null, pending = null, broken = null, streak = 0;
  const start = (why) => {
    pending = launch().then((b) => { all.push(b); current = b; if (why) relaunches.push({ why, at: new Date().toISOString().replace(/\.\d+Z$/, "Z") }); },
      (e) => { current = null; broken = `the browser could not be ${why ? "relaunched" : "launched"}: ${oneLine(e.message, 200)}`; });
    return pending;
  };
  return {
    all, relaunches,
    first: () => start(null),
    /** The browser for a reading about to start, or null (broken: why); while a relaunch is under way, its browser. */
    async get() {
      for (;;) {
        const waited = pending;
        await waited;
        if (broken) return null;
        if (current) return current;
        if (pending === waited) return null; // no browser and none coming: cannot happen, but never wait for ever
      }
    },
    get broken() { return broken; },
    /** After a reading on `b`: relaunch, where it says so. */
    async after(b, givenUp) {
      streak = givenUp?.cause === "reading limit" ? streak + 1 : 0;
      if (b !== current || broken) return;
      const why = !b.isConnected() ? "the browser disconnected (it crashed or was closed)"
        : givenUp?.closed === false ? `a reading's browser context did not close in ${CLOSE_LIMIT / 1000} s (the browser stopped answering)`
        : streak >= 2 ? "two readings in a row were given up at their time limit" : null;
      if (!why) return;
      streak = 0;
      current = null;
      await start(why);
    },
  };
}

/**
 * Run every check. `site` is { url, origin, publishedBase, mode, base }: `url` the site's base URL, ending in "/".
 * `order` is every page of the site in its order, which the behaviours read (another page, previous and next, the
 * contents); `pages` the pages to give the page-wide checks, by default all of them. `drawn` is the drawn table
 * (table.mjs's readDrawn), or null for no counts; the counts are taken in the page-wide checks' loads, so none are
 * taken without them. `metrics` (default true) measures every surface the counts find shown; none without counts.
 * `labels` is each page's source labels ({ page: [label, …] }, visual.mjs's sourceLabels), the only ids a key takes.
 * `crops` ({ dir, deadline }, or null for none) crops every shown surface into `dir`, after the metrics, which it needs,
 * none past `deadline` (ms since the epoch: the run's crop budget). `deadline` (ms since the epoch) is the run's: no
 * reading starts after it, and none runs past it.
 * Resolves to { rows, counts, uncounted, metrics, faults, fonts, crops, givenUp, notStarted, relaunches, limits,
 * browserVersion }, the rows in the order: features in the table's order (light, then dark; present, then behaviour),
 * then pages in the site's order (desktop, tablet, phone; light, then dark); the counts in the pages' order, then the
 * families in the drawn table's order; `uncounted` each reading not taken, {page, viewport, scheme, family (null for the
 * whole page), why}; the metrics in the counts' order, then by `n`; `faults` each metrics problem, {page, viewport,
 * scheme, kind, family, n, why}; `fonts` every page reading's {rendered, files, frames, engines, error}, or null without
 * metrics; `crops` every page reading's {files, excluded, faults, ms}, or null without crops; `givenUp` each reading
 * given up, {page, family ("page" for the page-wide checks), viewport, scheme, cause, step, why, closed, at}; `notStarted`
 * each reading not started, {page, family, viewport, scheme, why}; `relaunches` each relaunch of the browser, {why, at}.
 */
export async function runChecks({ theme, table, drawn = null, site, order, pages = order, jobs = 4, only = null, pageChecks = true, metrics = true, labels = {}, crops = null, deadline = Infinity, onTask = () => {} }) {
  const b = browsers(() => chromium.launch(process.env.HARNESS_CHROMIUM ? { executablePath: process.env.HARNESS_CHROMIUM } : {}));
  await b.first();
  if (b.broken) throw new Error(b.broken);
  site = { ...site, pages: order };
  const run = { theme, site, drawn, metrics: metrics && !!drawn, labels };
  run.crops = run.metrics && crops?.dir ? crops : null;
  const givenUp = [], notStarted = [];
  // one reading: not started where the run's deadline has passed or there is no browser; else run to its limit, the
  // reading's or what is left of the run's, and settled where it is given up
  const reading = async (who, what, body, settle, unstarted) => {
    const left = deadline - Date.now();
    const browser = left > 0 ? await b.get() : null;
    if (left <= 0 || !browser) {
      const why = left <= 0 ? `not run: the run had reached its ${RUN_LIMIT / 1000} s time limit (HARNESS_RUN_LIMIT) before this reading began` : `not run: ${b.broken ?? "no browser was available"}`;
      notStarted.push({ ...who, why });
      const result = unstarted(why);
      onTask(what, result.rows ?? result, { why });
      return result;
    }
    const { result, givenUp: g } = await limited(Math.min(READING_LIMIT, left), left < READING_LIMIT, (state) => body(browser, state), settle);
    if (g) givenUp.push({ ...who, cause: g.cause, step: g.step, why: g.why, closed: g.closed, at: new Date().toISOString() });
    onTask(what, result.rows ?? result, g);
    await b.after(browser, g);
    return result;
  };
  const tasks = [];
  for (const f of table.features) {
    if (only && !only.has(f.id)) continue;
    for (const scheme of SCHEMES) tasks.push(async () => ({ rows: await reading({ page: f.page, family: f.id, viewport: f.viewport, scheme }, `${f.id} ${scheme}`,
      (browser, state) => featureTask(browser, run, f, scheme, state), (state, why) => featureGivenUp(f, scheme, state, why),
      (why) => rowsOf({ page: f.page, family: f.id, viewport: f.viewport, scheme }, featureChecks(f), "error", why)) }));
  }
  if (pageChecks) {
    for (const stem of pages) for (const viewport of PAGE_VIEWPORTS) for (const scheme of SCHEMES) {
      tasks.push(() => reading({ page: stem, family: "page", viewport, scheme }, `${stem} ${viewport} ${scheme}`,
        (browser, state) => pageTask(browser, run, stem, viewport, scheme, state), (state, why) => pageGivenUp(run, stem, viewport, scheme, state, why),
        (why) => pageNotStarted(run, stem, viewport, scheme, why)));
    }
  }
  try {
    const done = await pool(tasks, jobs);
    return {
      rows: done.flatMap((r) => r.rows),
      counts: done.flatMap((r) => r.counts ?? []),
      uncounted: done.flatMap((r) => r.uncounted ?? []),
      metrics: done.flatMap((r) => r.metrics ?? []),
      faults: done.flatMap((r) => r.faults ?? []),
      fonts: run.metrics ? done.map((r) => r.fonts).filter(Boolean) : null,
      crops: run.crops ? done.map((r) => r.crops).filter(Boolean) : null,
      givenUp, notStarted, relaunches: b.relaunches, limits: LIMITS,
      browserVersion: b.all[0].version(),
    };
  } finally {
    await Promise.all(b.all.map((x) => closeWithin(x)));
  }
}
