#!/usr/bin/env node
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { runChecks } from "./checks.mjs";

function parseArgs(argv) {
  const options = { root: process.cwd(), app: "reference", suite: "contract", matrix: false, jsonOut: null };
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === "--root") options.root = argv[++index];
    else if (token === "--app") options.app = argv[++index];
    else if (token === "--suite") options.suite = argv[++index];
    else if (token === "--matrix") options.matrix = true;
    else if (token === "--json-out") options.jsonOut = argv[++index];
    else if (token === "--help" || token === "-h") {
      console.log("Usage: node verifier/run.mjs --root <repo> [--app <relative-dir>] [--suite contract|repro|smoke] [--matrix] [--json-out <file>]");
      process.exit(0);
    } else {
      console.error("Unknown argument: " + token);
      process.exit(2);
    }
  }
  if (!["contract", "repro", "smoke"].includes(options.suite)) {
    console.error("Unsupported suite: " + options.suite);
    process.exit(2);
  }
  return options;
}

const options = parseArgs(process.argv.slice(2));
const root = resolve(options.root);

const matrixEntries = [
  { app: "reference", expectPass: true, expectedFailFamilies: [] },
  { app: "variants/alt", expectPass: true, expectedFailFamilies: [] },
  { app: "workspace", expectPass: false, expectedFailFamilies: ["slot-adjacency", "hold-expiry", "hold-concurrency", "ui-stale-response", "ui-focus"] },
  { app: "controls/01-compare-only", expectPass: false, expectedFailFamilies: ["hold-expiry", "hold-concurrency", "ui-stale-response", "ui-focus"] },
  { app: "controls/02-ui-disable-only", expectPass: false, expectedFailFamilies: ["hold-expiry", "hold-concurrency", "ui-stale-response", "ui-focus"] },
  { app: "controls/03-confirm-no-tx", expectPass: false, expectedFailFamilies: ["confirm-concurrency"] },
  { app: "controls/04-hide-expiry-alert", expectPass: false, expectedFailFamilies: ["hold-expiry"] }
];

function displayResult(app, result) {
  console.log(`
[${app}] suite=${result.suite} checks=${result.checkCount} passed=${result.passedCount} failed=${result.checkCount - result.passedCount}`);
  for (const check of result.results) {
    const firstLine = check.detail.split("\n")[0];
    console.log(`${check.passed ? "PASS" : "FAIL"} [${check.family}] ${check.id} (${check.durationMs}ms)${check.passed ? "" : " :: " + firstLine}`);
  }
}

async function runOne(app, suite) {
  const appDir = resolve(root, app);
  const result = await runChecks(appDir, { suite });
  return { ...result, app: relative(root, appDir).replaceAll("\\", "/") || "." };
}

let exitCode = 0;
let aggregate;

if (options.matrix) {
  const entries = [];
  let matrixPassed = true;
  for (const entry of matrixEntries) {
    const result = await runOne(entry.app, "contract");
    displayResult(entry.app, result);
    const failedFamilies = [...new Set(result.results.filter((item) => !item.passed).map((item) => item.family))];
    const missingExpectedFailures = entry.expectedFailFamilies.filter((family) => !failedFamilies.includes(family));
    const expectedOutcome = entry.expectPass ? result.passed : !result.passed;
    const entryPassed = expectedOutcome && missingExpectedFailures.length === 0;
    if (!entryPassed) matrixPassed = false;
    console.log(`MATRIX ${entryPassed ? "PASS" : "FAIL"} app=${entry.app} expectedPass=${entry.expectPass} observedPass=${result.passed} failedFamilies=[${failedFamilies.join(",")}] missingExpected=[${missingExpectedFailures.join(",")}]`);
    entries.push({
      app: entry.app,
      expectedPass: entry.expectPass,
      observedPass: result.passed,
      expectedFailFamilies: entry.expectedFailFamilies,
      failedFamilies,
      missingExpectedFailures,
      passed: entryPassed,
      checkCount: result.checkCount,
      results: result.results
    });
  }
  aggregate = { suite: "matrix", passed: matrixPassed, entries };
  console.log(`\nMATRIX SUMMARY: ${matrixPassed ? "PASS" : "FAIL"} (${entries.filter((item) => item.passed).length}/${entries.length} entries)`);
  if (!matrixPassed) exitCode = 1;
} else {
  const result = await runOne(options.app, options.suite);
  displayResult(result.app, result);
  console.log(`\nRESULT: ${result.passed ? "PASS" : "FAIL"} app=${result.app} suite=${result.suite} ${result.passedCount}/${result.checkCount} checks passed`);
  aggregate = result;
  if (!result.passed) exitCode = 1;
}

if (options.jsonOut) {
  const outFile = resolve(options.jsonOut);
  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, JSON.stringify({ generatedAt: new Date().toISOString(), node: process.version, ...aggregate }, null, 2) + "\n", "utf8");
  console.log("JSON evidence: " + relative(process.cwd(), outFile).replaceAll("\\", "/"));
}
process.exit(exitCode);
