# Hidden parts to take out of the finished CV `.docx`

Take out each of these, with its `<Relationship>` in the `.rels` file that names it and its `<Override>` in
`[Content_Types].xml` when it has one:
- a picture in `word/media/` that no part uses any more (a removed photo). Headers, footers, footnotes, bullets
  (`numbering.xml`) and the theme use pictures too: look in every `.rels` file under `word/` that names it, and keep it
  when the part of one of them still has that relationship id;
- `word/comments*.xml` and `word/people.xml`, with the comment marks in the text (`w:commentRangeStart`,
  `w:commentRangeEnd`, `w:commentReference`);
- `docProps/thumbnail.*` (it can show the first page with the old photo).

Tracked changes are accepted: the old text (`w:del`, `w:moveFrom`) goes, the new text (`w:ins`, `w:moveTo`) stays as
normal text; name them in the job notes.

After any change here make the PDF again (SKILL.md step 7) and look at its pages.
