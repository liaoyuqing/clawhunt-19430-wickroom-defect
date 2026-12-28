import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import net from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const appRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = mkdtempSync(join(tmpdir(), "wickroom-smoke-"));
let server;

function freePort() {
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
  const deadline = Date.now() + 8000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(baseUrl + "/api/health");
      if (response.ok) return;
    } catch {
      // service is still starting
    }
    await new Promise((resolveWait) => setTimeout(resolveWait, 80));
  }
  throw new Error("server did not become healthy");
}

async function api(baseUrl, path, init) {
  const response = await fetch(baseUrl + path, init);
  let payload = null;
  try { payload = await response.json(); } catch { payload = null; }
  return { status: response.status, payload };
}

function post(baseUrl, path, body) {
  return api(baseUrl, path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
}

try {
  const reset = spawnSync(process.execPath, [resolve(appRoot, "scripts/reset-db.mjs")], {
    cwd: appRoot,
    env: { ...process.env, WICKROOM_DATA_DIR: dataDir },
    encoding: "utf8"
  });
  assert.equal(reset.status, 0, reset.stderr || reset.stdout);

  const port = await freePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, [resolve(appRoot, "release/server/server.mjs")], {
    cwd: appRoot,
    env: { ...process.env, PORT: String(port), WICKROOM_HOST: "127.0.0.1", WICKROOM_DATA_DIR: dataDir, WICKROOM_HOLD_TTL_MS: "900000" },
    stdio: ["ignore", "pipe", "pipe"]
  });
  await waitHealth(baseUrl);

  const health = await api(baseUrl, "/api/health");
  assert.equal(health.status, 200);
  assert.equal(health.payload.ok, true);

  const rooms = await api(baseUrl, "/api/rooms");
  assert.equal(rooms.payload.rooms.length, 3);
  const readers = await api(baseUrl, "/api/readers");
  assert.equal(readers.payload.readers.length, 6);

  const initial = await api(baseUrl, "/api/availability?roomId=r-songfeng&readerId=u-lin");
  assert.equal(initial.status, 200);
  assert.equal(initial.payload.seats.length, 6);
  assert.equal(initial.payload.slots.length, 5);
  const seedCell = initial.payload.seats.find((seat) => seat.label === "A3").cells.find((cell) => cell.slotId === "s1");
  assert.equal(seedCell.status, "booked");

  const held = await post(baseUrl, "/api/holds", {
    readerId: "u-lin",
    seatId: "st-r1-a1",
    startAt: "2030-05-18T14:00:00.000Z",
    endAt: "2030-05-18T15:00:00.000Z"
  });
  assert.equal(held.status, 201, JSON.stringify(held.payload));
  const holdId = held.payload.hold.id;
  assert.equal(held.payload.hold.status, "pending");

  const confirmed = await post(baseUrl, `/api/holds/${holdId}/confirm`);
  assert.equal(confirmed.status, 200, JSON.stringify(confirmed.payload));
  assert.equal(confirmed.payload.booking.sourceHoldId, holdId);

  const bookings = await api(baseUrl, "/api/bookings?readerId=u-lin");
  assert.equal(bookings.payload.bookings.length, 1);
  assert.equal(bookings.payload.bookings[0].seatLabel, "A1");

  const afterConfirm = await api(baseUrl, "/api/availability?roomId=r-songfeng&readerId=u-lin");
  const bookedCell = afterConfirm.payload.seats.find((seat) => seat.id === "st-r1-a1").cells.find((cell) => cell.slotId === "s4");
  assert.equal(bookedCell.status, "booked");

  const heldAgain = await post(baseUrl, "/api/holds", {
    readerId: "u-lin",
    seatId: "st-r1-a2",
    startAt: "2030-05-18T14:00:00.000Z",
    endAt: "2030-05-18T15:00:00.000Z"
  });
  assert.equal(heldAgain.status, 201);
  const cancelled = await post(baseUrl, `/api/holds/${heldAgain.payload.hold.id}/cancel`);
  assert.equal(cancelled.status, 200);
  assert.equal(cancelled.payload.hold.status, "cancelled");

  const reheld = await post(baseUrl, "/api/holds", {
    readerId: "u-lin",
    seatId: "st-r1-a2",
    startAt: "2030-05-18T14:00:00.000Z",
    endAt: "2030-05-18T15:00:00.000Z"
  });
  assert.equal(reheld.status, 201);

  console.log("SMOKE PASS: 20 assertions across seed, query, hold, confirm, cancel and re-hold");
} finally {
  if (server && !server.killed) server.kill();
  try { rmSync(dataDir, { recursive: true, force: true }); } catch { /* temp directory cleanup */ }
}
