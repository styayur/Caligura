# CDB v4 · Metamorphosis

[Raw runs](../evidence/0.15.0/comparison) · [Design experiments](decisions.md) · [Earlier gates](CDB.md)

The same 120 distinct input digests were used on Windows with Node 24.24.0.
Both versions produced 106 outputs. Ten active documents and three damaged
files were explicitly rejected. Chromium's CFF print containing Type 3
glyphs was also rejected. Review counts include rotated text in this release.
Do not use the overall conversion count as a visual quality score.

| Category | Inputs | Outputs | 0.7.0 median ms | 0.15.0 median ms | Review at 0.15.0 |
|---|---:|---:|---:|---:|---:|
| Tables, 5–27 rows | 12 | 12 | 44.1 | 36.8 | 0 |
| Two and three columns | 12 | 12 | 58.4 | 45.7 | 0 |
| Formulas and code | 12 | 12 | 68.7 | 37.4 | 0 |
| Graphics and rotated labels | 12 | 12 | 63.8 | 67.0 | 12 |
| Research sheet at four angles | 4 | 4 | 742.0 | 85.5 | 4 |
| Multilingual sheets | 6 | 6 | 730.1 | 98.1 | 5 |
| 2–32 page documents | 4 | 4 | 1011.4 | 290.3 | 4 |
| Browser prints | 2 | 1 | 140.1 | 232.4 | 0 |

The other cases are 4 reviewed scans, 7 Office and EPUB packages, 8 each
of TXT, Markdown, HTML and SVG, and 13 negative inputs. The static adapters
verify semantic structure. They do not promise visual fidelity. Office
print verification is separate in [formats](../evidence/0.15.0/formats.json)
and [independent readback](../evidence/0.15.0/print/readers.json).
PDFium whitespace changed on the two spreadsheet prints.

All 63 successful digital PDF pairs retained MuPDF Unicode, glyph order,
geometry and sampled graphics. Both runs had 295 candidate collisions in
total and zero overflow. The CDB maximum of five candidates per page still
applies. Maximum origin movement fell from 0.00612 to 0.00542 pt.
Median conversion time was 69.26 versus 47.07 ms. Process high-water RSS
was 627416 versus 615376 KiB. Timings exclude module load and extra CDB
readback. File generation, browser versions and host load can change results.

PDFium matched 46 then 57 of 63 pairs exactly and 51 then 60 after removing
whitespace. The remaining differences are paper90 and bamboo90 (line order)
and mixedtrue (vertical order and Korean text omitted by PDFium on input).
graphics1, graphics3 and graphics7 have whitespace differences. pypdf matched
62 exactly and 63 ignoring whitespace. pypdf emits warnings about some CJK
encodings. The independent script checks the rendered first-page dimensions
and extracted text on every page. It does not compare PDFium pixel buffers.
Review flagged pages before relying on copy order or search.

## Reproduce

Use a clean checkout, the [original setup](reproduce.md) and the same Node,
MuPDF and Python versions. Prepare Office files and run scripts/books.py.
Run the commands below from the v0.15.0 checkout. The first two setup commands put the v0.7.0 SDK and its dependencies in a separate directory. The harness writes to `out/metamorphosis` and `.work/cdb4`.

```sh
git clone --depth 1 --branch v0.7.0 https://github.com/styayur/Caligura.git ../Caligura-0.7.0
npm ci --ignore-scripts --prefix ../Caligura-0.7.0
node scripts/cdb4.mjs ../Caligura-0.7.0
node scripts/cdb4.mjs
python scripts/cdb4-readers.py 0.7.0 0.15.0
node scripts/compare-engines.mjs
```

CDB v4 uses original generated fixtures, including parameterized variations.
A separate [USGS manifest](../scripts/usgs.json) identifies ten real historical
Water-Supply Papers. They are outside the 120 conversion inputs. See the
[USGS policy](https://pubs.usgs.gov/documentation/faq). The local research
script samples only the first page of each volume. Nine yielded draft text
and 0139 yielded none. There is no certified transcription or CER for these
pages. The two-word Windows test and separate three-line engine comparison
must not be extrapolated to historical documents.

两版使用相同的 120 份输入。图形和浏览器打印组耗时上升。旋转页、竖排、电子表格的空白及顺序差异需要人工核对。另有十份真实历史报告只测了首页识别草稿，不计作整本转换。
