# Caligura distribution notices

The Windows x64 portable distribution bundles the unmodified [Node.js v24.24.0 runtime](https://nodejs.org/dist/v24.24.0/) under its [MIT licence and included third-party notices](https://github.com/nodejs/node/blob/v24.24.0/LICENSE). See NODE-LICENSE.txt in that archive. The packaging script pins the executable to SHA-256 48d1892809ac34d21aed7b21b3fbf6d6a4273b34a6637215e02f2d8fcefcb38e. [Runtime source](https://github.com/nodejs/node/tree/v24.24.0). The printed CDB manual uses project text and the OFL faces listed below. Chromium and the Office applications used for testing are external.

Additional unmodified OFL 1.1 digital fonts from [Calligra's font collection](https://github.com/styayur/calligra/tree/4476bc1abf283c0f65a2494f8936622cff0730f4/samples/fonts) are Klee One (Copyright 2020 The Klee Project Authors, assets/OFL-klee-one.txt) and Nanum Pen Script (Copyright 2010 NHN Corporation, assets/OFL-nanum-pen.txt). Their SHA-256 pins are checked by scripts/build.mjs. Observe the reserved font names in the notices.

The format adapters use an external Python interpreter (PSF) and optionally LibreOffice (MPL-2.0, separately installed). Optional test generators use python-docx, python-pptx and openpyxl (MIT). Their dependencies and templates are not distributed as part of Caligura. The local rendering check uses the installed Liberation Serif family under the SIL Open Font License. No Office executable, template or Liberation font ships here.

The [optional scan tools](docs/Metamorphosis.md) use locally installed OpenCV
(Apache-2.0), NumPy (BSD), tesserocr (MIT) and Tesseract (Apache-2.0). Optional
instance preparation uses fontTools (MIT). No recognition weights or additional
typefaces are bundled. The research script uses independently installed tools
and locally supplied [Tesseract language files](https://github.com/tesseract-ocr/tessdata_fast)
and [PP-OCRv5 weights](https://huggingface.co/PaddlePaddle/PP-OCRv5_mobile_rec_onnx)
(both marked Apache-2.0). The [USGS publication manifest](scripts/usgs.json)
identifies USGS Water-Supply Papers by number. See the [USGS publication policy](https://pubs.usgs.gov/documentation/faq).
No third-party archive pages are shipped.

Optional Windows recognizer bindings in scripts/windows-ocr.txt use PyWinRT (MIT) and typing-extensions (PSF-2.0). The installed OS supplies Windows.Media.Ocr. No models or OS files are included. Optional test readers are pypdf (BSD-3-Clause) and pypdfium2 (Apache-2.0 or BSD-3-Clause, PDFium and bundled libraries have separate notices). They are not shipped.

Caligura original code and the generated bilingual bamboo specimen are GPL-3.0-or-later. See [LICENSE](LICENSE). The source, build commands and versioned releases are at [styayur/Caligura](https://github.com/styayur/Caligura).

* MuPDF.js 1.28.6, Copyright Artifex Software, Inc., AGPL-3.0-or-later, unmodified npm JS and WebAssembly. [Exact source including linked submodules](https://github.com/ArtifexSoftware/mupdf/tree/da5f5eb890d7b3fb76903160b5f7f48ba1301492), [build instructions](https://github.com/ArtifexSoftware/mupdf/blob/da5f5eb890d7b3fb76903160b5f7f48ba1301492/platform/wasm/BUILDING.md), licence in node_modules/mupdf/LICENSE or vendor/AGPL.txt in the site. Fetch with git clone --recursive --branch 1.28.6 https://github.com/ArtifexSoftware/mupdf.git. Under GPLv3 §13 and AGPLv3 §13 the original parts retain their terms and the AGPL network requirements apply to the combination. Preserve the source links and corresponding source access when redistributing or hosting.
* [Ma Shan Zheng](https://github.com/googlefonts/mashanzheng), Copyright 2018 The Ma Shan Zheng Project Authors. Unchanged TTF from [Calligra](https://github.com/styayur/calligra/tree/4476bc1abf283c0f65a2494f8936622cff0730f4/samples/fonts/ofl/mashanzheng). SHA256 6d2546bb189c732a8ca29af9e22457b152387d158aa459e4ac2ce1e51788b7fb. [OFL 1.1](assets/OFL-ma-shan-zheng.txt).
* [Source Serif 4 Regular](https://github.com/adobe-fonts/source-serif/blob/release/OTF/SourceSerif4-Regular.otf), Copyright 2014–2023 Adobe. Unchanged OTF, reserved name Source. SHA256 edf160d0d584deee8a3bb2c3371b2a7624ca63580fbe02c57c1f4c91e84d8787. [OFL 1.1](assets/OFL-SourceSerif4.md).
* Playwright and playwright-core (Apache-2.0) and optional fsevents (MIT) are development dependencies only. All four fonts are digital. Check rights to embed user-supplied fonts, including in redistributed documents. The OS/2 flags are only a technical check.
* The source distribution's tests/fixtures/codh-v1.json includes ink masks from [ぢぐち](https://codh.rois.ac.jp/char-shape/book/200006663/). 日本古典籍くずし字データセット (国文研所蔵／CODH加工), [doi:10.20676/00000340](https://doi.org/10.20676/00000340). [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), licence in tests/fixtures/CC-BY-SA-4.0.txt. Calligra converted the existing crops to grayscale alpha ink masks. Caligura repackaged the masks as a four-record v1 fixture, retaining attribution and share-alike terms. Adapted images remain CC BY-SA 4.0. No historical images are bundled into the Web application.

## Synthetic scan fixtures

The spring TIFF, PNG, JPEG and PDF samples in the scan evidence for versions
0.4.0 through 0.7.0 and 0.15.0 are generated by [scanFixture](scripts/scan-fixture.mjs).
The function draws the words “Spring rain”, a rectangle and a table with
MuPDF.js. No external page image is an input. Run npm ci --ignore-scripts and
then node scripts/verify-scan-history.mjs to compare all twenty stored files
against fresh outputs before running the OCR benchmark. This check covers
these fixtures only. The MuPDF terms and source references above still apply.
