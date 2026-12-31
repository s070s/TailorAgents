# Handover w1-gfirst-first2

`.agents/project/DESIGN.md`, next to "Accepted gaps of the pre-bash asks": add one line.

> Candidate values (`context.candidates` in `pre-bash.js`): the asks use only a value that is sure (`context.knownValues`); the checks that refuse by path (secret files, installed guards, switch settings, git --no-verify and discards) run once more with every literal text a variable may hold: set in a branch, a function or a loop, set twice, a list, half known (`"$root/.env"`), or the word in `${NAME:-.env}`. It only adds refusals. The checks for other clients' folders do not read it (D-20). Accepted gaps: a `$( )` whose body is more than one echo or printf, .NET calls (D-88), a value a sourced file or another command sets, and above 256 combinations of values a pair that only a skipped combination makes (each value is still checked once in place and once alone).
