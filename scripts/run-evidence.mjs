#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const evidenceDir = resolve(root, "evidence");
mkdirSync(evidenceDir, { recursive: true });

const steps = [
  { name: "environment", command: "node --version && pnpm --version && git --version", expected: 0, log: "environment.log", timeout: 60000 },
  { name: "install", command: "pnpm install --frozen-lockfile", expected: 0, log: "install.log", timeout: 180000 },
  { name: "typecheck", command: "pnpm -r --workspace-concurrency=1 typecheck", expected: 0, log: "typecheck.log", timeout: 180000 },
  { name: "build", command: "pnpm -r --workspace-concurrency=1 build", expected: 0, log: "build.log", timeout: 240000 },
  { name: "smoke-workspace", command: "pnpm --dir workspace test:smoke", expected: 0, log: "smoke-workspace.log", timeout: 120000 },
  { name: "smoke-reference", command: "pnpm --dir reference test:smoke", expected: 0, log: "smoke-reference.log", timeout: 120000 },
  { name: "repro-workspace-expected-failure", command: "pnpm --dir workspace test:repro", expected: 1, log: "repro-workspace.log", timeout: 180000 },
  { name: "repro-reference", command: "pnpm --dir reference test:repro", expected: 0, log: "repro-reference.log", timeout: 180000 },
  { name: "matrix", command: "node verifier/run.mjs --root . --matrix --json-out evidence/verifier-matrix.json", expected: 0, log: "verifier-matrix.log", timeout: 360000 },
  { name: "screenshots", command: "node verifier/screenshots.mjs .", expected: 0, log: "screenshots.log", timeout: 180000 }
];

const summary = [];
let overallOk = true;

for (const step of steps) {
  const started = Date.now();
  process.stdout.write("RUN " + step.name + ": " + step.command + "\n");
  const result = spawnSync(step.command, {
    cwd: root,
    shell: true,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    timeout: step.timeout,
    windowsHide: true
  });
  const exitCode = result.status === null ? (result.signal ? 128 : 1) : result.status;
  const output = (result.stdout || "") + (result.stderr || "");
  const header = [
    "# " + step.name,
    "$ " + step.command,
    "EXIT=" + exitCode,
    "EXPECTED_EXIT=" + step.expected,
    "DURATION_MS=" + (Date.now() - started),
    ""
  ].join("\n");
  writeFileSync(resolve(evidenceDir, step.log), header + output + (output.endsWith("\n") ? "" : "\n"), "utf8");
  const ok = exitCode === step.expected;
  if (!ok) overallOk = false;
  summary.push({ name: step.name, command: step.command, expected: step.expected, actual: exitCode, ok, log: "evidence/" + step.log, durationMs: Date.now() - started });
  process.stdout.write("EXIT " + exitCode + " (expected " + step.expected + ") " + (ok ? "OK" : "UNEXPECTED") + "\n");
}

const md = [
  "# 实跑命令与退出码（证据索引）",
  "",
  "环境：Windows，Node.js 22.x，pnpm 11.x，本机 Microsoft Edge。全部命令从仓库根目录执行；每项原始输出保存于同目录对应日志文件。`repro-workspace` 预期非零，其余预期零。",
  "",
  "| 步骤 | 命令 | 预期 | 实际退出码 | 判定 | 日志 | 用时(ms) |",
  "| --- | --- | --- | --- | --- | --- | --- |",
  ...summary.map((item) => `| ${item.name} | \`${item.command.replaceAll("|", "\\|")}\` | ${item.expected} | ${item.actual} | ${item.ok ? "符合" : "不符"} | [${item.log}](${item.log}) | ${item.durationMs} |`),
  "",
  "说明：`install` 使用冻结锁文件；若当前机器已有 pnpm 缓存，会复用缓存而不访问全部包。构建输出在 `release/`，已随仓库提交，因此离线可直接启动与运行 verifier。浏览器检查由真实 Edge 无头页面经 DevTools Protocol 执行。",
  "",
  "总体判定：" + (overallOk ? "全部符合预期" : "存在非预期退出码，见上表"),
  ""
].join("\n");
writeFileSync(resolve(evidenceDir, "command-log.md"), md, "utf8");
process.stdout.write("EVIDENCE " + (overallOk ? "PASS" : "FAIL") + "\n");
process.exit(overallOk ? 0 : 1);
