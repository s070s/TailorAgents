---
name: tailor-cv
description: "Tailor a CV/resume to a job posting: requirement-to-evidence map, CV as .docx + .pdf, cover letter, interview prep."
---

# Tailor a CV to one job posting

Goal: a CV that gets the call. In the six seconds a recruiter skims and in the ATS keyword match, it must answer the
hiring manager's questions: can this person do the job, have they done it with results, will they fit, what is the
risk, and is it easy to say yes. Every claim is true: the CV only rewords, reorders, selects and quantifies facts that
are in the master CV or that the user confirms in this run. `reference.md` (this folder) holds the HR know-how each
step points to; read it before step 2.

## 0. Inputs (ask once, in one message, for whatever is missing)
- The job posting, pasted as text (company, title, description, requirements; "about us" too if there is one).
- The master CV: full path of a `.docx` or `.pdf`. It is read only, never changed.
- The folder to save this job's files in (ask every run; create it if it does not exist).
The folder this runs in may have its own CV tools or notes (a build command, a facts file, which jobs the user wants, a list of
jobs already sent): read its instructions first. Its build and its checks then replace the matching parts of steps 7 to 9;
the evidence rules and the hard rules here still hold.
Output is always English. A posting given only as a link: ask for the pasted text. When the posting or the master is in
another language, tell the user as soon as you see it (the master: right after step 1, before step 2) that the CV will
be in English. Then the master's headings are translated one to one, in the same order, and the posting's keywords are
used and checked in their English form, with the original term beside it where it is a name (a licence, a degree, a
product).

Scratch folder for this run (page pictures, conversion checks): `{{agents:temp}}/tailor-cv/<company>-<yyyyMMdd-HHmm>/`;
create it. Each time pages are drawn, they go into a new subfolder of it (`master`, `converted`, `cv-1`, `cv-2`, …): a
folder used before can still hold a page that the shorter PDF no longer has.
`<Company>` in file names is the company as the posting names it; `<Role>` is the posting's title without a team
suffix ("Data Analyst - Retail Insights" → "Data Analyst"); characters a file name cannot hold are dropped.

Reading a PDF and the checks of step 8 use the Poppler programs `pdfinfo`, `pdftoppm`, `pdftotext` and `pdffonts`,
which Windows does not have. Look for all four first (`pdfinfo -v`, …). When one is missing, say in the message above
what cannot be done without it and ask whether to install Poppler (`winget search poppler`) or go on without; install
only after a yes. Going on without:
- `pdftotext`: read a `.docx` master from its zip's `word/document.xml`; a `.pdf` master is first turned into a
  `.docx` with `convert.ps1` (step 7) and read the same way. Step 8 then looks for the keywords in the finished
  `.docx`; the reading order in the PDF is **not checked**.
- `pdfinfo`, `pdftoppm`, `pdffonts`: page count, look at the pages and fonts are **not checked**.
Never tick or report a check that was not run: the report names each one, for the user to look at the PDF.

## 1. Read the master CV
{{agents:tailor-cv-docx-read}}
- `.pdf`: `pdftotext -layout <cv.pdf> -` for the text, `pdfinfo` for the page count, `pdftoppm -r 80 -png` into
  a new subfolder of the scratch folder and look at the pages for the layout. Poppler's "No display font for
  'Symbol'" lines on Word PDFs are harmless.
- Build a **fact inventory**: every role (employer, title, dates), achievement (with its numbers), project, skill,
  tool, certificate, degree, language, and the personal details. Note the section names and their order: they stay.

## 2. Decode the posting (reference.md "Decode the posting")
Company, role, seniority; requirements split into **must-have**, **nice-to-have**, **implicit** (from duties, team,
industry) and **knockout** (degree, licence, years, language, work permit, location, clearance); the **employer's
problem** (why this role is open now, what success in 6-12 months looks like); the exact **keywords** (tools, methods,
domain terms, the job title) and their synonyms. List every duty the posting names, none merged or left out: the implicit needs
hide there.
**Worth it?** When the user has said which jobs they want (field, languages, place, pay, a knockout they will not
argue), check the posting against that now. A job that fails gets no CV yet: name the rule it breaks and ask. A job
that was already sent is not built again over its files.

## 3. Requirement map
For each requirement: the exact evidence (section, role, bullet or line of the master CV), then **strong** (done it,
ideally with a result), **partial** (related or smaller scale) or **missing**. Nothing is "strong" without a line to
point at.

## 4. Red flags (reference.md "Red-flag playbook")
Scan for gaps, short tenures, career change, over- or under-qualification, missing must-haves, title mismatch, dated
tools and age signals. Each gets one honest handling in the CV (order, framing, a confirmed one-line reason) and an
interview answer in the job document. Dates, titles, employers and degrees are never changed.

## 5. Questions before writing (one message, then wait)
- Every partial or missing requirement: "Have you done X? Where, when, with what result?" One line each, the
  requirement named.
- The 3-5 most relevant bullets without a number: "Roughly how many / how much / what % ?"
- Red flags from step 4 that need a fact only the user knows (what a gap was spent on, whether a short role was a
  contract).
- A missing **knockout**: say it plainly with what it means for the odds, and ask whether to go on.
Use only confirmed answers; an unanswered item stays a gap. An answer that looks wrong (a certificate that did not
exist yet, dates that clash with the CV): ask once more, saying why, before using it. No gaps and no questions: go
straight on.

## 6. Rewrite (reference.md "Writing rules")
- Same sections, same order, same headings as the master (in another language: step 0); no new section. A confirmed
  fact with no matching section goes into the closest one (a course or certificate into Education, a project into
  Experience).
- The summary/profile (when the master has one) becomes the pitch to the employer's problem: 3-4 lines, a headline,
  the 2-3 strongest proofs for the must-haves. Headline = the posting's title when every must-have is strong, else the
  user's closest true title.
- Bullets: the posting's words where they are true, action + scope + measurable result; the most relevant bullet
  first in each role; bullets that do not help this job removed; roles older than ~15 years cut to a line or two
  (keep the line that is evidence for the posting). A describing word may be added only when the master already shows
  it (a "shoe shop" for City Shoes is shown; "luxury" is not), else ask.
- Years of a skill: count only from the master's dated roles that show it, round down, and write "N+ years" only when
  N meets the posting's number.
- Skills: the posting's terms first, in its wording; obsolete or irrelevant ones dropped; no skill without evidence;
  the master's own level words ("basic") stay, evidence may follow in brackets.
- Personal details: keep name, city, phone, email, LinkedIn/portfolio; leave out birth date/age, photo, marital
  status, nationality, full street address and graduation years older than 15 years, unless the posting asks for one
  (then only that one). The section itself stays: when nothing else is left in it, it holds the city ("Location:").
- Page count: at most the master's, with no last page that is mostly empty (trim more rather than shrink fonts or
  spacing below the master's).

## 7. Build the CV files
File names: `<First Last> - CV - <Company>.docx` and `.pdf` in the save folder.
Before the first write, look in the save folder for the four names of this step and step 9. When one is there from
an earlier run, or is the master itself, never write over it, it may be the sent version with hand edits: name the CV
`<First Last> - CV - <Company> - <Role>`, and when one of the four is still taken, end all four names with the same
free number (` (2)`). Only files this run made are replaced. Name the kept files in the report.
{{agents:tailor-cv-docx-edit}}
- `.pdf` master: first `convert.ps1` it to `.docx` (below), convert that back to a PDF in the scratch folder and
  compare its pages with the master's. Looser spacing or a changed page break: set the paragraph spacing back to the
  master's look before editing. Overlapping text, lost columns or moved blocks: {{agents:tailor-cv-pdf-rebuild}}
- PDF from the finished `.docx` (Word draws it, so it looks exactly like the `.docx`):
  `pwsh -NoProfile -NonInteractive -File "{{agents:skills-dir}}/tailor-cv/scripts/convert.ps1" -In "<cv.docx>" -Out "<cv.pdf>"`
  The same command with `.pdf` in and `.docx` out converts a PDF master. Exit 0 = done, 1 = no Word/LibreOffice,
  the conversion failed or PowerShell rejected a parameter (message on stderr), 2 = bad arguments. Word is stopped after `-TimeoutSeconds` (default 240);
  on a loaded PC a PDF can take minutes, so after a time-out run it once more with a higher limit.

## 8. Check the CV
- `pdfinfo`: pages at most the master's. `pdftoppm -r 80 -png` into a new subfolder and look at every page:
  nothing cut off, no mostly empty last page, no overlapping text, same fonts, colours and spacing as the master.
- `pdftotext -layout`: every top keyword the map marks strong or partial is in the text (in its English form,
  step 0), and the text reads in order (an ATS reads it this way).
- No word of a requirement the map marks missing stands in the CV as something the user has.
- Fact check: every line traces to the fact inventory or a confirmed answer. A line that does not is removed.
- No removed personal detail is left (header, footer, document properties: author is fine, nothing else personal).
- Nothing hidden is left in the `.docx`: the employer gets this file too, and neither an edit of
  `word/document.xml` nor `convert.ps1` removes parts the pages no longer show. List its zip and take out, each with its
  `<Relationship>` in the `.rels` file that names it and its `<Override>` in `[Content_Types].xml` when it has one:
  - a picture in `word/media/` that no part uses any more (a removed photo). Headers, footers, footnotes, bullets
    (`numbering.xml`) and the theme use pictures too: look in every `.rels` file under `word/` that names it, and keep it
    when the part of one of them still has that relationship id;
  - `word/comments*.xml` and `word/people.xml`, with the comment marks in the text (`w:commentRangeStart`,
    `w:commentRangeEnd`, `w:commentReference`);
  - `docProps/thumbnail.*` (it can show the first page with the old photo).
  Tracked changes are accepted: the old text (`w:del`, `w:moveFrom`) goes, the new text (`w:ins`, `w:moveTo`) stays as
  normal text; name them in the job notes. After any change here make the PDF again (step 7) and look at its pages.

## 9. Job document (private, not for the employer)
`PRIVATE - <Company> - <Role> - job notes.docx` and `.pdf` in the save folder (a taken name: step 7), {{agents:tailor-cv-job-notes}}. Contents as reference.md "Job document": the employer's problem and pitch, the requirement map,
red flags with interview answers, cover letter, recruiter messages, keyword coverage, changes against the master.
Check the letter and both messages like the CV: their length limits (counted, not guessed), every number in the map, no
other company's name left from an earlier job.

## 10. Clean up and report
Delete this run's scratch folder, only this one, also when the user ends the run early: it holds pages of the CV and
parts of the private notes. This run made it, so no question of your own is needed; the guard's ask before `rm` and
`Remove-Item` stays. When the folder is still there, the report gives its path and says what is in it.
The four file paths (full), the match count (strong / partial / missing of must-haves and nice-to-haves), open gaps,
the checks not done because Poppler is missing (step 0),
and one line: read "Changes against the master" in the job notes before sending the CV.

## Done checklist
- [ ] Posting, master path and save folder came from the user; master file unchanged; no file of an
      earlier run written over
- [ ] Every requirement in the map has a CV location or is marked missing; questions asked in one message, answers used
- [ ] Sections, order and headings as in the master; page count at most the master's; personal details trimmed as step 6
- [ ] CV `.docx` + `.pdf` and job notes `.docx` + `.pdf` saved; every PDF page looked at; keywords found by `pdftotext`
      (without Poppler: the report names these checks as not done)
- [ ] Every CV line traces to the master or a confirmed answer
- [ ] No unused picture, comment, tracked change or thumbnail in the CV `.docx`
- [ ] The run's scratch folder deleted, or named in the report

## Hard rules
- Never invent or inflate: no facts, numbers, titles, dates, employers, degrees, skills or tools the master or the
  user does not give. A number is estimated only by the user.
- No keyword stuffing, white or hidden text, or posting sentences pasted in as claims.
- CV and personal data stay on this PC: no online CV tools, uploads or web forms; never apply or send on the user's
  behalf.
- Never write reasons for leaving, salary, or references' contact details into the CV.
