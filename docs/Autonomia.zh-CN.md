# Autonomia 使用与开发指南

[English](Autonomia.md) · [工作台](https://styayur.github.io/Caligura/) · [下载](https://github.com/styayur/Caligura/releases/tag/v0.7.0) · [验收报告](FINAL.zh-CN.md)

本文对应 v0.7.0。在线工作台随主线更新。较新版本的 SDK 选项和 MCP 工具见 [Metamorphosis 指南](Metamorphosis.zh-CN.md)。

## 第一次转换

在工作台导入带文字层的 PDF。选择书体，默认 Strict 保持字形原点。Adaptive 允许行内微调，Recompose 按新字宽重新分配行内空间。放大一侧并滚动可同时对照另一侧。打开「差异」查看局部像素变化。「查看记录」可下载 JSON。先核对缺字、重叠和越界提示，再导出副本。多份 PDF 可从下拉框逐一处理。目录全自动处理请用 batch。

点信息按钮中的「准备离线使用」，等到提示就绪再断网。缓存只包含本站程序、字体和公开示例。重新联网访问可检查更新，清除站点数据可移除缓存。工作台只处理数字 PDF。其他格式、扫描件和 MCP 均在本地单独运行。

从发行页下载所需 ZIP 及 SHA256SUMS。Windows 可用 `Get-FileHash .\caligura-0.7.0-windows-x64.zip` 比对。解压后运行 Workbench.cmd 或在 PowerShell 中使用 `.\caligura.cmd --help`。便携包内已包含 Node 24.24.0，不含 Python、Office 和系统 OCR。离线网页包需通过本机 HTTP 服务访问。

Linux、macOS 及 Windows 源码版使用 Git、Node 24、npm 和 Python 3.12。首次安装需联网获取依赖。下载源码包也可从 npm 命令开始。

```sh
git clone --branch v0.7.0 --depth 1 https://github.com/styayur/Caligura.git
cd Caligura
npm ci --ignore-scripts
npm run build
npm test
node cli.mjs serve 4173
```

访问 http://127.0.0.1:4173/ ，按 Ctrl+C 结束。Companion 只提供静态应用。Windows 便携版用 `.\caligura.cmd` 替代 `node cli.mjs`。输出目录需可创建硬链接，避免覆盖同名文件。

## 实例与自动化

```sh
node cli.mjs inspect dist/example.pdf
node cli.mjs convert dist/example.pdf review.pdf --mode strict --optical --report review.json
node cli.mjs dist/example.pdf headings.pdf --template headings --optical
node cli.mjs batch incoming finished --template mixed --optical
node cli.mjs native paper.docx revised.docx "Liberation Serif"
node cli.mjs print revised.docx proof.pdf "Source Serif 4"
```

最后两条需要 Python。Office 和 SVG 打印还要求 `CALIGURA_OFFICE` 指向可信的本地 soffice 可执行文件，目标字体需在本机安装。原生格式验证结构，打印可能改变分页。详见[能力矩阵](https://github.com/styayur/Caligura/blob/v0.7.0/docs/formats.md)。扫描件的 OCR、校对框与重绘见[扫描指南](https://github.com/styayur/Caligura/blob/v0.7.0/docs/scans.md)。历史字形与自定义字形使用[经授权的 v1 数据](https://github.com/styayur/Caligura/blob/v0.7.0/docs/bridge.md)。数字字体须有嵌入许可。

batch 按名称排序处理单层目录中的 1 至 1000 份 PDF，逐份执行，失败后继续。请独占输入和输出目录。`caligura.jsonl` 记录开始、预备、完成及失败状态。每份成功结果带有按内容摘要命名的独立 JSON。中断后使用原命令恢复，按输入、版本、配置、输出和报告摘要核验。已存在但无法验证的文件会报错，请另选目录。CLI 输出 JSON，命令失败或队列有失败时退出码为 1。单次成功仅表示通过程序检查，`review` 为真时需人工复核。

## SDK v1

项目根目录可直接导入自身。其他 Node 项目可通过 `npm install --ignore-scripts /absolute/path/to/Caligura` 使用已核验的源码，或直接导入本地 sdk.mjs。不要求公共 npm 注册表存在同名包。

```js
import {readFileSync} from 'node:fs'
import {run, publish, inspect} from 'caligura/v1'

const bytes = readFileSync('dist/example.pdf')
const ir = inspect(bytes)
const job = await run({bytes, action:'convert', format:'pdf',
  options:{mode:'strict', template:'mixed', optical:true}})
console.log(ir.pages.length, job.report.fidelity, job.report.missing)
publish('mixed.pdf',job.bytes)
```

| 调用 | 参数与结果 |
|---|---|
| run(request, {timeoutMs}) | 输入 Uint8Array，限时 1 至 90000 毫秒。成功返回 bytes、extension 和 report。inspect 仅返回报告，失败抛出异常 |
| request.action | convert 默认处理数字 PDF。inspect 检查 PDF。redraw 接受人工校对的 review。native 与 print 使用小写扩展名 format 和 options.family |
| options | font 为静态字体字节。template 可用 mixed、headings，或指定 rules 和 fonts。pack 使用原始 JSON，显式 confirmed 表示已审查。policy 筛选，fallback 支持 keep、digital、error |
| inspect(bytes) | 同步返回 schema 1 的页面 IR，坐标为左上原点的点数。页面含行、字形矩阵、段落、顺序、图像、链接、注释及推断区域 |
| batch(input, output, options) | 返回 jobs 和 failed。仅支持 mode、template、optical |
| report | 版本、输入与输出摘要，以及适用的字体摘要、设置、来源与逐页保真度。位移单位为 pt，missing 是十进制 Unicode 码位 |
| calligraV1(character, {port}) | 仅查询回环服务，选择条目再调用 read(id)。不会向服务发送文档 |

同步底层 API 供受信环境使用，异步 run 将任务放入限时工作线程。配置与决策可复现，PDF 内部字体子集编号等可能使输出字节不同。规则详见[排版指南](https://github.com/styayur/Caligura/blob/v0.7.0/docs/typography.md)。

## MCP 与开发

在支持标准输入输出的客户端指定 command 为 Node 的绝对路径，args 依次为 mcp.mjs 和专用文档目录的绝对路径。使用协议 2025-06-18。initialize、notifications/initialized、tools/list 后可调用 inspect_pdf 和 convert_pdf。仅允许目录中的 PDF 文件名，输出必须为新文件。客户端能访问报告和转换结果，请勿向不可信客户端开放文档目录。

```json
{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"convert_pdf","arguments":{"input":"a.pdf","output":"b.pdf","mode":"strict"}}}
```

开发入口为 src/core.mjs，适配器见 scripts/adapters.mjs，限额见 src/safety.mjs。新增适配器应声明结构或视觉能力、拒绝条件、来源许可及回读测试。执行 `npm test`，安装开发用 Chromium 后执行 `npm run e2e`。[基准复现](reproduce.md)和[独立接口测试](../tests/interfaces.test.mjs)可作为回归参考。
