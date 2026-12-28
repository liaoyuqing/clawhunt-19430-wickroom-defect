# 实跑命令与退出码（证据索引）

环境：Windows，Node.js 22.x，pnpm 11.x，本机 Microsoft Edge。全部命令从仓库根目录执行；每项原始输出保存于同目录对应日志文件。`repro-workspace` 预期非零，其余预期零。

| 步骤 | 命令 | 预期 | 实际退出码 | 判定 | 日志 | 用时(ms) |
| --- | --- | --- | --- | --- | --- | --- |
| environment | `node --version && pnpm --version && git --version` | 0 | 0 | 符合 | [evidence/environment.log](evidence/environment.log) | 4687 |
| install | `pnpm install --frozen-lockfile` | 0 | 0 | 符合 | [evidence/install.log](evidence/install.log) | 3490 |
| typecheck | `pnpm -r --workspace-concurrency=1 typecheck` | 0 | 0 | 符合 | [evidence/typecheck.log](evidence/typecheck.log) | 88330 |
| build | `pnpm -r --workspace-concurrency=1 build` | 0 | 0 | 符合 | [evidence/build.log](evidence/build.log) | 56762 |
| smoke-workspace | `pnpm --dir workspace test:smoke` | 0 | 0 | 符合 | [evidence/smoke-workspace.log](evidence/smoke-workspace.log) | 6714 |
| smoke-reference | `pnpm --dir reference test:smoke` | 0 | 0 | 符合 | [evidence/smoke-reference.log](evidence/smoke-reference.log) | 6306 |
| repro-workspace-expected-failure | `pnpm --dir workspace test:repro` | 1 | 1 | 符合 | [evidence/repro-workspace.log](evidence/repro-workspace.log) | 27534 |
| repro-reference | `pnpm --dir reference test:repro` | 0 | 0 | 符合 | [evidence/repro-reference.log](evidence/repro-reference.log) | 20526 |
| matrix | `node verifier/run.mjs --root . --matrix --json-out evidence/verifier-matrix.json` | 0 | 0 | 符合 | [evidence/verifier-matrix.log](evidence/verifier-matrix.log) | 147219 |
| screenshots | `node verifier/screenshots.mjs .` | 0 | 0 | 符合 | [evidence/screenshots.log](evidence/screenshots.log) | 11453 |

说明：`install` 使用冻结锁文件；若当前机器已有 pnpm 缓存，会复用缓存而不访问全部包。构建输出在 `release/`，已随仓库提交，因此离线可直接启动与运行 verifier。浏览器检查由真实 Edge 无头页面经 DevTools Protocol 执行。

总体判定：全部符合预期
