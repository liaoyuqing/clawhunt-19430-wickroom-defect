# 订单 19430 题包独立复核（第二轮）

- 复核日期：2026-12-29（Asia/Shanghai，UTC+08:00）
- 复核角色：独立复审子代理（delivery-19430/verifier-recheck-19430），未参与参考解与 verifier 编写，也未参与上一轮复核
- 复核结论：**通过（独立复核）**
- 复核产物：本文件（本次复核唯一写入的文件）

## 1. 独立性声明与复核边界

- 本复核者为独立复审子代理，不是参考实现作者、不是 verifier 作者、不是人类工程师签核。
- 未读取实现源码：未打开 `reference/server`、`reference/src`、`variants/alt/server`、`variants/alt/src`、`controls/*/server`、`controls/*/src`，未读取 `release/` 打包代码，也未打开 `workspace/server`、`workspace/src`、`workspace/db`、`reference/db`。判断依据只有公开文档（TASK、RUBRIC、README、REPORTS、verifier/README）、verifier 测试代码、公开 smoke 测试（`workspace/tests/smoke.mjs`、`reference/tests/smoke.mjs`，仅测试脚本、非实现）以及本次实跑所得 HTTP/浏览器行为。
- 未修改源码、测试、锁文件、`verifier/`、`release/`、脚本、README 或已有 evidence 日志；仅整体重写本文件。未运行 `scripts/run-evidence.mjs`；未调用任何 ClawHunt/云端接口。
- 运行环境：Microsoft Windows NT 10.0.26300.0；Node v22.22.2；pnpm 11.28.5；verifier 自动探测本机 Chromium 内核浏览器并以 headless 模式运行，未设置 `WICKROOM_BROWSER`。

## 2. 复核材料与 SHA-256

以下哈希均在实跑前用 `Get-FileHash -Algorithm SHA256` 实取，实跑结束后复取一致（命令运行未改动这些文件）。

| 文件 | SHA-256 |
| --- | --- |
| TASK.md | 722CAC077117327E07C73CF677DCDFB1B97F1532439EAE5F3F95C5856A15BE0C |
| verifier/checks.mjs | 465D3C6BE9FFF34A7774702D07681C89120516AD49FFD857467903C60C1113BC |
| verifier/browser.mjs | 27A69782427B3A0DBCC7E13085162EDD9FF6818DD5BA65601EDF41DF10DB642D |
| verifier/servers.mjs | 46272D6EBB1825B8744C1D13292F380DDA6E0A2FCD6BB02146156E7D6FB4DC5D |
| verifier/run.mjs | B235805247780D23C694E0B11638330529987016A586F372E318E55187A76C4A |

补充材料（同为实取哈希）：

| 文件 | SHA-256 |
| --- | --- |
| RUBRIC.md | F90794EFBB7AC7B9A5940C3D8E497AE4EC0B6D18A05441DF1263424E509D5D6E |
| verifier/README.md | D080AEFDA562C60EEE44EC05D6FAF018A296E6CB460354972A6C25E3CCD3BF66 |
| verifier/rubric.json | 0F14A20F6EEB71E7585938D03B57B323B003E152AD04FAEE656CD6B93D8B8CEB |
| REPORTS/01-boundary.md | F143DDE96A68144195D993B1583ABE30C71C269225DB9AA067900A47C3D1FF70 |
| REPORTS/02-expiry.md | 7388CF63027F475F6DEB7B4CFC692BD6FC9D7E97ECA7EB1C98808592D5C30629 |
| REPORTS/03-concurrency.md | 9B91E6CB98450003AFEFA82FD29A793645CCC51D1F7C5529D1B754B81323BA7F |
| REPORTS/04-race-focus.md | 7245607CEA3E2B36EA4AD051512DEE4D3303563CAAEB4EC46A4AC1E973599DAD |
| workspace/tests/smoke.mjs（与 reference/tests/smoke.mjs 相同） | 8CC8ECC58FBF11DDD5F400D08D6F4D7EB3111C47B33D8E3A53EAAB22F232C02D |

与上一轮复核（2026-12-29 00:57 的 `independent-review.md` 版本）相比，本轮 TASK.md、verifier/checks.mjs、verifier/browser.mjs、verifier/servers.mjs、RUBRIC.md、verifier/README.md、verifier/rubric.json 均已变化；verifier/run.mjs 与四份 REPORTS 未变。

## 3. 实跑命令、退出码与关键结果

工作目录：`E:/AI接单/Clawhunt/delivery/work/19430`。五条命令均按原样执行；下列第 1 条说明了中断与偶发基础设施失败的原样记录及唯一一次重跑，其余命令各执行一次、未超时、未重跑。

| # | 命令 | 退出码 | 关键结果 |
| --- | --- | --- | --- |
| 1 | `node verifier/run.mjs --root . --matrix` | 0（重跑） | `MATRIX SUMMARY: PASS (7/7 entries)`。reference 15/15；variants/alt 15/15；workspace 6/15；controls/01 7/15；controls/02 6/15；controls/03 14/15；controls/04 13/15。 |
| 2 | `pnpm --dir workspace test:smoke` | 0 | `SMOKE PASS: 20 assertions across seed, query, hold, confirm, cancel and re-hold` |
| 3 | `pnpm --dir workspace test:repro` | 1（预期） | `[workspace] suite=repro checks=8 passed=2 failed=6`：通过 `adjacency.partial-overlap-and-invalid-range`、`concurrency.parallel-confirm-single-booking`；失败 `adjacency.confirmed-neighbor-allowed`、`expiry.server-rejects-expired-confirm`、`concurrency.parallel-holds-single-winner`、`ui-focus.tab-stays-inside-modal`、`ui-focus.escape-returns-to-trigger`、`ui-race.latest-room-selection-wins`。pnpm 输出 `[ELIFECYCLE] Command failed with exit code 1.` |
| 4 | `pnpm --dir reference test:repro` | 0 | `RESULT: PASS app=reference suite=repro 8/8 checks passed` |
| 5 | `node verifier/run.mjs --root . --app reference --suite contract` | 0 | `RESULT: PASS app=reference suite=contract 15/15 checks passed` |

命令 1 的执行过程（如实记录）：

- 第一次调用被复核执行环境自身的 120 秒程序上限中断，无退出码、无完整结果；随后确认无该次运行的 verifier/无头浏览器残留进程。
- 第二次完整运行退出码 1：`MATRIX SUMMARY: FAIL (6/7 entries)`；其中 variants/alt 9/15，6 个 UI 项均失败于 `Timed out waiting for browser debugging port`（API 9 项全部通过），其余 6 个实现的判定均正确。这是高负载下本机无头浏览器启动超过 `browser.mjs` 12 秒等待上限的偶发基础设施失败，不是断言失败。
- 按任务许可最多重跑一次，第三次运行退出码 0、7/7 通过（上表结果）。第 2–5 条命令各只运行一次。

命令 1 最终运行的失败族：workspace 为 `slot-adjacency、hold-expiry、hold-concurrency、ui-interaction、ui-focus、ui-stale-response`，包含 RUBRIC 要求的 5 个核心失败族；controls/01 为 `hold-expiry、hold-concurrency、ui-interaction、ui-focus、ui-stale-response`；controls/02 为 `slot-adjacency、hold-expiry、hold-concurrency、ui-interaction、ui-focus、ui-stale-response`；controls/03 仅 `confirm-concurrency`；controls/04 仅 `hold-expiry`。各对照的预期失败族均未缺失，额外族仅为同一缺陷扩散（与 RUBRIC §3 一致）。

命令 2–4 的 stderr 仅为 pnpm 打印的脚本命令行；命令 3 的退出码 1 来自测试失败，不是环境/启动错误。

## 4. 公开契约 → 15 个检查覆盖表

判定口径：只依据 TASK §3、REPORTS、RUBRIC 与公开 UI 契约，不引用实现内部。`checks.mjs` 行号为本轮哈希对应版本。

| # | 检查 id | 主要断言与覆盖的公开条款 | 仍存在的局限/绑定评估 |
| --- | --- | --- | --- |
| 1 | `regression.seed-and-shape` | 健康 200/`ok:true`/非空 `seedVersion`；3 室（`id/name/hint`）、6 读者（`id/name`）；首室 6 座 5 时段、`room.date` 为日期格式、`room.id`、`reader.id`、可解析 `serverNow`、各时段字段可解析；三室合计 18 座；A3 s1 为 `booked`；种子预约 `b-seed-a3-mo` 出现在 `GET /bookings?readerId=u-mo`，含 `st-r1-a3`、09:00–10:00、`seatLabel:"A3"`、`roomName:"松风阅览室"`。（TASK §3.2、§3.3，REPORTS 回归） | 已有改善：`seedVersion` 只判非空、`room.date` 只判格式。残余：未断言 rooms 顺序、reader 顺序；种子预约归属 `u-mo` 及精确座位/房间名是初始数据可观察值（TASK 未逐一列字段）。 |
| 2 | `regression.hold-confirm-flow` | 留座 201 且 `status:"pending"`、`expiresAt>now`；确认 200 且 `booking.sourceHoldId` 指向暂留；availability 该格 `booked`；重复确认 409 `HOLD_NOT_PENDING`；重复确认前后该座位时段预约数相等且仍存在；不新增预约。（TASK §3.2、§3.3，REPORTS 回归） | 旧“重复确认只查 `.some`”已修为计数相等。局限：只验证一个座位/时段；未断言默认 TTL（由 #9 覆盖）。 |
| 3 | `regression.cancel-and-rehold` | 暂留后 A2 s4 为 `pending`；取消 200 且 `status:"cancelled"`；availability 变 `available`；同读者同时段重新留座 201 且新 `id`。（TASK §3.2、§3.3，REPORTS 04 回归） | 主路径清晰。取消非 pending 409、未知暂留 404 由 #9 覆盖；前端取消流程由 #15 覆盖。 |
| 4 | `adjacency.confirmed-neighbor-allowed` | 已确认 09:00–10:00 后，同座 10:00–11:00（后接续）201；另座已确认 09:00–10:00 前，08:30–09:00（前接续）201；`pending` 暂留 09:00–10:00 不阻塞 10:00–11:00（pending 邻接也测）。（TASK §3.1，REPORTS 01） | 旧“仅测已确认预约”已补 pending 邻接。残余：pending 只测后接续，未测前接续；不过半开区间核心边界已覆盖。 |
| 5 | `adjacency.partial-overlap-and-invalid-range` | 09:00–10:00 pending 时 09:30–10:30 与 08:30–09:30 均 409 `SLOT_CONFLICT`；`start==end`、`start>end`、`startAt` 不可解析三类均 422 `INVALID_RANGE`；非法请求前后 `GET /holds?readerId=u-lin` 与 `GET /bookings?readerId=u-lin` 总数不变，且该座位该时段仅 1 条 pending。（TASK §3.1、§3.3，REPORTS 01） | 旧“不落库只过滤单一 pending 行”已改为前后总数比较。残余：未测 `endAt` 不可解析；不落库计数仅按 `u-lin` 维度。 |
| 6 | `expiry.server-rejects-expired-confirm` | 独立 serverB（`WICKROOM_HOLD_TTL_MS=650`）：留座 14:00–15:00 后等待 900ms；确认 409 `HOLD_EXPIRED`；预约总数不变；A5 s4 回 `available`；该暂留状态变 `expired`；同读者同时段重新留座 201。（TASK §3.1/§3.3，REPORTS 02） | 服务端裁判与真实时钟覆盖好。`now == expiresAt` 精确边界只能由真实等待近似，属不可精确定时的边界；未校验错误 `message` 文案。 |
| 7 | `concurrency.parallel-holds-single-winner` | 同读者、同座位 A6、15:00–16:00 共 8 路并行 `POST /holds`：恰 1 个 201、恰 7 个 409 `SLOT_CONFLICT`；`GET /holds?readerId=u-lin` 中该座位该起始时刻仅 1 条 `pending`。（TASK §3.3，REPORTS 03） | 核心并发判定强。残余：仍只按 `seatId+startAt+pending` 过滤，未对 holds/bookings 做前后全量快照；失败请求若留下非 pending 行或预约行不会被发现（对应旧 6.1 第 6 项的一个子点，属收窄性残余）。 |
| 8 | `concurrency.parallel-confirm-single-booking` | 先建 B3 11:00–12:00 暂留；两路并行确认：状态码排序 `[200,409]`、409 枚举 `HOLD_NOT_PENDING`；该座位时段预约数恰为 1。（TASK §3.3，REPORTS 03） | 覆盖指定场景。残余：仅 2 路并发；顺序重复确认由 #2 覆盖。 |
| 9 | `contract.api-validation-errors` | 3 室/6 读者；availability 的 room/reader/serverNow；`ROOM_NOT_FOUND`/`READER_NOT_FOUND`/`HOLD_NOT_FOUND` 404（availability 与 confirm/cancel 未知暂留）；holds 行需 `id/status/expiresAt`、bookings 行需 `id/seatId/roomName/seatLabel`；缺 startAt/endAt → 422 且枚举为 `INVALID_RANGE` 或 `INVALID_BODY`（放宽）；缺 readerId/seatId → 422 `INVALID_BODY`；非法 JSON → 400 `INVALID_JSON`；未知读者/座位 → 404；被拒请求前后 `u-lin` 的 holds/bookings 总数不变；`+08:00` 输入规范化为 UTC `Z`；本人单元格 `pending` 带 `holdId/expiresAt`、他读者同格为 `held`；确认后取消该暂留 → 409 `HOLD_NOT_PENDING`；独立 serverD（省略 TTL 环境变量）默认 TTL 按 `expiresAt-createdAt` 在 899000–901000ms。（TASK §3.1、§3.2、§3.3；REPORTS 02/03） | 新检查，覆盖了 10 个错误枚举（其余枚举由 #4/#5/#6/#7/#8 覆盖）、404/400/422、UTC 规范化、pending/held 区分、取消非 pending、默认 15 分钟 TTL，旧 6.1 第 5 项的主体已解决。残余：错误 `message` 只判非空，未判中文；不落库计数只按 `u-lin` 查询，涉及 `u-missing`/空读者的错误若错误写库不可见；未直接测“确认已取消暂留”的 409；默认 TTL 依赖 hold 的 `createdAt` 字段（该字段是初始版既有可观察行为：workspace 初始版也通过本检查），TASK §3.2 未逐字段列出。 |
| 10 | `ui.dialog-accessibility-and-confirm` | 3 个 tab、30 个 `button[data-seat]`；grid 有 7 个 `role=row`（1 表头+6 座位行）、6 个 `columnheader`、首列表头含“座位”；A3 s1 按钮精确 `aria-label:"A3 09:00–10:00 已约"`、禁用、`booked`；切到灯下后打开 B4 14:00–15:00 弹窗；dialog `role/modal/aria-labelledby="确认留座"`；弹窗按钮文本顺序精确为 `["确认留座","取消暂留","关闭"]`；初始焦点必须是弹窗内的 `BUTTON` 且文本含“确认留座”；确认成功 dialog 关闭、`role=status` 提示含“已确认”、焦点回到当前阅览室 `[role=tab]`（`r-dengxia`）；B4 s4 变 `booked` 且按钮禁用；历史区 `[aria-labelledby="history-heading"]` innerText 含 “B4”。（TASK §3.4，REPORTS 02/04） | 旧“初始焦点可被容器满足”已修（要求 tagName=BUTTON 且文本含确认）；成功焦点已补；私有 `.notice` 已去掉。残余绑定：按钮要求精确顺序；历史断言依赖 TASK §3.4 未列出的 `aria-labelledby="history-heading"` 现有 DOM 标记；种子按钮精确 `aria-label` 沿用公开 UI 现有格式。均属缺陷修复题中应保留的既有 UI 结构，风险低。 |
| 11 | `ui-focus.tab-stays-inside-modal` | 打开 B1 s4 弹窗；初始焦点为弹窗内 `BUTTON`；前向 Tab ×4：每次焦点都在 dialog 内且 tagName=BUTTON，四次内到达的文本集合恰为 `{确认留座,取消暂留,关闭}`；随后 Shift+Tab ×2：每次仍在 dialog 内且落在 BUTTON。（TASK §3.4，REPORTS 04） | 旧“只测前向 4 次、可停在容器上、无 Shift+Tab”已修：现验证三按钮循环集合与 Shift+Tab。未断言 Shift+Tab 的精确回退顺序，但已满足“不逸出 + 落在按钮”。 |
| 12 | `ui-focus.escape-returns-to-trigger` | 打开 B5 s4 弹窗后按 Esc：dialog 消失；100ms 后焦点为 `BUTTON`，`data-seat=B5`、`data-slot=s4`、`data-state=pending`，`aria-label` 以“待确认”结尾。（TASK §3.4，REPORTS 04） | 与旧版一致且有效；Esc 焦点回归到同格可操作按钮。 |
| 13 | `ui-race.latest-room-selection-wins` | 初始松风；通过 CDP `Fetch.enable` 在**网络层**延迟匹配 `*roomId=r-dengxia*` 的请求 650ms；点灯下，40ms 后点回松风；等待松风渲染，再等 850ms；断言 `delayedRequestCount>=1`；最终 grid `data-room-id`、`#room-heading` 文本、选中 tab 三处均为松风/`r-songfeng`。（TASK §3.4，REPORTS 04） | 旧“monkey-patch window.fetch + 仅 URL 含 roomId 才延迟、XHR/预存引用可规避”已改为 CDP 网络拦截，对 XHR/fetch/预存引用均生效，且断言延迟确实发生。残余：仍保留 40ms/650ms/850ms 固定时序（高负载下理论抖动）；若实现完全预加载/不发出该房间请求，`delayedRequestCount>=1` 会使其失败，属对“旧请求”模型的前提假设。 |
| 14 | `ui-expiry.server-error-alert-and-focus` | 独立 serverB（650ms TTL）：打开 B2 s4 弹窗；初始焦点为弹窗内 `BUTTON` 且文本含“确认留座”；等 950ms 后 dialog 文本含“已过期”；点击确认（要求按钮仍可点）；dialog 关闭；提示为 `role=alert` 且含“已过期”；焦点回到 `data-seat=B2/data-slot=s4` 的 `BUTTON`，状态 `available`，`aria-label` 以“留座”结尾。（TASK §3.4，REPORTS 02） | 旧 `.notice` 绑定已去掉；失败链覆盖强。残余：alert 文案未校验是否来自服务端 `message`；仍要求“确认”按钮在倒计时到期后保持可点（REPORTS 02 明示，合规）。 |
| 15 | `ui.cancel-close-and-rehold` | 新检查。打开 B6 s4 弹窗→点“取消暂留”→dialog 关闭→提示 `role=status` 且文本同时含“取消”“留座”→B6 s4 变 `available`→焦点回到 B6 s4 的 `BUTTON`（available，以“留座”结尾）→再次点击该格打开新弹窗（验证可重新留座）→点“关闭”→dialog 关闭→焦点回到 B6 s4 的 `BUTTON`（pending，以“待确认”结尾）。（TASK §3.4，REPORTS 04） | 补齐旧 6.1 第 4 项中的取消/关闭/再留座/焦点。残余过强绑定：TASK 仅对“成功确认”明示 `role=status`，取消提示的 role 与“取消”字样未在 TASK 明文规定；本检查要求取消提示必须是 `role=status` 且同时含“取消”“留座”。依赖既有 notice 组件的实现无问题，但理论上可拒绝不使用 role 的合规实现。 |

## 5. 旧复核 6.1 七项逐项核对

| 旧项 | 旧缺口 | 本轮核对结论与证据 |
| --- | --- | --- |
| 1 | 状态提示绑定私有 `.notice` 类 | **已解决**。`verifier/browser.mjs:335-342` 的 `notice()` 只按 `[role="alert"], [role="status"]` 选择，不再出现 `.notice`；成功提示检查（`checks.mjs:413-415`）按 role/文本断言。残余（非阻断）：`notice()` 取第一个 alert 或最后一个 status，若页面同时存在多个 status 区域可能取错；当前每个 UI 检查新开页面，未触发。 |
| 2 | 初始焦点可被 dialog 容器/标题满足 | **已解决**。`checks.mjs:410` 等要求 `document.activeElement.tagName==="BUTTON"`、位于 `[role=dialog]` 内且文本含“确认留座”；`checks.mjs:435`、`checks.mjs:514` 也要求焦点为弹窗内 BUTTON。焦点落在容器或标题不再通过。 |
| 3 | 竞态检查依赖 `window.fetch`/URL 形状 | **已解决**。`verifier/browser.mjs:171-191` 用 CDP `Fetch.enable` 与 `Fetch.requestPaused` 在传输层延迟匹配请求；`checks.mjs:489-495` 断言 `delayedRequestCount>=1`，不再 monkey-patch fetch，XHR/预存引用/其他请求封装均被覆盖；保留 40/650/850ms 时序与“必须发请求”的前提（非阻断）。 |
| 4 | Shift+Tab、取消/关闭按钮、成功/取消/关闭焦点等 UI 条款未覆盖 | **已解决**。`browser.mjs:283-297` 支持 Shift 修饰键；`checks.mjs:447-452` 验证 Shift+Tab 不逸出且落在按钮；`checks.mjs:408-409` 验证三个按钮；`checks.mjs:416` 验证确认成功后焦点回当前阅览室 tab；新增 `ui.cancel-close-and-rehold`（`checks.mjs:533-565`）覆盖取消/关闭/焦点/再次留座；`ui-expiry` 覆盖失败焦点。新引入的取消提示 `role=status` 要求是唯一未见 TASK 明文的绑定（见 §6）。 |
| 5 | 服务端契约（错误枚举/404/400/422/UTC/pending-held/取消非 pending/默认 TTL）大量未覆盖 | **已解决（主体）**。新增 `contract.api-validation-errors`（`checks.mjs:296-383`）覆盖 404 三类、`INVALID_BODY`、`INVALID_JSON`、未知读者/座位、UTC 规范化、pending/held 与 `holdId/expiresAt`、取消已确认 409、默认 TTL（serverD 省略 `WICKROOM_HOLD_TTL_MS`，`checks.mjs:378-381`）；错误枚举全集由 #4–#9 合起来覆盖。残余（非阻断）：`message` 只判非空（未判中文）、不落库计数仅 `u-lin`、未直接测“确认已取消暂留”、TTL 依赖 `createdAt`（初始版既有字段）。 |
| 6 | 写入/状态断言范围偏窄 | **实质已解决，局部残余**。重复确认改为预约数相等（`checks.mjs:139-148`）；非法请求前后 holds/bookings 总数比较（`checks.mjs:216-217,228-233` 与 `314-361`）；新增 pending 暂留邻接测试（`checks.mjs:191-194`）。残余：`concurrency.parallel-holds-single-winner`（`checks.mjs:272-274`）仍只统计该座位/起始时刻的 1 条 pending，未对 holds/bookings 做全量快照；失败请求留下非 pending 行或预约行时该检查不会发现。属收窄的假阳性残余，不改变核心并发判定。 |
| 7 | 精确文案/非契约值过强绑定 | **主体解决，残余轻微绑定**。`seedVersion` 只判非空（`checks.mjs:82`）；`room.date` 只判日期格式（`checks.mjs:99`）；历史记录不再要求精确文本“灯下自习室 · B4 座”，改为历史区 innerText 含“B4”（`checks.mjs:420`）。残余：历史断言依赖 `[aria-labelledby="history-heading"]` 这一 TASK §3.4 未列出的既有 DOM 属性；按钮顺序、A3 精确 aria-label 仍沿用既有 UI/task 表述。对“保留既有历史记录 UI”的缺陷修复题风险低。 |

## 6. 剩余问题与风险（均非阻断）

### 6.1 观察与建议

1. **并发留座未做全量快照**：`checks.mjs:272-274` 仍只断 pending 行数。建议后续在 8 路并发前后对 `u-lin` 的 holds/bookings 总数做快照，补齐旧 6.1 第 6 项的最后一个子点。
2. **取消提示的额外 ARIA/文案绑定**：`checks.mjs:546-547` 要求取消提示 `role=status` 且文本同时含“取消”“留座”；TASK 只明文规定“确认成功”为 `role=status`。建议放宽为“存在可见提示且含‘留座’（或与实现既有文案等价）”，或在 TASK 中补充取消提示的 role。
3. **历史断言锚点非公开契约**：`checks.mjs:420` 依赖 `aria-labelledby="history-heading"`。初始 UI 已具备、reference/alt 均通过；若未来允许重写历史区标记，应改为公开可访问名称或页面级宽松断言。
4. **默认 TTL 依赖 `createdAt`**：`checks.mjs:380` 用 `expiresAt-createdAt`；TASK §3.2 未逐字段列出 `createdAt`。当前初始 workspace 也通过该检查，说明是既有行为；建议在 TASK 明示或改用“请求前后本机时间 + expiresAt”测量。
5. **错误契约校验收窄**：`message` 只判非空（TASK 要求中文）；不落库计数仅按 `u-lin`；未直接测确认已取消暂留的 409。均为低风险残余，可按需补充。
6. **矩阵运行中的基础设施抖动**：本轮第二次完整矩阵因本机负载导致 variants/alt 的 6 个 UI 项浏览器启动超时（12s 上限），重跑一次即 7/7 通过；第 2–5 条命令未复现。说明 12s 浏览器启动等待在本机高负载下偏紧，属稳定性风险而非契约缺口。
7. **`notice()` 取元素规则**：取第一个 alert 或最后一个 status；若实现同时保留多个 status 区域，可能取到非目标文本。当前各检查新开页面，实际风险低。
8. **检查间共享 serverA 状态**：`runChecks` 复用 serverA，各检查依赖不同座位/时段隐式隔离；当前未冲突，但新增检查需继续避免撞车，属既有设计观察。
9. **未在本次命令范围内重跑 typecheck/build**：按任务清单只实跑五条命令；`evidence/typecheck.log`、`evidence/build.log` 是作者留存的既有日志，不作为本次独立验证结论。AC5 来源/授权材料亦不在本次独立验证范围。

## 7. 结论

**通过（独立复核）**。

理由：五条核实命令的最终结果全部符合预期——matrix 7/7（reference 15/15、variants/alt 15/15、workspace 6/15、controls 按预期失败族）、workspace smoke 20 断言通过、workspace repro 按预期退出 1（2/8）、reference repro 8/8、reference contract 15/15；唯一一次矩阵重跑由高负载下浏览器启动超时这一基础设施抖动触发，已如实记录且重跑通过。上一轮 6.1 列出的 7 项中，第 1–5 项已实质修复，第 6、7 项主体修复并仅余收窄的局部断言/既有 UI 锚点；本轮新的 CDP 网络层延迟、真实按钮焦点、Shift+Tab、取消/关闭/成功焦点、10 个错误枚举、默认 TTL、pending/held 等覆盖均经代码核对与实跑验证，未发现新的实质缺口或会阻断合规实现的过强绑定。

本结论仅针对 verifier 公开契约覆盖与本次复核证据充分性，不表示 reference/workspace 实现本身未经审计即全部正确，也不替代人类签核。
