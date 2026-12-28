#!/usr/bin/env node
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { launchBrowser } from "./browser.mjs";
import { sleep, startApp } from "./servers.mjs";

const repoRoot = resolve(process.argv[2] || ".");
const outputDir = resolve(repoRoot, "evidence/screenshots");
mkdirSync(outputDir, { recursive: true });

async function capture(page, name) {
  const shot = await page.send("Page.captureScreenshot", { format: "png", fromSurface: true, captureBeyondViewport: false });
  writeFileSync(resolve(outputDir, name), Buffer.from(shot.data, "base64"));
  console.log("screenshot " + name);
}

async function selectRoom(page, roomId) {
  await page.clickSelector(`[role="tab"][data-room-id="${roomId}"]`);
  await page.waitFor(`document.querySelector('[role=grid]')?.getAttribute('data-room-id') === '${roomId}'`, 4000, "room selection");
}

const serverA = await startApp(resolve(repoRoot, "reference"), { ttlMs: 900000 });
const serverB = await startApp(resolve(repoRoot, "reference"), { ttlMs: 650 });
const browser = await launchBrowser();
try {
  const page = await browser.newPage();
  await page.goto(serverA.baseUrl + "/");
  await capture(page, "01-availability.png");
  await selectRoom(page, "r-dengxia");
  await page.clickButton({ ariaStarts: "B4 ", ariaIncludes: "14:00–15:00", ariaEnds: " 留座" });
  await page.waitFor("document.querySelector('[role=dialog]')", 5000, "dialog");
  await page.waitFor("document.activeElement?.textContent?.includes('确认留座')", 2000, "dialog focus");
  await capture(page, "02-confirm-dialog.png");
  await page.close();

  const expiredPage = await browser.newPage();
  await expiredPage.goto(serverB.baseUrl + "/");
  await selectRoom(expiredPage, "r-dengxia");
  await expiredPage.clickButton({ ariaStarts: "B2 ", ariaIncludes: "14:00–15:00", ariaEnds: " 留座" });
  await expiredPage.waitFor("document.querySelector('[role=dialog]')", 5000, "dialog");
  await sleep(950);
  await expiredPage.clickButton({ text: "确认留座", withinDialog: true });
  await expiredPage.waitForGone("document.querySelector('[role=dialog]')", 5000, "expired dialog closes");
  await expiredPage.waitFor("document.querySelector('[role=alert]')?.textContent?.includes('已过期')", 4000, "expired alert");
  await capture(expiredPage, "03-expired-alert.png");
  await expiredPage.close();
  console.log("SCREENSHOTS PASS: 3 PNG files in evidence/screenshots");
} finally {
  await browser.close();
  await serverA.stop();
  await serverB.stop();
}
