# Palimpsest · Scanned pages

Use Node 24. The optional recognizer requires Windows, an already installed Windows OCR language and a local Python 3.12 environment. Install the pinned WinRT bindings from scripts/windows-ocr.txt into that environment. Set CALIGURA_PYTHON to its python.exe. No model or language is downloaded. All platforms can use externally reviewed word boxes through the SDK.

```sh
node cli.mjs ocr evidence/0.4.0/scans/spring.png draft.json en-US
node cli.mjs redraw evidence/0.4.0/scans/spring.png reviewed.json result.pdf
```

Between the commands copy draft.json to reviewed.json. Compare the source with each word in reading order. Correct text and expand its integer [x,y,width,height] box to include all old ink and a slim border of blank paper. Reorder the words array to change reading order. Mark every checked word reviewed=true. Add skip=true to preserve a region and exclude it from the searchable layer. Windows exposes no word confidence, so each result starts as low confidence and unapproved. The digest binds the review to the original file.

支持扫描 PDF、PNG、JPEG 和 TIFF。Windows 可用本机已安装的文字识别语言创建校对稿。其他平台可通过 SDK 的 recognize 传入本地识别函数。导出前请逐词比对、修正文字与框坐标，调整数组次序，逐项设置 reviewed 为 true。识别置信度未知的结果也必须校对。需要保留原样的框另设 skip 为 true。

Rectangles use the draft page dimensions and top-left origin. Only nonoverlapping boxes on simple paper are supported. The local repair fill takes the median border colour. Text is clipped to the approved rectangle. The original image remains behind the repairs, so this must never be used for secure redaction. Ordered OCR boxes drive text placement. Density and connected components flag possible tables and illustrations for review. No automatic table cell semantics. The PDF profile requires upright, uncropped scans without existing text. TIFF is decoded to image frames. Processing validates the extracted words ignoring whitespace, preserves image content and rejects pixel differences outside approved boxes at the working resolution. Review the final appearance visually.

Run node scripts/cdb-scans.mjs --windows for CDB v2. The test uses a two-word original English specimen with a ruled table and figure, rendered as four formats. Character error rate is measured before substituting the known synthetic boxes. This small clean sample does not estimate general OCR accuracy. Omitting --windows exercises only the reviewed-box path and reports no OCR score. The Windows test uses OS-provided OCR. No system components, language packs or models are redistributed.
