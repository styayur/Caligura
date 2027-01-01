# Scanned pages

Metamorphosis adds optional geometry correction, Tesseract and two reviewed
rendering modes. Keep the source. Point CALIGURA_PYTHON at a dedicated Python
3.12 interpreter. Install numpy and opencv-python-headless for rectify.
Use tesserocr and CALIGURA_TESSDATA pointing to trusted language files for
tess:eng+chi_sim. Windows OCR remains the default. The CLI never downloads models.

    node cli.mjs rectify scan.png upright.png --report geometry.json
    node cli.mjs ocr upright.png draft.json tess:eng+chi_sim

Copy `draft.json` to `reviewed.json` and inspect every word and box as described [below](#windows-ocr). After review, run `node cli.mjs redraw upright.png reviewed.json result.pdf`. Use the same corrected PNG that produced the draft. An overlay leaves the source behind it and cannot redact sensitive content.

Rectify emits one new PNG. Use --page 2 for the second input page. For manual corners, run `node cli.mjs rectify scan.png flat.png --corners corners.json` instead. Provide four clockwise pixel coordinates from top left. Use `flat.png` for both OCR and redraw in that case. The report records the forward
and inverse matrix. Review the resulting copy before OCR. For camera perspective,
the specified quadrilateral is mapped to the full canvas. No curved-page recovery.
Add a top-level render field to the review. searchable makes an invisible layer
and checks all original pixels. texture interpolates dark ink from nearby paper
within approved boxes. The default redraw uses the median border colour.
Dense ink, shadows and photos require care. Keep skip on any uncertain box and
mark every word reviewed only after inspection.

自动纠偏和手选四角均生成新 PNG。请在副本上重新 OCR，将 `draft.json` 另存为 `reviewed.json` 后逐词校对。重绘时使用生成校对稿的同一份图片。底图仍保留，不能用于隐私遮盖。顶层 render 可设为 searchable 以保持画面不变，或用 texture 试验局部纸纹修复。请逐框复核，保留原稿。

## Windows OCR

Use Node 24. The optional recognizer requires Windows, an already installed Windows OCR language and a local Python 3.12 environment. Install the pinned WinRT bindings from scripts/windows-ocr.txt into that environment. Set CALIGURA_PYTHON to its python.exe. No model or language is downloaded. All platforms can use externally reviewed word boxes through the SDK.

```sh
node cli.mjs ocr evidence/0.4.0/scans/spring.png draft.json en-US
node cli.mjs redraw evidence/0.4.0/scans/spring.png reviewed.json result.pdf
```

Between the commands copy draft.json to reviewed.json. Compare the source with each word in reading order. Correct text and expand its integer [x,y,width,height] box to include all old ink and a slim border of blank paper. Reorder the words array to change reading order. Mark every checked word reviewed=true. Add skip=true to preserve a region and exclude it from the searchable layer. Windows exposes no word confidence, so each result starts as low confidence and unapproved. The digest binds the review to the original file.

支持扫描 PDF、PNG、JPEG 和 TIFF。Windows 可用本机已安装的文字识别语言创建校对稿。其他平台可通过 SDK 的 recognize 传入本地识别函数。导出前请逐词比对、修正文字与框坐标，调整数组次序，逐项设置 reviewed 为 true。识别置信度未知的结果也必须校对。需要保留原样的框另设 skip 为 true。

Rectangles use the draft page dimensions and top-left origin. Only nonoverlapping boxes on simple paper are supported. The local repair fill takes the median border colour. Text is clipped to the approved rectangle. The original image remains behind the repairs, so this must never be used for secure redaction. Ordered OCR boxes drive text placement. Density and connected components flag possible tables and illustrations for review. No automatic table cell semantics. The PDF profile requires upright, uncropped scans without existing text. TIFF is decoded to image frames. Processing validates the extracted words ignoring whitespace, preserves image content and rejects pixel differences outside approved boxes at the working resolution. Review the final appearance visually.

Run `node scripts/cdb-scans.mjs --windows` in a separate checkout for CDB v2. It regenerates the scan evidence. Follow the [verification order](reproduce.md) first. The test uses a two-word original English specimen with a ruled table and figure, rendered as four formats. Character error rate is measured before substituting the known synthetic boxes. This small clean sample does not estimate general OCR accuracy. Omitting --windows exercises only the reviewed-box path and reports no OCR score. The Windows test uses OS-provided OCR. No system components, language packs or models are redistributed.
