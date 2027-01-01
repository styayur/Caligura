# Calligra Bridge v1

The batch command accepts --pack, --rights-confirmed and --policy FILE.json.
The policy may filter exact period, region, tradition, locale, style and commercial
permissions or contain a manual character-to-occurrence mapping. Missing metadata
cannot satisfy a filter. Preflight separates absent entries from policy exclusions.
The placements array uses one-based pages and zero-based source glyph indices.
Compare each id with sources for transcription policy and licensing.

The trace command exports a reviewed occurrence with an alpha ink mask to SVG.
The threshold is 128. It walks pixel boundaries and preserves counters and
embedded attribution. Verify the reading and retain the licence with derivatives.
The result is a preview of a raster contour. This release does not authorize
or generate a historical font.

Select 导入字形集 in the workbench, or review the licence, occurrence labels and permissions and then run

```sh
node cli.mjs dist/example.pdf study.pdf --pack tests/fixtures/codh-v1.json --rights-confirmed
```

The example places two occurrences of 水 and leaves other characters in their source fonts. This is a cross-tradition study using a Japanese source in a Chinese document. The source does not identify a calligrapher. Keep the embedded credits and [licence](../tests/fixtures/CC-BY-SA-4.0.txt) with adaptations. No pack is preloaded. See [Calligra v1](https://github.com/styayur/calligra/blob/4476bc1abf283c0f65a2494f8936622cff0730f4/docs/EXTENSIONS.md).

```js
import {inspect,loadPack,preflight,convert} from 'caligura'
const pack=await loadPack(chunk,{confirmed:true})
const policy={tradition:'Japanese',manual:{水:'codh:v2:200006663_00002_2:C0006:881:474'}}
const coverage=preflight(inspect(bytes),pack,policy)
const {pdf,report}=convert(bytes,{pack,policy,fallback:'keep'})
```

Use exact writing_tradition values Chinese, Japanese or Korean. Optional locale, style and commercial filters compare supplied source metadata. Request 楷书、行书、草书、隶书、篆书 only when a licensed pack actually declares the style. The default bundles no historical originals. Exact code point matching prevents silent orthographic substitution. A manual mapping must select a matching occurrence ID. No IDS invention, synthetic interpolation or acceptance of multiple-codepoint sequences. Supported fallback values are keep, error and digital (requires a font). Reported confidence is null when unknown. Source provenance and reading verification are separate.

The reader accepts a bounded subset of schema 1 with single-scalar characters, explicit redistribution and derivative rights, credits, source page, checksums and embedded PNG. An API record can also use a JPEG crop, including its paper background. Do not use opaque crops over valuable artwork. In the custom profile use custom for both variant.type and provenance.type, with the same rights and checksums. Existing metadata is never proof of authenticity. For explicit ink-mask assets with a measurable paper floor, the placement copy rescales the alpha range. The source hash, range and change are recorded. Ordinary JPEG crops are unchanged. Pixels are inserted as images with transparent searchable text at the source baseline. Non-text comparison takes place before the explicitly requested images are added. Output text and image counts are checked again afterward.

The optional Node client calligraV1(character,{port:8000}) queries only a loopback Calligra instance for one character and variant relations. Select a result and await its read(id) method. No document bytes are sent. For a local service containing the standard CODH sample run node scripts/check-calligra.mjs 8000. The API comparison covers Calligra v0.12.0 and the [reference checkout](https://github.com/styayur/calligra/tree/4476bc1abf283c0f65a2494f8936622cff0730f4). Recheck compatibility before using another version. Production uses local data-only imports.
