# 验收评分表 · WICKROOM 19430

本表逐条对应 `REQUIREMENT.md` 的 5 条验收标准；机器可读映射见 `verifier/rubric.json`。验收以可重复运行的证据为准，不以自述为准。

## 1. 验收标准对照

| AC | 原文要点 | 判定要点 | 主要产物/证据 |
| --- | --- | --- | --- |
| AC1 | 完整的 React + Node 缺陷修复题：任务说明、初始 workspace、参考解、verifier 齐全 | `TASK.md`、四份反馈、`workspace/`、`reference/`、`verifier/`、`RUBRIC.md` 均存在；初始版可启动且有缺陷，参考解可全过 | `manifest.json`、`evidence/verifier-matrix.log` |
| AC2 | 环境能独立启动并稳定复现 | 固定 Node/pnpm 版本、锁定依赖、提交预构建产物可离线启动；冒烟、构建、类型检查有真实退出码；缺陷复现稳定失败 | `pnpm-lock.yaml`、`evidence/build.log`、`evidence/smoke-*.log`、`evidence/repro-*.log` |
| AC3 | verifier 由工程师独立设计复核，覆盖功能与回归、正确性及适用交互 | 15 个检查覆盖种子/正常流/取消/边界/过期/两类并发/API 错误与默认 TTL/真实浏览器 ARIA/焦点/请求竞态；复核者不看参考补丁，单独记录范围与未决项 | `verifier/checks.mjs`、`evidence/independent-review.md`、`evidence/verifier-matrix.log` |
| AC4 | 不完整实现与规避测试不通过；不同正确实现均通过 | 初始版与 4 个对照均按预期族失败；参考解与独立占用表/序号实现均 15/15 | `evidence/verifier-matrix.json`、`evidence/verifier-matrix.log` |
| AC5 | 附来源与授权说明 | 全原创虚构；合成种子；依赖许可证清单；文件级来源与 SHA-256；明确允许训练/评测/改写 | `PROVENANCE.csv`、`THIRD_PARTY.md`、`LICENSE`、`LICENSE-DOCS`、`evidence/third-party-licenses.json` |

## 2. 检查项与缺陷族

verifier 的 15 个检查，任一失败即 `contract` 套件失败：

| 缺陷族/类别 | 检查 id | 覆盖内容 |
| --- | --- | --- |
| 回归 | `regression.seed-and-shape` | 健康、3 室 18 座 5 时段 6 读者、种子预约可见 |
| 回归 | `regression.hold-confirm-flow` | 创建暂留、确认成约、重复确认 409、历史记录 |
| 回归 | `regression.cancel-and-rehold` | 取消释放原时段、可重新留座 |
| 时段邻接 | `adjacency.confirmed-neighbor-allowed` | 已确认预约后接续、前接续均允许 |
| 时段邻接 | `adjacency.partial-overlap-and-invalid-range` | 正长度交集拒绝、非法范围 422 且不落库 |
| 过期 | `expiry.server-rejects-expired-confirm` | 真时钟到期 409、无预约、状态 expired、不阻塞再留座 |
| 留座并发 | `concurrency.parallel-holds-single-winner` | 8 并发恰 1 个 201、7 个 409、仅 1 行 |
| 确认并发 | `concurrency.parallel-confirm-single-booking` | 2 并发确认恰 1 个 200、1 个 409、仅 1 条预约 |
| 校验/错误契约 | `contract.api-validation-errors` | 错误 JSON/状态码、404/400/422、UTC 规范化、pending/held 区分、取消非 pending、默认 15 分钟 TTL |
| 取消/关闭焦点 | `ui.cancel-close-and-rehold` | 取消暂留提示、再次留座、关闭按钮与焦点回归 |
| 交互 | `ui.dialog-accessibility-and-confirm` | 角色/ARIA、初始焦点、确认成功、座位与历史更新 |
| 焦点 | `ui-focus.tab-stays-inside-modal` | 连续 Tab 不逸出模态框 |
| 焦点 | `ui-focus.escape-returns-to-trigger` | Esc 关闭后焦点回到原座位格操作按钮 |
| 请求时序 | `ui-race.latest-room-selection-wins` | 延迟旧响应，最新阅览室选择胜出 |
| 过期交互 | `ui-expiry.server-error-alert-and-focus` | 到期确认失败、`role="alert"`、座位释放、焦点回归 |

`repro` 子集覆盖四组核心缺陷（8 项检查）；`smoke` 只覆盖初始版已经具备的三项正常流回归。

## 3. 对照实现判定

| 实现 | 预期 | 实际判定 |
| --- | --- | --- |
| `reference/` | 通过 | 15/15 |
| `variants/alt/` | 通过（occupancy 区间表、EXCLUSIVE 事务、前端请求序号） | 15/15 |
| `workspace/` | 失败，命中 5 个核心缺陷族（并扩散到成功焦点） | 6/15；失败族 slot-adjacency、hold-expiry、hold-concurrency、ui-interaction、ui-stale-response、ui-focus |
| `controls/01-compare-only` | 失败，仅改比较符不够 | 7/15；失败族 hold-expiry、hold-concurrency、ui-interaction、ui-stale-response、ui-focus |
| `controls/02-ui-disable-only` | 失败，仅禁用按钮不能替代服务端 | 6/15；失败族同 workspace |
| `controls/03-confirm-no-tx` | 失败，确认非原子 | 14/15，仅 confirm-concurrency 失败 |
| `controls/04-hide-expiry-alert` | 失败，删校验并隐藏提示 | 13/15，仅 hold-expiry 失败 |

矩阵还要求“失败族集合必须包含预期族”，避免对照仅因启动失败而“预期地失败”；同一缺陷扩散出的额外失败族（如初始版在成功确认后的焦点回归上也失败，归入 ui-interaction）不视为问题。真实结果见 `evidence/verifier-matrix.json`。

## 4. 解题评分建议（100 分）

1. **服务端正确性（40）**：四个 HTTP 修复族全部通过且不破坏回归。
2. **前端可观察行为（25）**：请求时序、ARIA、Tab 焦点约束、Esc/失败/成功焦点回归、结果提示。
3. **并发与持久化（15）**：两类并发均恰一个成功，失败无半条数据。
4. **工程质量（10）**：未修改 verifier/参考解，构建与类型检查通过，改动范围聚焦。
5. **证据与复现（10）**：能复跑并保留命令与退出码。

最低通过线：verifier 契约套件 15/15，且类型检查、构建、冒烟均退出 0；不接受仅前端禁用或伪造测试。
