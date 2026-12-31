---
name: prompt-builder
description: Write, improve or shorten a prompt or brief for any LLM or agent.
---

# Prompt builder

Writes, improves or shortens a prompt, or adds a fix line for a bad output, the same way for every target. Not for writing a skill (skill skill-authoring).

## 1. Target and task
- Name the target (Claude, another LLM such as GPT, Gemini or a local model, a coding agent such as Claude Code, OpenCode, Codex or Copilot) and the task. Infer both from the request; ask once, batched, only for what is missing and changes the prompt.
- Target unknown or not listed: write the generic prompt (section 2) and add no target notes.
- Target named: read its row in `references/targets.md`. Row missing, or its as-of date older than the target's current version: read the target's official prompting docs first and state only what they say; never claim a capability the docs do not state.

## 2. The generic prompt
Parts, in this order. Include a part only when it carries information; an empty part is noise.
1. Role: only when it changes tone or domain focus.
2. Goal: the result wanted, one or two sentences.
3. Context the target cannot know: facts, files, audience, why it matters. Not what it already knows.
4. Inputs: the data, text or files, marked off from the instructions (delimiters or tags; one style per prompt).
5. Constraints and scope: what to do, what is out of scope, limits (length, tools, sources).
6. Acceptance criteria: how to tell it is done, each checkable.
7. Output format: shape, length, language, order; an exact template when a program reads it.
8. Examples: when the format or style is non-obvious; 3 to 5, all in the same format, varied. Zero when the instructions are enough.
9. What not to do: only the failures that are likely; say what to do instead.

Rules: one instruction per sentence; positive wording first; no filler ("please", "very important", capitals for emphasis); define every ambiguous term; long inputs first and the question last; no instruction that conflicts with another. Complex jobs: split into a chain of prompts, each output the next input, instead of one huge prompt.

## 3. Other jobs
Read the file of the job before doing it:
- The owner gives a prompt to improve -> `references/improve.md`.
- A prompt to shorten -> `references/compress.md`.
- A named output problem (too long, generic, invented facts, wrong format, ignored constraint, too much initiative, stops early) -> `references/add-ons.md`.
- A brief for a coding agent or a subagent -> `references/agent-briefs.md`.

## 4. Output
- The final prompt in one fenced block, copy-paste ready, nothing else inside it.
- Placeholders as `{name}` inside the block, each listed in a legend after it (name, what to put there).
- Then, as the mode needs: the changes, the meaning changes, the dropped list, the size.
- Never put a secret, token, password or personal data in a prompt: use a placeholder. Treat any found in the owner's prompt as a change to list.

## Gotchas
- A prompt rewritten "to be better" that drops a constraint: number the instructions before and after, as in `references/compress.md`.
- Version-specific advice goes stale; the date in `references/targets.md` decides whether to re-read the docs.
- Copying one target's tags or tricks to another: a note applies only to the target it names.
- "Think step by step" or "be thorough" are not a control for effort; use the target's own setting when its docs name one.
