---
name: lighthouse
description: "Lighthouse speed, SEO and accessibility scores of a built or preview URL. Only when asked or for page speed or SEO."
---

- Lighthouse only when I ask or the task is page performance or SEO, on a built/preview URL (dev servers score falsely low), heavy job with the same `TEMP`/`TMP` override inside the job (heavy slots: `rules/machine.md`): `node "{{agents:config-dir-home}}/scripts/heavy.mjs" -- env TEMP="<temp>/browser-profiles" TMP="<temp>/browser-profiles" npx -y lighthouse@13.6.0 <url> --quiet --chrome-flags="--headless=new" --output json --output-path <temp>/lh.json --only-categories=performance,accessibility,best-practices,seo`; read `jq -c '.categories|map_values(.score)'` and `jq -r '.audits|to_entries[]|select(.value.score!=null and .value.score<0.9)|"\(.key)\t\(.value.score)"'`; target ≥0.9 each, report every drop. Making a slow page faster → skill performance-engineering. "Not found in search engines" is no single score: every page by tech-guides `full-stack/html-css.md` "Found by search engines".
