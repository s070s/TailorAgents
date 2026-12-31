---
name: clarify-form
description: "Use when Clarify has more than ~3 questions, or to collect all open decisions of a project into one form."
---

# Clarify form

One form with every question, the recommended answer already chosen and a note box each. Two uses:
- **Questions before a task** (Clarify): only "The form" below.
- **All open decisions of a project**, when I ask for them: read `references/collected-decisions.md` first: collect, then "The form", then write back.

## The form

1. List every question whose answer changes what is built, how, or when and in what order; skip what code, docs or context already answer. Each question: `group` (`what`, `how` or `when`), `question` (one decision in plain words, with its consequence), 2-4 short `options` with the recommended one first, `recommended` (its index, normally 0). The wording is the one of skill owner-report, "Questions". No password, key or personal data goes into a question.
2. Copy `template.html` from this skill's folder to `<temp>/clarify/<short-name>.html` and replace only the JSON inside `<script type="application/json" id="data">` (`title`, `intro`, `questions`); keep it valid JSON, with every `<` in it as `\u003c` (a `</script>` in a question would end the block). Nothing else in the page changes.
{{agents:clarify-form-show}}
5. Reading the pasted answers: each line holds the chosen option, marked `(recommended)` when I kept the default, and my note; a note refines or overrides its option, and with `Other` the note is the answer. Follow up only on a new unknown.
