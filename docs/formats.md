# Local format adapters

Use `node cli.mjs capabilities` to probe this installation. The browser opens digital PDFs.
A local printed copy of another format can be imported for visual comparison.
Spatial scene data is available for PDF. Native adapters emit a semantic tree
with unknown geometry and reading order. A page is verified only by PDF
conversion. A native pass compares XML nodes, table structure and formula text.
TXT and Markdown produce literal styled HTML and retain no font metadata in the source.

Run with Node 24 and Python 3.12+ on PATH. Optionally point CALIGURA_PYTHON to an absolute interpreter. Native XML editing uses only the Python standard library. It writes a new file, verifies changed XML text nodes and the archive CRC, and never extracts an input archive into the filesystem. It rejects active content, external relationships, encrypted parts, signed packages and unsupported binary members. The Office and SVG print adapters use the locally installed LibreOffice executable specified by CALIGURA_OFFICE, with a temporary user profile. Use print on trusted source material. Native family references do not install or embed fonts. Check the PDF report for font substitution.

| Input | Native target | PDF route | Explicit limits |
|---|---|---|---|
| Digital PDF | PDF | Local text shows or MuPDF replay | Origin and graphics gates. Tags may be lost on replay. Check rotated reading order |
| PDF scan, PNG, JPG, TIFF | Original retained | Reviewed boxes | Correct geometry on a copy first. Simple backgrounds, reviewed boxes |
| DOCX | DOCX | LibreOffice | Standard w:r runs and rFonts, no macros |
| PPTX | PPTX | LibreOffice | Standard DrawingML runs, no animations guarantee |
| XLSX | XLSX | LibreOffice | Font records and rich text. Preserve formula nodes, no external data |
| ODT, ODP, ODS | Same container | LibreOffice | Existing text styles and font faces, no custom scripts |
| EPUB | EPUB | MuPDF flow | Unencrypted XHTML chapters, simple local CSS, no remote resources or packaged fonts |
| HTML | HTML | MuPDF flow | UTF-8 XML-compatible static subset. No script, stylesheet, input form or external content |
| SVG | SVG | LibreOffice | Static text and tspan, no scripting or references outside the fragment |
| Markdown, TXT | Styled HTML | MuPDF flow | Literal source incl. Markdown punctuation. Plain text has no font metadata |

The structure adapter preserves supported XML text, table cells and formula strings. It makes no claim about Office pagination. Flow PDFs use a generated layout. Only PDF replay compares a prior page model. Unsupported inputs throw errors without an output. Do not assume a matching font name alone guarantees faithful shaping.

```sh
node cli.mjs native paper.docx revised.docx "Liberation Serif"
node cli.mjs print paper.docx revised.pdf "Liberation Serif"
node cli.mjs native draft.md draft.html "Source Serif 4"
node cli.mjs print book.epub proof.pdf "Source Serif 4" assets/SourceSerif4-Regular.otf
```

To regenerate full evidence install the optional fixture tools python-docx 1.2.0, python-pptx 1.0.2 and openpyxl 3.1.5 in a separate environment. Set CALIGURA_OFFICE first. Run python scripts/office-fixtures.py in that environment to produce DOCX, PPTX and XLSX and use LibreOffice to export ODT, ODP and ODS in .work/office. Then run node scripts/cdb-formats.mjs. The expected text includes Spring census and spreadsheet results include 92. The fixture scripts ship without third-party templates or Office binaries.
