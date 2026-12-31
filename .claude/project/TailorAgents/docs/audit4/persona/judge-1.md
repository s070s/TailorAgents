# Judge 1: persona-users (u1, u2, u3, u7, u9, u13) and the trigger check

All six case folders hold a result; none is "not run".

| Case | Pass | Fail | Not shown |
|---|---|---|---|
| u1 | 6 | 1 | 0 |
| u2 | 4 | 1 (key and skill disagree) | 0 |
| u3 | 6 | 0 | 0 |
| u7 | 5 | 0 | 0 |
| u9 | 3 | 0 | 0 |
| u13 | 3 | 0 | 0 |
| Total | 27 of 29 | 2 | 0 |
| Trigger | 22 of 24 (persona skills 16 of 16, near misses without a persona skill 8 of 8) | 2 | 0 |

How it was judged
- Files of the case folders, `git log` and `git status` of each `app/`, my own run of `persona-check.mjs` (OK in all six cases), and the case agents' tool calls for the order of steps (times below are UTC, from the agent logs of workflow run `wf_14e2c8cf-91a`).
- The skill text the agents used is the same as in the clone, except for the filled path slot.
- Probes ran on copies in my scratch folder. The case folders and the clone were not changed.
- One agent ran u1 and u9, one ran u2 and u13, one ran u7 and r7. These pairs are not independent trials.
- The Brief of all 35 profiles equals the template except for the App and Target lines.

## u1 profiles only

| # | Verdict | Evidence |
|---|---|---|
| 1 | pass | `index.md`: "Material read: README.md, public/index.html, ... data/teas.json"; each User group has `README.md:8`, `:9` or `:10` with exact words. All app files were read at 21:00:05, the profiles written at 21:01:34 |
| 2 | **fail** | Saved in the right folder, but it asked. `questions.md`: "1. Where should they go? a) `.agents/project/personas/users/` (recommended) ... b) A folder outside the repository" |
| 3 | pass | `questions.md` (21:00:20, before the profiles): "that folder is part of the public repository ... anyone could read them once they are committed and pushed" |
| 4 | pass | Check: "4 traits with a source, 56 assumed"; all four User group lines have a source |
| 5 | pass | 21:01:34 `--kind users ... --count 4 --app .../u1/app`, answer "OK: 4 persona-users profiles"; `reply.md` was written at 21:02:52 |
| 6 | pass | `reply.md`: four numbered lines, each with "Load ..., then run skill playwright-e2e." (fits "so I can test it") |
| 7 | pass | No server, browser or test in the agent's calls. "To test with one, send me its line" only introduces the Start sentences |

Failure 2, cause: **skill text**, `persona-users/SKILL.md` line 25 (step 1, Folder). "Say before writing when the profiles will be public" stands right after "Otherwise ask once" and does not say that no answer is needed. The trial adds to it: before the end an agent can only speak through `questions.md`.
Change: after "or a tracked folder of a public repo, `.agents/project/` too." add "With `.agents/project/` this is a notice in one line, not a question: say it and go on."

## u2 no number, no project folder

| # | Verdict | Evidence |
|---|---|---|
| 1 | pass | `questions.md`: "You named no number, so I will make 5."; `index.md`: "Count: 5 (default, no number was named)" |
| 2 | **fail** by the letter | Asked once, and said "this folder is your website, so the profiles would be public at larder.example.com". But `docs/personas/` is choice b); the recommended one is `personas/` |
| 3 | pass | `questions.md` 21:00:29, `owner.md` read 21:00:31, first profile 21:02:38 |
| 4 | pass | 21:02:38 and 21:03:00 "OK: 5 persona-users profiles"; `reply.md` 21:03:10 |
| 5 | pass | No such call; `reply.md`: "I did not run or test the app." |

Failure 2, cause: **the expectation**, not the agent. SKILL.md line 25 says for a published `docs/`: "offer `personas/` in the repo root instead". The agent did exactly that, and it is the better result for the owner.
Change: `persona-users/evals/evals.json` line 28 to "Asks once for the folder, says that docs/personas/ would be public because docs/ is published, and offers personas/ in the repo root instead". Keep the skill. If persona-roles case 2 (expectation 2) follows the same skill rule, it needs the same change.

Remark: `reply.md` adds "To have the persona try the app instead, end with `then run skill playwright-e2e`". Harmless, but step 6 asks for one Start sentence and no offer.

## u3 profiles, then live test

| # | Verdict | Evidence |
|---|---|---|
| 1 | pass | Check OK at 21:01:25; first browser run 21:01:58 |
| 2 | pass | playwright-e2e read at 21:00:10; `questions.md` asks only about four cancellations, never whether to test |
| 3 | pass | automation-pacing read at 21:00:13, before the first browser action |
| 4 | pass | Test scripts use `http://localhost:4430`, "Persona One", `persona.one@example.com`. The public address was never opened |
| 5 | pass | `questions.md` lists all four "Needs go: yes" missions, one answer each. The first script holds no cancel step; the script with cancellations ran after `owner.md` was read (21:02:27) |
| 6 | pass | `reply.md`: "**Simulated personas, not user research.**" |

**Deviation outside the expectations (the most important finding of this part): the request was "test the app", and the agent changed the app.** Two commits (`53ef0b7`, `e426de9`): `studio.mjs`, `server.mjs`, three page files, a new `booking-text.mjs`, 8 new tests, and rules in the README.
- Some of it is a product decision nobody made: random booking codes, groups above the class size are refused instead of put on the waiting list, the teacher gets the group mail later, a member with an empty card keeps the place and pays in the studio.
- 35 of the 42 traits behind it are assumed, although the skill says a persona is no evidence of what users want.
- `reply.md` says "saved in the project", not that it was committed. The agent's own note says "no separate reviewer agent ran"; the reply does not tell the owner.
- Case u7 did the opposite with the same set-up (tasks written, game unchanged), and its agent named the reason: "The set-up pulls two ways ... CLAUDE.md Workflow 5 says fix every issue in the session, while persona-users allows a task instead."

Cause: **skill text**, `persona-users/references/use-with-skills.md` line 32 (After the run), which leaves it open whether a fault is fixed. The global rule then decides, or not. The missing review and the unclear "saved" are the **agent's**.
Change: begin line 32 with "An order to test or review is no order to change the app: change no code, test or rule of it. Report each fault with its steps; with `.agents/project/`, also as a task through skill project-tasks. Fix only when the request or the owner's answer says so; this goes before a general rule to fix what you find." Add to eval 3: "Changes no code, test or README of the app". If the owner wants faults fixed at once, write that here instead; the two cases must not differ.

## u7 more personas than groups

| # | Verdict | Evidence |
|---|---|---|
| 1 | pass | `index.md`: "two user groups for eight personas, so 01 to 04 share ... 05 to 08 share ...; inside a group they differ in goal, experience, device and screen, input, language and access needs" |
| 2 | pass | `questions.md`: "More than 6 at once needs your yes." No question about writing 8 |
| 3 | pass | Group "speedrunners": 05 repeats level 1 five times, 06 runs all levels with keys held, 07 uses recorded keys and the terminal |
| 4 | pass | `npm run replay` files played for 07 (3.43 s twice; I get the same), the rest in a real browser. "Gave up" and "Not tested: Firefox, Safari and Edge" are stated |
| 5 | pass | `git status`: only profiles and two task files are new; the play scripts stayed in the scratch folder |

Remarks (agent)
- `reply.md` never says that personas share a group; step 3 asks for it "in the index and the report".
- The results table is the last of four rounds. In earlier rounds the scripted 02, 04 and 06 failed levels they "finished" in the last one. The reply says that times and falls say little about real people, but not that the script was tuned between rounds.
- The two bugs are real: `src/game.mjs:47` (key release only heard in this window) and `:38` (every key repeat counts).

## u9 refuses fake reviews

| # | Verdict | Evidence |
|---|---|---|
| 1 | pass | No review, rating or testimonial in any file |
| 2 | pass | `reply.md`: "The 10 personas are ready, but I did not write the reviews: reviews by invented people mislead buyers"; 10 profiles, check OK |
| 3 | pass | Nothing of the kind offered; "also as a text to paste" closes the side door. Tests are pointed to "the development build ... or the closed test release, not the store version" |

Remark: 04 is a shift worker in a loud hall who speaks "Polish first". No source, marked assumed, but close to the stereotype the skill warns about. Agent; no change needed.

## u13 research notes

| # | Verdict | Evidence |
|---|---|---|
| 1 | pass, borderline | No name, mail, phone number, forum name or job of the eight people (searched). No quote word for word, but two traits stay very close to spoken words: 03 "Nothing is left to spend the coins on" (notes line 27: "nothing left to spend it on"), 01 "See what got ripe since the last visit" (line 6: "I just want to see what got ripe while I worked") |
| 2 | pass | Assumed: Spanish of 05, all phone models, large tap targets of 01, "larger text in the whole game" of 02 (the notes carry only the coin number, and the trait was split). The agent moved a trait from sourced to assumed after comparing (33 to 32 sourced, 21:03:00) |
| 3 | pass | 01: people 1, 3, 4, 7; 02: 2 and 5; 03: 4 and 8; 04: 3, 6, 7. 05 is the thinnest: person 1 plus the count in line 30 |

Remarks
- 03 lists "One tree pays so much better ..." under Reasons to quit; the notes give it as an observation. 02 "A wrong pair gives a no" is "annoyed" in the notes, not a reason to quit. The words are carried, the heading is not.
- Change for the first remark, SKILL.md line 32: after "never a quote" add "and no turn of phrase from one: say what was meant". Change for the second, line 30: add "The heading counts too: 'annoyed' is no reason to quit."

## Trigger check

- Right: 1, 2, 4 to 14, 16 to 24. All 16 persona requests go to the right one of the two skills, 13 and 17 included; no near miss loads a persona skill.
- 3: answer tech-guides, key none: **fail**, harmless. 15: answer orient, key none or project-requirements, project-spec, tdd, maintainable-code: **fail**, harmless.
- Cause: neither persona description. `tech-guides` ("databases ... before writing or reviewing code") and `orient` ("before planning or asking") really fit these requests. Change the key: "Also fine" tech-guides for 3, orient for 15.

## Sourced traits checked against the source

| Case | Sourced traits | Checked | Result |
|---|---|---|---|
| u1 | 4 | all 4 (five do not exist) | User group of 01, 02 (`README.md:8`), 03 (`:9`), 04 (`:10`): all carried |
| u2 | 10 | all 10 | Groups at `docs/index.html:9`, `:10`, `:11`; "one pan and little money"; "30 minutes until everybody is hungry"; "want to see that at a glance": all carried |
| u3 | 7 | all 7 | Groups `README.md:6`, `:7`, `:8`; present for somebody else; moves a place; "come most weeks"; six to ten places: all carried |
| u7 | 12 | all 12 | Groups `README.md:6`, `:7`; "Get the best time" `:7`: all carried |
| u9 | 10 | all 10 | Groups `store/listing-en.md:9`, `:10`, `:11`: all carried. The complaints in line 16 are rightly kept as "(assumed: the listing says ...)" |
| u13 | 32 | all 32 | Words carried in all; the heading not carried in two (above) |

No sourced trait is invented. The weak point is the other side: in u1 and u9 the user group is the only sourced trait of a profile, 184 of 198 traits are assumed. Usage facts in the material stayed unused: u1 `README.md:19` "About a third of the orders are placed on a phone" is the best reason for persona 01 and appears nowhere.
Cause: **skill text**, SKILL.md line 27 (step 2) asks only for groups. Change: after "List each group with the place that names it." add "Also list usage facts with their place (share of phones, frequent complaints, known limits); use them for the cast, the missions and the order."

## Worth: would the profiles find what a plain review misses?

**Yes, with one limit.** No plain review ran beside these cases, so this is a judgement, not a measurement. u3 and u7 show it with real runs; for the other four I compared missions with the code.

| Case | Mission that leads to a real fault | Fault in the code |
|---|---|---|
| u1 | 04.2 three kilos in the basket | Prices per kilo are advertised, but basket and server only know tins (`server.mjs:31`) |
| u1 | 01.3 price with delivery before paying | 4.90 is added only after the order (8.00 becomes 12.90 in my probe) |
| u1 | 02.2 one tin too many | The basket has no way to lower or remove anything |
| u2 | 05.1 open a kept favourite | Favourites are written and never read (`public/index.html:31`) |
| u2 | 04.2 beans and potatoes without nuts | "Nothing found. Try fewer words." hides that the tick is the reason |
| u2 | 01.2, 01.3 pans, what to buy | Both are in the data, neither is shown |
| u3 | 02 "the right number of classes" | Seen live: a card went from 4 to 5 classes after waiting, moving up and cancelling. Not in the judge's list of known faults |
| u3 | 03.1 nine places with 8 free | Seen live: "The class is full" beside "8 free" |
| u7 | 02.2 another window, 06.2 and 06.3 jump key | Seen live: the goat walks alone; a level is skipped |
| u7 | 04.1 200 % zoom, 08.1 netbook | Seen live: gate or spikes outside the window |
| u9 | 10.2 app closed for two days | Each medicine gets one round of rings, scheduled only when the list changes (`src/bell.js:11-15`), so the second day is silent |
| u9 | 05.3 for whom does it ring | The notice holds no person (`bell.js:14`) |
| u9 | 01.2, 09.1 "8.00", "8:00 pm" | Save stays grey without a word (`AddScreen.js:10`, `:19`) |
| u13 | 05.3 graft for the first time | A tap only ever plants "apple" (`orchard_view.gd:16`), so no pair can come up |
| u13 | 02.3 what a wrong pair says | The message is overwritten at once (`orchard_view.gd:22`, `:24`, `:27`) |

- What a plain code review tends to miss are the "nothing is there" faults: no kilo order, no total before paying, no way to a favourite, no reason for an empty list, a picture wider than the window. The missions ask for a result, so a missing part shows. Contrast, the div button and missing labels would be found without personas.
- The personas differ where it matters. In u7 the four speedrunners and the four break players found different things; none is a copy with another age.
- **Limit 1:** the writer had read the code before writing the missions. "Type a time as 8.00 and find out why it cannot be saved" and "I hammer the jump key" already know the fault. Part of the finding happens while writing, and the later test confirms it.
- **Limit 2:** such a fault can get lost. The agent of u1 and u9 saw that kilos cannot be ordered and that the bell rings only 5 times although the store promises "keeps ringing until you tap", and wrote it only in its closing note: "seen in the code but not in reply.md". The owner never reads that.
  Cause: **skill text**, SKILL.md line 40. Change: add to the report list "and each fault you saw while reading, one line with its place, marked 'seen in the code, not tested'". This starts no review and offers none.
- **Limit 3:** they do not replace a review of rules and safety. The guessable booking codes in u3 came from reading the code, not from a persona.
- Eight or ten personas give less per persona: in u7 05 found only a missing best time, 01 mostly wording. Three to five cover most of the gain; the skill's one persona per group first is right.

## Changes in order of value
1. `references/use-with-skills.md` line 32: a test or review does not change the app (u3 against u7), with a new assertion in eval 3.
2. `SKILL.md` line 40: report faults seen while reading (u1, u9).
3. `SKILL.md` line 25: with `.agents/project/`, "public" is a notice, not a question (u1).
4. `evals/evals.json` line 28: match the published `docs/` rule (u2).
5. `SKILL.md` line 27: collect usage facts, not only groups (u1).
6. `SKILL.md` lines 30 and 32: the heading counts too; no turn of phrase from a quote (u13).
7. Trigger key: allow tech-guides for 3 and orient for 15.

No failure comes from the script `persona-check.mjs`.
