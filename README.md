# 留灯 WICKROOM · React + Node 缺陷修复题包（19430）

这是一个完全原创、虚构场景的全栈缺陷修复题：旧图书馆夜间自习协作台「留灯 WICKROOM」。题包包含可独立启动的初始工程、四份合成缺陷报告、参考修复、独立 verifier、另一种正确实现与四个不完整/规避对照。所有阅览室、读者、预约与日期均为合成数据，无真实生产数据、有效凭证或个人隐私。

## 目录

| 路径 | 作用 |
| --- | --- |
| `TASK.md` | 给解题者的完整任务说明与公开契约 |
| `REPORTS/01-boundary.md` … `04-race-focus.md` | 四组合成缺陷反馈与最小复现 |
| `workspace/` | 初始工程（含缺陷）；已提交 `release/`，离线即可启动 |
| `reference/` | 参考修复；完整实现，供维护者对照 |
| `variants/alt/` | 另一种正确实现：occupancy 区间表、EXCLUSIVE 事务、前端请求序号 |
| `controls/` | 四个残缺或规避对照（只改比较符、只禁按钮、确认非原子、删过期并隐藏提示） |
| `verifier/` | 独立契约与真实浏览器检查器 |
| `RUBRIC.md`、`verifier/rubric.json` | 验收标准与机器可读评分映射 |
| `evidence/` | 构建、冒烟、复现、矩阵、截图与独立复核的真实输出 |
| `PROVENANCE.csv`、`THIRD_PARTY.md`、`LICENSE*` | 来源、依赖许可证、授权范围 |

## 运行

环境：Node.js 22.18+、pnpm 11。执行端需要本机 Edge/Chrome 才能运行真实浏览器检查（可用 `WICKROOM_BROWSER` 指向浏览器可执行文件）。

```powershell
pnpm install --frozen-lockfile
pnpm --dir workspace db:reset
pnpm --dir workspace start
```

服务启动后访问日志打印的本地端口（默认 4310）。无需外部账号、云服务或密钥。已提交的 `release/server/server.mjs` 是自包含 Node 服务包，`release/client/` 是预构建前端；即使尚未安装依赖，只要有 Node 22 与 pnpm，仍可直接启动已提交产物。若要修改源码，则先安装锁定依赖再运行 `pnpm --dir <app> build`。

常用验证命令（仓库根执行）：

```powershell
pnpm -r typecheck
pnpm -r build
pnpm --dir workspace test:smoke          # 初始版既有正常流：PASS
pnpm --dir workspace test:repro          # 初始版缺陷复现：预期非零退出
pnpm --dir reference test:repro          # 参考解：PASS
node verifier/run.mjs --root . --app reference --suite contract
node verifier/run.mjs --root . --matrix  # 7 个实现的对照矩阵：预期 PASS
```

## verifier 怎么工作

- 通过 `release/server/server.mjs` 启动应用，并为每个服务分配临时数据目录与空闲端口；不触碰开发者本地数据库。
- HTTP 检查覆盖种子、正常流、取消/再留、半开区间、非法边界、真时钟过期、8 路并发留座、2 路并发确认。
- 浏览器检查使用 Chromium DevTools Protocol 驱动真实 Edge/Chrome 无头页面，检查 ARIA、焦点、Tab 约束、Esc 回归、过期失败提示和旧响应竞态；不依赖 Playwright、Jest 或私有 CSS 类。
- `--suite contract|repro|smoke` 选择子集；`--matrix` 校验参考解、alt、初始版和 4 个对照的预期结果；`--json-out` 输出机器可读记录。退出码 0 表示所选判定通过，1 表示失败，2 表示用法错误。
- 浏览器执行需要 Edge 或 Chrome。若两者都未安装，verifier 的 UI 项会失败而非静默跳过。

## 授权

- 代码、测试、构建与工程文档：MIT，见 `LICENSE`。
- 题面、报告、评分表、合成数据与说明文档：CC BY 4.0，见 `LICENSE-DOCS`。
- 明确允许将本仓库用于 AI 模型训练、评测、改写加工与再分发，须保留来源与许可声明。合成数据不含任何真实个人信息。
- 第三方依赖及许可证见 `THIRD_PARTY.md` 与 `evidence/third-party-licenses.json`；逐文件作者、来源、生成方式与 SHA-256 见 `PROVENANCE.csv`。
