---
name: orient
description: "Only on request: orient in the project (wip, git state, task list), or map a repo: what is where, what each part does."
---

# Orient

Two jobs. Take the one the user asked for:
- **Orient**: get ready for a task in this project.
- **Map**: show a person where everything is and what each part does, in the chat or as a document.

## Orient

Do what the rules file's Workflow step 1 says, once per project per session (a later task reuses it):

1. Read `wip.md` in this project's memory folder if it exists, then only the memory files the task needs.
2. Use the git status, log, resume task and task list the session-start note already gave; run `git status -sb` again only where Git requires it.
3. Read only the files the task needs (skill find-and-search: `rg`, ast-grep), not whole folders.
4. Summarize in at most 5 lines what you found and what is unclear, then go on with Workflow step 2 (Clarify).

## Map

### 1. Chat or document
Take it from the request. "Show me" or "where is" → chat. "Write", "document" or "file" → document. Unclear → chat, and say that it can also become a document.

### 2. Skeleton
`node "{{agents:skills-dir}}/orient/scripts/map.mjs" "<project folder>"`

It only reads. It prints projects, entry points, scripts and tasks, configuration, tests, folders with sizes, documents, and what was left out. It works without git and with several projects in one folder.
- "and n more" means a section was cut: run it on that subfolder, or with `--max-lines 300`.
- "stopped at" means the folder is too big: map its parts one by one.
- Secret files are named only. Never open them, and write no word about their content.

### 3. Read
Read in this order, and stop when each folder has its sentence:
1. The documents the skeleton lists (README first).
2. The entry points and the build files.
3. For each folder without a sentence yet: its own README, else the first lines of its largest or most used file.

Every sentence comes from what you read. Not read → write the line with `(not read)`. Never guess from a name.

### 4. Write
Use the parts of `assets/map-template.md`:
- One plain sentence per folder and per important file: what it does, not what it is called.
- How the parts connect: who starts whom, and where data goes.
- Where to start for common changes: 3 to 8 rows, "To change ... → go to ...". Check each row: open the place and see that the change belongs there.
- Several projects: one part per project, and one sentence on how they relate.

**Chat**: at most about 40 lines: main folders, connections, common changes. No sizes, no file lists.

**Document**: one map per project, never a second one.
1. Look for a map that exists: `rg -il "repo map|project map|where to make a change" -g "*.md"`, `MAP.md`, and the folder part of `.agents/project/ARCHITECTURE.md`. Found → that one is updated.
2. None → `.agents/project/MAP.md` when that folder exists, else `docs/MAP.md`, else `MAP.md` in the project folder. The user's own choice of place wins.
3. `ARCHITECTURE.md` (skill project-conventions) exists and does not hold the map: add one line there that links to it.

### 5. Update a map
Keep the document and its own words. Change only what is no longer true.
1. `node "{{agents:skills-dir}}/orient/scripts/map.mjs" "<project folder>" --against "<map file>"` names the paths that are gone and the main folders that are missing. A "gone" path that lies outside the project (a config folder) is fine.
2. The map names a commit: `git diff --stat <commit> HEAD` shows which folders changed. Read those again and check their sentences.
3. Fill in lines marked `(not read)` when you read the place now.
4. Set the new date and commit.

### 6. Check
- The `--against` command names no missing folder and no path that is really gone.
- Every sentence has a source you read, or the mark `(not read)`.
- Report where the map is, and how many places are not read. Commit as the `workflow:` line's `commit` says; `docs=off` does not stop a map the user asked for.

## Needs a yes
- Changing a document the user did not name, when it is more than the one link line.
- Mapping a folder outside the current project.

## Not for
- How code is written here, layers and boundaries: skill project-conventions.
- Finding one file or symbol: skill find-and-search.
- A pack of the code for an agent: skill repomix.

## Gotchas
- A sentence made from a folder's name reads well and is often wrong. Read, or mark it.
- A map that lists every file is read by nobody. Name folders, and only the files people look for.
- A second map beside the README's own one: both grow old, and nobody knows which is right.
- Generated folders (`dist`, `node_modules`) are named once as left out, never described.
