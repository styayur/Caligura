# Autonomia user and developer guide

[中文](Autonomia.zh-CN.md) · [Workbench](https://styayur.github.io/Caligura/) · [Download](https://github.com/styayur/Caligura/releases/tag/v0.7.0)

These instructions describe v0.7.0. The hosted workbench follows the current branch. For the newer SDK options and MCP tools, see [Metamorphosis](Metamorphosis.md).

## Workbench and installation

Drop one or more digital PDFs, choose a target and compare the linked panes. Strict holds glyph origins. Adaptive makes limited shifts. Recompose redistributes advances within source lines. Zoom into the heatmap, open the report and review retained characters, possible overlaps and overflow before exporting each copy. In the information dialog, choose 准备离线使用 and wait for confirmation. Only static application resources and the public specimen are cached. Clear site data to remove the cache.

Compare your download with SHA256SUMS using Get-FileHash, sha256sum or shasum -a 256. Extract the entire Windows x64 portable ZIP. Run Workbench.cmd or use caligura.cmd in place of node cli.mjs. It includes Node 24.24.0 and the PDF runtime. Python, Office and OCR are external. For the web ZIP serve its root over loopback HTTP.

On Linux, macOS and Windows install Node 24, npm, Git and Python 3.12. Start at npm ci if using the source ZIP. Installation uses the network for dependencies.

```sh
git clone --branch v0.7.0 --depth 1 https://github.com/styayur/Caligura.git
cd Caligura
npm ci --ignore-scripts
npm run build
npm test
node cli.mjs serve 4173
```

Open http://127.0.0.1:4173/ and use Ctrl+C to stop. The Companion is a static loopback server. Conversion takes place in the browser. Use a local filesystem with hard links for CLI output.

## CLI examples

```sh
node cli.mjs inspect dist/example.pdf
node cli.mjs convert dist/example.pdf proof.pdf --optical --report proof.json
node cli.mjs dist/example.pdf study.pdf --template mixed --mode adaptive
node cli.mjs batch incoming finished --template headings --optical
node cli.mjs native paper.docx revised.docx "Liberation Serif"
node cli.mjs print paper.docx printed.pdf "Liberation Serif"
```

Use dedicated directories. The queue processes 1–1000 PDFs in filename order without recursion. Each report is named by its digest. caligura.jsonl records started, prepared, done and failed work. Repeat the command to resume. Input, version, settings, output and report digests determine whether a job can be skipped. Existing unverified files cause failures. Choose a fresh directory for a different configuration. Results are JSON. A failed operation or a queue with failures exits with code 1. Review flagged files even after a successful exit.

For the v0.7.0 command set, use [the format matrix](https://github.com/styayur/Caligura/blob/v0.7.0/docs/formats.md) for Python and CALIGURA_OFFICE requirements, [scans](https://github.com/styayur/Caligura/blob/v0.7.0/docs/scans.md) for human review, [typography](https://github.com/styayur/Caligura/blob/v0.7.0/docs/typography.md) for region rules, and [Bridge v1](https://github.com/styayur/Caligura/blob/v0.7.0/docs/bridge.md) for historical sources, manual selection and rights. Output Office pagination depends on locally installed fonts and software.

## SDK v1

Use package self-reference from this checkout, import sdk.mjs by path or install the verified local source using `npm install --ignore-scripts /absolute/path/to/Caligura`. No public npm package is required.

```js
import {readFileSync} from 'node:fs'
import {run, publish, inspect} from 'caligura/v1'

const bytes = readFileSync('dist/example.pdf')
const ir = inspect(bytes)
const job = await run({bytes, action:'convert', format:'pdf',
  options:{mode:'strict', template:'mixed', optical:true}})
console.log(ir.pages.length, job.report.fidelity, job.report.missing)
publish('mixed.pdf', job.bytes)
```

| Interface | Contract |
|---|---|
| run(request, {timeoutMs}) | Worker with a 1–90000 ms deadline. Provide Uint8Array bytes. Resolves with bytes, extension and report. Throws on failure |
| request.action | convert defaults to PDF. inspect returns only report. redraw needs options.review. native and print need lowercase format and options.family |
| options | font as bytes. template mixed or headings, or rules with fonts. For raw v1 pack objects set confirmed only after review. Supply policy and fallback keep, digital or error |
| inspect(bytes) | Synchronous schema 1 IR with lines, glyph matrices, inferred structure, images, links and annotations. Page points from top left |
| batch(input, output, options) | Accepts mode, template and optical. Returns jobs and failed count |
| report | Version, input and output digests and applicable font hashes, settings, sources and page fidelity. Shifts in pt. Missing Unicode points in decimal |
| calligraV1(character, {port}) | Queries a loopback service for a character. Select an occurrence then call read(id). No document transfer |

Use synchronous functions only in a trusted, isolated environment. Configuration and choices are reproducible. PDF subset identifiers can vary between runs.

## MCP and development

Configure a stdio client with the absolute Node executable as command and absolute paths of mcp.mjs and a dedicated PDF directory as args. Use protocol 2025-06-18. After initialize, notifications/initialized and tools/list, call inspect_pdf or convert_pdf. Use simple filenames only. Outputs must be new. Allow access only to trusted clients.

```json
{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"convert_pdf","arguments":{"input":"a.pdf","output":"b.pdf","mode":"strict"}}}
```

Start in src/core.mjs, scripts/adapters.mjs and src/safety.mjs. Document adapter scope, licence and refusal cases. Add round trips and negative tests. Run npm test, install the development Chromium with npx playwright install chromium and run npm run e2e. See [CDB reproduction](reproduce.md) and [interface tests](../tests/interfaces.test.mjs).
