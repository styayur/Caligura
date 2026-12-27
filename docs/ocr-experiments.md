# Optional local experiments

Run python scripts/research.py with Python 3.12 and isolated installations
of fontTools 4.69.1, uharfbuzz 0.57.0, NumPy 2.4.6, OpenCV headless 5.1.0.95,
Pillow 13.0.0, kiwisolver 1.5.1 and SciPy 1.18.1. Add --ocr with tesserocr
2.13.0, ONNX Runtime 1.32.0, PyYAML and pypdfium2 5.16.1. Supply eng and
chi_sim traineddata from [tessdata_fast](https://github.com/tesseract-ocr/tessdata_fast),
inference.yml and inference.onnx from [PP-OCRv5](https://huggingface.co/PaddlePaddle/PP-OCRv5_mobile_rec_onnx/tree/ed152b8b495f84de93cda5709d768548a9127622)
in .work/ocr. Check the model digests against [the run](../evidence/0.15.0/comparison/experiments.json).
Place the [USGS reports](../scripts/usgs.json) in .work/usgs as ID.pdf with
leading zeros. No automatic model fetch or online inference.

| Hypothesis | Result and decision |
|---|---|
| Local stream edits avoid replay drift and cost | In the four-case engine trial local medians ranged from 47 to 355 ms versus 456 to 1208 ms for replay. Retain the local route for supported streams. A single TJ with common horizontal scale altered MuPDF word segmentation. Use exact glyph matrices and ActualText for eligible rotated runs. |
| Independent code points suffice for a font change | HarfBuzz mapped ffi and decomposed accented a to single clusters in Source Serif. Guard contextual spans. No silent expansion of ambiguous ligatures. |
| Outline distances improve selection | Measured normalized fontTools bounds and signed distance masks for four Han characters. Without ground truth for historical identity, leave SDF ranking experimental. |
| Additional solvers avoid overlaps | Cassowary and constrained quadratic optimization both resolved the synthetic collision at squared displacement 6. No measured advantage for bundling either runtime. Use discrete dynamic programming with cubic line badness for bounded paragraphs. |
| Local restoration improves nonuniform paper | On a known gradient with a ground truth mask, masked absolute errors were 7.02 for median, 1.74 for Telea and 1.70 for Navier–Stokes. A real mask is unknown. The separate texture preview uses directional interpolation with an exterior-pixel gate. |
| A line model can replace review | On two English lines both engines read correctly. On 竹林小记 raw CER was 0.5 for both. Tesseract inserted spaces and the ONNX recognizer substituted Latin letters. Keep review and avoid bundling weights. |
| Automatic geometry correction is safe | The synthetic 3 degree rotation was detected within 0.35 degrees and a four-corner inverse was checked. Rules, pictures and curved pages may defeat projection scoring. Require inspection of the derivative. |

The optional font instance test used [Roboto Flex](https://github.com/google/fonts/tree/main/ofl/robotoflex)
under OFL 1.1. It pinned weight 625 and width 90 and used defaults elsewhere.
Only a receipt is retained. No font binary or recognition model is distributed.
