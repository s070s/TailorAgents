# Findings that belong in one change (from the duplicate check)

Wrote /home/user/a4/work/raw/links-guard.json with 30 duplicates among the 253 guard findings. It parses, every id exists in findings.json and guard.txt, there are no chains, and the audit tree is clean.

Many "why" texts end with "Take over: ...": details from the dropped finding that the kept fix must include.

Links to look at:
- R4-HKROOTS-01 (High) is dropped into R4-HKROOTS-12 (Low), because the shared glob matcher repairs both. HKROOTS-12 must take over the High severity.
- R4-HKROOTS-08 (Medium) is dropped into R4-PB4-19 (Low), so PB4-19 takes over Medium.
- R4-PB1-15 is dropped into R4-POLICY-09. R4-PB1-V1 still names PB1-15 as its partner. The bare-key read is a cost accepted under D-82, so that half needs the owner.
- R4-PB1-06 and R4-SWPOSIX-05 each leave a small part to another finding that stays: R4-PB3-02 (glob words) and R4-SWINDIR-10 (run-p).

Overlaps I did not link, because neither fix as described repairs both:
- PB1-02 / PB1-03
- POLICY-08 / PB1-05 (git subtree -P is not covered)
- PB3-04 / PB1-07
- PB2-15 / PB1-07
- PB2-16 / PB3-05
- PB2-10 / G1PB2-11
- PB2-12 / G1PB2-03
- HKBASE-03 / HKROOTS-09 and -10
- SWCMD-03 / G1PB3-07
- G1PB3-11 / SWINDIR-05
- G1PB3-01 / G1PB2-16
- SWPWSH-01 / G1PB5-01

These pairs are best fixed in the same change.

I found 2 duplicates among the 135 findings and wrote them to /home/user/a4/work/raw/links-hooks.json. The file parses, all ids exist in findings.json and hooks.txt, and there are no chains.

Dropped:
- R4-CFCODEX-09, keep R4-HKPROC-12: same unused "sweep.js --report" budget entry in the Codex and Copilot client.json files.
- R4-ADCODEX-05, keep R4-ADCOPILOT-04: same runGuard logging and unchecked-note gap; the kept fix covers both adapters. Apply its better_fix too, because that is where the Codex session-start text is covered.

I read these look-alikes in full and kept them separate, because one fix does not repair both:
- HKFILES-09, ADCOPILOT-V1, ADCOPILOT-03 and G2ADCOPILOT-07: different tool names. The last three change the same PASS_TOOLS line, so do them together.
- ADOPENCODE-08 and SWRACE-12: chaining the stop checks does not cover a new user prompt arriving during a check.
- ADOPENCODE-03 and G2ADOPENCODE-02: how long an ask is kept, against which key it is stored under.
- HKPROC-05 and G1HKPROC-04; HKPROC-03 and G1HKPROC-02.
- ADCOPILOT-06 and ADCOPILOT-07: they share only the comment skipping.
- HKFILES-04, HKFILES-10 and G2HKFILES-02.
- HKFILES-12 and G2HKFILES-10.
- HKSESS-06, HKSESS-07 and HKSESS-V1.
- CFCOPILOT-01, SWSECRET-04 and CFOPENCODE-02: different clients' files.

I judged two more from the list entries only: SWFAIL-06 (its own OpenCode code) and HKBASE-12 with SWWIRED-02 (different exports). The remaining findings were compared by their list entries (title, cause, fix), not by full text.

I compared the 310 findings listed in skills.txt and found 4 duplicates. They are in /home/user/a4/work/raw/links-skills.json. The file parses, every id exists, there are no chains, and the audit worktree is unchanged.

Links (dropped -> kept):
- R4-SKAUDIT-02 -> R4-SKOPT-01: printRole in plan.mjs.
- R4-SKGATE-11 -> R4-SKPAR-18: base branch default in worktree.mjs.
- R4-SKPAR-06 -> R4-SKPAR-05: the integrator's clean-up step. Carry over the adapter test idea of SKPAR-06.
- R4-SKMISC1-V1 -> R4-SKMISC1-09: git diff options in split-staged.mjs:105. This holds only with the better_fix of SKMISC1-09, which names --no-textconv; its plain fix does not.

Near misses, left separate on purpose:
- R4-SKREA1-01 and R4-SKREA2-01 (camelCase secret names in _redact.py): both verifiers ask for one fix task. The fix of SKREA1-01 does not cover the XML form key="SmtpPassword" value="..." that SKREA2-01 also reports. I ran a simulated version of that fix on the redact function and the value stayed visible. Fix them in one task, but dropping either would lose part of the leak.
- R4-SKGATE-18, R4-SKOPT-20, R4-SKMISC1-13 and R4-SWPRIVATE-02 (private project names): these are in different files. They need one owner question, not one fix.
- R4-SKPROJ-04 and R4-SKPROJ-V1, R4-SKGATE-01 and R4-SKGATE-V1, R4-SKREA2-02 and R4-SKREA2-V1: each pair is in the same place, but the causes differ and the fixes do not cover each other. Do each pair in one change.

I read all 310 findings in the shortened form of skills.txt. I read the full findings.json text only for the likely pairs, and searched the other findings' full text for cross-references between them.

Wrote /home/user/a4/work/raw/links-text.json with 6 links. It parses, every id exists in findings.json and in text.txt, and there are no chains.

Dropped -> kept:
- R4-RULES-02 -> R4-CFOPENCODE-01
- R4-CFOPENCODE-08 -> R4-RULES-07
- R4-CFCOPILOT-07 -> R4-SKFRESH-12
- R4-CFOPENCODE-09 -> R4-SKFRESH-12
- R4-SWOWNER-12 -> R4-SWPARITY-03. This relies on the better_fix of SWPARITY-03, which adds that the user file counts per client and that --project is read by all four clients.
- R4-DOCFACTS-06 -> R4-PTASKS1-01. PTASKS1-01 lists the same line, and its better_fix gives the same replacement and the two tests.

R4-RULES-02 is rated Medium and its kept finding Low; severity was ignored, as asked.

Looked alike but left separate, because one fix does not fully repair both:
- PROJECT-01, PTASKS1-01 and PTASKS2-01 have the same cause and overlapping files, but each names places the others miss: CLIENT-FACTS.md and two tests only in PTASKS1-01, the BP task ids only in PTASKS2-01. Do them in one change.
- PTASKS1-02 and PTASKS2-02 mostly concern different task files and share only three. Do them in one change.
- CFCODEX-01 and SKFRESH-12 touch the same Codex and Copilot slots, but the defects differ.
- Also separate: DOCS-08 and SWPARITY-03; HKPROC-V1, SWTESTS-03 and SWTESTS-07; CFCLAUDE-06 and CFCLAUDE-V1; PROJECT-05 and DIFF1-03; RULES-09 and CFCODEX-06; PROJECT-03 and SCHEAVY-15; SWPRIVATE-01 and DOCS-06.

Only findings in text.txt were compared; duplicates with findings in the other group lists were not looked for. The audit worktree was not changed.

Wrote /home/user/a4/work/raw/links-scripts.json with 4 links from the 154 listed findings. It parses, every id exists in findings.json and in scripts.txt, and there are no chains. The audit worktree is unchanged.

Dropped -> kept:
- R4-TLTOML-02 -> R4-INCODEX-01 (comments exported by portableSection)
- R4-INCODEX-03 -> R4-TLTOML-03 (reset note prints the old value)
- R4-INCODEX-08 -> R4-TLTOML-05 (the PC's own keys lost silently when a table leaves the block)
- R4-SWWIN-03 -> R4-G1SCLAND-10 (land.mjs lock treats only EEXIST as busy)

For the first two, "why" also names a detail to carry over from the dropped finding: comments inside multi-line lists, and naming the backup only in a real run.

Close pairs left separate:
- R4-TLTOML-06 / R4-INCODEX-02: the merge half is the same change, but 06 also covers lists and the manual, and 02 also covers the export. Fix them together.
- R4-TLTOML-V1 / R4-TLTOML-06: same function, different cause.
- R4-SCWORKFLOW-08 / R4-DIFF2-02: a needless lock against an unwanted write.
- R4-SCLAND-07 / R4-SWRACE-04: different stops and different undo texts.
- R4-SCTASKS-06 / R4-SCTASKS-V1: two different readers of the requirements file.
- R4-SCHEAVY-07 / R4-G2SCHEAVY-01: hidden files in the same checkout against a command that tests another checkout.
- R4-SWFAIL-11 / R4-SWTESTS-10: a code fix against missing tests.
- R4-G1SCLAND-04 / R4-G2SCHEAVY-03: the same pipefail gap, but in different scripts.

I read the full text of the pairs whose titles, code places or cross-references looked alike. The rest I compared by their entry in scripts.txt (title, place, cause, fix) only. Findings outside this list, such as R4-ADCODEX-01 or R4-SKWEB-21, which some entries mention, were not compared.

Wrote /home/user/a4/work/raw/links-inst.json with 15 links among the 182 findings in inst.txt. It parses, every id exists in findings.json and inst.txt, and there are no chains. The audit worktree is unchanged.

Dropped -> kept (all R4-):
- INREMOVE-19 -> INCLAUDE-08
- INCOMMON-06 -> ININSTALL-13
- ININSTALL-07 -> INCOMMON-10
- SWRACE-13 -> G1INCOMMON-06
- G1INCOMMON-04 -> SWINSTALL-01
- G1INCOMMON-05 -> SWINSTALL-03
- DIFF5-03 and G1INREMOVE-16 -> SWINSTALL-04
- DIFF5-04 -> DIFF3-01
- DIFF6-01 -> DIFF7-01
- DIFF6-02 -> DIFF5-06
- G1INREMOVE-08 -> SWOWNER-02
- INCOPILOT-04, INOPENCODE-01 and INCLAUDE-02 -> ININSTALL-01

Things to know when using the links:
- Many "why" texts have a "Carry over" part: details from the dropped finding that the kept fix does not state. These matter most for INCLAUDE-02 and INOPENCODE-01 (long-word check on headers/environment/env maps, exceptions for permission maps and keybinds). They are the least clear-cut links.
- For G1INREMOVE-16, the link relies on the better_fix of SWINSTALL-04 (rewrite pc-profile.json and machine.md), not on its first fix, which only prints a step.
- DIFF5-03 was rated Medium; its kept finding SWINSTALL-04 is rated Low.

Overlaps left unlinked because neither fix fully repairs the other:
- SWINSTALL-02 / G1INCOMMON-03: the first adds the second-root case, the second keeps the old folder guarded.
- INCOMMON-03 / INCODEX-15: only the second covers clients/codex/install.ps1:82.
- INCOPILOT-08 / INOPENCODE-11 / G2ININSTALL-07: different client files, and INOPENCODE-11 also covers parse errors and env.json.
- DIFF1-04 / DIFF5-06: the GitHub token step is only in the first.
- INCOPILOT-05 / INCLAUDE-03 and INCOPILOT-07 / INOPENCODE-10: same pattern in different client scripts.

Wrote /home/user/a4/work/raw/links-cross.json with 7 cross-area links (dropped -> kept):
- R4-SCLAND-18 -> R4-SKGATE-14
- R4-CFCOPILOT-10 -> R4-CFCODEX-04
- R4-SCTASKS-07 -> R4-ADCODEX-01
- R4-TLRENDER-03 -> R4-ADCODEX-01
- R4-INCODEX-11 -> R4-CFCODEX-06
- R4-DIFF5-05 -> R4-SWSECRET-03
- R4-CFCLAUDE-11 -> R4-SKPAR-05

Checks: the file parses, every id exists and each pair spans two areas. No id is dropped twice and no kept finding is itself dropped, also against links-hooks, -inst, -scripts, -skills and -text.json as they stood when I checked.

How it was compared: I read all 1132 titles, plus text-similarity and code-location overlap lists between areas. For the look-alike pairs I read the findings' cause and fix texts (evidence too for most of the linked ones) and the code for some. No hooks or tests were run for this step.

Three "why" texts name something the fixer must take over from the dropped finding:
- R4-TLRENDER-03: the extra Get-ClientTree check in installer/common.ps1.
- R4-DIFF5-05: the note in uninstall.ps1 and the manual that the backup folder can hold tokens.
- R4-CFCLAUDE-11: its test idea.

Judgement call: R4-SWSECRET-03 and R4-DIFF5-05 propose different refusals. I kept the narrower one, which leaves a client's own backup copies readable.

Left apart on purpose, because the kept fix would not repair both:
- R4-SKWEB-09 and R4-SCLAND-06: web-quality-audit/evals.json:19 is only in the first.
- R4-SWPARITY-01 and R4-HKROOTS-03.
- R4-SKGATE-13 and R4-G1SCLAND-06.
- R4-SCHEAVY-03 and R4-G1HKPROC-01.
- R4-SKPROJ-10 and R4-DIFF3-07.
