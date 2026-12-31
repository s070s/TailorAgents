# Fix line for a bad output
For a named output problem, give the shortest line that fixes it, and say where it goes (end of the prompt, or beside the constraint it reinforces). Try the line against the failing output when one is given.

| Problem | Add-on pattern |
|---|---|
| Too long | "Answer in at most {N} sentences. No preamble, no recap." |
| Too generic | Name the audience and give one concrete input or example; "Use only {specifics}; skip general advice." |
| Invented facts | "Use only the text in {input}. If it does not say, answer 'not stated'. Quote the line you rely on." |
| Wrong format | Give the exact template or a schema, plus one example filled in; "Output only the {format}, nothing else." |
| Ignored constraint | Move it next to the step it applies to, state it once, positively, and add a check: "Before answering, confirm {constraint} holds." |
| Too much initiative | "Do only what is asked. Ask before anything else." |
| Stops early | "Continue until {done criterion}; do not stop to ask unless blocked." |
