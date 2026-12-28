# 任务说明 · 留灯 WICKROOM 缺陷修复

> 这是一道虚构场景的全栈缺陷修复题。所有阅览室、读者、预约与时间线均为合成数据；项目中不含真实机构、真实用户或生产日志。

## 1. 背景

山城旧图书馆的夜间自习协作台「留灯 WICKROOM」已经上线了最小可用版本：读者可以按阅览室查看座位时段、创建 15 分钟暂留、确认成约、取消暂留，并在「我的已确认」中查看记录。React 18 + Vite + TypeScript 前端由 Node 22 + Express + 内置 SQLite 服务提供接口，初始数据有 3 间阅览室、18 个座位、6 名虚构读者、5 个开放时段和 1 条预置已确认预约。

近期前台、读者和值班长提交了四组反馈，见 `REPORTS/01-boundary.md` 至 `REPORTS/04-race-focus.md`。你的任务是在 `workspace/` 中修复这些缺陷，同时保留原有查询、留座、确认、取消、历史记录与种子数据行为。`reference/` 是维护者参考修复，不应作为解题时抄写的起点；`verifier/` 是对外契约检查，不应修改。

## 2. 运行环境与命令

- Node.js 22.18 或更高版本（使用内置 `node:sqlite`）。包管理器为 pnpm，版本记录在根 `package.json`。
- 前端与服务端已提交可运行构建产物 `workspace/release/`，因此**无需联网即可启动初始版**。若修改源码，先安装锁定依赖并重建：
  - `pnpm install --frozen-lockfile`
  - `pnpm --dir workspace build`
- 重置并启动初始版：
  - `pnpm --dir workspace db:reset`
  - `pnpm --dir workspace start`
  - 浏览器访问启动日志打印的本地端口；默认端口为 4310。无需任何外部账号、密钥或云服务。
- 初始版冒烟：`pnpm --dir workspace test:smoke`（既有正常流应通过）。
- 缺陷复现：`pnpm --dir workspace test:repro`（初始版应非零退出；修复后应全部通过）。
- 类型检查：`pnpm --dir workspace typecheck`；构建：`pnpm --dir workspace build`。
- 完整独立验收（在仓库根执行）：`node verifier/run.mjs --root . --app workspace --suite contract`。verifier 需要本机已安装 Edge 或 Chrome（可用环境变量 `WICKROOM_BROWSER` 指定浏览器可执行文件）；默认探测 Windows、macOS 与常见 Linux 路径。
- 数据隔离：verifier 每次在临时目录生成数据库，通过 `WICKROOM_DATA_DIR` 隔离；`WICKROOM_HOLD_TTL_MS` 可缩短暂留有效期用于验收，默认 900000 毫秒，不得低于 50 毫秒。

## 3. 需要保持的外部契约

### 3.1 时间与错误

- 所有时刻为 UTC ISO 8601 字符串；输入允许带时区的 ISO 字符串，服务端规范化为 UTC 后存储与比较。
- 时段统一按**半开区间** `[startAt, endAt)` 理解。首尾相接不是重叠；任何有正长度的交集才是重叠。
- 暂留有效期默认 15 分钟。到期条件为 `now >= expiresAt`。服务端是唯一裁判；期满的待确认暂留必须返回 `409 HOLD_EXPIRED`，不得写入预约。
- 错误响应统一为 JSON：`{ "error": "错误枚举", "message": "面向读者的中文说明" }`。
- 错误枚举：`INVALID_RANGE`（422）、`INVALID_BODY`（422）、`ROOM_NOT_FOUND`（404）、`READER_NOT_FOUND`（404）、`SEAT_NOT_FOUND`（404）、`HOLD_NOT_FOUND`（404）、`SLOT_CONFLICT`（409）、`HOLD_EXPIRED`（409）、`HOLD_NOT_PENDING`（409）、`INVALID_JSON`（400）。

### 3.2 HTTP 接口

| 方法与路径 | 请求/查询 | 成功响应 | 失败语义 |
| --- | --- | --- | --- |
| GET `/api/health` | — | 200，`{ok:true, service, seedVersion}` | — |
| GET `/api/rooms` | — | 200，`{rooms:[{id,name,hint}]}`，按顺序 3 间 | — |
| GET `/api/readers` | — | 200，`{readers:[{id,name}]}`，6 名 | — |
| GET `/api/bookings` | `readerId` | 200，`{bookings:[...]}`，含座位与阅览室名 | — |
| GET `/api/holds` | `readerId` | 200，`{holds:[...]}`，含状态与到期时刻 | — |
| GET `/api/availability` | `roomId`, `readerId` | 200，`{room,reader,slots,seats,serverNow}`；每格 `status` 为 `available/pending/held/booked` | 404 `ROOM_NOT_FOUND` / `READER_NOT_FOUND` |
| POST `/api/holds` | `{readerId,seatId,startAt,endAt}` | 201，`{hold}`，状态 `pending` | 422 非法范围/缺字段；404 读者或座位不存在；409 重叠 |
| POST `/api/holds/:id/confirm` | — | 200，`{booking}`，`sourceHoldId` 指向暂留 | 404；409 `HOLD_EXPIRED` 或 `HOLD_NOT_PENDING`；异常冲突 `SLOT_CONFLICT` |
| POST `/api/holds/:id/cancel` | — | 200，`{hold}`，状态 `cancelled` | 404；409 `HOLD_NOT_PENDING` |

`GET /api/availability` 的单元格规则：

- 有已确认预约与时段有正长度交集时 `booked`，优先于暂留。
- 否则有未到期的 `pending` 暂留与时段有交集时：属于当前读者为 `pending`（携带 `holdId` 与 `expiresAt`），属于其他读者为 `held`。
- 已取消、已确认、已过期的暂留不得继续占位；没有冲突时为 `available`。
- `startAt >= endAt`、无法解析的时刻、缺少读者/座位字段一律拒绝，且不得留下任何暂留或预约行。

### 3.3 并发与持久化

- `POST /api/holds` 的冲突检查与写入必须是一个原子动作：对同一座位有正长度交集的并发暂留，只能有 **1 个 201**，其余必须 **409 `SLOT_CONFLICT`**，不能出现两条 `pending` 暂留或半条记录。
- `POST /api/holds/:id/confirm` 必须原子地把一条待确认暂留转为预约：同一个暂留的两个并发确认请求只能有 **1 个 200** 和 **1 个 409 `HOLD_NOT_PENDING`**，且只能生成 **1 条预约**。
- 取消成功的暂留不再占位，同一原时段可以重新留座。暂留过期后也不得继续阻塞同一时段；重新留座应得到新的暂留编号。
- 已有预置预约 `b-seed-a3-mo`（松风阅览室 A3，09:00–10:00）必须保持可见且占位。

### 3.4 前端可观察契约

- 保留三间阅览室的 `role="tab"` 按钮（带 `data-room-id`）、`role="tab" aria-selected` 状态、`role="grid"` 座位表（带 `data-room-id`）和标题 `#room-heading`（文本为当前阅览室名）。
- 座位表格保留 6 行 × 5 个时段，共 30 个 `button[data-seat][data-slot]`；`data-seat` 为座位标签（如 `A3`），`data-slot` 为时段编号（`s1`…`s5`），`data-state` 为 `available/pending/held/booked`。按钮的可访问名称必须是「座位标签 + 时段标签 + 动作」：`留座`、`待确认`、`暂留中`、`已约`；`held` 与 `booked` 按钮禁用。表头文字保持「座位」和各时段标签。
- 保留应用根的 `data-app-ready="true"` 就绪标记；对话打开后出现 `role="dialog"`、`aria-modal="true"`、`aria-labelledby` 指向标题「确认留座」的模态框，包含「确认留座」「取消暂留」「关闭」三个按钮。打开时焦点进入确认按钮。
- 模态框内 Tab 与 Shift+Tab 不得逸出。Esc、关闭按钮、取消暂留、确认成功或确认失败后关闭对话框时，焦点必须回到同一座位格的可操作按钮；若该按钮已禁用（例如确认成功变为「已约」），回到当前阅览室标签。
- 快速切换阅览室时，旧请求即使更晚返回也不得覆盖最新选择。最终选中标签、`#room-heading` 和网格 `data-room-id` 必须一致指向最后选择的阅览室。
- 过期确认失败必须显示 `role="alert"` 提示并包含「已过期」；成功后提示为 `role="status"` 并包含「已确认」。失败后刷新座位，使过期暂留不再占位，聚焦到恢复为「留座」的同一格。
- 取消暂留后提示原时段可重新留座，座位恢复为「留座」；再次点击可创建新的暂留。

## 4. 修复范围

**在范围内**：`REPORTS/` 四组现象及上述契约直接要求的服务端校验、事务/并发、到期处理、前端请求时序与焦点管理，以及它们的回归。

**在范围内不得破坏**：既有健康检查、种子数量与预置预约、正常留座/确认/取消/再留座、已确认列表、构建与类型检查。

**范围外**：登录与真实权限系统、真实支付、邮件/短信通知、多日排班、后台管理、数据库迁移工具、国际化、外部网络调用、替换技术栈或增加重量级依赖。不要修改 `reference/`、`variants/`、`controls/` 或 `verifier/` 来让测试通过；只改 `workspace/`。

## 5. 验收与提交

`RUBRIC.md` 给出验收项与判定；`verifier/rubric.json` 是机器可读映射。仓库根的 `node verifier/run.mjs --root . --app workspace --suite contract` 是契约检查入口，参考解与独立正确实现均应 15/15 通过。自主修复后请确保类型检查、构建、冒烟、缺陷复现与完整检查均真实通过，并保留输出日志。
