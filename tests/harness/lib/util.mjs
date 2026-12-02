// Helpers every check uses: viewports, page loads with one retry, settling, counting a locator or a drawn selector,
// fetching a link.
//
// This file is the same in QuantEcon/test-lecture-theme-sphinx and QuantEcon/test-lecture-theme-mystmd.

// #15's three viewports, and `wide`, where the Sphinx theme hides a feature at 1280 (bin/site-features.yml's header).
// Plain viewports, not emulated devices: no touch, no mobile user agent, device scale factor 1.
export const VIEWPORTS = {
  desktop: { width: 1280, height: 800 },
  wide: { width: 1440, height: 900 },
  tablet: { width: 820, height: 1180 },
  phone: { width: 390, height: 844 },
};
export const PAGE_VIEWPORTS = ["desktop", "tablet", "phone"];

/** One line, at most `max` characters, for a CSV detail. */
export function oneLine(s, max = 400) {
  const t = String(s ?? "").replace(/\u001b\[[0-9;]*[A-Za-z]/g, "").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

// how long a page load waits for its `load` event: 60 s, or what HARNESS_LOAD_TIMEOUT sets (ms), where it is a finite
// number of more than 0 and at most 600000 (the self-test shortens it for the run whose first load is held back);
// anything else falls back to 60 s
export function loadTimeout(value) {
  const ms = Number(value);
  return Number.isFinite(ms) && ms > 0 && ms <= 600_000 ? ms : 60_000;
}
const LOAD_TIMEOUT = loadTimeout(process.env.HARNESS_LOAD_TIMEOUT);

/**
 * Load `url`, once more after 3 s if the first try answers 5xx or fails to connect (the live sites have answered
 * 503 for a moment). Resolves to { ok, status, detail }; `ok` is a 2xx or 3xx final answer. `beforeRetry`, where
 * given, is called just before the second try: the reading's own hook for what the first document left behind (its
 * font requests, which will never settle and are no longer the reading's). Nothing else a page does (a navigation that
 * leaves the document in place, a frame's navigation) calls it.
 */
export async function load(page, url, { beforeRetry = null } = {}) {
  let last = "";
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      if (attempt === 2) { try { await beforeRetry?.(); } catch {} }
      const r = await page.goto(url, { waitUntil: "load", timeout: LOAD_TIMEOUT });
      const status = r ? r.status() : 0;
      if (status >= 500 && attempt === 1) { last = `answered ${status}`; await sleep(3000); continue; }
      return { ok: status > 0 && status < 400, status, detail: `${url} answered ${status}${attempt > 1 ? ` (second try; the first ${last})` : ""}` };
    } catch (e) {
      last = oneLine(e.message, 160);
      if (attempt === 2) return { ok: false, status: 0, detail: `${url} did not load: ${last}` };
      await sleep(3000);
    }
  }
}

/** Wait until the document stops changing: the element count and the page height hold for three polls 250 ms apart. */
export async function stableDom(page, { timeout = 10_000 } = {}) {
  await page.waitForFunction(() => {
    const w = window;
    const sig = `${document.getElementsByTagName("*").length}:${document.documentElement.scrollHeight}`;
    if (w.__harnessSig === sig) w.__harnessPolls = (w.__harnessPolls ?? 0) + 1;
    else { w.__harnessSig = sig; w.__harnessPolls = 0; }
    return w.__harnessPolls >= 3;
  }, undefined, { timeout, polling: 250 }).catch(() => {});
}

/**
 * Wait in the page for `ready()` (a function the page runs, returning a promise, such as `() => document.fonts.ready`)
 * to settle, `ms` at most: true when it settled, false when it did not in time (or the evaluation failed). The bound
 * runs in the page, so a promise that never settles (a web font whose bytes never come keeps `document.fonts.ready`
 * pending) never holds the reading; a page whose main thread has stopped answers nothing, and the reading's own time
 * limit (engine.mjs) gives it up in the step it is in.
 */
export async function readyWithin(page, ready, ms) {
  const wait = inPage((ms) => Promise.race([
    Promise.resolve().then(harnessReady).then(() => true, () => true),
    new Promise((r) => setTimeout(() => r(false), ms)),
  ]), `function harnessReady() { return (${String(ready)})(); }`);
  return page.evaluate(wait, ms).catch(() => false);
}

/**
 * Network idle (bounded, `idle` ms), the page's web fonts (`document.fonts.ready`, `fonts` ms at most), then a stable
 * document (`stable` ms at most). Each wait ends at its bound, and settling goes on.
 */
export async function settleBase(page, { idle = 20_000, fonts = 15_000, stable = 10_000 } = {}) {
  await page.waitForLoadState("networkidle", { timeout: idle }).catch(() => {});
  await readyWithin(page, () => document.fonts.ready, fonts);
  await stableDom(page, { timeout: stable });
}

// The in-page helpers below run in the browser. Each is written once and declared inside every evaluation that needs
// it (inPage), so the drawn counts and the metrics (visual.mjs) read "shown" and a text filter in exactly one way.

/** Visible as Playwright means it: a non-empty bounding box and no `visibility: hidden`. Runs in the page. */
export function harnessShown(e) {
  const r = e.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && (e.checkVisibility ? e.checkVisibility({ visibilityProperty: true }) : getComputedStyle(e).visibility !== "hidden");
}

/**
 * With a text filter (a drawn selector's {in, text}), only the elements whose own text, or the text of their first
 * `in` descendant, whitespace collapsed and trimmed, matches the regular expression `text` (the `u` flag); without
 * one, every element. Runs in the page.
 */
export function harnessFiltered(els, filter) {
  if (filter?.text == null) return els;
  const re = new RegExp(filter.text, "u");
  return els.filter((e) => { const t = filter.in ? e.querySelector(filter.in) : e; return !!t && re.test((t.textContent ?? "").replace(/\s+/g, " ").trim()); });
}

/**
 * A function for page.evaluate or locator.evaluateAll: `main` (a function expression), called with the evaluation's
 * arguments, with each of `helpers` declared beside it in the page: a named function (or method), or the source of a
 * declaration.
 */
export function inPage(main, ...helpers) {
  const declared = (h) => { const s = String(h).trim(); return typeof h === "string" || /^(async\s+)?function\b/.test(s) ? s : `function ${s}`; };
  return new Function("...args", `${helpers.map(declared).join("\n")}\nreturn (${String(main)})(...args);`);
}

// [matched, visible]: how many elements the selector matches, after the text filter, and how many of those are shown
const COUNT = inPage((els, filter) => {
  const kept = harnessFiltered(els, filter);
  return [kept.length, kept.filter(harnessShown).length];
}, harnessShown, harnessFiltered);

/** The locator's parts: a string is one unnamed part, a mapping is named parts, null is no locator. */
export function partsOf(locator) {
  if (locator == null) return null;
  return typeof locator === "string" ? [["", locator]] : Object.entries(locator);
}

/**
 * Count every part of a locator on the page: [{ name, selector, matched, visible }]. A selector the page cannot parse
 * throws, and the check that asked becomes an `error` row.
 */
export async function countParts(page, locator) {
  const out = [];
  for (const [name, selector] of partsOf(locator)) {
    const [matched, visible] = await page.locator(selector).evaluateAll(COUNT);
    out.push({ name, selector, matched, visible });
  }
  return out;
}

/**
 * Count a family's drawn selector on the page (drawn.yml; D18): { drawn, shown }. `drawn` is every element the
 * selector matches, shown or not; `shown` how many of those are visible, by the test `present` counts with. A string
 * is a Playwright selector, every match counting; {select, in, text} counts the elements `select` matches whose text
 * matches `text` (COUNT above). Nothing is scrolled, hovered or opened, so what a fold hides is drawn and not shown. A
 * selector the page cannot parse throws, and the count is not taken.
 */
export async function countDrawn(page, selector) {
  const spec = typeof selector === "string" ? { select: selector } : selector;
  const filter = spec.text != null ? { in: spec.in ?? null, text: spec.text } : null;
  const [drawn, shown] = await page.locator(spec.select).evaluateAll(COUNT, filter);
  return { drawn, shown };
}

export function describeCounts(counts) {
  return counts.map((c) => `${c.name ? `${c.name} ` : ""}${c.matched} (${c.visible} visible)`).join("; ");
}

const answers = new Map(); // one result per URL for the run: fewer requests (to github.com above all), and a host that
                           // does not answer costs its time once, not once per check

/** Did the request get an answer about the link? Not when it failed to connect, was rate-limited (429) or hit a 5xx. */
export const answered = (r) => r.status > 0 && r.status !== 429 && r.status < 500;

/**
 * Fetch `url` from the page's browser context, following redirects; on a 429 or a 5xx, or a failure to connect, twice
 * more, after its Retry-After (at most 10 s) or 3 s and 6 s, each try given 15 s: at most about a minute for a host
 * that never answers. Resolves to { status, url, error, body? }; status 0 when no answer came. The result, answered
 * or not, is kept for the rest of the run, so each URL is asked for once.
 */
export async function fetchUrl(page, url, { body = false, method = "GET", deadline = Infinity } = {}) {
  const key = `${method} ${url}${body ? " +body" : ""}`;
  if (answers.has(key)) {
    const kept = await answers.get(key);
    // a fetch another check's budget cut short is tried again by a check that still has time
    if (!kept.cut || deadline - Date.now() < 2000) return kept;
  }
  const p = fetchOnce(page, url, body, method, deadline);
  answers.set(key, p);
  return p;
}

// `deadline` is the asking check's time budget (engine.mjs gives each behaviour one): no try starts, and no retry
// waits, past it, so a slow or rate-limited host leaves the check `skip` rather than overrunning its time limit
async function fetchOnce(page, url, body, method, deadline) {
  const cut = (o) => ({ ...o, cut: true, error: o.error ?? `no time left in the check's budget to try again (answered ${o.status})` });
  let out = { status: 0, url, error: "no time left in the check's budget", cut: true };
  for (let attempt = 1; attempt <= 3; attempt++) {
    const left = deadline - Date.now();
    if (left < 2000) return attempt === 1 ? out : cut(out);
    let wait;
    try {
      const r = await page.context().request.fetch(url, { method, maxRedirects: 10, failOnStatusCode: false, timeout: Math.min(15_000, left) });
      out = { status: r.status(), url: r.url(), body: body ? await r.text().catch(() => "") : undefined, retried: attempt > 1 };
      if (answered(out) || attempt === 3) return out;
      wait = Math.min(10, Number(r.headers()["retry-after"]) || 3 * attempt) * 1000;
    } catch (e) {
      out = { status: 0, url, error: oneLine(e.message, 160) };
      if (attempt === 3) return out;
      wait = 3000 * attempt;
    }
    if (Date.now() + wait + 2000 > deadline) return cut(out);
    await sleep(wait);
  }
  return out;
}

/** "a.b/c answers 200" for a detail, the URL shortened. */
export function said(url, r) {
  const u = String(url).replace(/^https?:\/\//, "");
  if (!r.status) return `${u} did not answer (${r.error})`;
  return `${u} answers ${r.status}${r.status === 429 ? " (rate-limited)" : ""}`;
}

/** Run `fn` with a time limit; a check that hangs becomes an error row rather than a hung job. */
export async function withTimeout(ms, fn, what) {
  let timer;
  try {
    return await Promise.race([fn(), new Promise((_, fail) => { timer = setTimeout(() => fail(new Error(`${what} took longer than ${ms / 1000} s`)), ms); })]);
  } finally { clearTimeout(timer); }
}

/**
 * A behaviour that meets the site in a state it cannot go on from (a control not shown, or not pressable, or a step
 * that leads nowhere) throws this: the row is `fail`, a fact about the site, where any other throw is an `error`,
 * a check that could not run.
 */
export class SiteFault extends Error {}

/**
 * Press a control as a reader would: it must be shown within 5 s and take the click within 10 s, else a SiteFault
 * says which. `target` is a Locator (its first match) or an ElementHandle.
 */
export async function press(target, what, { button, force, timeout = 10_000 } = {}) {
  const el = typeof target.first === "function" ? target.first() : target;
  const shown = typeof el.waitFor === "function"
    ? await el.waitFor({ state: "visible", timeout: 5000 }).then(() => true, () => false)
    : await el.waitForElementState("visible", { timeout: 5000 }).then(() => true, () => false);
  if (!shown && !force) throw new SiteFault(`${what} is not shown, so it cannot be operated`);
  try {
    await el.click({ timeout, ...(button ? { button } : {}), ...(force ? { force } : {}) });
  } catch (e) {
    if (e?.name === "TimeoutError") throw new SiteFault(`${what} could not be pressed: ${oneLine(String(e.message).split("\n")[0], 160)}`);
    throw e;
  }
}

export { sleep };
