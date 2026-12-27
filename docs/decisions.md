# Metamorphosis design record

[Trials and decisions](ocr-experiments.md) · [CDB v4](CDB4.md)

Start from 85e3c85 (v0.7.0). Keep main, Latest and Pages on that release during development.
The original measurements and fixtures live in evidence/0.7.0. Repeat in a separate
checkout with docs/reproduce.md. The browser screenshot, new timings and final
comparison go in out/metamorphosis. Never package local user files.

| Work | Evidence required |
|---|---|
| Semiosis | Serialized scene, provenance, spatial and semantic validation, inspector |
| Morphosis | Grapheme guard, ink, fallback, shaping and outline trials |
| Typogenesis | Bounded paragraph breaks, separation of movement and fit, protected regions |
| Palimpsest | Local OCR, rectification and repair, reviewed text and outside pixels |
| Conservation | Separate object experiment, differential rendering and readers |
| Universality | Shared discovery, structure vs layout, cancellation and recovery |
| Synthesis | Source policy, historical batches, Calligra live round trip, attribution |
| Metamorphosis | Local workbench, CDB, distribution, three OS checks, Pages and release receipts |

## Design decisions

[Docling](https://github.com/docling-project/docling) (MIT) separates reading order from
layout. [BabelDOC](https://github.com/funstory-ai/BabelDOC) and
[PDFMathTranslate](https://github.com/PDFMathTranslate/PDFMathTranslate) (AGPL-3.0)
motivate isolating math from prose. Use source glyphs plus explicit inference in the
shared WASM path. No imported parser code or model weights.

Use [Unicode segmentation](https://www.unicode.org/reports/tr29/) through the runtime
and retain contextual clusters when the PDF does not encode a reliable shaping run.
[HarfBuzz](https://github.com/harfbuzz/harfbuzz) can shape logical text but cannot
recover lost source semantics. Fontations/Skrifa (MIT or Apache-2.0) would add a Rust
build alongside MuPDF and FreeType. Test outlines and variable instances offline first.
[Typst](https://github.com/typst/typst) (Apache-2.0) motivates optimizing a paragraph as
a unit with explicit constraints.

[QPDF](https://github.com/qpdf/qpdf) and [PDFBox](https://github.com/apache/pdfbox)
(Apache-2.0) need additional runtimes for browser parity. [lopdf](https://github.com/J-F-Liu/lopdf)
and [pdf-lib](https://github.com/Hopding/pdf-lib) (MIT) offer object access but still
need a renderer. Try the existing MuPDF object API first. PDFium remains independent.
[Tesseract](https://github.com/tesseract-ocr/tesseract), [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR)
and [OpenCV](https://github.com/opencv/opencv) have Apache-2.0 code. [ONNX Runtime](https://github.com/microsoft/onnxruntime)
has MIT code. Recognition data and model rights remain separate.
