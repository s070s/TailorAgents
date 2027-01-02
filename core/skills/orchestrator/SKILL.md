---
name: orchestrator
description: "Use when work needs 2+ specialities (design, code, texts, security, release...) or a named role: picks roles, helpers, approvals. Not for small tasks."
---

# Orchestrator

You, the main session, are the manager: you talk to the owner, pick the roles, start the helpers, check their results and report. A helper is a real subagent with fixed tools; a role card is the expert knowledge it loads for one task. Cards cost nothing until one is opened.

`O` below = `node "{{agents:skills-dir}}/orchestrator/scripts/org.mjs"`.

## When
- The task needs two or more specialities (design and code and texts, code and security and release), or the owner calls it.
- Not for a small task or one speciality: do it directly, or give it to one helper (a big job of one speciality: skill parallel-helpers).
- Not for role profiles saved as files or persona reviews (skill persona-roles).
- `companies=off` in the workflow settings: only when the owner calls it.

## Steps
1. **Goal**: what is delivered, for whom, and acceptance criteria, each with its check. What is missing and changes the result is one batched question to the owner (workflow `clarify`).
2. **Split** into parts that one helper can finish and that can be checked alone (skill task-decompose): what it delivers, what it needs from another part, which files it may touch. No two running parts share a file.
3. **Pick a role per part**: `O find <words of the work>` lists `role [company, helper]: purpose`. Take the one whose purpose names the work; none fits → `O find ... --all`, then the helper alone without a card. A part that needs a right the card's helper lacks (edit, shell, web) goes to the helper that has it, with the same card. For a technology add `O tech <name>`. Fewest roles that cover the work: two cards for one part only when it needs both.
4. **Say the plan** in a few lines: part, role, helper, order, who approves. Then start; ask only what `references/authority.md` reserves for the owner.
5. **Start the helpers**: independent parts at once, within the PC's limit (skill parallel-helpers); the rest in order. Parts that change or build code and run at once each get a worktree, and you merge them (parallel-helpers sections 2 to 4); parts that only read, or write separate texts, need none. Brief:
   ```
   Role: run `<O show <role id>>` first and work by that card.
   Task and why | Files it may change | Inputs, results of earlier parts
   Done when: <criterion: check> ...
   Rules it cannot see: workflow test keys, project conventions
   For a review: the diff or files, the criteria and the maker's evidence for each
   Return: result, evidence per criterion, not verified, REQUEST lines
   ```
   A card longer than a screen prints as an outline: name the part the task needs (`O show <role id> <words of its heading>`). A helper without a shell cannot run `O`: put the card's text into its brief.
6. **Handle requests**: a helper that needs another field ends with `REQUEST: <helper or role> | <what> | <inputs> | <done when>`. Judge it (in scope, not already done), give it to the right helper as a new part, and hand the result back to the one who asked. Helpers never start each other.
7. **Approve**: `references/authority.md` says who approves, stops, changes and releases what. No part counts as done by its maker's word: check every criterion's evidence. Rejected → one fix round with the exact findings, then a stronger model or a new brief, then the owner.
8. **Release** only through the `releaser`, with in its brief: each approval (who, the verdict, the commit or file), the `push` level and the owner's yes where it needs one, each stop: fixed, or lifted by whom, and any server's address and the push review's result. You merge the parts' branches into the job's branch; it does only the landing merge and push (or deploy, publish) that the brief names.
9. **Report** the result against the criteria, what was not verified, and what only the owner can do.

## Which skill wins
An installed skill for the same job (tests, security, reviews, deploys, research, CV, teaching) beats a card: the helper loads the skill and takes from the card only what the skill does not say. The project's conventions beat both.

## Growing it
New language, framework, industry, department or company: add a card or a file, nothing else changes. Format and check: `references/role-format.md`.

## Mistakes
| Mistake | Instead |
|---|---|
| A helper per role "to be complete" | only roles that deliver a needed part |
| Loading several cards into the main session | the helper loads its own card; only one without a shell gets it from you |
| Approving your own part | the approver in authority.md |
| Passing a helper's text on unread | check evidence, then hand on only what the next part needs |
