# Handover w1-gfirst-left

`.agents/project/DESIGN.md`, the line on candidate values that `w1-gfirst-first2.md` adds: use this end of it in place of "and above 256 combinations of values a pair that only a skipped combination makes (each value is still checked once in place and once alone)".

> and above 256 texts a text that is not in the sample: the sample holds each value of a combination once in place and, of a longer list, the shortest and the longest text and for each part (cut at blanks and `, : = @ < > " ' ( ) ; & |`) the shortest text with it.

Why: `w1-gfirst-left` checks whole texts only, no single words or values alone, so a message that mentions `.env` is no longer refused.
