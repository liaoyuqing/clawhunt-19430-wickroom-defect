import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitUntil(fn, timeoutMs, label) {
  const deadline = Date.now() + timeoutMs;
  let lastError = null;
  while (Date.now() < deadline) {
    try {
      const value = await fn();
      if (value) return value;
    } catch (error) {
      lastError = error;
    }
    await sleep(50);
  }
  throw new Error(`Timed out waiting for ${label}${lastError ? ": " + lastError.message : ""}`);
}

function findBrowserExecutable() {
  const candidates = [
    process.env.WICKROOM_BROWSER,
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  throw new Error("No Chromium-family browser found. Set WICKROOM_BROWSER to an installed Edge or Chrome executable.");
}

export async function launchBrowser() {
  const executable = findBrowserExecutable();
  const profileDir = mkdtempSync(join(tmpdir(), "wickroom-browser-"));
  const child = spawn(executable, [
    "--headless=new",
    "--disable-gpu",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-extensions",
    "--disable-background-networking",
    "--disable-component-update",
    "--disable-sync",
    "--disable-features=Translate,MediaRouter",
    "--metrics-recording-only",
    "--mute-audio",
    "--no-proxy-server",
    "--remote-debugging-address=127.0.0.1",
    "--remote-debugging-port=0",
    `--user-data-dir=${profileDir}`,
    "--window-size=1280,900",
    "about:blank"
  ], { stdio: ["ignore", "ignore", "pipe"], windowsHide: true });

  let stderr = "";
  child.stderr.on("data", (chunk) => {
    stderr += String(chunk);
    if (stderr.length > 6000) stderr = stderr.slice(-6000);
  });

  try {
    const portFile = join(profileDir, "DevToolsActivePort");
    const portData = await waitUntil(() => {
      try {
        const text = readFileSync(portFile, "utf8");
        const lines = text.split(/\r?\n/).filter(Boolean);
        if (lines.length >= 2 && Number(lines[0]) > 0) return lines;
      } catch {
        // The browser may still be creating or writing the file.
      }
      return null;
    }, 12000, "browser debugging port");
    const port = Number(portData[0]);
    if (!Number.isFinite(port) || port <= 0) throw new Error("Browser returned an invalid debugging port.");

    let nextId = 1;
    const pending = new Map();
    const sessionListeners = new Map();
    const browserSocket = new WebSocket(`ws://127.0.0.1:${port}${portData[1]}`);
    await new Promise((resolve, reject) => {
      browserSocket.addEventListener("open", resolve, { once: true });
      browserSocket.addEventListener("error", () => reject(new Error("Browser control socket failed to open.")), { once: true });
    });
    browserSocket.addEventListener("message", (event) => {
      const message = JSON.parse(String(event.data));
      if (!message.id) {
        if (message.sessionId && sessionListeners.has(message.sessionId)) {
          for (const listener of Array.from(sessionListeners.get(message.sessionId))) listener(message);
        }
        return;
      }
      const entry = pending.get(message.id);
      if (!entry) return;
      pending.delete(message.id);
      if (message.error) entry.reject(new Error(`${entry.method}: ${message.error.message}`));
      else entry.resolve(message.result);
    });

    const browserSend = (method, params = {}, sessionId = undefined) => new Promise((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { resolve, reject, method });
      const message = { id, method, params };
      if (sessionId) message.sessionId = sessionId;
      browserSocket.send(JSON.stringify(message));
    });

    return {
      port,
      stderr: () => stderr,
      async newPage() {
        const created = await browserSend("Target.createTarget", { url: "about:blank" });
        const attached = await browserSend("Target.attachToTarget", { targetId: created.targetId, flatten: true });
        const sessionId = attached.sessionId;
        const page = new BrowserPage(browserSend, sessionId, sessionListeners);
        await page.initialize();
        page.targetId = created.targetId;
        return page;
      },
      async close() {
        try { await browserSend("Browser.close"); } catch { /* browser may already be closing */ }
        try { browserSocket.close(); } catch { /* socket already closed */ }
        await sleep(150);
        if (process.platform === "win32" && child.pid) {
          spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
        } else {
          child.kill("SIGKILL");
        }
        try { rmSync(profileDir, { recursive: true, force: true }); } catch { /* profile cleanup is best effort */ }
      }
    };
  } catch (error) {
    if (process.platform === "win32" && child.pid) {
      spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    } else {
      child.kill("SIGKILL");
    }
    try { rmSync(profileDir, { recursive: true, force: true }); } catch { /* best effort */ }
    throw new Error(`${error.message}\n${stderr}`);
  }
}

class BrowserPage {
  constructor(browserSend, sessionId, sessionListeners) {
    this.browserSend = browserSend;
    this.sessionId = sessionId;
    this.sessionListeners = sessionListeners;
    this.nextId = 1;
    this.pending = new Map();
    this.socket = null;
    this.fetchDelay = null;
    this.fetchTimers = new Set();
    this.delayedRequestCount = 0;
    this.eventHandler = (message) => {
      if (message.method === "Fetch.requestPaused") this.handlePausedRequest(message.params);
    };
    if (!sessionListeners.has(sessionId)) sessionListeners.set(sessionId, new Set());
    sessionListeners.get(sessionId).add(this.eventHandler);
  }

  handlePausedRequest(params) {
    const shouldDelay = this.fetchDelay && params.request?.url?.includes(this.fetchDelay.urlPart);
    if (!shouldDelay) {
      void this.send("Fetch.continueRequest", { requestId: params.requestId }).catch(() => {});
      return;
    }
    this.delayedRequestCount += 1;
    const timer = setTimeout(() => {
      this.fetchTimers.delete(timer);
      void this.send("Fetch.continueRequest", { requestId: params.requestId }).catch(() => {});
    }, this.fetchDelay.delayMs);
    this.fetchTimers.add(timer);
  }

  async delayRequests(urlPart, delayMs) {
    this.fetchDelay = { urlPart, delayMs };
    this.delayedRequestCount = 0;
    await this.send("Fetch.enable", {
      patterns: [{ urlPattern: "*" + urlPart + "*", requestStage: "Request" }]
    });
  }

  async initialize() {
    // Use the browser-level session for flattened protocol traffic.
    const original = this.browserSend;
    this.send = (method, params = {}) => original(method, params, this.sessionId);
    await this.send("Page.enable");
    await this.send("Runtime.enable");
    await this.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  }

  async eval(expression) {
    const result = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true
    });
    if (result.exceptionDetails) {
      const detail = result.exceptionDetails.exception?.description || result.exceptionDetails.text || "evaluation failed";
      throw new Error(`Page evaluation failed: ${detail}`);
    }
    return result.result?.value;
  }

  async waitFor(expression, timeoutMs = 7000, label = expression) {
    return waitUntil(async () => Boolean(await this.eval(`Boolean(${expression})`)), timeoutMs, label);
  }

  async waitForGone(expression, timeoutMs = 7000, label = expression) {
    return waitUntil(async () => !(await this.eval(`Boolean(${expression})`)), timeoutMs, label);
  }

  async goto(url) {
    await this.send("Page.navigate", { url });
    await this.waitFor("document.readyState === 'complete'", 8000, "document ready");
    await this.waitFor("document.querySelector('[data-app-ready=\"true\"]')", 9000, "application ready");
  }

  async reloadReady() {
    await this.send("Page.reload", { ignoreCache: true });
    await this.waitFor("document.readyState === 'complete'", 8000, "reload complete");
    await this.waitFor("document.querySelector('[data-app-ready=\"true\"]')", 9000, "application ready after reload");
  }

  async clickButton(match) {
    const m = {
      text: null,
      ariaIncludes: null,
      ariaStarts: null,
      ariaEnds: null,
      withinDialog: false,
      selector: null,
      ...match
    };
    const result = await this.eval(`(() => {
      const m = ${JSON.stringify(m)};
      const scope = m.withinDialog ? document.querySelector('[role="dialog"]') : document;
      if (!scope) return { ok: false, reason: 'scope missing' };
      let candidates;
      if (m.selector) candidates = Array.from(scope.querySelectorAll(m.selector));
      else candidates = Array.from(scope.querySelectorAll('button'));
      const norm = (value) => (value || '').replace(/\\s+/g, ' ').trim();
      const button = candidates.find((el) => {
        const text = norm(el.textContent);
        const aria = norm(el.getAttribute('aria-label'));
        if (m.text !== null && text !== m.text) return false;
        if (m.ariaIncludes !== null && !aria.includes(m.ariaIncludes)) return false;
        if (m.ariaStarts !== null && !aria.startsWith(m.ariaStarts)) return false;
        if (m.ariaEnds !== null && !aria.endsWith(m.ariaEnds)) return false;
        return true;
      });
      if (!button) return { ok: false, reason: 'button not found', buttons: candidates.map((el) => ({ text: norm(el.textContent), aria: norm(el.getAttribute('aria-label')), disabled: el.disabled })) };
      if (button.disabled) return { ok: false, reason: 'button disabled', text: norm(button.textContent) };
      button.click();
      return { ok: true, text: norm(button.textContent), aria: norm(button.getAttribute('aria-label')) };
    })()`);
    if (!result?.ok) throw new Error(`Could not click button ${JSON.stringify(m)}: ${JSON.stringify(result)}`);
    return result;
  }

  async clickSelector(selector) {
    const result = await this.eval(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return { ok: false, reason: 'selector missing' };
      if (el.disabled) return { ok: false, reason: 'disabled' };
      el.click();
      return { ok: true };
    })()`);
    if (!result?.ok) throw new Error(`Could not click ${selector}: ${JSON.stringify(result)}`);
  }

  async press(key, options = {}) {
    const codes = { Escape: 27, Tab: 9, Enter: 13 };
    const virtualKey = codes[key];
    if (!virtualKey) throw new Error("Unsupported key: " + key);
    const modifiers = options.shiftKey ? 8 : 0;
    const common = { key, code: key, windowsVirtualKeyCode: virtualKey, nativeVirtualKeyCode: virtualKey, modifiers };
    if (options.shiftKey) {
      await this.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Shift", code: "ShiftLeft", windowsVirtualKeyCode: 16, nativeVirtualKeyCode: 16, modifiers: 8 });
    }
    await this.send("Input.dispatchKeyEvent", { type: "keyDown", ...common });
    await this.send("Input.dispatchKeyEvent", { type: "keyUp", ...common });
    if (options.shiftKey) {
      await this.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Shift", code: "ShiftLeft", windowsVirtualKeyCode: 16, nativeVirtualKeyCode: 16, modifiers: 0 });
    }
  }

  async activeElement() {
    return this.eval(`(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return { tag: el ? el.tagName : null, body: true, insideDialog: false };
      return {
        tag: el.tagName,
        body: false,
        text: (el.textContent || '').replace(/\\s+/g, ' ').trim(),
        ariaLabel: el.getAttribute('aria-label'),
        seat: el.getAttribute('data-seat'),
        slot: el.getAttribute('data-slot'),
        state: el.getAttribute('data-state'),
        insideDialog: Boolean(el.closest('[role="dialog"]')),
        dialog: Boolean(document.querySelector('[role="dialog"]'))
      };
    })()`);
  }

  async dialogInfo() {
    return this.eval(`(() => {
      const dialog = document.querySelector('[role="dialog"]');
      if (!dialog) return null;
      const labelId = dialog.getAttribute('aria-labelledby');
      return {
        role: dialog.getAttribute('role'),
        modal: dialog.getAttribute('aria-modal'),
        label: labelId ? (document.getElementById(labelId)?.textContent || '') : '',
        text: (dialog.textContent || '').replace(/\\s+/g, ' ').trim()
      };
    })()`);
  }

  async bodyText() {
    return this.eval("document.body.innerText");
  }

  async notice() {
    return this.eval(`(() => {
      const all = Array.from(document.querySelectorAll('[role="alert"], [role="status"]'))
        .filter((node) => (node.textContent || '').trim().length > 0 && !node.textContent.includes('正在'));
      const el = all.find((node) => node.getAttribute('role') === 'alert') || all[all.length - 1];
      return el ? { role: el.getAttribute('role'), text: (el.textContent || '').replace(/\\s+/g, ' ').trim() } : null;
    })()`);
  }

  async close() {
    for (const timer of this.fetchTimers) clearTimeout(timer);
    this.fetchTimers.clear();
    this.sessionListeners.get(this.sessionId)?.delete(this.eventHandler);
    try {
      if (this.targetId) await this.browserSend("Target.closeTarget", { targetId: this.targetId });
    } catch { /* target may already be gone */ }
  }
}
