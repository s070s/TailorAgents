# Format of the role cards

`org/<company>/<department>.md`, one file per department; `org/<company>/_company.md` holds what every card of the company shares; `org/<company>/tech/<group>.md` holds technology sheets.

```
# <Department>
runs: <helper>                      default helper of the department
inputs: ... | tools: ... | rules: ... | checks: ...     one line each, shared by every card below

## <role-id>: <Name>
runs: <helper>                      only when it differs from the department
also: <company>/<old-role-id>, ...  jobs of other places this card covers
<One sentence: the purpose. The search reads it, so name the work.>
words: <optional: what an owner calls this work>
- <skill-id>: <what is done, with the facts that matter> → <what comes out>
uses: <skill-id>, role <role-id>, tech <sheet-id>
limits: <what this role must not do or decide>
```

Technology sheet: the head lists the steps every technology of the group goes through; each `## <sheet-id>: <Name>` has `scope:`, `evidence:` (what backs each deliverable) and `keep:` (the quality to hold).

## Rules
- One role = one capability. Before adding, `find` the work: a role that already does it gets a skill line instead, and `also:` when it takes a second company's job.
- `role-id` is unique over all companies, lower case with hyphens. Helpers: only the twelve of `authority.md`.
- `runs:` follows the results: code, scripts or a working flow need a helper that edits (implementer, tester; `check` refuses the clear cases); a design, memo or decision may run as planner, web research as researcher. A department default that fits only some cards gets `runs:` on the others.
- Skill lines hold facts, limits and order that an expert would add, not what any agent does anyway.
- `words:` is for a general role that `find` misses: the words of a plain request ("deploy to production"). It is searched like the purpose and `show` leaves it out. `find` matches plurals and -er, -ing and -ion forms.
- Shared text stands once: in `_company.md` or the department head, never in each card.
- A longer card has `### ` parts, so one part can be printed alone.

## Adding
| New | Do |
|---|---|
| Role | a `## ` section in its department file |
| Language, framework | a technology sheet; a role only when it needs its own skills |
| Industry, department | a new file with a head |
| Company | a new folder with `_company.md`; switch it on with the workflow setting `companies` |

Then `node org.mjs check` (unique ids, known helpers, purpose and skill lines, references that exist) and `find` with the words an owner would use: the new card must come first.
