# 独立 verifier

`checks.mjs` 只通过公开 HTTP 契约、真实浏览器 DOM/ARIA 和可观察记录数判定，不导入参考实现模块，不读取数据库表名。`servers.mjs` 负责临时数据目录、重置数据库、释放端口与服务进程；`browser.mjs` 通过 DevTools Protocol 驱动本机 Chromium 内核。

## 用法

```powershell
node verifier/run.mjs --root .                              # reference + contract
node verifier/run.mjs --root . --app workspace --suite repro
node verifier/run.mjs --root . --matrix --json-out evidence/verifier-matrix.json
```

## 套件

- `smoke`：3 项正常流回归，初始版应通过。
- `repro`：8 项，覆盖四组缺陷（邻接、过期、留座并发、确认并发、UI 竞态/焦点）；初始版应失败，参考解与 alt 应通过。
- `contract`：15 项完整契约，含 API 错误与默认 TTL、UI 过期失败提示、取消/关闭再留与成功焦点。

## 设计约束

- 测试不依赖私有 CSS 类；使用 `role`、可访问名称、`aria-*`、公开 DOM 数据契约（`data-room-id`、`data-seat`、`data-slot`、`data-state`）与 HTTP 状态码/错误枚举。
- 并发测试用同一服务进程内的真实并行 HTTP 请求；过期测试使用短 `WICKROOM_HOLD_TTL_MS` 与真实等待，不篡改数据库。
- 焦点测试用真实 Tab/Escape 键盘事件；竞态测试在页面内延迟旧房间响应。
- 需要已安装的 Edge/Chrome；可用 `WICKROOM_BROWSER` 覆盖路径。未找到浏览器时 UI 检查失败，不跳过。

## 独立复核

`evidence/independent-review.md` 记录未参与参考实现与测试编写的复核者，仅据 `TASK.md`、`REPORTS/` 与公开契约完成的范围、版本、命令与未决项。
