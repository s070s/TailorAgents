---
name: exact-enumeration
description: "List, generate or count every item of a described set, exactly and complete. Not for finding code (find-and-search)."
---

# Exact enumeration

Priority: accurate, complete, same result every time, fast, pretty. A script lists and counts; the model never counts or types long lists by hand.

## Steps
1. **Scope** in one sentence: what is in, what is out, when two items are the same (identity rule), the format asked for. Ambiguous and it changes the result → ask.
2. **Method**: from a source (files, database, page: note which source each item came from), from a rule (range of numbers, letters, dates; permutations, combinations, products; several dimensions), or nested (every category with its members; the ids of one list are the references in the other).
3. **Order and ids**: name the sorting rule; ids never change between batches.
4. **Expected count** before generating: formula or a count at the source; else "unknown".
5. **Generate** by size: up to 1,000 directly; up to 100,000 by script; up to 1 million in checked batches; above that streamed to files or a database; above 100 million say first what time and disk it takes. Does not fit the answer → a file (Markdown, JSON, CSV, XML, YAML, database), or numbered batches with done, remaining and total.
6. **Check**: total by a second, independent method; duplicates by the identity rule; missing, invalid and wrongly classed items; the file read back whole.

## Never
- invent items to reach a number, or leave out, cut off or cap items without saying so;
- call an estimate a count, or a list complete that was not checked: say theoretical, generated, found or verified;
- count headings, metadata or explanations as items.

## Report
```
Scope: ... | Method: ... | Order: ...
Expected: N or unknown | Generated: N | Unique: N | Verified: N (how)
Complete: yes / partial / not verified; limits: ...
```
Then the items, or the path of the file.
