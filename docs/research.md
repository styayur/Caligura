# Design record · Genesis

The reference checkout of [Calligra main](https://github.com/styayur/calligra/tree/4476bc1abf283c0f65a2494f8936622cff0730f4) was the basis for the Genesis review of `docs/EXTENSIONS.md`, `docs/CORPUS.md`, `apps/api/app/providers/pack_v1.py` and the shipped font manifest. The review used the verified remote revision because the local branch was one commit behind. No changes were made to Calligra. Its GPLv3+ program licence does not grant rights to all data.

The first shared asset is the verified OFL digital font. Bridge consumers should preserve exact graphemes, occurrence IDs, page and crop coordinates, checksum, licence, derivative and redistribution permissions, review status and source role. API v1 search can include pending readings. A source image does not validate its transcription. CODH material has attribution and share-alike duties, so no historical sample is silently incorporated into the default document. Optional packs must keep their own receipts.

## Upstream survey

| Source | What informed this design | Decision at Genesis |
|---|---|---|
| [BabelDOC](https://github.com/funstory-ai/BabelDOC) | Separate parsing, layout and typesetting | Study only, AGPLv3. No translation stage. |
| [PDFMathTranslate](https://github.com/PDFMathTranslate/PDFMathTranslate) | Preserve scientific regions and evaluate reading order | Study only, AGPLv3. Mathematics needs independent tests. |
| [Docling](https://github.com/docling-project/docling) | Document structure, tables and reading order | MIT code. Defer models and audit each weight separately. |
| [MinerU](https://github.com/opendatalab/MinerU/blob/master/LICENSE.md) | Layout decomposition | Custom licence. No code or weights included. |
| [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) | Separate detection and recognition | Apache-2.0 code. No model downloads. |
| [PyMuPDF](https://github.com/pymupdf/PyMuPDF) | MuPDF extraction and rendering primitives | Use the underlying engine's JS build in a single local runtime. See notices for AGPL obligations. |
| [HarfBuzz](https://github.com/harfbuzz/harfbuzz) | Shaping clusters, direction and locale | Avoid reshaping uncertain clusters during simple positional conversion. |
| [fontTools](https://github.com/fonttools/fonttools) | Font metadata and subset tooling | Avoid a mandatory Python installation. Inspect sfnt embedding flags and validate subsets after writing. |
| [Typst](https://github.com/typst/typst) | Logical composition and output | Apache-2.0 code. Further candidate for flow documents. |
| [OCRmyPDF](https://github.com/ocrmypdf/OCRmyPDF) | Preserve a scanned page and add searchable text | MPL-2.0 code. Evaluate external tools and data separately. |

These are design references, not code imports. See [runtime notices](../NOTICE.md) for distribution terms. Prototype evidence is reproducible with the specimen and the integration tests. The same WASM library can walk PDF text matrices and repaint a vector page in Node and browser workers. The renderer grafts content and resources onto the existing page tree. This reduces duplicated implementation work and preserves the page's annotations. It can change the representation of vector content and fonts. It cannot guarantee full logical structure, signatures, ICC fidelity, transparency or correct complex shaping. Exact extracted text is checked independently from visual rendering.
