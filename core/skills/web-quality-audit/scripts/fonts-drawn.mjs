// Which fonts a page really draws (not just what CSS asks for): for headings, a long paragraph, menu links and
// buttons it prints the computed family/weight/size/case and the platform fonts Chrome used for the glyphs
// (DevTools CSS.getPlatformFontsForNode). A fallback font showing up here means the web font is missing a glyph
// (often Greek) or did not load. A variable web font reports its file's default name ("Commissioner Thin") even when
// it draws weight 700 — the css weight is the one used.
// Usage: node fonts-drawn.mjs (--url <url> [--url <url2>] | --base <url> [--sitemap <url|file>] [--prefixes /el,/en]
//        [--paths /a,/b]) [--widths 390,1280] [--selectors "h1,h2,h3,p,nav a,button"] [--show-all] [--json <file>]
//        [--shot <folder>] [--local-root <built folder>: served here in place of --base; --url is then a path]
// --url prints every sample of those pages (width 1280). --base reads every page of the list at each width (390 and
// 1280) and prints only the samples drawn with a system font or with nothing, each kind once (--show-all: every
// sample), then the fonts of the whole site; --json holds every sample.
// Loads pages GET-only with no trackers (other hosts are allowed: web fonts often come from a CDN).
// Exit 1 when a page did not load.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { guardContext, launchBrowser, pagePaths, readArguments, siteBase, visit } from "./browser.mjs";

const options = readArguments(process.argv.slice(2), "url base sitemap prefixes paths width widths selectors show-all json shot local-root");
if ((options.url && options.base) || !(options.url || options.base || options["local-root"])) { console.error("give --url <url> for single pages, or --base <url> or --local-root <built folder> for a whole site"); process.exit(2); }
const wholeSite = !options.url;
const site = await siteBase(options);
const pageUrl = (url) => (options["local-root"] ? new URL(url, `${site.base}/`).href : url);
const targets = wholeSite ? (await pagePaths(options, site.base)).map((path) => ({ url: site.base + path, place: path })) : [].concat(options.url).map((url) => ({ url: pageUrl(url), place: url }));
const widths = String(options.widths ?? options.width ?? (wholeSite ? "390,1280" : "1280")).split(",").map(Number);
const listAll = !wholeSite || Boolean(options["show-all"]);
const selectors = String(options.selectors ?? "h1,h2,h3,p,nav a,button");
const PER_SELECTOR = 2; // a couple of samples per kind keeps the output short

function markSamples({ selectors, perSelector }) {
  const samples = [];
  for (const selector of selectors.split(",")) {
    const candidates = [...document.querySelectorAll(selector.trim())].filter((element) => {
      if (element.hasAttribute("data-fonts-drawn")) return false; // sampled for an earlier selector: a second id would replace its first
      const rect = element.getBoundingClientRect();
      const minimumText = selector.trim() === "p" ? 60 : 1; // a real paragraph, not a one-word caption
      return rect.width > 0 && rect.height > 0 && element.textContent.trim().length >= minimumText;
    });
    for (const element of candidates.slice(0, perSelector)) {
      const id = String(samples.length);
      element.setAttribute("data-fonts-drawn", id);
      const style = getComputedStyle(element);
      samples.push({ id, selector: selector.trim(), text: element.textContent.replace(/\s+/g, " ").trim().slice(0, 30), family: style.fontFamily.slice(0, 70), weight: style.fontWeight, size: style.fontSize, transform: style.textTransform, spacing: style.letterSpacing });
    }
  }
  return samples;
}

const browser = await launchBrowser();
// Closed in finally, so a failed page never leaves the browser (and its profile folder) behind.
try {
  const failed = []; const checked = []; const faults = new Map(); const siteFonts = new Map(); let faulty = 0;
  if (options.shot) mkdirSync(String(options.shot), { recursive: true });
  for (const width of widths) for (const { url, place } of targets) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: "block" });
    await guardContext(context, url, ["*"]);
    const page = await context.newPage();
    const answer = await visit(page, url);
    if (!answer.ok) { failed.push(`${widths.length > 1 ? `${place}@${width}` : place}: ${answer.status || answer.error}`); await context.close(); continue; }
    await page.evaluate(() => document.fonts.ready);
    const samples = await page.evaluate(markSamples, { selectors, perSelector: PER_SELECTOR });
    const loaded = await page.evaluate(() => [...new Set([...document.fonts].filter((font) => font.status === "loaded").map((font) => `${font.family.replace(/"/g, "")} ${font.weight}`))]);
    const devtools = await page.context().newCDPSession(page);
    await devtools.send("DOM.enable"); await devtools.send("CSS.enable");
    const { root } = await devtools.send("DOM.getDocument", { depth: -1 });
    if (listAll) console.log(`== ${url}${widths.length > 1 ? ` (width ${width})` : ""}\nweb fonts loaded: ${loaded.join(", ") || "none"}`);
    for (const sample of samples) {
      const { nodeId } = await devtools.send("DOM.querySelector", { nodeId: root.nodeId, selector: `[data-fonts-drawn="${sample.id}"]` });
      const { fonts } = await devtools.send("CSS.getPlatformFontsForNode", { nodeId });
      const names = fonts.map((font) => `${font.familyName}${font.isCustomFont ? "" : " (system)"}`);
      const drawn = fonts.map((font, index) => `${names[index]} ×${font.glyphCount}`).join(", ");
      const line = `${sample.selector.padEnd(6)} "${sample.text}"  css=${sample.family} w${sample.weight} ${sample.size} ${sample.transform}  drawn=${drawn}`;
      checked.push({ place, width, ...sample, drawn });
      for (const name of names.length ? names : ["nothing"]) siteFonts.set(name, (siteFonts.get(name) ?? 0) + 1);
      if (listAll) console.log(line);
      if (fonts.length && fonts.every((font) => font.isCustomFont)) continue;
      faulty++;
      const kind = JSON.stringify([sample.selector, sample.family, sample.weight, names]);
      const fault = faults.get(kind) ?? { line, places: [] };
      fault.places.push(`${place}@${width}`);
      faults.set(kind, fault);
    }
    const shotName = (new URL(url).hostname + new URL(url).pathname).replace(/\W+/g, "-").replace(/-+$/, ""); // one file per page, not per host
    if (options.shot) await page.screenshot({ path: join(String(options.shot), `${shotName}${widths.length > 1 ? `-${width}` : ""}.png`) });
    await context.close();
  }
  if (!listAll) for (const { line, places } of faults.values()) console.log(`${line}  — ${places.length} places, e.g. ${places[0]}`);
  if (failed.length) console.log(`NOT LOADED (${failed.length}): ${failed.join("; ")}`);
  if (options.json) writeFileSync(String(options.json), JSON.stringify({ failed, samples: checked }, null, 1));
  // Last, because heavy.mjs prints only the end of the output.
  if (wholeSite) console.log(`fonts drawn in ${checked.length} samples: ${[...siteFonts].sort((a, b) => b[1] - a[1]).map(([name, count]) => `${name} ${count}`).join(", ") || "none"}\npages ${targets.length} × widths ${widths.join(",")}; text samples checked ${checked.length}; drawn with a system font or nothing ${faulty}`);
  process.exitCode = failed.length ? 1 : 0;
} finally {
  await browser.close();
  await site.close();
}
