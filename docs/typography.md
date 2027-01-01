# Typography and CDB v3

For explicit multi-line regions see the [Metamorphosis guide](Metamorphosis.md).
The v3 measurements below describe conversions without explicit regions. Run the benchmark in a separate checkout because it replaces the performance evidence for the current version.

```sh
node cli.mjs dist/example.pdf study.pdf --optical --template headings
node cli.mjs evidence/0.6.0/performance/mixed-vertical.pdf columns.pdf --template mixed --optical
node scripts/cdb-performance.mjs
```

The mixed template assigns kana to Klee One, Hangul to Nanum Pen Script and Latin letters to Source Serif 4. Han characters use the primary target. The headings template preserves the primary face for sizes at or above 18 pt, with Latin body text in Source Serif 4. A region can override these choices. For example, save this array in rules.json and pass --rules rules.json instead of --template.

```json
[
  {"page":1,"box":[0,120,300,190],"script":"latin","use":["serif"]},
  {"source":"Times-Roman","minSize":12,"use":["default","serif"]}
]
```

Rules use one-based pages, top-left point coordinates, an optional exact source font name, minSize, maxSize, script and a list of candidates. Match the first rule. Script filters are han, kana, hangul, latin and punctuation. Font aliases are default, japanese, korean and serif. SDK callers can pass their own fonts map. The solver minimizes advance mismatch, ink overhang and distance from the target optical centre. Crops are ranked by slot aspect ratio. Optical measurement uses 48 samples per em. It limits width reduction and uses the tightest observed line gap across pages to bound height changes per source face. Strict keeps the original baseline and origin and rejects displacement over 0.05 pt. The input glyph matrices position upright vertical characters individually. Punctuation in vertical runs uses the original source form. Complex joining and context-dependent vertical substitutions can still fail the text gate.

CDB v3 exercises both CJK directions, two settings on a bilingual sheet, a 500-page short-line booklet, a 501-page rejection and truncated data. Results are in evidence/&lt;version&gt;/performance/v3.json. The 500-page fixture is sparse. Throughput is not predictive of dense image-heavy jobs. Peak RSS includes earlier jobs in the same process. Combine these results with CDB v1, v2 and the format suite. Performance runs use Node in-process. CLI and browser jobs have a 90 second deadline. Test scripts create only generated fixtures.
