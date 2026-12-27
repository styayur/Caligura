# Reproduce the acceptance runs

Use a separate checkout of the tag. The generators write to evidence/&lt;version&gt; and .work. Follow the [setup guide](Autonomia.md), use Node 24, and keep optional Python dependencies in a dedicated Python 3.12 environment. Set CALIGURA_PYTHON to that environment's interpreter. Use [the v1 definitions](CDB.md) for thresholds and metric limitations.

```sh
npm ci --ignore-scripts
npm run build
npm test
npx playwright install chromium
node tests/browser.mjs
node scripts/cdb.mjs
node scripts/cdb-lesson.mjs
node scripts/cdb-scans.mjs
node scripts/cdb-performance.mjs
```

The browser test uses the checked-in printed manual. Set CALIGURA_SITE to the full Pages URL ending in / to run against production. Without it a temporary server binds to loopback. The lesson exercises one two-page workbook with merged headings in all three modes. Its gates require preserved text, both pages, recognizable table and formula regions, no missing glyphs, overflow or sampled non-text differences and at most five overlap candidates per page. The [scan](scans.md) and [typography](typography.md) guides define the other profiles.

Optional full suite on a trusted test host with LibreOffice and Liberation Serif installed. Use a virtual environment with pypdf 7.4.2, pypdfium2 5.16.1, python-docx 1.2.0, python-pptx 1.0.2 and openpyxl 3.1.5. Set CALIGURA_OFFICE to the absolute soffice executable. The office generator creates all six office documents from public code. It calls the configured Office installation for ODF.

```sh
python tests/readers.py
python scripts/office-fixtures.py
node scripts/cdb-formats.mjs
node scripts/cdb-print.mjs --office
```

The print test constructs an A4 version of docs/CDB.md in Chromium. It runs the CLI and two independent PDF readers. With --office it also reads the six PDFs from the preceding format run. PDFium whitespace changes in the two spreadsheet cases are recorded as review. A Type 3 refusal on the secondary print fixture is classified as unsupported. Inspect [raw results](../evidence/0.7.0/print/readers.json) and compare the two manual PDFs. Browser, printer, font subset IDs and timestamps can change file hashes. The measured semantic and geometric checks are the reproduction criteria.

For real OCR on Windows use an installed en-US language and scripts/windows-ocr.txt, then run `node scripts/cdb-scans.mjs --windows`. Without the flag no CER is claimed. For [the optional Calligra test](bridge.md), run `node scripts/check-calligra.mjs 8000` against a loopback instance with the documented approved CODH record. See [the scope of native adapters](formats.md) and the [report](FINAL.zh-CN.md).

请在单独检出的发行标签中复跑，以免更改保留的原始测量文件。基础测试不要求安装 Office、OCR 或 Calligra。启用相关选项前需核对本地组件、系统语言和字形数据授权。独立回读对照位于 print/readers.json。计时与内存取决于主机状态。
