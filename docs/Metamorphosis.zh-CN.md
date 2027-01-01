# Metamorphosis 用户与开发指南

[English](Metamorphosis.md) · [工作台](https://styayur.github.io/Caligura/) · [发行下载](https://github.com/styayur/Caligura/releases/tag/v0.15.0)

## 从原稿得到副本

拖入带文字层的 PDF，选择书体，先用 Strict 保持原点。两侧同步翻页、缩放和滚动。「差异」显示像素热力图。「结构」中的数字表示候选阅读顺序，棕色框表示分类行，绿色高亮表示选中的段落。旋转文字可能只能显示源顺序。先核对保留字、缺字、重叠和越界，再导出 PDF 和检查记录。一次导入多份文档时可切换文件逐份处理。

Adaptive 允许小幅移动。Recompose 默认在行内调整字距。需要跨行排版时，选择马善政楷书或导入单一静态 TTF，打开「结构」并选中段落，点击「仅重排此段」。这项预览仅移动选区内的字形，使用原来的多条基线。无法确认断行、字形覆盖、墨迹边界或保护区域时会停止。重新打开「结构」并点「整页转换」，或切换模式，即可恢复整份转换。竖排和旋转页请在目标阅读器中复核复制顺序。

在 i 中点击「准备离线使用」，等就绪后断网重载。缓存只含应用、字体和公开示例。Windows 用户先按 SHA256SUMS 核对文件，解压完整便携包并运行 Workbench.cmd，也可用 caligura.cmd 代替 node cli.mjs。网页包需通过本机 HTTP 服务打开。若已安装 Python，在解压后含 `index.html` 的目录中运行 `python -m http.server 4173 --bind 127.0.0.1`，再访问 <http://127.0.0.1:4173/>。外部软件和模型另装。

## 源码、命令和开发

使用 Node 24、npm、Python 3.12 和支持硬链接的文件系统。解压源码或检出 v0.15.0，在根目录执行以下命令。所有输出都用新路径。批处理时请把「输入目录」换成直接包含 1 至 1000 份 PDF 的专用目录，把「输出目录」换成另一目录。程序不遍历子目录。

```sh
npm ci --ignore-scripts
npm run build
npm test
npx playwright install chromium
npm run e2e
node cli.mjs capabilities
node cli.mjs scene dist/example.pdf --report scene.json
node cli.mjs dist/example.pdf copy.pdf --engine object --report copy.json
node cli.mjs batch 输入目录 输出目录 --optical
node cli.mjs serve 4173
```

访问 http://127.0.0.1:4173/ 。`--engine auto` 会优先尝试局部改写。`object` 要求受支持的文字操作和单一静态字体。`replay` 重放页面时可能丢失逻辑标签。指定跨行重排区域或处理分层内容时，不能回退至重放。

试用段落重排时，在项目根目录另开终端，将下列选区存为 `region.json`，运行 `node cli.mjs dist/example.pdf paragraph.pdf --mode recompose --reflow region.json`。请使用单一静态字体，不要叠加模板、规则或字形包。页码从 1 起，行号和字形号从 0 起，框按页面左上原点的左、上、右、下点数表示。其他文档需重新核对。

```json
[{"page":1,"lines":[4,5,6],"box":[40,245,357,355]}]
```

## SDK、MCP 和扩展

[英文指南的 SDK 示例](Metamorphosis.md)可在构建后保存为项目根目录的 `example.mjs`，用 `node example.mjs` 运行。请确保 `new.pdf` 尚不存在。caligura/v1 的 run 接受 bytes、action、format、options，第二参数可传 signal 和 timeoutMs。AbortController.abort() 可终止工作线程。batch 支持第四参数 {signal}，使用原命令恢复并检查输入、配置、输出和报告摘要。请独占输出目录。同步 inspect 保持 schema 1。action 为 scene 时返回版本 2 的 report.scene，可用 validateScene 核验。PDF 的字素通过索引关联源字形。字体和阅读顺序推断可能未知。Office、电子书和静态文本使用语义树，只有部件、节点和父子关系，几何为空。

以 node mcp.mjs 专用目录绝对路径启动标准输入输出服务，协议为 2025-06-18。初始化后用 tools/list 查看 capabilities、inspect_pdf、scene_pdf、convert_pdf。前者参数为空，后面三者使用 input，转换另需 output，可选 mode、template、engine。只允许目录内的 PDF 文件名。执行错误带 isError，参数错误使用 JSON-RPC 错误码。结构报告含文档全文，请妥善保管。

[格式能力](formats.md) · [扫描识别与校对](scans.md) · [字形包、来源与授权](bridge.md) · [安全边界](../SECURITY.md) · [基准复现与失败样本](CDB4.md)

可变 TrueType 字体需先用 fontTools 和 scripts/instance.py 固定轴值。trace 仅对获准的透明墨迹生成带来源说明的 SVG。命令见[英文指南](Metamorphosis.md)。请核对改编和嵌入许可，保留署名与相同方式共享义务。开发入口为 src/scene.mjs、src/objects.mjs 和 src/paragraph.mjs。为新适配器同时增加回读和拒绝测试。
