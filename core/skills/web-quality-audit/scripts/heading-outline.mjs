// Heading outline check per page: exactly one visible <h1>, no skipped levels (h2 → h4), no empty headings (a label or the alt text
// of a picture counts as text), plus the page title and <html lang>. Prints only pages with problems (or every outline with --show-all).
// Usage: node heading-outline.mjs (--base <url> | --local-root <built folder>) [--sitemap <url|file>] [--prefixes /el,/en]
//        [--paths /a,/b] [--widths 390,1280] [--show-all] [--json <file>] [--allow-hosts cdn.example.com]
// Every page is read at each width; what holds at only some of them is reported with those widths (@390).
// Loads pages GET-only from their own host and the --allow-hosts, with no trackers. Exit 0 = every page checked (problems or
// not); 1 = no page list, a page did not load (listed), or CSS of another host is missing (MISSING CSS names it: it may hide
// or show headings).
import { writeFileSync } from "node:fs";
import { allowedHosts, guardContext, launchBrowser, pagePaths, readArguments, reportBlocked, siteBase, visit } from "./browser.mjs";

const options = readArguments(process.argv.slice(2), "base sitemap prefixes paths width widths show-all json allow-hosts local-root");
if (!options.base && !options["local-root"]) { console.error("missing --base (or --local-root <built folder>)"); process.exit(2); }
const site = await siteBase(options);
const { base } = site;
const paths = await pagePaths(options, base);
const widths = String(options.widths ?? options.width ?? "390,1280").split(",").map(Number);

function readOutline() {
  const visible = (element) => { const rect = element.getBoundingClientRect(); const style = getComputedStyle(element); return rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && !element.closest("[hidden],[aria-hidden='true']"); };
  // The name a screen reader reads: a label, else the text with the alt texts of the pictures in it.
  const nameOf = (node) => {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent;
    if (node.nodeType !== Node.ELEMENT_NODE || /^(script|style)$/i.test(node.tagName)) return "";
    const label = node.getAttribute("aria-label");
    if (label?.trim()) return ` ${label} `;
    return node.tagName === "IMG" ? ` ${node.alt} ` : [...node.childNodes].map(nameOf).join("");
  };
  const headingName = (element) => {
    const labels = (element.getAttribute("aria-labelledby") ?? "").split(/\s+/).map((id) => document.getElementById(id)).filter(Boolean);
    return [labels.map(nameOf).join(" "), nameOf(element)].map((name) => name.replace(/\s+/g, " ").trim()).find(Boolean) ?? "";
  };
  const headings = [...document.querySelectorAll("h1,h2,h3,h4,h5,h6,[role='heading']")].map((element) => ({
    level: Number(element.getAttribute("aria-level") ?? (/^H[1-6]$/.test(element.tagName) ? element.tagName.slice(1) : 2)), // ARIA default level is 2
    text: headingName(element).slice(0, 60),
    visible: visible(element),
  }));
  return { title: document.title, lang: document.documentElement.lang, headings };
}

function outlineProblems(outline) {
  const problems = [];
  const visibleOnes = outline.headings.filter((heading) => heading.visible);
  const h1Count = visibleOnes.filter((heading) => heading.level === 1).length;
  if (h1Count !== 1) problems.push(`${h1Count} visible h1 (want 1)`);
  let previous = 0;
  for (const heading of visibleOnes) {
    if (previous && heading.level > previous + 1) problems.push(`skips h${previous} → h${heading.level} at "${heading.text}"`);
    if (!heading.text) problems.push(`empty h${heading.level}`);
    previous = heading.level;
  }
  if (!outline.title) problems.push("no <title>");
  if (!outline.lang) problems.push("no <html lang>");
  return problems;
}

const browser = await launchBrowser();
// Closed in finally, so a failed page never leaves the browser (and its profile folder) behind.
try {
  const views = []; // one page per width
  for (const width of widths) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: "block" });
    const blocked = await guardContext(context, base, allowedHosts(options));
    views.push({ width, blocked, page: await context.newPage() });
  }
  const report = []; let checked = 0; let pagesWithProblems = 0; const failed = [];
  for (const path of paths) {
    const outlines = new Map(); // the same outline at two widths is reported once
    for (const { width, page } of views) {
      const answer = await visit(page, base + path);
      if (!answer.ok) { failed.push(`${path}@${width}: ${answer.status || answer.error}`); continue; }
      const outline = await page.evaluate(readOutline);
      const key = JSON.stringify(outline);
      if (!outlines.has(key)) outlines.set(key, { outline, widths: [] });
      outlines.get(key).widths.push(width);
    }
    const found = [...outlines.values()];
    if (found.reduce((count, entry) => count + entry.widths.length, 0) === widths.length) checked++;
    if (found.some((entry) => outlineProblems(entry.outline).length)) pagesWithProblems++;
    const lines = new Map(); // widths that would print the same get one line
    for (const { outline, widths: sameAt } of found) {
      const problems = outlineProblems(outline);
      report.push({ path, widths: sameAt, problems, outline });
      const text = JSON.stringify(options["show-all"] ? outline : problems);
      lines.set(text, { outline, problems, at: [...(lines.get(text)?.at ?? []), ...sameAt] });
    }
    for (const { outline, problems, at } of lines.values()) {
      if (!problems.length && !options["show-all"]) continue;
      console.log(`${path}${at.length < widths.length ? ` @${at.join(",")}` : ""}  ${problems.length ? "PROBLEMS: " + problems.join("; ") : "ok"}`);
      if (options["show-all"]) for (const heading of outline.headings) console.log(`   ${"  ".repeat(Math.max(0, heading.level - 1))}h${heading.level}${heading.visible ? "" : " (hidden)"} ${heading.text}`);
    }
  }
  console.log(`pages ${paths.length}; checked ${checked}; with heading problems ${pagesWithProblems}`);
  if (failed.length) console.log(`NOT LOADED (not checked, ${failed.length}): ${failed.join("; ")}`);
  if (options.json) writeFileSync(String(options.json), JSON.stringify({ failed, report }, null, 1));
  const missingCss = reportBlocked(new Map(views.flatMap((view) => [...view.blocked])), allowedHosts(options));
  process.exitCode = failed.length || missingCss ? 1 : 0;
} finally {
  await browser.close();
  await site.close();
}
