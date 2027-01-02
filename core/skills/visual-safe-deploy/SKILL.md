---
name: visual-safe-deploy
description: Use for any deploy or engine upgrade of a live client site (is this build identical to live?). Not for content changes or test verdicts.
---

# Visual-safe deploy

A live client site must change only where the change was approved. The compare reads what Chrome renders on every page,
not the source diff: engine changes, CSS order or a font weight can alter pages nobody edited. Live pages are loaded with
GET only, from the site's own host (another one only when `--allow-hosts` names it) and with no trackers, so the check
never sends anything and never counts as a visit in the client's statistics.

## 0. Read the project profile first
Read {{agents:project-profile}} (walk up from the working directory). You need, per live site: live URL, repo +
production branch (does a push deploy?), build command and output folder, root redirect, version-check URL and field,
compare widths, deploy method (e.g. engine read-tree), baseline location, who approves, standing deploy go (if any),
client rules and the approved-items list. If missing, ask the user once for: the live URL; the repo/branch whose push
deploys; the build command + output folder; how to tell which version is live (a version file, or none); who must
approve visible changes. Propose the profile text and write it at the workspace root only after the user's OK. If the
profile's deploy-method script (e.g. the read-tree upgrade) is missing, stop and ask; do not improvise it.

## Steps
1. **Prepare in a worktree**, never in the production checkout (the profile's worktree command, or
   `node "{{agents:skills-dir}}/parallel-helpers/scripts/worktree.mjs" add … --node-modules copy`). Apply the change
   (or the engine upgrade by the profile's method). Run the project's checks.
   Does the change alter the database structure or stored data (a migration in the diff)? Then, before it goes live:
   the old code still runs on the new structure (tech-guides `databases/sql`, migrations), a backup exists and its
   restore was tried, and the way back names both; otherwise stop and ask.
2. **Build** (profile command). No server to start: step 3 serves the output folder itself while it runs.
3. **Compare** every sitemap page at the profile widths (default 1280 and 390):
   ```
   node "{{agents:config-dir-home}}/scripts/heavy.mjs" -- node "{{agents:skills-dir}}/visual-safe-deploy/scripts/page-compare.mjs" --live <live url> --local-root <out> [--root-redirect /el] --out <scratch>/compare --shots <plan folder>/shots [--prefixes /el,/en] [--refresh-live] [--allow-hosts <cdn host>]
   ```
   Pages come from the build's `sitemap.xml` (only the path of each `<loc>`, so locs naming the live host still compare
   the local build; a sitemap index is followed), and the live sitemap of the same name is read for pages the build lost.
   Use `--refresh-live` on the first run of a job (the live cache may be from an older version). Run it a second time with `--color-scheme dark` when the profile's colour guard covers dark,
   the site has a dark theme, or the change touches colours.
   The script sets its own `TEMP`/`TMP` for the browser. heavy.mjs prints only the last 10 lines (20 on failure): with
   more pages and widths than that, read the `DIFF`, `FAIL` and `NEW PAGE` lines in the log it names.
4. **Read the result.** Exit 0 and `N/N identical` = every page loaded on both sides and matches, after one scroll, in
   texts, attributes, link and form targets, pictures, fonts, colours, borders, layout and head metadata (`head:` lines:
   language, meta, canonical, JSON-LD); an element shown on one side
   only is a difference. It is not a pixel compare: for layout work (section variants, alignment, spacing) add
   `--shot-paths /a,/b` with the worked-on pages and look at their `--shots` pairs (without it only differing pages are
   shot).
   **Not compared**, so `identical` says nothing about them: click, hover, swipe and open-menu states, other hosts not
   allowed, iframe, video, canvas and SVG drawings, corner radius, shadows, filters, picture crop, masks, `clip-path`,
   stacking, transforms, letter spacing, list markers, one-time or scroll-tied animations, script motion, long timers and
   the rest of the head (build, version and CSRF stamps, `http-equiv`, script and preload links).
   When the change may touch one of these, read `references/compare-coverage.md`, look at it yourself and say so.
   Exit 1 = a difference, `FAIL … NOT LOADED`, `NEW PAGE`, `MISSING CSS`, `LIVE CSS`, `ONLY LIVE`, or no pages (sitemap missing or empty).
   `ONLY LIVE` = pages of the live sitemap that the build's does not list: a removed page is a content change and needs
   the explicit OK like any other (step 6). `live sitemap not read` = dropped pages were not looked for: compare the two
   page lists yourself and say what you found.
   `MISSING CSS` = another host's stylesheet was blocked, so both sides were read without it: even `N/N identical` is no
   pass; rerun with the `--allow-hosts` it prints, also in every later run of this job. `LIVE CSS` = the build links its
   CSS by the live address, so its own CSS was not read and no option loads it: build with the local address or relative
   links.
   **NOT LOADED is never a pass**, however "basically identical" the rest: rerun the same command once without
   `--refresh-live` (of the live pages only the failed ones load again); still NOT LOADED → stop, find out why (live
   down? local server or build broken?) and tell the Owner: no deploy. `local=404`: the build folder is incomplete or
   changed during the run; rebuild, rerun. `NEW PAGE` (live answers 404, the build's page loads) is no failed load but a
   content change, allowed only when the page is on the approved list: name it with its `-after.png` (`--shots`; it has
   no before) in the go question; it is not counted in N/N. Every other difference is counted on its page's line and written in the
   details file the summary line names (how to read each kind: `reference.md` → "Reading differences") and is either the
   intended change or a regression to fix before going further.
5. **Screenshots for the Owner.** For every changed page `--shots` saved
   `<page>-<hash>-<width>-<light|dark>-before.png` (a fresh live grab; `<page>` is the path with `_` for its symbols) and
   `-after.png`; send the pairs of every mode that differs, with a side-by-side sheet when it helps (web-quality-audit
   `compare-sheet.mjs`), by the owner-report skill. Never shoot admin, inbox or form-submission screens (personal data).
   **Sending files:** as the owner-report skill says (no sending tool: list each full absolute path; never write
   "attached" or "sent" for a file that was not sent).
6. **Approval gate.** If any content or look differs (texts, photos, layout, colours, fonts), stop and ask for an
   explicit OK, naming each change. Unapproved = don't deploy. A brand-colour request that does not name the exact
   existing colour ("make it brand-coloured") goes to client-content-guard: offer the site's existing colours and wait.
   Never change a client's brand colours unless asked.
   Engine-only work with N/N identical in **every mode compared** (light, and dark when step 3 required it) may be
   deployed without a new OK only when the user's request set that condition before the run ("deploy if nothing
   changes") or the profile grants a standing go for identical deploys of that site; restate the condition and the
   result per mode before pushing. Otherwise ask once with the result per mode.
   **A go never survives a failed or changed result.** A go given on, or before, a run that then failed (a difference,
   NOT LOADED, 33/34) is void, also a conditional one, also "push it, it's basically identical"; so is a go given for
   light when dark was compared too. After the fix and a clean rerun, ask again, stating the new result ("now N/N
   identical in light and dark, after <fix>; deploy?"): the Owner approved a result that no longer exists. **Every go
   question, the re-ask included, uses the template in `reference.md` → "Asking for the go", both lines, its "If yes"
   line word for word** (never "then the full chain above"). Compare-only jobs ("is it identical? don't deploy") stop
   here: report and clean up.
7. **Deploy** by the profile's method (usually `git merge --no-ff` into the production branch + push, from the lead
   session or the `releaser`, through gated-ship when the repo has a check chain). Push a production branch only with an explicit go for
   this deploy, or a standing go the profile grants for that exact kind. Note the merge and pushed SHAs. Steps 8-11
   always follow a deploy; any plan or answer that includes a deploy names them (wait live, re-compare live, rollback if
   different, baseline), and messages report numbers only from runs already done, never "N/N identical" typed before the
   run.
8. **Wait for live:** `node "{{agents:skills-dir}}/visual-safe-deploy/scripts/wait-live.mjs" --url <live>/build-info.json --expect <sha> [--field commitSha]`
   ({{agents:visual-safe-deploy-1}}; adds `?x=<time>` to skip edge caches; a short SHA matches the full one; exit 1 on timeout).
   No version file (the profile says "none"): no wait-live. Confirm the deploy before step 9 by the host's deploy record
   naming the pushed SHA, or by a changed page showing the new content (fetched with `?x=<time>`). Neither possible:
   report the deploy as unconfirmed; a difference in step 9 alone is then no reason to roll back.
9. **Verify live:** rerun page-compare with `--refresh-live` against the same local build, in every mode compared before
   → expect N/N identical. Add `--shots <plan folder>/shots-live --shot-paths <changed pages>` (a new folder, so the
   step 5 pictures stay) and look at them: `-before.png` is now the live site and must show the approved "after". Do not
   click on the live site; never submit forms or press call/booking buttons.
10. **Roll back if live is wrong** (not identical or broken): tell the Owner at once with the differing pages and
    recommend `git revert -m 1 <merge sha>` (or the profile's rollback method). A migration ran: the revert alone is no
    way back, name the data step too. Prepare the revert commit right away, but
    push it only with the Owner's go; ask at once, marked urgent when the site is down or shows wrong medical, legal or
    price facts. Exception: with a standing rollback go in the profile for the case at hand, push the revert (only back
    to the last version verified live) and tell the Owner right after. Then wait-live and re-compare against the last
    approved build.
11. **Re-record the baseline** if the profile keeps one, after pulling the production checkout to the deployed SHA:
    `node "{{agents:skills-dir}}/visual-safe-deploy/scripts/repo-fingerprint.mjs" --repo <production checkout> --out <baseline folder>`
12. **Clean up** the worktree and temp folders; report "deployed <sha>; N/N identical except <approved pages>;
    live verified; baseline re-recorded".

`scripts/browser.mjs` is the same file in web-quality-audit: after editing one copy, copy it over the other and check
that `diff` prints nothing.

## Hard rules
- Never deploy a content or look change without an explicit OK.
- Never contact the client: no form submits, bookings, calls or sign-ups.
- Never read secrets or tokens. Free plans only.
- Never build in a checkout whose dev server runs; keep the repo's line endings.
