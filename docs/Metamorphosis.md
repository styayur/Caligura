# Metamorphosis · User and developer guide

[中文](Metamorphosis.zh-CN.md) · [Open Caligura](https://styayur.github.io/Caligura/) · [Downloads](https://github.com/styayur/Caligura/releases/tag/v0.15.0)

## Compare and export

Drop one or more digital PDFs. Select a target and start with Strict. Use the arrows to change pages and zoom to inspect the synchronized views. 差异 displays the pixel heatmap. 结构 shows inferred reading order and candidate regions on the left. Amber outlines identify classified lines. Review their meaning before editing. Only the selected document is processed. Use the file menu to switch documents and the CLI for unattended queues. Export the PDF and the JSON report separately. Missing glyphs normally keep the original face. A reported collision is an ink-box overlap that needs visual review.

Adaptive allows small shifts. Recompose redistributes advances within lines. For a multi-line paragraph select a primary TTF, open 结构, select a highlighted paragraph and choose 仅重排此段. This preview operates only on that region. It balances lines on the original baselines. If reading order, legal breaks, coverage, available ink space or other objects make the change unsafe, export stops. To return to whole-document conversion, reopen 结构 and choose 整页转换 or switch modes. Review rotated and vertical text with your target reader.

In the i dialog select 准备离线使用, wait for confirmation and reload offline. Application assets and the public example are cached. Private inputs stay local. Verify downloads against SHA256SUMS. Extract the full Windows archive and run Workbench.cmd or caligura.cmd. For the web ZIP, open a terminal in the extracted folder containing `index.html`. With Python installed, run `python -m http.server 4173 --bind 127.0.0.1` and visit <http://127.0.0.1:4173/>. Optional tools and models are separate.

## Build and run

Use Node 24, npm, Python 3.12 and a filesystem supporting hard links. Extract the source ZIP or check out v0.15.0. Run from the project root. Use new output paths. For `batch`, replace `input-dir` with a dedicated directory containing 1–1,000 PDFs and `output-dir` with a separate destination. Subdirectories are skipped.

```sh
npm ci --ignore-scripts
npm run build
npm test
npx playwright install chromium
npm run e2e
node cli.mjs capabilities
node cli.mjs scene dist/example.pdf --report scene.json
node cli.mjs dist/example.pdf copy.pdf --engine object --report copy.json
node cli.mjs batch input-dir output-dir --optical
node cli.mjs serve 4173
```

Open http://127.0.0.1:4173/. `--engine auto` tries a local rewrite when possible. `object` requires supported text operations and one static face. `replay` rebuilds page graphics and may lose tags. Explicit paragraph regions and layered content cannot fall back to replay. See [format support](formats.md), [regional font rules](typography.md) and [security](../SECURITY.md).

In a fresh terminal at the same project root, save this selection as `region.json` and run `node cli.mjs dist/example.pdf paragraph.pdf --mode recompose --reflow region.json`. Use a single static target without a template, rules or a glyph pack. Page numbers start at one. Line and glyph indices start at zero. Boxes are left, top, right, bottom in page points. Inspect every document separately.

```json
[{"page":1,"lines":[4,5,6],"box":[40,245,357,355]}]
```

## SDK v1 and MCP

Save the example as `example.mjs` in the project root after building, then run `node example.mjs`. Keep `new.pdf` free for the output.

```js
import {run, publish, validateScene, discover} from 'caligura/v1'
import {readFileSync} from 'node:fs'
const bytes = readFileSync('dist/example.pdf')
const controller = new AbortController()
const {report} = await run({bytes,action:'scene'})
const scene = validateScene(report.scene)
const output = await run({bytes,options:{mode:'strict',engine:'auto'}},
  {signal:controller.signal,timeoutMs:90000})
console.log(discover().formats.pdf,scene.pages[0].readingOrder,output.report.engine)
publish('new.pdf',output.bytes)
```

Call controller.abort() to cancel. batch(input,output,options,{signal}) resumes from content, settings and receipt hashes. Use a dedicated output directory and repeat the same command. A modified output or receipt is rejected. The synchronous inspect function still returns schema 1. Schema 2 spatial scenes relate lines and graphemes to observed glyph indices. Font matches and roles can be inferred. Ambiguous mappings remain unknown. With action scene and format docx, html or another native format the semantic profile contains part names, node order and parent indices. Geometry is null. The file order of parts does not imply reading order.

Run `node mcp.mjs ABSOLUTE_DEDICATED_DIRECTORY` using stdio protocol 2025-06-18. After initialize and notifications/initialized use tools/list. The four tools are capabilities (empty arguments), inspect_pdf and scene_pdf (input), and convert_pdf (input, output, optional mode, template, engine). Only plain local PDF filenames are accepted. Scenes expose document text. Operation errors use isError. Invalid calls return JSON-RPC errors. The CLI returns exit code 1 on failure. See [SDK options and examples](Autonomia.md) for existing v1 interfaces.

## Scans, typography and licensed collections

[Scan setup and review](scans.md) includes the optional OpenCV, Tesseract and Windows adapters. Keep an original copy and verify every OCR box. A trusted variable TrueType font can be frozen using fontTools 4.69.1 with explicit rights for adaptation and embedding.

```sh
python scripts/instance.py source.ttf study.ttf '{"wght":625}' --rights-confirmed
node cli.mjs trace tests/fixtures/codh-v1.json water.svg 水 codh:v2:200006663_00002_2:C0006:881:474 --rights-confirmed
node cli.mjs batch incoming studies --pack tests/fixtures/codh-v1.json --rights-confirmed
```

Use the last two commands only after checking the [source conditions](bridge.md). Keep attribution and the derivative licence. No historical font creation right is inferred. For development start with src/scene.mjs, src/objects.mjs and src/paragraph.mjs. Preserve existing gates and add round-trip and rejection tests. See [CDB v4](CDB4.md) for measured differences and reproduction.
