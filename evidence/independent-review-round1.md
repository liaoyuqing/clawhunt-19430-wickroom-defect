# 订单 19430 题包最终独立复核

- 复核日期：2026-12-29（Asia/Shanghai，UTC+08:00）
- 复核角色：最终独立复核子代理（delivery-19430/independent-reviewer-final）
- 复核结论：**有条件通过（独立复核）**
- 复核产物：本文件（本次复核唯一写入的文件）

## 1. 独立性声明与复核边界

- 未参与 `reference/` 参考解与 `verifier/` 的作者工作；不是参考解实现者，也不是 verifier 作者。
- 未读取任何实现源码：未打开 `reference/release/server`、`reference/server`、`reference/src`、`variants/alt/server`、`variants/alt/src`、`controls/*/server`、`controls/*/src`，也未读取 `release/` 打包代码。仅依据公开文档（TASK、REPORTS、RUBRIC、README）、verifier 测试代码、公开的 smoke 测试代码（`workspace/tests/smoke.mjs`、`reference/tests/smoke.mjs`，仅测试、非实现）以及实跑所得 HTTP/UI 行为进行判断。
- 本复核由独立复核子代理完成，不冒充人类工程师签核。
- 未修改源码、测试、锁文件、`release/`、脚本、README 或已有 evidence 日志；仅新建本文件。未运行 `scripts/run-evidence.mjs`；未调用任何 ClawHunt/云端接口。
- 运行环境：Windows（Microsoft Windows NT 10.0.26300.0），Node v22.22.2，pnpm 11.28.5；verifier 自动探测本机 Chromium 内核浏览器并以 headless 模式运行，未手工指定 `WICKROOM_BROWSER`。

## 2. 复核材料与 SHA-256

以下哈希均用 `Get-FileHash -Algorithm SHA256` 实取。

| 文件 | SHA-256 |
| --- | --- |
| TASK.md | 6696A680C5BB54065C632E810425EFC904C6C060FD77CACF74319D8BA14126EF |
| verifier/checks.mjs | 3C588C3463EC0D91FA6A8824E203AE247913440C040703B94416B61C0B135A5C |
| verifier/browser.mjs | 7500680473DC3BA3F234C5A15BB2E19E949EC3CEC8DF6AF82580DE1B8FE76B4C |
| verifier/servers.mjs | 8960E39C5337E459418D2FC25DF3DA99E55C4539542CCD54961A194A06C20B0A |
| verifier/run.mjs | B235805247780D23C694E0B11638330529987016A586F372E318E55187A76C4A |

补充材料（同为实际读取并实取哈希）：

| 文件 | SHA-256 |
| --- | --- |
| RUBRIC.md | F3E8EC18E4A6B19DF80E381BDF3BFE980127F837D7AAA0CBFD0CB94CDFD3A929 |
| verifier/README.md | 7A467DD7A3B97A9B7CF155BAD043B1953E1063E30672431C8ABD0AB8096294DC |
| verifier/rubric.json | 4E39748F16717080B806889A21E7D3E491EE1C49852B1C0CBEFE913C5E541A6F |
| REPORTS/01-boundary.md | F143DDE96A68144195D993B1583ABE30C71C269225DB9AA067900A47C3D1FF70 |
| REPORTS/02-expiry.md | 7388CF63027F475F6DEB7B4CFC692BD6FC9D7E97ECA7EB1C98808592D5C30629 |
| REPORTS/03-concurrency.md | 9B91E6CB98450003AFEFA82FD29A793645CCC51D1F7C5529D1B754B81323BA7F |
| REPORTS/04-race-focus.md | 7245607CEA3E2B36EA4AD051512DEE4D3303563CAAEB4EC46A4AC1E973599DAD |

## 3. 实跑命令、退出码与关键结果

工作目录：`E:/AI接单/Clawhunt/delivery/work/19430`。五条命令均按原样各执行一次；均未超时、未转后台、未重跑。

| # | 命令 | 退出码 | 关键结果 |
| --- | --- | --- | --- |
| 1 | `node verifier/run.mjs --root . --matrix` | 0 | `MATRIX SUMMARY: PASS (7/7 entries)`。reference 13/13；variants/alt 13/13；workspace 6/13；controls/01 7/13；controls/02 6/13；controls/03 12/13；controls/04 11/13。7 个实现均按预期通过/失败，失败族均未缺失。 |
| 2 | `pnpm --dir workspace test:smoke` | 0 | `SMOKE PASS: 20 assertions across seed, query, hold, confirm, cancel and re-hold` |
| 3 | `pnpm --dir workspace test:repro` | 1 | 预期非零（TASK §2、RUBRIC 均规定初始版应失败）。`[workspace] suite=repro checks=8 passed=2 failed=6`；通过 `adjacency.partial-overlap-and-invalid-range`、`concurrency.parallel-confirm-single-booking`；失败 `adjacency.confirmed-neighbor-allowed`、`expiry.server-rejects-expired-confirm`、`concurrency.parallel-holds-single-winner`、`ui-focus.tab-stays-inside-modal`、`ui-focus.escape-returns-to-trigger`、`ui-race.latest-room-selection-wins`。pnpm 输出 `[ELIFECYCLE] Command failed with exit code 1.` |
| 4 | `pnpm --dir reference test:repro` | 0 | `RESULT: PASS app=reference suite=repro 8/8 checks passed` |
| 5 | `node verifier/run.mjs --root . --app reference --suite contract` | 0 | `RESULT: PASS app=reference suite=contract 13/13 checks passed` |

命令 1 中 workspace 的 7 个失败检查属于 5 个预期失败族：`slot-adjacency`（1 项）、`hold-expiry`（2 项）、`hold-concurrency`（1 项）、`ui-focus`（2 项）、`ui-stale-response`（1 项），与 `verifier/run.mjs` 的矩阵预期和 RUBRIC §3 一致。命令 1 四个对照的失败族分别为：controls/01 与 02 为 hold-expiry、hold-concurrency、ui-focus、ui-stale-response；controls/03 仅 confirm-concurrency；controls/04 仅 hold-expiry，均与预期相符。

stdout/stderr 说明：命令 2–4 的 stderr 仅为 pnpm 打印的脚本命令行；命令 3 的退出码 1 由测试失败产生，不是环境/启动错误。

## 4. 公开契约 → verifier 检查 id 覆盖表

判定口径：只看 TASK §3、REPORTS 与公开 UI 契约，不引用实现内部。“覆盖”指该条款被破坏时相应检查可能失败；“部分”指只覆盖该条的一部分；“未覆盖”指没有任何检查能因该条破坏而失败。

| 契约类别 | 公开条款要点 | 映射检查 id | 覆盖评估与缺口 |
| --- | --- | --- | --- |
| 种子与 API | TASK §3.2 全部 GET 响应形状与 404；§3.3 种子 3 室/18 座/6 读者/5 时段、`b-seed-a3-mo` 可见且占位 | `regression.seed-and-shape`、`regression.hold-confirm-flow`、`regression.cancel-and-rehold`、`ui.dialog-accessibility-and-confirm`（历史文本） | **部分**。已覆盖 health 的 ok/seedVersion、3 室与 6 读者数量、18 座、6×5 格、A3 s1 booked、confirm 的 sourceHoldId、bookings 中存在记录、历史文本。未覆盖 rooms 顺序与 `{id,name,hint}`、readers `{id,name}`、availability 的 room/reader/slots/serverNow、GET /holds 的 expiresAt 等字段、bookings 的座位与阅览室名字段（只用 UI 文本间接验证）、availability 的 404、`b-seed-a3-mo` 在 GET /bookings 的可见性、种子 09:00–10:00 的 API 时段窗口。 |
| 半开区间 | TASK §3.1：`[startAt,endAt)`；首尾相接不重叠；任何正长度交集重叠；适用于预约与暂留 | `adjacency.confirmed-neighbor-allowed`、`adjacency.partial-overlap-and-invalid-range` | **部分**。已确认预约的前接续（08:30–09:00）、后接续（10:00–11:00）以及两个方向的正长度交集（09:30–10:30、08:30–09:30，409 `SLOT_CONFLICT`）均被验证。未验证“已有 pending 暂留时相邻时段应允许”；若实现只对预约表修正半开比较、对暂留仍拒绝相邻，仍可通过本类检查。 |
| 非法范围/错误契约 | TASK §3.1：错误 JSON `{error,message}` 与 10 个错误枚举/状态码；§3.2：缺字段 422、不存在实体 404、非法 JSON 400；§3.3：非法请求不落库；带时区 ISO 规范化 UTC | `adjacency.partial-overlap-and-invalid-range`（仅部分）；其余检查间接覆盖 `SLOT_CONFLICT`/`HOLD_EXPIRED`/`HOLD_NOT_PENDING` | **部分**。仅覆盖 start==end、start>end、不可解析 start → 422 `INVALID_RANGE`，以及三处错误枚举。未覆盖 `INVALID_BODY`（缺字段）、`INVALID_JSON`（400）、`ROOM_NOT_FOUND`/`READER_NOT_FOUND`/`SEAT_NOT_FOUND`/`HOLD_NOT_FOUND`（404）、取消非 pending → 409 `HOLD_NOT_PENDING`、错误 `message` 字段与中文文案、带时区偏移输入及 UTC 规范化。“失败不落库”只对单一 seatId+startAt 的 pending 行计数，无法发现其他字段/状态的残留行或错误创建的预约行。 |
| 过期 | TASK §3.1/§3.3、REPORT 02：默认 15 分钟；`now >= expiresAt`；服务端裁判；确认 409 `HOLD_EXPIRED` 且不写预约；不占位；状态 expired；可重新留座 | `expiry.server-rejects-expired-confirm`、`ui-expiry.server-error-alert-and-focus`、`regression.hold-confirm-flow`（expiresAt>now） | **核心覆盖好，局部未覆盖**。TTL=650ms、等待 900ms 后确认返回 409、预约数不变、availability 变 available、hold 状态 expired、重新留座 201 均有断言。未覆盖默认 900000ms（所有检查都显式传入 `WICKROOM_HOLD_TTL_MS`，未设置该变量的默认值路径未测试）；`now == expiresAt` 精确边界通过真实等待无法精确判等，可接受为不可观测边界；错误 message 未校验。 |
| 留座并发 | TASK §3.3、REPORT 03：同座位正长度交集的并发暂留恰 1 个 201、其余 409 `SLOT_CONFLICT`，仅 1 条 pending，无半条记录 | `concurrency.parallel-holds-single-winner` | **覆盖该场景，范围有限**。8 路同读者、同座位、同时段并发已验证。未覆盖不同读者或不同重叠区间的并发；只统计特定 seatId+startAt 的 pending 行，无法发现额外非 pending 残留行；“无半条记录”未在预约表/其他字段上验证。 |
| 确认并发 | TASK §3.3、REPORT 03：同一暂留两个并发确认恰 1 个 200、1 个 409 `HOLD_NOT_PENDING`，仅 1 条预约 | `concurrency.parallel-confirm-single-booking`；`regression.hold-confirm-flow`（顺序重复确认部分） | **并发场景覆盖好**。2 路并发、状态排序 [200,409]、409 枚举、该座位时段的预约数=1 均有断言。限制：仅 2 路，未测 3 路以上；顺序重复确认只断 409 枚举与 bookings 的 `.some`，未断预约数不再增加（若重复确认返回 409 却追加第二条预约，现有检查不能发现）。 |
| 取消再留 | TASK §3.2/§3.3/§3.4、REPORT 04：取消 200 cancelled、释放原时段、新暂留新编号；UI 取消按钮、提示原时段可重新留座、恢复“留座”、再次点击创建新暂留、焦点回归 | `regression.cancel-and-rehold`；UI 侧无直接检查（`ui-focus.escape-returns-to-trigger` 仅间接涉及 Esc） | **API 主路径覆盖，UI 条款未覆盖**。取消 200/status cancelled/availability available/再次留座 201 且新 id 均有断言。对话框“取消暂留”按钮、取消后的提示文本、座位恢复、焦点回到可操作按钮、再次点击创建新暂留均未测试；取消非 pending 暂留的 409、取消不存在暂留的 404 未测试。前端取消按钮若损坏，13 项仍可全过。 |
| 请求时序 | TASK §3.4、REPORT 04：快速切换阅览室，旧请求晚返回不得覆盖最新选择，最终 selected tab、`#room-heading`、grid `data-room-id` 一致 | `ui-race.latest-room-selection-wins` | **覆盖一次竞态，方法依赖实现细节**。延迟一个房间请求再切回，最终三处一致。检查在页面内 monkey-patch `window.fetch`，且只延迟 URL 含 `roomId=r-dengxia` 的请求；若被测实现使用 XMLHttpRequest、预先保存了原始 fetch 引用或其他请求层，旧请求不会被延迟，检查将在缺陷仍存在时通过（假阳性/可规避）。固定 40ms/650ms/850ms 时序也有慢机抖动风险；仅覆盖一次 songfeng↔dengxia 转换。 |
| 可访问性与焦点 | TASK §3.4、REPORT 04：3 个 `role=tab`+`data-room-id`+`aria-selected`；`role=grid`+`data-room-id`；`#room-heading`；6×5 共 30 个 `button[data-seat][data-slot]`；`data-state`；可访问名称=座位+时段+动作；held/booked 禁用；`data-app-ready=true`；dialog `role/aria-modal/aria-labelledby` 指向“确认留座”；含三个按钮；初始焦点进确认按钮；Tab/Shift+Tab 不逸出；Esc/关闭/取消/成功/失败后焦点规则 | `ui.dialog-accessibility-and-confirm`、`ui-focus.tab-stays-inside-modal`、`ui-focus.escape-returns-to-trigger`、`ui-expiry.server-error-alert-and-focus`、`ui-race.latest-room-selection-wins` | **部分覆盖**。已验证 3 个 tab、30 个 button、A3 的 aria-label/disabled/state、dialog 的 role/aria-modal/aria-labelledby、初始焦点在 dialog 内（且其 textContent 含“确认留座”）、Esc 后焦点回 B5 待确认按钮、过期失败后焦点回 B2 留座按钮、race 后的 selected tab/heading/grid。缺口/假阳性：(a) 状态提示选择器绑定私有类 `.notice`；(b) 初始焦点可被 dialog 容器或标题满足，未证明焦点在确认按钮；(c) 无 Shift+Tab；(d) 未断言“取消暂留”“关闭”按钮存在/可用，未测试关闭、取消、确认成功后的焦点回归；(e) Tab 仅前向 4 次且仅断言仍在 dialog 内，未验证在三个按钮间循环；(f) 只数 30 个 button，不验证 6 行×5 列、表头“座位”与时段标签；(g) 未验证 held 禁用、“暂留中”名称及 pending/held/available 的完整可访问名称；(h) 未在选中后显式断言各 tab 的 aria-selected true/false（仅 race 检查最后 selectedTab）；(i) 成功确认后焦点应回当前阅览室标签未验证。 |
| 过期提示与焦点 | TASK §3.4、REPORT 02：过期确认失败显示 `role=alert` 且含“已过期”，关闭弹窗，刷新座位，焦点回同一格恢复的“留座”按钮；成功为 `role=status` 含“已确认” | `ui-expiry.server-error-alert-and-focus`、`ui.dialog-accessibility-and-confirm`（成功提示） | **核心覆盖**。失败链：alert 存在、role=alert、文本含“已过期”、dialog 关闭、B2 s4 变 available、焦点按钮 aria-label 以“留座”结尾。成功链：role=status、文本含“已确认”、dialog 关闭、B4 变 booked 且按钮禁用。风险：成功提示依赖 `.notice` 私有类；alert 文本未校验来自服务端 message；未校验倒计时 UI 的“已过期”；`notice()` 按文档顺序取第一个 `[role=alert]` 或 `[role=status].notice`，若页面同时有旧 status 提示可能误取（当前各 UI 检查都用全新页面，实际触发概率低）。 |
| 回归 | TASK §2/§4：正常留座/确认/取消/再留、已确认列表、种子数量、冒烟；初始版应失败、reference/alt 应全过；类型检查与构建 | `regression.seed-and-shape`、`regression.hold-confirm-flow`、`regression.cancel-and-rehold`；命令 1/2/4/5；矩阵 | **核心回归已覆盖**。本次实跑 smoke 20 断言通过、reference contract 13/13、workspace 初始 2/8、矩阵 7/7 判定符合 RUBRIC。说明：本次复核按指定清单未重跑 typecheck/build，因此不把仓库中已有的 build/typecheck 日志当作本次独立验证；AC5 来源/授权材料不在本次命令范围。 |

## 5. 13 个检查逐项评估

| 检查 id | 假阳性/假阴性/可规避/过强绑定评估 |
| --- | --- |
| `regression.seed-and-shape` | 主形状覆盖可用。**过强绑定**：`seedVersion` 精确值、`room.date` 并非 TASK §3 明示值（TASK 只要求字段和种子数量）。**假阳性**：未查 room 顺序/hint、reader 形状、slots 具体值、serverNow、seed booking id 在 get bookings 中可见。 |
| `regression.hold-confirm-flow` | 主路径稳。**假阳性**：重复确认只断言 409 与 `.some`，未断言预约数不增；若重复确认返回 409 但写入第二条预约则漏检。**假阴性**：未固定默认 15 分钟 TTL（只断言 expiresAt>Date.now()）。 |
| `regression.cancel-and-rehold` | API 路径断言具体、良好。**覆盖缺口**：未测取消非 pending 的 409、未知暂留 404，也无任何前端取消流程断言。 |
| `adjacency.confirmed-neighbor-allowed` | 已确认预约的前后相邻两个方向都测了，断言清楚。**假阳性/可规避**：只对 confirmed booking 测相邻，未对 pending hold 测相邻；只修预约查重、不修暂留查重可通过。 |
| `adjacency.partial-overlap-and-invalid-range` | 正长度交集两个方向与 3 类非法范围覆盖良好，且断言 422 `INVALID_RANGE`。**假阳性/范围窄**：不落库断言只过滤 `seatId=st-r1-a4 && startAt=09:00 && status=pending`，无法发现错误写入其他 startAt/状态的行或预约行；缺 `INVALID_BODY`、404、`INVALID_JSON` 测试。 |
| `expiry.server-rejects-expired-confirm` | 真实时钟 650ms TTL、409 `HOLD_EXPIRED`、预约数不变、available、status expired、重新留座 201，覆盖强。**缺口**：默认 900000ms 未测（始终显式传 env）；message 未测。 |
| `concurrency.parallel-holds-single-winner` | 8 路并发、1 个 201、7 个 409 `SLOT_CONFLICT`、1 条 pending，覆盖强。**范围有限**：同读者同一请求体；仅统计 pending 行；未覆盖不同读者/不同重叠区间。 |
| `concurrency.parallel-confirm-single-booking` | 2 路并发、[200,409]、409 枚举、预约数=1，核心强。**缺口**：顺序重复确认（见 `regression.hold-confirm-flow`）无预约数断言；>2 路未测。 |
| `ui.dialog-accessibility-and-confirm` | ARIA、seed 按钮、确认成功、历史记录均有断言。**假阴性/过强绑定**：成功提示依赖 `[role=status].notice` 的私有类；历史文本要求精确包含“灯下自习室 · B4 座”，TASK 未规定该显示格式；A3 aria-label 精确字符串也超出“座位+时段+动作”的字面要求（虽与现有 UI 一致）。**假阳性**：初始焦点可由 dialog 容器/标题满足；成功确认后的焦点未断言；无取消/关闭按钮存在性断言。 |
| `ui-focus.tab-stays-inside-modal` | 前向 Tab 4 次不逸出，基本可用。**假阳性**：仅断言 `insideDialog`，焦点落在 dialog 容器即可通过；未验证在三个按钮间循环。**覆盖缺口**：无 Shift+Tab（TASK 明确要求）。 |
| `ui-focus.escape-returns-to-trigger` | Esc 后回 B5 s4 待确认按钮，使用公开 data-* 和 aria-label，断言强。**覆盖缺口**：只测 Esc；关闭按钮、取消暂留、确认成功后的焦点规则未测。 |
| `ui-race.latest-room-selection-wins` | 最终三处一致断言清楚。**假阳性/可规避**：通过 monkey-patch `window.fetch` 且只匹配含 `roomId=r-dengxia` 的 URL 制造延迟；XHR、预存 fetch 引用、其他合法请求层均不会被延迟，真实竞态缺陷可通过。**稳定性**：固定 sleep 40/650/850ms 依赖机器速度；仅一次房间对切换。 |
| `ui-expiry.server-error-alert-and-focus` | 过期失败链覆盖强：alert role/文本、dialog 关闭、座位刷新、焦点到恢复后的留座按钮。**风险**：`notice()` 的复合选择器可能取到文档中更早的 status.notice 元素；未验证倒计时文本与 alert 文案来自服务端；成功提示（同页无，但由 ui.dialog 检查）依赖 `.notice` 类。 |

## 6. 缺口与风险（编号）

### 6.1 条件项（建议修订后再声明完整通过）

1. **状态提示绑定私有 CSS 类（假阴性/过强绑定）**。证据：`verifier/browser.mjs:285` 为 `document.querySelector('[role="alert"], [role="status"].notice')`；`verifier/checks.mjs:264-266` 通过 `page.notice()` 断言成功提示 `role=status`。TASK §3.4 只要求“成功后提示为 `role=status` 并包含‘已确认’”，未要求类名；`verifier/README.md:21` 还声明“不依赖私有 CSS 类”。一个完全合规但不使用 `.notice` 类的实现会在 `ui.dialog-accessibility-and-confirm` 失败。建议：改为按 role 选择（并在需要时限定最新/可见提示），或把类名要求明确写入 TASK（不推荐）。
2. **初始焦点断言可被容器满足（假阳性）**。证据：`checks.mjs:261` 只要求 `document.activeElement?.textContent?.includes('确认留座')`，`checks.mjs:285` 只要求焦点在 `[role=dialog]` 内；焦点在 dialog 根节点或标题上都能满足。TASK §3.4 要求“打开时焦点进入确认按钮”。建议：断言 activeElement 是按钮且可访问名称/文本等于“确认留座”（并且是真正的确认按钮，而非祖先容器），并增加一个“焦点在 dialog 容器”的负对照验证检查会失败。
3. **请求竞态检查依赖 `window.fetch` 与 URL 形状（假阳性/可规避）**。证据：`checks.mjs:327-339` 在页面加载后替换 `window.fetch`，只延迟 URL 含 `roomId=r-dengxia` 的调用；`browser.mjs` 未使用 CDP Fetch/Network 拦截。若实现使用 XHR、提前保存了 fetch 引用或使用其他请求封装，旧请求不会被延迟，检查在竞态仍存在时也会通过；固定 40/650/850ms 也可能因机器慢而抖动。建议：用 CDP Fetch 域或服务端可控延时/序号在传输层制造旧响应晚到，独立于前端请求库；在断言前确认延迟确实发生；把时序改为可观测的同步点。
4. **明确 UI 条款未覆盖（覆盖缺口）**。证据：`browser.mjs:238-245` 的按键只支持 Escape/Tab/Enter，未支持 Shift+Tab；`checks.mjs` 中没有点击“取消暂留”或“关闭”按钮、没有确认成功后的 `activeElement` 断言，取消流程只在 `regression.cancel-and-rehold` 以 API 方式测试。TASK §3.4 明确要求 Shift+Tab 不逸出、三个按钮存在、关闭/取消/确认成功/确认失败后焦点规则、取消后提示“原时段可重新留座”并再次点击新建暂留。建议：新增或扩展 UI 检查覆盖上述行为；至少补 Shift+Tab、取消按钮流程、关闭按钮焦点、成功确认后焦点到当前阅览室 tab。
5. **明确服务端契约大量未覆盖（覆盖缺口）**。证据：`checks.mjs` 中出现的错误枚举仅有 `INVALID_RANGE`、`SLOT_CONFLICT`、`HOLD_EXPIRED`、`HOLD_NOT_PENDING`；所有时刻均以 `Z` 结尾，未发送缺失字段、非法 JSON、带偏移量 ISO、未知 room/reader/seat/hold，也未测试取消非 pending、availability 404、错误 `message` 文案、`serverNow`、pending/held（他人暂留）区分、`holdId`/`expiresAt` 单元格字段。TASK §3.1/§3.2 的这些条款即使全部保持旧缺陷，13 项仍可全过。建议：增加参数化 API 检查覆盖 10 个错误枚举与对应状态码、错误 JSON 形状、UTC 规范化、非法请求前后 holds/bookings 行数不变、404 路径、双读者 pending/held 单元格及 serverNow。
6. **写入与状态断言范围偏窄（假阳性）**。证据：`checks.mjs:177-179` 的“不落库”仅过滤一个 seatId+startAt 的 pending 行；`checks.mjs:218-220` 并发留座仅统计 pending；`checks.mjs:101-105` 重复顺序确认后只用 `.some` 查预约存在，未查数量；`checks.mjs:130-146` 相邻只使用已确认预约。建议：改为请求前后对 holds/bookings 做全量计数/快照比较（按请求 ID 或总数），重复确认后断言预约总数不变，补 pending 暂留的相邻允许测试。
7. **精确文案/非契约值过强绑定（假阴性）**。证据：`checks.mjs:270` 要求 `document.body.innerText` 精确包含“灯下自习室 · B4 座”，TASK 只要求“我的已确认”中存在记录，未规定显示格式；`checks.mjs:68` 要求 `seedVersion` 精确为 `wickroom-2030-05-18-v1`、`checks.mjs:76` 要求 `room.date` 精确为 `2030-05-18`，TASK §3.2 只规定字段存在（种子数据说明给出 3 室等，但未给这些精确值作为公开断言）。这些绑定会拒绝符合公开契约的独立实现。建议：历史记录改用结构化公开字段或宽松包含断言；seedVersion/date 若要锁定，应在 TASK 中明示，否则只断言类型/非空/与健康响应一致。注：A3 aria-label 精确值基本符合“座位标签 + 时段标签 + 动作”的字面拼接，风险较低。

### 6.2 非阻断观察

1. **Tab 约束只验证前向 4 次**：`checks.mjs:286-290` 只断言每次焦点仍在 dialog 内，未验证焦点在三个按钮之间循环；焦点停在 dialog 内非按钮元素也可通过。建议结合第 4 条一并改进。
2. **DOM 结构检查不足**：只断 30 个 `button[data-seat]`（`checks.mjs:250`），未验证 6 行×5 列、表头“座位”与五个时段标签、`held` 按钮禁用、“暂留中”可访问名称、初始 aria-selected 状态；`ui-race` 只测最后选中 tab 的 aria-selected。建议按 TASK §3.4 补 DOM 结构断言。
3. **`notice()` 的选择器可能取错元素**：`browser.mjs:285` 用 `querySelector('[role="alert"], [role="status"].notice')`，返回文档序第一个匹配；若页面同时保留旧的成功 status 提示和新 alert，可能取到旧元素。当前每个 UI 检查都新开页面，实际触发概率低；但若后续在同一页面串行执行多个提示检查会暴露。
4. **测试共享服务状态且依赖执行顺序**：`runChecks` 对所有检查复用同一 serverA，前后检查共享数据库（各检查使用不同座位/时段，目前未冲突但属隐式隔离约定）；新增检查需保持座位/时段不撞车，否则会引入顺序性假失败。
5. **本次未重跑 typecheck/build**：它们不在指定的五条核实命令中，本复核不把仓库中已有的 `evidence/build.log`、`evidence/typecheck.log` 当作本次独立验证结果；AC2 的其余独立证据与 AC5 来源/授权材料不在本次结论的独立验证范围内。

## 7. 结论

**有条件通过（独立复核）**。

理由：五条核实命令全部符合预期（含 workspace `test:repro` 的预期退出码 1）；reference contract 13/13、reference repro 8/8、workspace smoke 通过、矩阵 7/7 且失败族与 RUBRIC 一致；核心四组缺陷（半开区间、过期、两类并发、UI 竞态与焦点）都有真实 HTTP 或浏览器检查覆盖，本次未发现命令结果与公开契约/预期证据之间的矛盾。

但本复核发现实质性的 verifier 覆盖缺口与实现细节绑定：成功状态提示依赖私有 `.notice` 类（可拒绝合规实现）、初始焦点与请求竞态断言可被不满足契约的实现满足、Shift+Tab/取消/关闭/成功焦点等 TASK §3.4 明确条款未测、大量 TASK §3.1/§3.2 错误与可用性契约未测、部分持久化与重复确认断言范围过窄。因此不满足“未发现实质覆盖缺口”的“通过（独立复核）”条件。建议按第 6.1 节 1–7 项修订 verifier（或由任务方明确收窄 TASK/RUBRIC 的验收声明并留痕）后，可升级为“通过（独立复核）”。

本结论仅针对 verifier 契约覆盖与本次复核证据充分性，不表示 reference 或 workspace 的实现本身不合格。
