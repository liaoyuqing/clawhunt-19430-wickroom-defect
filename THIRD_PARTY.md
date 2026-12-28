# 第三方依赖与许可证

运行时只依赖 Node.js 22 内置模块（`node:sqlite`、`node:crypto`、`node:fs` 等）和以下开源 npm 包。未复制、改写或嵌入任何第三方专有素材；界面、合成数据、虚构故事与题目正文均为原创。

依赖不提交到 Git 历史；`pnpm-lock.yaml` 锁定全部直接与传递依赖。引用 `evidence/third-party-licenses.json` 是 `pnpm licenses list --json` 从安装树实际生成的分组清单（MIT、Apache-2.0、ISC、BSD-3-Clause、CC-BY-4.0），未删改。

## 直接依赖

| 包 | 锁定版本 | 许可证 | 用途 | 上游 |
| --- | --- | --- | --- | --- |
| express | 4.21.2 | MIT | HTTP 服务端 | https://www.npmjs.com/package/express |
| react | 18.3.1 | MIT | 前端视图 | https://www.npmjs.com/package/react |
| react-dom | 18.3.1 | MIT | 浏览器挂载 | https://www.npmjs.com/package/react-dom |
| vite | 6.1.0 | MIT | 前端构建与开发服务 | https://www.npmjs.com/package/vite |
| @vitejs/plugin-react | 4.3.4 | MIT | React JSX 转换 | https://www.npmjs.com/package/@vitejs/plugin-react |
| esbuild | 0.24.2 | MIT | 打包自包含 Node 服务端产物 | https://www.npmjs.com/package/esbuild |
| typescript | 5.7.3 | Apache-2.0 | 严格类型检查 | https://www.npmjs.com/package/typescript |
| @types/node | 22.10.7 | MIT | Node 类型 | https://www.npmjs.com/package/@types/node |
| @types/express | 4.17.21 | MIT | Express 类型 | https://www.npmjs.com/package/@types/express |
| @types/react | 18.3.18 | MIT | React 类型 | https://www.npmjs.com/package/@types/react |
| @types/react-dom | 18.3.5 | MIT | React DOM 类型 | https://www.npmjs.com/package/@types/react-dom |

## 传递依赖

`pnpm licenses list --json` 的完整分组结果见 `evidence/third-party-licenses.json`（MIT 131、ISC 7、BSD-3-Clause 2、Apache-2.0 2、CC-BY-4.0 1，按当时安装树统计）。传递依赖由各自包维护者按原许可证发布；本仓库未修改它们的源码。`node_modules/` 不提交，不随题包再分发第三方二进制。

## 测试与浏览器

verifier 只使用 Node.js 内置 `fetch`、`node:child_process`、`node:test`-free 断言与原生 WebSocket，通过 Chromium DevTools Protocol 调用执行端已安装的 Microsoft Edge 或 Google Chrome；不捆绑、不下载、不再分发浏览器二进制或其源码。浏览器的使用受其自身许可约束，不属于本仓库交付物。
