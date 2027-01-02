# A Poppler program is missing (`pdfinfo`, `pdftoppm`, `pdftotext`, `pdffonts`)

{{agents:tailor-cv-no-poppler}}
- `pdftotext`: read a `.docx` master from its zip's `word/document.xml`; a `.pdf` master is first turned into a `.docx`
  with `convert.ps1` (step 7) and read the same way. Step 8 then looks for the keywords in the finished `.docx`; the
  reading order in the PDF is **not checked**.
- `pdfinfo`, `pdftoppm`, `pdffonts`: page count, look at the pages and fonts are **not checked**.

Never tick or report a check that was not run: the report names each one, for the user to look at the PDF.
