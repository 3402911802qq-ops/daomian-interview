# 第三方组件与许可说明

「到面」使用并分发了下列开源组件。完整许可文本随依赖包及本目录一并保留。

## Vosk Browser（离线中文语音识别引擎）

- 项目：[ccoreilly/vosk-browser](https://github.com/ccoreilly/vosk-browser)
- 版本：0.0.8
- 许可：Apache License 2.0
- 分发形式：`public/vendor/vosk.js`（构建时复制到 `dist/vendor/vosk.js` 并打包进桌面版）
- 说明：该文件内嵌了 WebAssembly 构建的 Vosk / Kaldi 及其他第三方组件，其内部各组件版权归各自作者所有，并遵循其随附的开源许可。

## Vosk 中文小模型（vosk-model-small-cn-0.22）

- 项目：[Vosk Models](https://alphacephei.com/vosk/models)
- 模型：`vosk-model-small-cn-0.22`（Chinese Vosk model for mobile）
- 许可：Apache License 2.0（详见上游模型页面）
- 分发形式：`public/models/model.tar.gz.part1` 与 `public/models/model.tar.gz.part2`。原始模型重新打包为 `model/` 根目录的 tar.gz 后按字节切分为两个分片（合计约 44 MB），由应用在浏览器本地无损拼接为 Blob 后交给 Vosk Browser 在 Web Worker 中加载，未修改模型内容。
- 特点：约 44 MB，可完全离线运行中文流式识别；适合练习场景，专有名词与数字可能存在识别误差，界面提供键盘校对。

> 重新分发或修改本项目时，请保留本说明及 `docs/licenses/Apache-2.0.txt`。

## 其他主要开源依赖

| 组件 | 用途 | 许可 |
| --- | --- | --- |
| React / React DOM | 界面与状态管理 | MIT |
| Vite | 开发服务器与生产构建 | MIT |
| TypeScript | 类型系统 | Apache-2.0 |
| Electron / @electron/packager | Windows 桌面安装版与打包 | MIT |
| lucide-react | 图标 | ISC |
| pdfjs-dist | 浏览器本地解析 PDF 简历 | Apache-2.0 |
| mammoth | 浏览器本地解析 DOCX 简历 | BSD-2-Clause |
| docx | 导出 Word 简历 | MIT |
| Vitest / Testing Library / jsdom | 自动化测试 | MIT |

各依赖的完整许可文本可在对应的 `node_modules` 包或上游仓库中查看。
