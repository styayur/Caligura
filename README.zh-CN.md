# Caligura

Same document. Another script.

[English](README.md) · [打开工作台](https://styayur.github.io/Caligura/) · [发行记录](https://github.com/styayur/Caligura/releases)

打开带有 Unicode 文本映射的数字 PDF。点「结构」核对阅读顺序并选择段落。先用 **Strict** 检查字形原点、文本和图形层。**Adaptive** 允许小范围移动，**Recompose** 可在选中段落内跨行排版。使用转换后的 PDF 前，放大差异热力图，复核可能重叠或越界的位置。详见 [CDB 验收范围](docs/CDB.md)。

## 操作

**[Metamorphosis 用户与开发指南](docs/Metamorphosis.zh-CN.md)** · [基准与已知限制](docs/CDB4.md) · [SDK v1](sdk.mjs)

Windows x64 用户请从 [Metamorphosis 发行页](https://github.com/styayur/Caligura/releases/tag/v0.15.0) 下载 `caligura-0.15.0-windows-x64.zip` 和 `SHA256SUMS`。在下载目录打开 PowerShell，运行 `Get-FileHash .\caligura-0.15.0-windows-x64.zip -Algorithm SHA256`。与清单中对应的摘要一致后，完整解压，运行 `Workbench.cmd`，再访问窗口给出的本地地址。工作台信息面板中的「准备离线使用」只缓存应用、字体和公开示例。可对照查看 Chromium 排印的[技术说明原稿](evidence/0.7.0/print/manual.pdf)和[实际输出](evidence/0.7.0/print/converted.pdf)。

中日韩混排可选择「中日韩 · 混排」，标题与正文可分配不同字体。命令行可用 `--optical --template mixed`。区域规则与性能基准见[排版说明](docs/typography.md)。

本地多格式转换使用 `node cli.mjs native 原件.docx 新文件.docx "Liberation Serif"`。原生输出检查结构。Office 和 SVG 导出 PDF 需指定本机 LibreOffice 路径，重新分页可能与原件不同。Markdown 与 TXT 以原文形式输出带字体的 HTML。参阅[能力矩阵](docs/formats.md)。

扫描 PDF、PNG、JPEG 和 TIFF 可使用[命令行与本机 OCR](docs/scans.md)。校对后才能重绘。以下工作台说明适用于数字 PDF。

可从目标书体中选择「导入字形集」，使用核对过授权及释读的单个 Calligra v1 数据分片。仅精确匹配，未覆盖字符默认保留。详见[互操作说明](docs/bridge.md)。

工作台会实际转换中英示例《竹林小记》。可拖入多份 PDF，选择文档和书体，或导入有嵌入授权的静态 TTF、OTF。两侧同步缩放和滚动，逐份导出。查看记录可检查保留数与缺字码位（十进制）。请复核标点、图表、公式和阅读顺序。

从源码运行推荐 Node.js 24 和 npm，完整测试还需要 Python 3.12。请从项目根目录执行命令。输出目录应支持硬链接，文件名不能与已有文件重复。

```sh
npm ci --ignore-scripts
npm run build
node cli.mjs dist/example.pdf converted.pdf
node cli.mjs dist/example.pdf serif.pdf assets/SourceSerif4-Regular.otf
node cli.mjs dist/example.pdf local.pdf --mode adaptive
node cli.mjs inspect dist/example.pdf
npm test
node cli.mjs serve
```

启动后访问 <http://127.0.0.1:4173/>，按 Ctrl+C 停止服务。[基准脚本](docs/reproduce.md)会覆盖仓库内的历史测量文件，请在另一个副本中运行。

## 边界

数字 PDF 支持横排与逐字定位的直立竖排，竖排标点沿用原形。缺字时尽量保留原字，语义冲突、渲染警告或无法可靠处理的图形会导致拒绝导出。部分 CID、CFF 和 Type 3 字体不兼容。加密或签名文档、表单和必须完整保留无障碍标签的文件不适用。扫描件走独立校对流程。文档和输出各限 48 MiB，字体 24 MiB，每份至多 500 页、30 万个字形，单图 1600 万像素。工作台与命令行单次转换限时 90 秒。

项目代码采用 GPL-3.0-or-later。组合应用包含 AGPLv3+ 的 MuPDF 和四款 OFL 数字字体。[许可与源码](NOTICE.md) · [设计调研](docs/research.md) · [变更记录](CHANGELOG.md) · [安全说明](SECURITY.md) · [参与开发](CONTRIBUTING.md)

[指定应用文件的 AGPL 许可选项](APPLICATION-LICENSE.md)
