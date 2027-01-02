# What page-compare.mjs compares

**Compared** (`identical` = all match, in the same order, after the page was scrolled once): texts, attributes, form
values, link and form targets, image sources (with `srcset`) and picture bytes, fonts, computed colours, background
images, borders, opacity, `::before`/`::after`, endless animations (their keyframes), layout signal (element left and
top edges, widths and heights, page height) and the head's metadata (`<html lang dir>`, `<meta name|property>`,
canonical, alternate and icon links, JSON-LD; in any order). A visible or faded-out element with no partner on the other side, or one
that is shown on one side only, counts as a difference. It is not a pixel compare.

**Not compared:** what a click, hover, swipe or open menu shows (of hidden parts only attributes and targets count),
anything from another host that `--allow-hosts` does not name (its files are blocked; the last lines name the hosts of
blocked CSS, fonts and scripts), what is inside an iframe, video or canvas, the drawing inside an inline SVG, corner
radius, shadow size, text shadow, filters, picture crop (`object-fit`, `object-position`), masks (often icons),
`clip-path`, which of two overlapping elements is on top, transforms that keep the box, letter spacing, list markers,
what a one-time or scroll-tied animation shows on its way, scripts with the motion they make, what a script timer
shows that never runs, and the rest of the head: metas named like a build or session stamp (generator, version, build,
revision, commit, CSRF, nonce), `http-equiv` metas and other links (preload, manifest).

**Timers:** the page is read before any timer of 2 s or more runs; then each `setTimeout` of 2 to 10 s set so far runs
once and the page is read again (a preloader opens, a box appears). These never run: a `setInterval` of 2 s or more, a
`setTimeout` of more than 10 s, and any timer of 2 s or more set after those ran, also by one of them. So a slider shows
one or two slides, and a preloader with two long steps stays closed.

When the change touches something not compared, look at it yourself and say so.
