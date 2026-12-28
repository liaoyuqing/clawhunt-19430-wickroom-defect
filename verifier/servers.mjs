import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import net from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

export function sleep(ms) {
  return new Promise((resolveSleep) => setTimeout(resolveSleep, ms));
}

export function freePort() {
  return new Promise((resolvePort, reject) => {
    const probe = net.createServer();
    probe.on("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();
      probe.close(() => resolvePort(address.port));
    });
  });
}

async function waitHealth(baseUrl) {
  const deadline = Date.now() + 10000;
  let lastError = "service did not answer";
  while (Date.now() < deadline) {
    try {
      const response = await fetch(baseUrl + "/api/health");
      if (response.ok) return;
      lastError = "health status " + response.status;
    } catch (error) {
      lastError = error.message;
    }
    await sleep(75);
  }
  throw new Error("Server did not become healthy: " + lastError);
}

export async function startApp(appDir, options = {}) {
  const resolvedDir = resolve(appDir);
  const dataDir = mkdtempSync(join(tmpdir(), "wickroom-verifier-"));
  const env = {
    ...process.env,
    WICKROOM_DATA_DIR: dataDir,
    WICKROOM_HOST: "127.0.0.1"
  };
  if (options.omitTtlEnv) delete env.WICKROOM_HOLD_TTL_MS;
  else env.WICKROOM_HOLD_TTL_MS = String(options.ttlMs ?? 900000);
  const reset = spawnSync(process.execPath, [resolve(resolvedDir, "scripts/reset-db.mjs")], {
    cwd: resolvedDir,
    env,
    encoding: "utf8"
  });
  if (reset.status !== 0) {
    rmSync(dataDir, { recursive: true, force: true });
    throw new Error("Database reset failed: " + (reset.stderr || reset.stdout));
  }
  const port = options.port ?? await freePort();
  env.PORT = String(port);
  env.WICKROOM_HOST = "127.0.0.1";
  let stdout = "";
  let stderr = "";
  const child = spawn(process.execPath, [resolve(resolvedDir, "release/server/server.mjs")], {
    cwd: resolvedDir,
    env,
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true
  });
  child.stdout.on("data", (chunk) => { stdout += String(chunk); });
  child.stderr.on("data", (chunk) => { stderr += String(chunk); });

  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    await waitHealth(baseUrl);
  } catch (error) {
    child.kill();
    rmSync(dataDir, { recursive: true, force: true });
    throw new Error(`${error.message}\n${stderr}`);
  }

  return {
    appDir: resolvedDir,
    baseUrl,
    port,
    dataDir,
    logs: () => ({ stdout, stderr }),
    async stop() {
      if (!child.killed) child.kill();
      await sleep(120);
      try { rmSync(dataDir, { recursive: true, force: true }); } catch { /* best effort */ }
    }
  };
}

export async function api(baseUrl, path, init) {
  const response = await fetch(baseUrl + path, init);
  let payload = null;
  try { payload = await response.json(); } catch { payload = null; }
  return { status: response.status, payload };
}

export function post(baseUrl, path, body) {
  return api(baseUrl, path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
}
