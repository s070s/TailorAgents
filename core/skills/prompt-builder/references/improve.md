# Improve a prompt
Input: the owner's prompt (and the target, if known).
1. List, in a short table: missing parts (SKILL.md, "The generic prompt"), ambiguous words, conflicting instructions, claims the target may invent (facts, names, versions, numbers the prompt asks for but does not supply), and unstated assumptions.
2. Return the improved prompt (SKILL.md, "Output") and a list of changes, one line each.
3. Keep the owner's meaning. A change of meaning (a dropped, added or reversed requirement, a new constraint) is listed under "Meaning changes" and needs the owner's yes before it stays; otherwise leave it out and ask.
