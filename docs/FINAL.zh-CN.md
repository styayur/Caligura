# Caligura v0.7.0 · Autonomia 验收报告

[当前工作台](https://styayur.github.io/Caligura/) · [当前线上版本](https://styayur.github.io/Caligura/version.json) · [正式发行](https://github.com/styayur/Caligura/releases/tag/v0.7.0) · [源代码](https://github.com/styayur/Caligura/tree/v0.7.0) · [能力矩阵](https://github.com/styayur/Caligura/blob/v0.7.0/docs/formats.md)

以下记录对应 v0.7.0。线上工作台会更新，复核本次测量请使用上方链接中的正式发行和源代码。

Caligura 的稳定使用范围是带可靠字符映射的数字 PDF、受限的静态原生格式和经人工校对的扫描页。默认 Strict，通过页面与文字回读检查后才提供 PDF。对于密集表格、历史字形、混排文字和扫描稿，仍需用户按检查记录复核。仓库内的本报告记录本地结果。发行页上的独立报告与证据包补充构建提交、三平台任务、便携包及上线浏览器实测。

## 版本演进

| 发行 | 可验证变化 | 自动化记录 |
|---|---|---|
| [v0.1.0 Genesis](https://github.com/styayur/Caligura/releases/tag/v0.1.0) | 数字 PDF 原位转换，TTF、OTF，双栏预览与独立回读 | [CI](https://github.com/styayur/Caligura/actions/runs/52085541277) |
| [v0.2.0 Fidelity](https://github.com/styayur/Caligura/releases/tag/v0.2.0) | 三种模式、字形定位、图形层、热力图和 CDB v1 | [CI](https://github.com/styayur/Caligura/actions/runs/52086062869) |
| [v0.3.0 Scriptoria](https://github.com/styayur/Caligura/releases/tag/v0.3.0) | Calligra v1 读取、字形图像来源、授权、预检和手选 | [CI](https://github.com/styayur/Caligura/actions/runs/52087066836) |
| [v0.4.0 Palimpsest](https://github.com/styayur/Caligura/releases/tag/v0.4.0) | 校对、局部修复、可搜索输出、CDB v2 | [CI](https://github.com/styayur/Caligura/actions/runs/52087707770) |
| [v0.5.0 Versatility](https://github.com/styayur/Caligura/releases/tag/v0.5.0) | 11 类扩展输入、原生与 PDF 分别验证 | [CI](https://github.com/styayur/Caligura/actions/runs/52096779934) |
| [v0.6.0 Harmonization](https://github.com/styayur/Caligura/releases/tag/v0.6.0) | 光学候选选择、区域样式、横竖混排和 CDB v3 | [CI](https://github.com/styayur/Caligura/actions/runs/52097423256) |
| [v0.7.0 Autonomia](https://github.com/styayur/Caligura/releases/tag/v0.7.0) | 版本化 SDK、命令行、MCP、可恢复队列、离线工作台和便携包 | [工作流](https://github.com/styayur/Caligura/actions/workflows/verify.yml) |

## 架构与可用功能

[调研记录](https://github.com/styayur/Caligura/blob/v0.7.0/docs/research.md)记录了对 Calligra 主线和十个相关项目的取舍。浏览器与 Node 使用相同的 MuPDF.js/WASM 核心。数字 PDF 进入 IR v1 后，按页保留字形矩阵、原点、墨迹框、行、段落次序、图像、路径、链接、注释和推断区域。字形提供器按码位、区域和授权选择来源。求解器在连续行段内分配字宽，光学选项同时约束同一字体的跨页高度。重建器回放图形与文字，替换页面内容和资源。检查器重新打开结果，比较字符、位置与非文字采样。历史图片在图形比较之后按授权位置叠加，再复核文本和图像数量。整页栅格只用于预览和检查。

原生 Office、EPUB 和静态标记文件的适配器验证 XML 内容、公式与归档结构。MD 和 TXT 以原文形式保存为带字体的 HTML。Office 和 SVG 打印依赖用户指定的 LibreOffice 和已安装字体。流式导出重新分页。结构检查不保证这些结果与原稿逐页一致。

网页支持多份 PDF 切换、局部热力图、同步缩放滚动、离线缓存和导出。其他格式由本地 CLI 与 SDK 调用。目录批处理限单层 1 至 1000 份 PDF，以摘要验证任务、输出和独立报告。MCP 使用标准输入输出，只开放指定目录内的检查与转换。Companion 在 127.0.0.1 提供静态工作台。SDK 按 v1 源码接口分发。使用方法见[用户与开发指南](https://github.com/styayur/Caligura/blob/v0.7.0/docs/Autonomia.zh-CN.md)。

## 实测结果

以下数字取自 Windows x64、Node 24.24.0 下的[原始证据](https://github.com/styayur/Caligura/tree/v0.7.0/evidence/0.7.0)。本地自动化测试 30 项通过，覆盖异常输入、超时、覆盖保护、目录恢复与篡改检测、MCP 越界和 Companion 跨来源限制。嵌入示例的两种字体均通过 PDFium 与 pypdf 原文逐字比对。

| 组别 | 数据与门禁结果 |
|---|---|
| CDB v1 | 5 个样本 × 3 种模式。12 次转换文本与页数一致，3 次损坏输入按预期拒绝。非文字层 14,169,600 个颜色通道采样差异为 0。严格模式最大原点偏移 0.00469 pt 以内，阈值 0.05 pt。各页溢出 0，墨迹框重叠候选最多 5 处，需复核 |
| 字形覆盖 | 常规样本可转换出现次数覆盖率 100%。测试缺字时转换 233 个，保留 56 个，覆盖率 80.62%。受保护字形从分母剔除 |
| 教材与表格 | 两页降水量练习册，含合并表头、数学式和代码。三种模式均保持两页和文本，每页至少一个表格候选，溢出与重叠候选为 0 |
| CDB v2 | PNG、JPEG、TIFF、扫描 PDF 来自同一份英文双词样本。Windows.Media.Ocr en-US 的四次 CER 均为 0。校对框外 508,722 个像素中变化 0。基准使用已知框，未计入人工校对时间 |
| CDB v3 | 7 项符合预期。中文、日文、韩文横竖样本无缺字，竖排保留 3 个标点。双语页开启光学处理后重叠候选由 5 降到 4。501 页与截断输入拒绝 |
| 压力与时延 | 稀疏 500 页、8,390 字形用时 2.030 秒，约 246.26 页每秒，进程峰值 RSS 287,396 KiB。v1 成功样本的单次耗时 68.20 至 705.78 毫秒。数值包括特定机器和进程的影响，不能外推密集文件 |
| 扩展格式 | 11 项全部通过结构输出及 PDF 回读门禁。9 种保留同类容器，MD 与 TXT 转为 HTML。表格求和结果 92。含打印的 Office 与 SVG 用时约 8.81 至 12.30 秒 |
| 真实排印 | Chromium 打印本项目技术说明，再经 CLI 转换。改写 2,302 个字形，保留受保护的 80 个，最大位移 0.00542 pt 以内，重叠、溢出及非文字采样差异均为 0。两套独立阅读器文本完全匹配 |
| 兼容边界 | 另测六份 LibreOffice 输出。pypdf 全部一致。PDFium 在 XLSX 与 ODS 对应的 PDF 中各从 45 变为 41 个字符，非空白字符一致，各有 1 个重叠候选。列为人工复核。另一份包含 Type 3 字体的 Chromium 输出被拒绝，样本已公开 |
| 跨项目 | 实际调用 Calligra 的字形搜索、变体、详情和图片接口。来自日本 CODH 的「水」字形放置两次，文本相同，登记来源、原图摘要与 CC BY-SA 4.0。仅验证该来源和字例，未推定历史作者 |

[基准复现](https://github.com/styayur/Caligura/blob/v0.7.0/docs/reproduce.md)提供脚本与前置条件。配置和选字规则可重复。PDF 子集标识、打印程序元数据、识别器版本、内存及计时可能有变化。所发布样本用于回归，不能代表真实文档总体成功率。

## 依赖、安全和限制

- 原创代码采用 GPL-3.0-or-later。组合使用 MuPDF.js 1.28.6，适用 AGPLv3+ 的网络源码义务。马善政、Source Serif 4、Klee One、Nanum Pen Script 为 OFL 数字字体。测试历史图像保留 CODH 署名与相同方式共享要求。Windows 便携包包含固定摘要的 Node 运行时和第三方声明。[许可证与对应源码](https://github.com/styayur/Caligura/blob/v0.7.0/NOTICE.md)列出各项出处。npm 生产依赖审计当次通报为 0。
- 默认无上传、遥测或模型下载。限额为文档 48 MiB、单字体 24 MiB、500 页、30 万字形和单图 1600 万像素，单个转换工作线程限时 90 秒。结构解析器拒绝可识别的活动内容、外部关系和超限归档。WASM 和外部进程仍应置于操作系统级隔离中，Office 打印限可信输入。
- PDF 的 Recompose 调整连续行段，不做全文重分页。复杂连写、标签树、阴影、部分 CID、CFF、Type 3、签名和交互表单不保证转换。公式、表格和阅读顺序采用启发式识别。重叠候选只表示墨迹框相交。
- 扫描页限简单纸面和直立页面。识别置信度未知也必须校对。重绘保留底图，不可作安全涂销。内置 OCR 入口仅接 Windows 已安装语言。其他平台可提供已校对的框。
- 书体筛选依赖导入包的声明和合法来源。未预装五类完整历史字库。无证据的作者或置信度保持未知。历史裁片默认精确匹配，遇到缺字保留原字。无法自动鉴定真伪或替用户取得嵌入权。

## 下一阶段建议

优先扩大多语种扫描、竖排古籍和复杂表格的开放样本，记录阅读器间的空格差异。随后改进字族与上下文塑形、跨页段落重排和无障碍标签传递，逐项增加独立回读门禁。对外部办公套件的调用建议按部署平台提供受限进程环境。
