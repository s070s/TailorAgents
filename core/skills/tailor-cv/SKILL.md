---
name: tailor-cv
description: "Tailor a CV/resume or cover letter to a job posting, prepare its interview."
---

# Tailor a CV to one job posting

Goal: a CV that passes a six-second recruiter skim and the ATS keyword match, and answers: can this person do the job,
have they done it with results, will they fit, what is the risk, is it easy to say yes. Every claim is true: the CV only
rewords, reorders, selects and quantifies facts from the master CV or confirmed by the user in this run. `reference.md`
(this folder) holds the HR know-how; read it before step 2.

Only a letter, recruiter messages or interview prep asked: steps 0 to 5 and the matching part of step 9, as text; no CV
is built. The user wants a file: one, in the folder of step 0 (ask for it only then), and step 10 reports that file only.
No posting: ask for one, or for the kind of job as the yardstick (it then stands in file names for the company).

## 0. Inputs (ask once, in one message, for whatever is missing)
- The job posting, pasted as text (company, title, description, requirements; "about us" too if there is one). Only a
  link: ask for the text.
- The master CV: full path of a `.docx` or `.pdf`. It is read only, never changed.
- The folder to save this job's files in (ask every run; create it if needed).

The folder this runs in may have its own CV tools or notes (a build command, a facts file, wanted jobs, jobs already
sent): read its instructions first. Its build and checks then replace the matching parts of steps 7 to 9; the evidence
rules and hard rules here still hold.
Output is always English. When the posting or the master is in another language, tell the user as soon as you see it
(the master: after step 1, before step 2) that the CV will be in English. Translate the master's headings one to one, same order; use and check the
posting's keywords in English, with the original term beside a name (licence, degree, product).

Scratch folder for this run (page pictures, conversion checks): `{{agents:temp}}/tailor-cv/<company>-<yyyyMMdd-HHmm>/`;
create it. Each time pages are drawn, use a new subfolder (`master`, `converted`, `cv-1`, `cv-2`, …): an old one can
still hold a page the shorter PDF no longer has.
A `.pdf` master needs Word to become a `.docx`: once it is there, convert it (step 7) into scratch before the interview;
no Word → ask in the same message for the master's `.docx`.
`<Company>` in file names is as the posting names it; `<Role>` is the posting's title without a team suffix ("Data
Analyst - Retail Insights" → "Data Analyst"); drop characters a file name cannot hold.

Reading a PDF and the step 8 checks use the Poppler programs `pdfinfo`, `pdftoppm`, `pdftotext` and `pdffonts`, which
Windows does not have. Look for all four first (`pdfinfo -v`, …). When one is missing: `references/without-poppler.md`,
and put its question in the message above.

## 1. Read the master CV
{{agents:tailor-cv-docx-read}}
- `.pdf`: `pdftotext -layout <cv.pdf> -` for the text, `pdfinfo` for the page count, `pdftoppm -r 80 -png` into a new
  scratch subfolder and look at the layout. Poppler's "No display font for 'Symbol'" lines on Word PDFs are harmless.
- Build a **fact inventory**: every role (employer, title, dates), achievement (with numbers), project, skill, tool,
  certificate, degree, language, and the personal details. Note the section names and their order: they stay.

## 2. Decode the posting (reference.md "Decode the posting")
Company, role, seniority; requirements split into **must-have**, **nice-to-have**, **implicit** (from duties, team,
industry) and **knockout** (degree, licence, years, language, work permit, location, clearance); the **employer's
problem** (why the role is open now, success in 6-12 months); the exact **keywords** (tools, methods, domain terms, job
title) and synonyms. List every duty the posting names, none merged or left out.
**Worth it?** When the user has said which jobs they want (field, languages, place, pay, a knockout they will not argue),
check now. A job that fails gets no CV yet: name the rule it breaks and ask. A job already sent is not rebuilt over its
files.

## 3. Requirement map
For each requirement: the exact evidence (section, role, bullet or line of the master), then **strong** (done it,
ideally with a result), **partial** (related or smaller scale) or **missing**. Nothing is "strong" without a line to
point at. In the end every requirement has a CV location or is marked missing.

## 4. Red flags (reference.md "Red-flag playbook")
Scan for gaps, short tenures, career change, over- or under-qualification, missing must-haves, title mismatch, dated
tools and age signals. Each gets one honest handling in the CV and an interview answer in the job document. Dates,
titles, employers and degrees are never changed.

## 5. Questions before writing (one message, then wait)
- Every partial or missing requirement: "Have you done X? Where, when, with what result?" One line each, naming it.
- The 3-5 most relevant bullets without a number: "Roughly how many / how much / what % ?"
- Red flags that need a fact only the user knows (what a gap was spent on, whether a short role was a contract).
- A missing **knockout**: say it plainly with what it means for the odds, and ask whether to go on.

Use only confirmed answers; an unanswered item stays a gap. An answer that looks wrong (a certificate that did not exist
yet, dates that clash): ask once more, saying why, before using it. No gaps and no questions: go on.

## 6. Rewrite (reference.md "Writing rules")
- Same sections, order and headings as the master (translated: step 0); no new section. A confirmed fact with no
  matching section goes into the closest one (course or certificate → Education, project → Experience).
- Summary/profile (when the master has one) becomes the pitch to the employer's problem: 3-4 lines, a headline, the 2-3
  strongest must-have proofs. Headline = the posting's title when every must-have is strong, else the user's closest
  true title.
- Bullets: the posting's words where true, action + scope + measurable result; most relevant first in each role; remove
  those that do not help this job; cut roles older than ~15 years to a line or two (keep the line that is evidence for
  the posting). Add a describing word only when the master already shows it ("shoe shop" for City Shoes is shown,
  "luxury" is not), else ask.
- Years of a skill: count only from the master's dated roles that show it, round down, and write "N+ years" only when N
  meets the posting's number.
- Skills: posting terms first, in its wording; drop obsolete or irrelevant ones; no skill without evidence; keep the
  master's level words ("basic"), evidence may follow in brackets.
- Personal details: keep name, city, phone, email, LinkedIn/portfolio; leave out birth date/age, photo, marital status,
  nationality, full street address and graduation years older than 15 years, unless the posting asks for one (then only
  that one). The section stays: with nothing else left, it holds the city ("Location:").
- Page count: at most the master's, no mostly empty last page (trim rather than shrink fonts or spacing).

## 7. Build the CV files
File names: `<First Last> - CV - <Company>.docx` and `.pdf` in the save folder.
Before the first write, look there for the four names of this step and step 9. One from an earlier run, or the master
itself, is never written over (it may be the sent version with hand edits): name the CV
`<First Last> - CV - <Company> - <Role>`, and when one of the four is still taken, end all four names with the same free
number (` (2)`). Only files this run made are replaced. Name the kept files in the report.
{{agents:tailor-cv-docx-edit}}
- `.pdf` master: first `convert.ps1` it to `.docx` (step 0's copy when made), convert that back to a PDF in scratch and compare its pages with the
  master's. Looser spacing or a changed page break: set paragraph spacing back to the master's look before editing.
  Overlapping text, lost columns or moved blocks: {{agents:tailor-cv-pdf-rebuild}}
- PDF from the finished `.docx` (Word draws it, so it looks exactly like the `.docx`):
  `pwsh -NoProfile -NonInteractive -File "{{agents:skills-dir}}/tailor-cv/scripts/convert.ps1" -In "<cv.docx>" -Out "<cv.pdf>"`
  Same command, `.pdf` in and `.docx` out, converts a PDF master. Exit 0 = done, 1 = no Word (a PDF master
  needs it) or LibreOffice, conversion failed or PowerShell rejected a parameter (message on stderr), 2 = bad arguments. Word is stopped after
  `-TimeoutSeconds` (default 240); on a loaded PC a PDF can take minutes, so after a time-out run it once more with a
  higher limit.

## 8. Check the CV
- `pdfinfo`: pages at most the master's. `pdftoppm -r 80 -png` into a new subfolder and look at every page: nothing cut
  off, no mostly empty last page, no overlapping text, same fonts, colours and spacing as the master.
- `pdftotext -layout`: every top keyword mapped strong or partial is there (in English), and the text reads in order.
- No word of a missing requirement stands in the CV as something the user has.
- Fact check: every line traces to the fact inventory or a confirmed answer; remove any that does not.
- No removed personal detail is left (header, footer, document properties: author is fine, nothing else personal).
- Nothing hidden is left in the `.docx` (the employer gets it; neither a `word/document.xml` edit nor `convert.ps1`
  removes parts the pages no longer show):
  `pwsh -NoProfile -NonInteractive -File "{{agents:skills-dir}}/tailor-cv/scripts/docx-hidden.ps1" -Path "<cv.docx>"`
  Exit 0 = clean; 1 = it names what is left: take that out as `references/docx-cleanup.md` says and run it again;
  2 = the file cannot be read.

## 9. Job document (private, not for the employer)
`PRIVATE - <Company> - <Role> - job notes.docx` and `.pdf` in the save folder (a taken name: step 7), {{agents:tailor-cv-job-notes}}. Contents as reference.md "Job document": the employer's problem and pitch, the requirement map,
red flags with interview answers, cover letter, recruiter messages, keyword coverage, changes against the master.
Look at every page of its PDF. Check the letter and both messages like the CV: length limits (counted, not guessed),
every number in the map, no other company's name left from an earlier job.

## 10. Clean up and report
Delete this run's scratch folder, only this one, also when the user ends the run early (it holds CV pages and private
notes). This run made it, so ask no question of your own; the guard's ask before `rm` and `Remove-Item` stays. If the
folder is still there, the report gives its path and contents.
Report: the four full file paths, the match count (strong / partial / missing of must-haves and nice-to-haves), open
gaps, the checks not done because Poppler is missing, and one line: read "Changes against the master" in the job notes
before sending the CV.

## Hard rules
- Never invent or inflate: no facts, numbers, titles, dates, employers, degrees, skills or tools the master or the user
  does not give. A number is estimated only by the user.
- No keyword stuffing, white or hidden text, or posting sentences pasted in as claims.
- CV and personal data stay on this PC: no online CV tools, uploads or web forms; never apply or send on the user's
  behalf.
- Never write reasons for leaving, salary, or references' contact details into the CV.
