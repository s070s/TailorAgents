// Compares every page of a local build with the live site, at each width: visible text lines, accessibility
// attributes (aria-label/alt/title/placeholder), link and form targets, image, video and iframe sources (with srcset), the
// bytes of the site's own pictures (or that one failed to load), form values, page title, the head's metadata (html lang and
// dir, meta name/property, canonical, alternate and icon links, JSON-LD), :root CSS variables, the page's own background (colour and image) and opacity, the computed colours (text, background, SVG fill/stroke, shadows, outlines,
// underlines), borders, background images, opacity, ::before/::after and fonts (family, weight, size/line-height, style,
// alignment) of every meaningful element, and a layout signal (each visible element's left edge, top edge, width and
// height, plus the page height), and the keyframes of endless animations. Each page is scrolled once first, so text that fades
// in on scroll and lazy pictures are compared too. Script timers of 2 s and more wait for this script (holdLongTimers), so a slow
// live site and a fast local build are read in the same state. It is not a pixel compare (SKILL.md step 4 lists what it cannot see): look
// at the page itself for layout changes.
// The pages are those of the build's sitemap (or --paths). Unless --paths chose them, the live sitemap of the same name is
// read too, and a page only it lists is named (ONLY LIVE): the build no longer makes it.
// Pages load with GET only, from the site's own host and the --allow-hosts, and with no trackers (nothing is sent anywhere);
// successful live grabs are cached per job (a failed one is never cached, and the older cache of its page is deleted). The local build
// never loads a file of the live site, also not with --allow-hosts: its old CSS would hide what the build changes.
// Usage: node page-compare.mjs --live <url> --local-root <out folder> [--root-redirect /el] (or --local <url> of a server
// that already runs) --out <folder> [--sitemap <url|file>] [--prefixes /el,/en]
//        [--paths /a,/b] [--widths 1280,390] [--color-scheme light|dark] [--refresh-live]
//        [--shots <folder> [--shot-paths /a,/b]] [--no-layout] [--no-image-bytes] [--label name]
//        [--allow-hosts cdn.example.com]
// --shots saves a before (live) and after (local) picture of every page that differs, and of the --shot-paths pages also when
// they are identical (layout work, the check of the live site after a deploy).
// Pictures and the details file carry the color scheme in their names, so a dark run keeps those of the light run (the details
// file only without --label).
// Prints one line per page×width and "N/N identical". A page the build has and the live site answers with 404 is a NEW PAGE:
// not counted in N/N, and --shots saves its local picture alone. Exit 0 only when every page loaded on both sides and is
// identical; exit 1 on any difference, a NEW PAGE, a page that did not load (status 0 or 4xx/5xx) or whose content could not be read,
// CSS of another host that was not loaded (MISSING CSS names it), CSS the local build links from the live site (LIVE CSS),
// a page only the live sitemap lists (ONLY LIVE), or an empty page list. A live sitemap that cannot be read is said, and
// does not change the exit code.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { compare, safeName } from "./compare.mjs";
import { allowedHosts, countByHost, guardContext, launchBrowser, pagePaths, readArguments, reportBlocked, siteBase, siteOf, sitemapPaths, visit } from "./browser.mjs";

const SETTLE_MS = 1200; // most a page may take to settle (carousels, font swaps) after network idle
const SETTLE_MIN_MS = 300; // always wait this long after the fonts are ready: a late swap must not be missed
const SETTLE_STEP_MS = 150; // the page is settled when its layout and text are the same at two checks this far apart
const TEXT_SETTLE_MS = 3000; // most a page may take when scrolling changed its text: a number that counts up runs 1 to 3 s
const TEXT_STILL_MS = 1200; // such a text must stand still this long: a slow count to a small number rests between two steps
const SCHEMA = 11; // bump when what is read changes, so older live caches are fetched again (11: the head's metadata)
const MIN_SCROLL_STEP = 400; // px; a step is one viewport less 100 px, as in web-quality-audit contrast-scan.mjs
const SCROLL_WAIT_MS = 120;
const MAX_SCROLL_STEPS = 100; // an endless feed must not keep the compare scrolling
const IMAGE_WAIT_MS = 5000; // most a page may wait for what scrolling or a held timer started to load
const IMAGE_STEP_MS = 50;
const HASH_LENGTH = 16;
const LONG_TIMER_MS = 2000; // a script timer this long is held: whether it ran before the reading would depend on the load time
const LAST_TIMER_MS = 10000; // a longer one-time timer never runs: a visitor who reads the page has rarely seen its result
const TIMERS_KEY = "page-compare held timers"; // names the function that runs a frame's held timers
const FRAME_WAIT_MS = 2000; // most a frame may take to answer
const options = readArguments(process.argv.slice(2), "live local local-root root-redirect out sitemap prefixes paths widths color-scheme refresh-live shots shot-paths no-layout no-image-bytes label allow-hosts");
const localRoot = options["local-root"];
if (!options.live || (!options.local && localRoot === undefined) || !options.out) { console.error("usage: --live <url> --local-root <out folder> (or --local <url>) --out <folder>"); process.exit(2); }
if (options.local && localRoot !== undefined) { console.error("give --local or --local-root, not both"); process.exit(2); }
if (options["root-redirect"] && localRoot === undefined) { console.error("--root-redirect needs --local-root"); process.exit(2); }
// --local-root: this process serves the built folder while it runs, so no server has to be started or stopped.
const built = localRoot === undefined ? null : await siteBase(options);
const live = String(options.live).replace(/\/$/, "");
const local = built ? built.base : String(options.local).replace(/\/$/, "");
const out = String(options.out);
const scheme = String(options["color-scheme"] ?? "light");
const layout = !options["no-layout"];
const imageBytes = !options["no-image-bytes"];
const ownHosts = [new URL(live).host, new URL(local).host];
const allowHosts = allowedHosts(options);
const paths = await pagePaths(options, local);
const onlyLive = await pagesOnlyLive(); // { pages } or { pages: [], failure }
const widths = String(options.widths ?? "1280,390").split(",").map(Number);
const shotPaths = options["shot-paths"] === undefined ? [] : [].concat(options["shot-paths"]).flatMap((list) => String(list).split(","));
if (shotPaths.length && !options.shots) { console.error("--shot-paths needs --shots <folder>"); process.exit(2); }
const unknownShotPaths = shotPaths.filter((path) => !paths.includes(path));
if (unknownShotPaths.length) { console.error(`--shot-paths: ${unknownShotPaths.join(", ")} is not one of the compared pages (write it as the sitemap or --paths does)`); process.exit(2); }
mkdirSync(join(out, "livecache"), { recursive: true });
if (options.shots) mkdirSync(String(options.shots), { recursive: true });
const loaded = (status) => status >= 200 && status < 400;

// The query passes an edge cache that would answer with an older sitemap. A slash at the end makes no other page.
async function pagesOnlyLive() {
  if (options.paths) return { pages: [] };
  const name = String(options.sitemap ?? "sitemap.xml").split(/[\\/]/).pop().split("?")[0];
  const withoutSlash = (path) => path.replace(/(?<=.)\/$/, "");
  const built = new Set(paths.map(withoutSlash));
  try {
    const listed = await sitemapPaths(`${live}/${name}?x=${Date.now()}`, options.prefixes);
    return { pages: listed.filter((path) => !built.has(withoutSlash(path))) };
  } catch (error) { return { pages: [], failure: error.message }; }
}

// Runs in the page. ownHosts: the live and the local host, left out of every address, so both builds of one page match;
// stamp: the value of the x=<time> cache-buster this script put into the live address.
function collect({ ownHosts, stamp }) {
  // CSS animations and transitions with an end jump to it, endless ones (a pulsing button) go back to their start: one caught
  // half way would read as another opacity. Only here, in the same step as the reading: the page hears of an end too late to
  // act on it. Done any earlier, a carousel that waits for the end of its progress bar would be pushed on to another slide.
  // (Before a second reading it is, on both sides alike; the first one has read the slide it leaves.)
  const endlessAnimations = [];
  for (const animation of document.getAnimations()) {
    if (!(animation.timeline instanceof DocumentTimeline)) continue; // tied to the scroll position: the same on both sides at the top
    const endless = !Number.isFinite(animation.effect.getComputedTiming().endTime);
    if (animation.playState === "paused" && !endless) continue; // the page holds it: what it shows now is what a visitor sees
    if (endless) endlessAnimations.push({ animation, held: animation.playState === "paused" });
    try { if (endless) { animation.pause(); animation.currentTime = 0; } else animation.finish(); } catch { /* cannot be set: read as it is */ }
  }
  const normalise = (text) => (text || "").replace(/\s+/g, " ").trim();
  const ownText = (element) => normalise([...element.childNodes].filter((node) => node.nodeType === 3).map((node) => node.textContent).join(" "));
  const hasSize = (element) => { const rect = element.getBoundingClientRect(); return rect.width > 0 && rect.height > 0; };
  // Takes the stamp and the live and local host out of a text, also where they are part of a share link (percent-encoded once
  // or twice).
  const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const encodedForms = (text) => [text, encodeURIComponent(text), encodeURIComponent(encodeURIComponent(text))];
  const [asks, ands, colons, slashes] = ["?", "&", ":", "//"].map(encodedForms);
  const stampForms = stamp ? asks.map((ask, depth) => new RegExp(`(${escaped(ask)}|${ands[depth]})x(?:=|%(?:25)*3D)${stamp}(${ands[depth]})?`, "gi")) : [];
  const hostForms = ownHosts.flatMap((host) => encodedForms(host).map((form, depth) => new RegExp(`(?:(?:https?${colons[depth]})?${slashes[depth]})?${escaped(form)}(?![\\w-]|\\.\\w)`, "gi")));
  const neutral = (text) => {
    const unstamped = stampForms.reduce((rest, form) => rest.replace(form, (_, lead, tail) => (tail ? lead : "")), text);
    return hostForms.reduce((rest, form) => rest.replace(form, "(own host)"), unstamped);
  };
  // The path of an own address; an address of another host, tel:, mailto: and data: stay whole, but for an own address inside
  // them. "#top" and "?page=2" stay as written: a live site may add a slash to the page's own path. blob: is random per load.
  const addressOf = (url) => {
    if (/^data:/i.test(url)) return url;
    if (/^([#?]|$)/.test(url)) return neutral(url).replace(/^\?(?=#|$)/, "");
    try {
      const parsed = new URL(url, document.baseURI);
      if (parsed.protocol === "blob:") return "blob:";
      return neutral(ownHosts.includes(parsed.host) ? parsed.pathname + parsed.search + parsed.hash : parsed.href);
    } catch { return neutral(url); }
  };
  // A long value (an embedded picture) keeps its head and a checksum of the whole.
  const shorten = (text) => { if (text.length <= 200) return text; let sum = 0; for (let i = 0; i < text.length; i++) sum = (sum * 31 + text.charCodeAt(i)) % 4294967291; return `${text.slice(0, 160)}… (${text.length} characters, sum ${sum})`; };
  const plainUrls = (value) => shorten(value.replace(/url\("([^"]*)"\)/g, (_, url) => `url(${addressOf(url)})`));
  const backgroundImage = (style) => `${plainUrls(style.backgroundImage)} ${style.backgroundSize} ${style.backgroundPosition} ${style.backgroundRepeat}`;
  const fontOf = (style) => `${style.fontFamily.split(",")[0].replace(/["']/g, "").trim()} ${style.fontWeight} ${style.fontSize}/${style.lineHeight} ${style.fontStyle} ${style.textAlign}`;
  const SIDES = ["Top", "Right", "Bottom", "Left"];
  const borderOf = (style, side) => (style[`border${side}Width`] !== "0px" && style[`border${side}Style`] !== "none" ? `${style[`border${side}Width`]} ${style[`border${side}Style`]} ${style[`border${side}Color`]}` : "");
  // What ::before or ::after paints, "" when there is none. The size goes into the layout box.
  const pseudoOf = (element, name) => {
    const style = getComputedStyle(element, `::${name}`);
    if (["none", "normal", ""].includes(style.content) || style.display === "none") return { look: "", size: "" };
    const parts = [plainUrls(style.content), fontOf(style), style.color, `bg ${style.backgroundColor}`, style.backgroundImage === "none" ? "" : backgroundImage(style), ...SIDES.map((side) => borderOf(style, side)), `opacity ${style.opacity}`];
    return { look: parts.filter(Boolean).join(" "), size: ` ${name} ${[style.width, style.height].map((length) => (parseFloat(length) >= 0 ? Math.round(parseFloat(length)) : length)).join("x")}` };
  };
  const rows = [];
  for (const element of document.body.querySelectorAll("*")) {
    if (["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "IFRAME"].includes(element.tagName)) continue;
    const style = getComputedStyle(element);
    const tag = element.tagName.toLowerCase();
    const label = ownText(element) || element.getAttribute("aria-label") || element.getAttribute("alt") || addressOf(element.getAttribute("href") || "").replace(/^https?:\/\/[^/]+/, "") || "";
    const pseudos = { before: pseudoOf(element, "before"), after: pseudoOf(element, "after") };
    const hasBorder = SIDES.some((side) => borderOf(style, side));
    const meaningful = label || ["a", "button", "svg", "input", "path", "circle", "rect", "img"].includes(tag) || style.backgroundColor !== "rgba(0, 0, 0, 0)" || hasBorder || style.backgroundImage !== "none" || style.opacity !== "1" || pseudos.before.look || pseudos.after.look;
    if (!meaningful) continue;
    const props = { color: style.color, bg: style.backgroundColor };
    if (ownText(element)) props.font = fontOf(style);
    if (style.backgroundImage !== "none") props.bgimg = backgroundImage(style);
    for (const side of SIDES) if (borderOf(style, side)) props[`b${side[0]}`] = borderOf(style, side);
    if (style.opacity !== "1") props.opacity = style.opacity;
    for (const [name, { look }] of Object.entries(pseudos)) if (look) props[name] = look;
    if (element instanceof SVGElement) { props.fill = style.fill; props.stroke = style.stroke; }
    if (style.boxShadow !== "none") props.shadow = style.boxShadow.replace(/\s\d+(\.\d+)?px/g, "");
    if (style.outlineStyle !== "none") props.outline = style.outlineColor;
    if (style.textDecorationLine !== "none") props.deco = style.textDecorationColor;
    const rect = element.getBoundingClientRect();
    // A faded box may have no size of its own while its floating or absolute content has.
    const sized = hasSize(element) || (style.opacity !== "1" && [...element.querySelectorAll("*")].some(hasSize));
    const visible = sized && style.visibility !== "hidden" && Number(style.opacity) > 0;
    // In its place but not to be seen: opacity 0, or shrunk to nothing by a transform (offsetWidth leaves transforms out).
    const faded = !visible && style.visibility !== "hidden" && (sized || (element.offsetWidth > 0 && element.offsetHeight > 0));
    rows.push({ key: `${tag}|${label.slice(0, 50)}|${normalise(element.innerText ?? "").slice(0, 40)}`, visible, faded, props, box: `x${Math.round(rect.left)} y${Math.round(rect.top + window.scrollY)} w${Math.round(rect.width)} h${Math.round(rect.height)}${pseudos.before.size}${pseudos.after.size}` });
  }
  const lines = document.body.innerText.split("\n").map(normalise).filter(Boolean);
  const attributes = [...document.querySelectorAll("[aria-label],[alt],[title],[placeholder]")].map((element) => `${element.tagName.toLowerCase()}:${element.getAttribute("aria-label") ?? ""}|${element.getAttribute("alt") ?? ""}|${element.getAttribute("title") ?? ""}|${element.getAttribute("placeholder") ?? ""}`);
  const images = [...document.images].map((image) => `img-src:${addressOf(image.getAttribute("src") || image.currentSrc || "")}`);
  const srcsets = [...document.querySelectorAll("[srcset]")].map((element) => `srcset:${element.getAttribute("srcset").trim().split(/,\s+|(?<=\s[\d.]+[wxh]),/).map((candidate) => { const [url, ...size] = candidate.trim().split(/\s+/); return [addressOf(url), ...size].join(" "); }).join(", ")}`);
  // Link and form targets, also those inside closed menus.
  const targets = [];
  for (const [selector, name] of [["a[href], area[href]", "href"], ["form[action]", "action"], ["[formaction]", "formaction"], ["iframe[src], video[src], audio[src], source[src]", "src"], ["video[poster]", "poster"]]) {
    for (const element of document.body.querySelectorAll(selector)) targets.push(`${element.tagName.toLowerCase()}-${name}:${normalise(element.textContent).slice(0, 40)}|${addressOf(element.getAttribute(name).trim())}`);
  }
  // What form fields and input buttons show; hidden ones (tokens, times) and passwords stay out.
  const values = [...document.body.querySelectorAll("input:not([type=hidden i], [type=password i]), select, textarea")].filter((element) => element.getClientRects().length && (element.value || element.checked)).map((element) => `${element.tagName.toLowerCase()}-value:${neutral(normalise(element.value))}${element.checked ? " (checked)" : ""}`);
  // Endless animations are read at their start only, so what they do later is compared by their keyframes. Sorted: the order of
  // animations started by a script depends on timing.
  const animations = endlessAnimations.flatMap(({ animation: { effect }, held }) => {
    const { duration, delay, direction } = effect.getTiming();
    const name = `animation:${effect.target.tagName.toLowerCase()}|${ownText(effect.target).slice(0, 40)}${effect.pseudoElement ?? ""} ${duration}ms delay ${delay} ${direction}${held ? " paused" : ""}`;
    return effect.getKeyframes().map(({ offset, computedOffset, easing, composite, ...props }) => `${name} at ${computedOffset} ${easing}: ${Object.keys(props).sort().map((prop) => `${prop} ${plainUrls(String(props[prop]))}`).join("; ")}`);
  }).sort();
  // What the head tells a search engine and the browser, none of it on the screen. Stamps that a build or a session changes
  // stay out; the order of these tags means nothing.
  const stamps = /csrf|xsrf|nonce|generator|build|version|revision|commit/i;
  const { lang, dir } = document.documentElement;
  const head = lang || dir ? [`head:html lang=${lang} dir=${dir}`] : [];
  for (const meta of document.querySelectorAll("meta[name], meta[property]")) {
    const name = meta.getAttribute("name") ?? meta.getAttribute("property");
    if (!stamps.test(name)) head.push(`head:meta ${name}=${shorten(neutral(meta.getAttribute("content") ?? ""))}`);
  }
  for (const link of document.querySelectorAll("link[rel][href]")) {
    const rel = link.getAttribute("rel").toLowerCase().trim().split(/\s+/);
    if (rel.includes("stylesheet") || !rel.some((type) => ["canonical", "alternate", "icon"].includes(type))) continue;
    head.push(`head:link ${rel.join(" ")} ${link.getAttribute("hreflang") ?? ""} ${shorten(addressOf(link.getAttribute("href").trim()))}`);
  }
  for (const script of document.querySelectorAll('script[type="application/ld+json" i]')) {
    let data = script.textContent;
    try { data = JSON.stringify(JSON.parse(data)); } catch { data = normalise(data); }
    head.push(`head:ld+json ${shorten(neutral(data))}`);
  }
  const rootVariables = {}; const rootStyle = getComputedStyle(document.documentElement);
  for (const sheet of document.styleSheets) { try { for (const rule of sheet.cssRules) if (rule.selectorText === ":root" || rule.selectorText === "html") for (const name of rule.style) if (name.startsWith("--")) rootVariables[name] = rootStyle.getPropertyValue(name).trim(); } catch { /* cross-origin sheet */ } }
  const pageBackground = (element, style) => [style.opacity === "1" ? "" : `opacity ${style.opacity}`, style.backgroundColor, style.backgroundImage === "none" ? "" : backgroundImage(style), ...["before", "after"].map((name) => { const { look } = pseudoOf(element, name); return look && `${name} ${look}`; })].filter(Boolean).join(" ");
  const reading = { rows, lines, attributes: [...attributes, ...images, ...srcsets, ...targets, ...values, ...animations, ...head.sort()], title: document.title, rootVariables, bodyBg: pageBackground(document.body, getComputedStyle(document.body)), htmlBg: pageBackground(document.documentElement, rootStyle), height: document.documentElement.scrollHeight };
  for (const { animation, held } of endlessAnimations) if (!held) try { animation.play(); } catch { /* left as it is */ } // a second reading must not take it for one the page holds
  return reading;
}

// Scrolls the whole page once, then back to the top, so reveal-on-scroll text and lazy pictures are there to compare.
// "instant": a page with smooth scrolling would still be on its way at the next step.
// loading: the requests still under way that count (see grab). A lazy picture that scrolling down never starts is not waited for.
async function revealByScrolling(page, loading) {
  const { height, step } = await page.evaluate((minimum) => ({ height: document.documentElement.scrollHeight, step: Math.max(minimum, window.innerHeight - 100) }), MIN_SCROLL_STEP);
  for (let count = 0, top = 0; top < height && count < MAX_SCROLL_STEPS; count++, top += step) {
    await page.evaluate((y) => window.scrollTo({ top: y, behavior: "instant" }), top);
    await page.waitForTimeout(SCROLL_WAIT_MS);
  }
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await waitForRequests(page, loading);
}

async function waitForRequests(page, loading) {
  const deadline = Date.now() + IMAGE_WAIT_MS;
  while (loading.size && Date.now() < deadline) await page.waitForTimeout(IMAGE_STEP_MS);
}

// Runs in every frame before the page's own scripts. A timer of LONG_TIMER_MS or more does not start: the page gets a number it
// can clear, and a one-time timer waits for runHeldTimers(). A repeating one never runs, so a slider stays on its slide.
function holdLongTimers({ long, last, key }) {
  const { setTimeout: start, setInterval: repeat, clearTimeout: stop } = window;
  const held = new Map(); // number the page got → its one-time timer
  const started = new Map(); // number the page got → number of the timer that runs it now
  const holding = (native, once) => function (handler, delay, ...rest) {
    const wait = delay | 0; // as the browser reads it: "3000" is 3000, a number past 32 bits is not long
    if (wait < long) return native.call(window, handler, delay, ...rest);
    const id = start.call(window, () => {}, 2 ** 31 - 1); // a number of the browser's own, never given out twice
    if (once && wait <= last) held.set(id, { handler, wait, rest });
    return id;
  };
  const clear = (id) => { const number = Number(id); held.delete(number); stop.call(window, started.get(number) ?? number); };
  Object.assign(window, { setTimeout: holding(start, true), setInterval: holding(repeat, false), clearTimeout: clear, clearInterval: clear });
  // By length, not by the time they were set, which depends on the load time. The browser itself runs a string or passes the
  // extra arguments, and a timer may still clear a later one.
  window[Symbol.for(key)] = () => {
    const due = [...held].sort(([, one], [, other]) => one.wait - other.wait);
    held.clear();
    for (const [id, { handler, rest }] of due) { stop.call(window, id); started.set(id, start.call(window, handler, 0, ...rest)); }
    return due.length;
  };
}

// Runs the held one-time timers once, in every frame, after a first reading: a preloader that hides the page for 3 s, a late
// step of a staggered reveal or a box that comes later would else hide what differs. True when there were any. A timer that
// opens another page must not take this one away: the answer 204 leaves the browser where it is.
async function runHeldTimers(page) {
  await page.route("**/*", (route) => { const request = route.request(); return request.isNavigationRequest() && request.frame() === page.mainFrame() ? route.fulfill({ status: 204 }) : route.fallback(); });
  const run = (frame) => frame.evaluate((key) => window[Symbol.for(key)]?.() ?? 0, TIMERS_KEY).catch(() => 0);
  const counts = await Promise.all(page.frames().map((frame) => Promise.race([run(frame), page.waitForTimeout(FRAME_WAIT_MS)])));
  return counts.some((count) => count > 0);
}

// Before a screenshot: puts each endless animation, which collect() left at its start, at a point where its element shows, so
// a box that starts unseen is in the picture. Half way first, where most differ from their start. The same on both sides.
function poseEndlessAnimations() {
  for (const animation of document.getAnimations()) {
    const { endTime, delay, duration } = animation.effect.getComputedTiming();
    if (!(animation.timeline instanceof DocumentTimeline) || Number.isFinite(endTime)) continue;
    const { target, pseudoElement } = animation.effect;
    const shows = () => {
      const style = getComputedStyle(target, pseudoElement); const rect = target.getBoundingClientRect();
      return Number(style.opacity) > 0 && style.visibility !== "hidden" && (pseudoElement || (rect.width > 0 && rect.height > 0));
    };
    try { animation.pause(); for (const part of [0.5, 0.25, 0.75, 0]) { animation.currentTime = delay + duration * part; if (shows()) break; } } catch { /* cannot be set: shot as it is */ }
  }
}

// What the page shows now: its text, and a number that changes when any element moves, resizes or fades. Two equal ones mean
// the page stopped changing. The number is NaN (never equal) while an animation runs that ends within timeLeft: the page may
// still act on its end.
function pageState(timeLeft) {
  const text = document.body.innerText;
  const endsSoon = (animation) => animation.playState === "running" && animation.timeline instanceof DocumentTimeline && animation.effect.getComputedTiming().endTime - animation.currentTime < timeLeft;
  if (document.getAnimations().some(endsSoon)) return { text, sum: NaN };
  let sum = document.documentElement.scrollHeight;
  for (const element of document.body.querySelectorAll("*")) {
    const rect = element.getBoundingClientRect();
    sum = (sum * 31 + Math.round(rect.left) * 7 + Math.round(rect.top + window.scrollY) * 13 + Math.round(rect.width) * 17 + Math.round(rect.height) + Math.round(getComputedStyle(element).opacity * 100) * 19) % 1000000007;
  }
  return { text, sum };
}

// Waits until the fonts are ready and the layout is the same at two checks in a row, at most SETTLE_MS in total; a page that
// never stops moving is grabbed after that time. A text that is not textBefore (the one before the scroll) may be a number
// that still counts: it must stand still for TEXT_STILL_MS, at most TEXT_SETTLE_MS in total.
async function settle(page, textBefore) {
  const started = Date.now();
  await page.evaluate(() => document.fonts.ready).catch(() => { /* no font API: the checks below still run */ });
  await page.waitForTimeout(SETTLE_MIN_MS);
  const look = () => page.evaluate(pageState, started + SETTLE_MS - Date.now()).catch(() => ({ text: textBefore, sum: 0 }));
  let previous = await look(); let textChanged = Date.now();
  while (Date.now() + SETTLE_STEP_MS < started + (previous.text === textBefore ? SETTLE_MS : TEXT_SETTLE_MS)) {
    await page.waitForTimeout(SETTLE_STEP_MS);
    const current = await look();
    const sameText = current.text === previous.text;
    if (!sameText) textChanged = Date.now();
    const layoutDone = current.sum === previous.sum || Date.now() >= started + SETTLE_MS;
    if (layoutDone && sameText && (current.text === textBefore || Date.now() - textChanged >= TEXT_STILL_MS)) return;
    previous = current;
  }
}

const hostOf = (url) => { try { return new URL(url).host; } catch { return ""; } };
// The hosts of the live site: --live and where the live page ended up.
const liveSiteHosts = (liveHost) => [new URL(live).host, liveHost].filter(Boolean);
const firstLine = (error) => error.message.split("\n")[0];
const emptyData = () => ({ rows: [], lines: [], attributes: [], title: "", rootVariables: {}, bodyBg: "", htmlBg: "", height: 0 });

// liveHost: where the live page ended up, for the local grab: --live example.com may redirect to www.example.com.
async function grab(browser, base, path, width, { liveHost, shotFile } = {}) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, isMobile: width < 768, hasTouch: width < 768, reducedMotion: "reduce", colorScheme: scheme, serviceWorkers: "block" });
  const blockedFiles = await guardContext(context, base, allowHosts, base === live ? [] : liveSiteHosts(liveHost)); // GET to the site's own host only: no form posts, no analytics, no third-party calls
  await context.addInitScript(holdLongTimers, { long: LONG_TIMER_MS, last: LAST_TIMER_MS, key: TIMERS_KEY });
  const page = await context.newPage();
  page.on("dialog", (dialog) => dialog.dismiss());
  const separator = path.includes("?") ? "&" : "?";
  const stamp = base === live ? String(Date.now()) : "";
  const cacheBust = stamp ? `${separator}x=${stamp}` : "";
  const loading = new Set(); // requests under way, of the types that count
  const awaited = ["image", "script", "stylesheet"];
  page.on("request", (request) => { if (awaited.includes(request.resourceType())) loading.add(request); });
  for (const end of ["requestfinished", "requestfailed"]) page.on(end, (request) => loading.delete(request));
  const images = {}; const reading = []; // path → checksum of the picture's bytes (another picture may keep the old file name), or "failed"
  page.on("response", (response) => {
    let request = response.request();
    if (request.resourceType() !== "image" || !/^https?:/.test(response.url())) return;
    while (request.redirectedFrom()) request = request.redirectedFrom(); // under the address the page asked for
    const { pathname, search } = new URL(request.url());
    if (response.status() >= 400) images[pathname + search] = "failed";
    if (!response.ok()) return;
    // An SVG is text: a Windows checkout may have CRLF where the live site has LF.
    const isSvg = /^image\/svg\+xml/i.test(response.headers()["content-type"] ?? "");
    const lineEndsAlike = (bytes) => (isSvg ? Buffer.from(bytes.toString("latin1").replaceAll("\r\n", "\n"), "latin1") : bytes);
    reading.push(response.body().then((bytes) => { images[pathname + search] = createHash("sha256").update(lineEndsAlike(bytes)).digest("hex").slice(0, HASH_LENGTH); }).catch(() => { /* body gone (page closed): not compared */ }));
  });
  const answer = await visit(page, base + path + cacheBust);
  let data = emptyData(); let readError = "";
  if (answer.status) {
    const scrollAndSettle = async (textBefore) => {
      await revealByScrolling(page, loading).catch(() => { /* the page went away or never answers: collect() below shows what is there */ });
      await settle(page, textBefore);
    };
    const textNow = () => page.evaluate(() => document.body.innerText).catch(() => null);
    // The longest first: example.com is also the end of www.example.com, which must go as a whole.
    const siteHosts = [...new Set([...ownHosts, liveHost ?? hostOf(page.url())])].filter(Boolean).sort((one, other) => other.length - one.length);
    const read = () => page.evaluate(collect, { ownHosts: siteHosts, stamp }).catch((error) => { readError ||= firstLine(error); return emptyData(); });
    await scrollAndSettle(await textNow());
    data = await read();
    // After the scroll, which may set such timers itself. What they load comes first: it may again fade in on scroll.
    const textBefore = await textNow();
    awaited.push("fetch", "xhr"); // only now: the page's first ones had their time in visit()
    if (await runHeldTimers(page)) {
      await page.waitForTimeout(SCROLL_WAIT_MS);
      await waitForRequests(page, loading);
      await scrollAndSettle(textBefore);
      data.later = await read();
    }
    await Promise.race([Promise.all(reading), page.waitForTimeout(IMAGE_WAIT_MS)]); // a camera picture never ends
    data.images = images;
    if (shotFile) {
      await page.evaluate(poseEndlessAnimations).catch(() => { /* shot as it is */ });
      await page.screenshot({ path: shotFile, fullPage: true }).catch((error) => console.log(`NO PICTURE ${shotFile}: ${firstLine(error)}`));
    }
  } else if (shotFile) console.log(`NO PICTURE ${shotFile}: ${answer.error}`);
  data.url = page.url().replace(/[?&]x=\d+$/, "");
  // 0 = no answer (timeout, server down), or a page that could not be read: two empty readings would count as identical.
  data.status = readError ? 0 : answer.status;
  data.error = readError ? `content not read: ${readError}` : answer.error;
  data.blocked = [...blockedFiles];
  data.schema = SCHEMA;
  data.allowHosts = allowHosts.join();
  data.base = base; // a cache made for another --live site (staging vs production) is never reused
  await context.close();
  return data;
}

const browser = await launchBrowser();
// Closed in finally, so a failed page never leaves the browser (and its profile folder) behind.
try {
  const report = []; const blockedFiles = new Map(); const liveFiles = new Map(); // liveFiles: files of the live site the local build asked for
  for (const path of paths) for (const width of widths) {
    const cacheFile = join(out, "livecache", `${safeName(path)}-${width}-${scheme}.json`);
    let before = null;
    if (existsSync(cacheFile) && !options["refresh-live"]) {
      try { before = JSON.parse(readFileSync(cacheFile, "utf8")); } catch { before = null; }
      if (!before || before.schema !== SCHEMA || before.base !== live || before.allowHosts !== allowHosts.join() || !loaded(before.status)) before = null; // old format, other live site or hosts, or a failed grab: fetch again
    }
    if (!before) {
      rmSync(cacheFile, { force: true }); // else a failed grab leaves the older one, and a rerun without --refresh-live reads it as the live page
      before = await grab(browser, live, path, width);
      if (loaded(before.status)) writeFileSync(cacheFile, JSON.stringify(before));
    }
    const liveHost = hostOf(before.url);
    const after = await grab(browser, local, path, width, { liveHost });
    const liveSites = liveSiteHosts(liveHost).map(siteOf);
    for (const [url, type] of before.blocked) blockedFiles.set(url, type);
    for (const [url, type] of after.blocked) (liveSites.includes(siteOf(hostOf(url))) ? liveFiles : blockedFiles).set(url, type);
    const result = compare(path, width, before, after, { layout, imageBytes });
    const newPage = before.status === 404 && loaded(after.status); // only the build has it: a content change, not a failed load
    if (newPage) result.newPage = true;
    if (options.shots && (newPage || (result.loaded && (!result.identical || shotPaths.includes(path))))) {
      const shotBase = join(String(options.shots), `${safeName(path)}-${width}-${scheme}`);
      if (!newPage) await grab(browser, live, path, width, { shotFile: `${shotBase}-before.png` }); // a fresh live grab, not the cached one
      await grab(browser, local, path, width, { liveHost, shotFile: `${shotBase}-after.png` });
    }
    report.push(result);
    if (newPage) { console.log(`NEW PAGE  ${path}@${width} (not live yet)`); continue; }
    const failed = (side, data) => (loaded(data.status) ? "" : ` ${side}=${data.status || data.error || "no answer"}`);
    const loadNote = result.loaded ? "" : `  NOT LOADED:${failed("live", before)}${failed("local", after)}`;
    const statusNote = result.loaded && result.status !== "same" ? `  HTTP live=${before.status} local=${after.status}` : "";
    const missingNote = after.status === 404 ? " (page missing in the build — is the output folder complete?)" : "";
    console.log(`${result.identical ? "same" : result.loaded ? "DIFF" : "FAIL"}  ${path}@${width}${loadNote}${statusNote}${missingNote}  text=${result.textOnlyLive.length}/${result.textOnlyLocal.length} attr=${result.attrOnlyLive.length}/${result.attrOnlyLocal.length} styles=${result.styleDiffs.length} elements=${result.unmatchedLiveVisible}/${result.unmatchedLocalVisible} layout=${result.layoutDiffs.length} pictures=${result.imageDiffs.length} vars=${result.variableDiffs.length} sets=${Object.keys(result.styleSetDiff).join(",") || "-"}${result.background === "same" ? "" : " background=changed"}`);
  }
  const compared = report.filter((result) => !result.newPage);
  const newPages = report.length - compared.length;
  const identical = compared.filter((result) => result.identical).length;
  const notLoaded = compared.filter((result) => !result.loaded).length;
  const detailFile = join(out, `${options.label ?? `compare-${scheme}`}.json`);
  writeFileSync(detailFile, JSON.stringify(report, null, 1));
  console.log(`${identical}/${compared.length} identical${notLoaded ? `, ${notLoaded} NOT LOADED (not a pass)` : ""}${newPages ? `, ${newPages} NEW PAGE (not live yet; not a pass)` : ""}${onlyLive.pages.length ? `, ${onlyLive.pages.length} only on the live site (not a pass)` : ""} (${paths.length} pages × ${widths.length} widths, ${scheme}${layout ? "" : ", layout not compared"}${imageBytes ? "" : ", picture bytes not compared"}); details: ${detailFile}`);
  const missingCss = reportBlocked(blockedFiles, allowHosts);
  const liveCss = [...liveFiles.values()].includes("stylesheet");
  if (liveCss) console.log(`LIVE CSS (not a pass): the local build links files of the live site, which it never loads here: ${countByHost(liveFiles)}. Its own CSS was not read. Build it with the local address (or relative links) and compare again`);
  else if (liveFiles.size) console.log(`blocked, files of the live site that the local build links: ${countByHost(liveFiles)}`);
  if (onlyLive.pages.length) console.log(`ONLY LIVE: ${onlyLive.pages.join(", ")} (not in the build's sitemap)`);
  if (onlyLive.failure) console.log(`live sitemap not read (${onlyLive.failure}): a page that only the live site has is not named`);
  process.exitCode = report.length > 0 && identical === report.length && !missingCss && !liveCss && !onlyLive.pages.length ? 0 : 1;
} finally {
  await browser.close();
  await built?.close();
}
