# visual-safe-deploy — reference

## Reading differences
page-compare.mjs prints one line per page and width with counts only, such as `text=1/0 attr=0/0 styles=3` (`1/0` = one
only on the live page, none only on the local one). What differs is in the details file its summary line names
(`<out>/compare-light.json` or `compare-dark.json`, with `--label` `<out>/<label>.json`): one entry per page and width,
with these keys:
- `textOnlyLive`, `textOnlyLocal`: text lines on one side only;
- `title` and `status`: `same`, or the live one and the local one (a title has no count: `DIFF` with only zeros);
- `attrOnlyLive`, `attrOnlyLocal`: attributes (aria-label, alt, title, placeholder), `input-value:` and other form values,
  `img-src:` and `srcset:` paths, and targets such as
  `a-href:<text>|<address>` or `form-action:` (the live and the local host are left out, any other host is kept;
  `(own host)` = the page's own address inside a share link), and `animation:<element>` with one line per keyframe of an
  endless animation, and the head's metadata as `head:` lines (`head:html lang=…`, `head:meta <name>=…`, `head:link …`,
  `head:ld+json …`; a meta that holds a build time differs on every build: name it);
- `styleDiffs`: style changes as `old -> new` per element: computed colours, borders (`[bT]` = top: width, style,
  colour), `[bgimg]`,
  `[opacity]`, `[before]`/`[after]`, and `[font]` for family, weight, size, style;
  `styleSetDiff` (`sets=`): values that occur on one side only, whatever the element;
- `unmatchedElements` (`elements=`): elements on one side only, also faded-out ones.
  A plain box that got an opacity (0 = it is gone for the visitor), a border or a `::before` counts here;
- `layoutDiffs` (element left and top edges, widths and heights, page height), `background` for the page's own
  background or opacity, and `variableDiffs` (`vars=`) for `:root` CSS variables;
- `imageDiffs` (`pictures=`): another picture under the same path, or one that loads on one side only (often a file
  missing in the build). When every picture of a site differs although it looks the same,
  the live host recompresses pictures: compare a few by eye, rerun with `--no-image-bytes` and say so in the report.

A number that counts up when it scrolls into view is read once it stands still, at most 3 s after the scroll. A longer count is read
half way: only that number differs, and by another amount in each run. Rerun once to see that, compare the end number on both
pages (or in both sources) yourself and name it in the report; the result stays "not identical".

Animation lines that differ only in duration or delay, and by other amounts in each run, come from a script that picks them at
random: rerun once to see that and name it in the report; the result stays "not identical".

A slider or changing word driven by a script timer of 2 s or more is read in the same states on both sides (`references/compare-coverage.md`);
the `--shots` show the page after its held timers ran, so a difference in its first slide or in a notice that goes away is only
in the list.
One driven by a shorter timer or frame by frame (`requestAnimationFrame`) can still be caught at another point, so its differences
change from run to run. Layout only: rerun with `--no-layout` and say so in the report. Text, styles or elements too:
compare its slides on both pages yourself and name it in the report; the result stays "not identical".

`NOT LOADED` = status 0 or 4xx/5xx on one side; it is never a pass. `NEW PAGE` (live answers 404, the build's page
loads) is reported instead of it: also not a pass, but a content change for the approved list (SKILL.md step 4).

## Asking for the go
Write the question after the run, with the numbers from its summary line: `<N>/<N>` counts checks, one per page and
width, so the pages have a number of their own (`68/68 identical (34 pages × 2 widths, light)` → `<P>` is 34):
```
The new version is identical to the live site: <P> pages at <widths>, <N>/<N> checks identical in <modes>.
Put it live now? a) Yes (recommended) — visitors see no difference. b) Not now — nothing changes.
If yes: I put it live (deploy), wait until the site shows the new version (wait-live), re-compare the changed pages
live (then every page), and re-record the baseline. If live differs, I prepare an undo (`git revert -m 1 <merge sha>`)
and put it live only with your go.
```
The "If yes" line is fixed: every go question carries it word for word, also the re-ask after a fix ("now <N>/<N>
identical in <modes>, after <fix>; put it live?") and a question that lists changes. For a look or content change,
replace the first line with each changed page and its before/after shots. A go answers this exact result; any later
failed or changed run voids it (SKILL.md step 6).
A release with a migration: the revert alone is no way back (SKILL.md step 10), so add one sentence after the "If yes"
line that names the data step of the undo (the tried restore or the down migration).

## After a deploy (always, in this order)
1. `wait-live.mjs` for the pushed SHA (cache-busting; no version file: SKILL.md step 8). Timeout → tell the Owner; do not push again.
2. Re-compare live with `--refresh-live` against the tested build, every mode compared before; look at fresh shots of the
   changed pages (`--shots` with a new folder and `--shot-paths`, SKILL.md step 9).
3. Different or broken → recommend `git revert -m 1 <merge sha>` (or the profile's rollback), push it only with the
   Owner's go, then wait-live and re-compare.
4. Re-record the baseline (`repo-fingerprint.mjs`) after pulling the production checkout to the deployed SHA.
