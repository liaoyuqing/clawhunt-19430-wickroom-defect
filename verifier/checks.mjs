import assert from "node:assert/strict";
import { api, post, sleep, startApp } from "./servers.mjs";
import { launchBrowser } from "./browser.mjs";

const HOUR = 60 * 60 * 1000;

function slot(startHour, endHour, minute = "00") {
  const hh = (n) => String(n).padStart(2, "0");
  return {
    startAt: `2030-05-18T${hh(startHour)}:${minute}:00.000Z`,
    endAt: `2030-05-18T${hh(endHour)}:${minute}:00.000Z`
  };
}

function holdBody(readerId, seatId, range) {
  return { readerId, seatId, ...range };
}

async function createHold(baseUrl, readerId, seatId, range) {
  const result = await post(baseUrl, "/api/holds", holdBody(readerId, seatId, range));
  assert.equal(result.status, 201, `expected 201 creating hold for ${seatId}, got ${result.status} ${JSON.stringify(result.payload)}`);
  return result.payload.hold;
}

async function confirmHold(baseUrl, holdId) {
  return post(baseUrl, `/api/holds/${holdId}/confirm`);
}

async function availability(baseUrl, roomId = "r-songfeng", readerId = "u-lin") {
  const result = await api(baseUrl, `/api/availability?roomId=${roomId}&readerId=${readerId}`);
  assert.equal(result.status, 200, `availability failed: ${result.status}`);
  return result.payload;
}

function cellFor(payload, seatLabel, slotId) {
  const seat = payload.seats.find((item) => item.label === seatLabel);
  assert.ok(seat, `seat ${seatLabel} missing`);
  const cell = seat.cells.find((item) => item.slotId === slotId);
  assert.ok(cell, `slot ${slotId} missing for ${seatLabel}`);
  return cell;
}

async function withPage(ctx, fn) {
  const browser = await ctx.getBrowser();
  const page = await browser.newPage();
  try {
    return await fn(page);
  } finally {
    await page.close();
  }
}

async function selectRoom(page, roomId) {
  await page.clickSelector(`[role="tab"][data-room-id="${roomId}"]`);
  await page.waitFor(`document.querySelector('[role=grid]')?.getAttribute('data-room-id') === '${roomId}'`, 4000, `room ${roomId} loaded`);
}

function expectError(result, status, code) {
  assert.equal(result.status, status, `expected ${status} ${code}, got ${result.status} ${JSON.stringify(result.payload)}`);
  assert.equal(result.payload?.error, code, `expected error enum ${code}, got ${JSON.stringify(result.payload)}`);
  assert.ok(typeof result.payload?.message === "string" && result.payload.message.length > 0, "error response must include a non-empty message");
  return result;
}

function expectErrorOneOf(result, status, codes) {
  assert.equal(result.status, status, `expected ${status}, got ${result.status} ${JSON.stringify(result.payload)}`);
  assert.ok(codes.includes(result.payload?.error), `expected one of ${codes.join("/")} in ${JSON.stringify(result.payload)}`);
  assert.ok(typeof result.payload?.message === "string" && result.payload.message.length > 0, "error response must include a non-empty message");
  return result;
}

const checks = [
  {
    id: "regression.seed-and-shape",
    family: "regression",
    suites: ["smoke", "contract"],
    async run(ctx) {
      const { baseUrl } = await ctx.getServerA();
      const health = await api(baseUrl, "/api/health");
      assert.equal(health.status, 200);
      assert.equal(health.payload.ok, true);
      assert.ok(typeof health.payload.seedVersion === "string" && health.payload.seedVersion.length > 0, "seedVersion must be a non-empty string");
      const rooms = await api(baseUrl, "/api/rooms");
      assert.equal(rooms.payload.rooms.length, 3);
      for (const room of rooms.payload.rooms) {
        assert.ok(typeof room.id === "string" && room.id.length > 0, "room id required");
        assert.ok(typeof room.name === "string" && room.name.length > 0, "room name required");
        assert.ok(typeof room.hint === "string", "room hint required");
      }
      const readers = await api(baseUrl, "/api/readers");
      assert.equal(readers.payload.readers.length, 6);
      for (const reader of readers.payload.readers) {
        assert.ok(typeof reader.id === "string" && reader.id.length > 0, "reader id required");
        assert.ok(typeof reader.name === "string" && reader.name.length > 0, "reader name required");
      }
      const room1 = await availability(baseUrl);
      assert.equal(room1.seats.length, 6);
      assert.equal(room1.slots.length, 5);
      assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(room1.room.date), "room.date must be an ISO calendar date");
      assert.equal(room1.room.id, "r-songfeng");
      assert.equal(room1.reader.id, "u-lin");
      assert.ok(!Number.isNaN(Date.parse(room1.serverNow)), "serverNow must be a parseable timestamp");
      for (const slot of room1.slots) {
        assert.ok(slot.id && slot.label && !Number.isNaN(Date.parse(slot.startAt)) && !Number.isNaN(Date.parse(slot.endAt)), "slot fields required");
      }
      let totalSeats = room1.seats.length;
      for (const roomId of ["r-dengxia", "r-jiubao"]) {
        const payload = await availability(baseUrl, roomId);
        totalSeats += payload.seats.length;
      }
      assert.equal(totalSeats, 18);
      assert.equal(cellFor(room1, "A3", "s1").status, "booked");
      const seedBookings = await api(baseUrl, "/api/bookings?readerId=u-mo");
      assert.equal(seedBookings.status, 200);
      const seed = seedBookings.payload.bookings.find((item) => item.id === "b-seed-a3-mo");
      assert.ok(seed, "the seeded booking b-seed-a3-mo must be visible in bookings");
      assert.equal(seed.seatId, "st-r1-a3");
      assert.equal(seed.startAt, "2030-05-18T09:00:00.000Z");
      assert.equal(seed.endAt, "2030-05-18T10:00:00.000Z");
      assert.equal(seed.seatLabel, "A3");
      assert.equal(seed.roomName, "松风阅览室");
    }
  },
  {
    id: "regression.hold-confirm-flow",
    family: "regression",
    suites: ["smoke", "contract"],
    async run(ctx) {
      const { baseUrl } = await ctx.getServerA();
      const range = slot(14, 15);
      const held = await post(baseUrl, "/api/holds", holdBody("u-lin", "st-r1-a1", range));
      assert.equal(held.status, 201);
      assert.equal(held.payload.hold.status, "pending");
      assert.ok(Date.parse(held.payload.hold.expiresAt) > Date.now());
      const confirmed = await confirmHold(baseUrl, held.payload.hold.id);
      assert.equal(confirmed.status, 200, JSON.stringify(confirmed.payload));
      assert.equal(confirmed.payload.booking.sourceHoldId, held.payload.hold.id);
      assert.equal(cellFor(await availability(baseUrl), "A1", "s4").status, "booked");
      const countBeforeDuplicate = (await api(baseUrl, "/api/bookings?readerId=u-lin")).payload.bookings
        .filter((item) => item.seatId === "st-r1-a1" && item.startAt === range.startAt).length;
      assert.equal(countBeforeDuplicate, 1);
      const duplicate = await confirmHold(baseUrl, held.payload.hold.id);
      assert.equal(duplicate.status, 409);
      assert.equal(duplicate.payload.error, "HOLD_NOT_PENDING");
      const bookings = await api(baseUrl, "/api/bookings?readerId=u-lin");
      const countAfterDuplicate = bookings.payload.bookings
        .filter((item) => item.seatId === "st-r1-a1" && item.startAt === range.startAt).length;
      assert.equal(countAfterDuplicate, countBeforeDuplicate, "duplicate confirmation must not add a booking");
      assert.ok(bookings.payload.bookings.some((item) => item.seatId === "st-r1-a1" && item.startAt === range.startAt));
    }
  },
  {
    id: "regression.cancel-and-rehold",
    family: "regression",
    suites: ["smoke", "contract"],
    async run(ctx) {
      const { baseUrl } = await ctx.getServerA();
      const range = slot(14, 15);
      const hold = await createHold(baseUrl, "u-lin", "st-r1-a2", range);
      assert.equal(cellFor(await availability(baseUrl), "A2", "s4").status, "pending");
      const cancelled = await post(baseUrl, `/api/holds/${hold.id}/cancel`);
      assert.equal(cancelled.status, 200);
      assert.equal(cancelled.payload.hold.status, "cancelled");
      assert.equal(cellFor(await availability(baseUrl), "A2", "s4").status, "available");
      const reheld = await post(baseUrl, "/api/holds", holdBody("u-lin", "st-r1-a2", range));
      assert.equal(reheld.status, 201, JSON.stringify(reheld.payload));
      assert.notEqual(reheld.payload.hold.id, hold.id);
    }
  },
  {
    id: "adjacency.confirmed-neighbor-allowed",
    family: "slot-adjacency",
    suites: ["repro", "contract"],
    async run(ctx) {
      const { baseUrl } = await ctx.getServerA();
      const firstRange = slot(9, 10);
      const first = await createHold(baseUrl, "u-lin", "st-r1-a1", firstRange);
      const confirmed = await confirmHold(baseUrl, first.id);
      assert.equal(confirmed.status, 200);
      const nextRange = slot(10, 11);
      const next = await post(baseUrl, "/api/holds", holdBody("u-lin", "st-r1-a1", nextRange));
      assert.equal(next.status, 201, `adjacent follow-on slot must be allowed, got ${next.status} ${JSON.stringify(next.payload)}`);

      const earlier = await createHold(baseUrl, "u-lin", "st-r1-a2", firstRange);
      const earlierConfirmed = await confirmHold(baseUrl, earlier.id);
      assert.equal(earlierConfirmed.status, 200);
      const previousRange = { startAt: "2030-05-18T08:30:00.000Z", endAt: "2030-05-18T09:00:00.000Z" };
      const previous = await post(baseUrl, "/api/holds", holdBody("u-lin", "st-r1-a2", previousRange));
      assert.equal(previous.status, 201, `leading adjacent slot must be allowed, got ${previous.status} ${JSON.stringify(previous.payload)}`);

      const pendingFirst = await createHold(baseUrl, "u-lin", "st-r1-a5", firstRange);
      assert.ok(pendingFirst.id);
      const afterPending = await post(baseUrl, "/api/holds", holdBody("u-lin", "st-r1-a5", nextRange));
      assert.equal(afterPending.status, 201, `pending hold must not block the adjacent following slot, got ${afterPending.status} ${JSON.stringify(afterPending.payload)}`);
    }
  },
  {
    id: "adjacency.partial-overlap-and-invalid-range",
    family: "slot-adjacency",
    suites: ["repro", "contract"],
    async run(ctx) {
      const { baseUrl } = await ctx.getServerA();
      const baseRange = slot(9, 10);
      const hold = await createHold(baseUrl, "u-lin", "st-r1-a4", baseRange);
      const overlap = await post(baseUrl, "/api/holds", holdBody("u-lin", "st-r1-a4", {
        startAt: "2030-05-18T09:30:00.000Z",
        endAt: "2030-05-18T10:30:00.000Z"
      }));
      assert.equal(overlap.status, 409, "positive overlap must be rejected");
      assert.equal(overlap.payload.error, "SLOT_CONFLICT");
      const earlierOverlap = await post(baseUrl, "/api/holds", holdBody("u-lin", "st-r1-a4", {
        startAt: "2030-05-18T08:30:00.000Z",
        endAt: "2030-05-18T09:30:00.000Z"
      }));
      assert.equal(earlierOverlap.status, 409);
      const holdsBeforeInvalid = (await api(baseUrl, "/api/holds?readerId=u-lin")).payload.holds.length;
      const bookingsBeforeInvalid = (await api(baseUrl, "/api/bookings?readerId=u-lin")).payload.bookings.length;

      for (const invalid of [
        { startAt: baseRange.startAt, endAt: baseRange.startAt },
        { startAt: baseRange.endAt, endAt: baseRange.startAt },
        { startAt: "not-a-timestamp", endAt: baseRange.endAt }
      ]) {
        const bad = await post(baseUrl, "/api/holds", holdBody("u-lin", "st-r1-a4", invalid));
        assert.equal(bad.status, 422, `invalid range must be 422: ${JSON.stringify(invalid)}`);
        assert.equal(bad.payload.error, "INVALID_RANGE");
      }
      const holds = await api(baseUrl, "/api/holds?readerId=u-lin");
      assert.equal(holds.payload.holds.length, holdsBeforeInvalid, "invalid requests must not create or remove hold rows");
      const bookingsAfterInvalid = await api(baseUrl, "/api/bookings?readerId=u-lin");
      assert.equal(bookingsAfterInvalid.payload.bookings.length, bookingsBeforeInvalid, "invalid requests must not create bookings");
      const persisted = holds.payload.holds.filter((item) => item.seatId === "st-r1-a4" && item.startAt === baseRange.startAt && item.status === "pending");
      assert.equal(persisted.length, 1, "rejected writes must not leave partial rows");
      assert.ok(hold.id);
    }
  },
  {
    id: "expiry.server-rejects-expired-confirm",
    family: "hold-expiry",
    suites: ["repro", "contract"],
    async run(ctx) {
      const { baseUrl } = await ctx.getServerB();
      const range = slot(14, 15);
      const hold = await createHold(baseUrl, "u-lin", "st-r1-a5", range);
      const before = await api(baseUrl, "/api/bookings?readerId=u-lin");
      await sleep(900);
      const expired = await confirmHold(baseUrl, hold.id);
      assert.equal(expired.status, 409, `expired hold must not confirm, got ${expired.status} ${JSON.stringify(expired.payload)}`);
      assert.equal(expired.payload.error, "HOLD_EXPIRED");
      const after = await api(baseUrl, "/api/bookings?readerId=u-lin");
      assert.equal(after.payload.bookings.length, before.payload.bookings.length, "expired confirm must not create a booking");
      assert.equal(cellFor(await availability(baseUrl), "A5", "s4").status, "available");
      const holds = await api(baseUrl, "/api/holds?readerId=u-lin");
      assert.equal(holds.payload.holds.find((item) => item.id === hold.id).status, "expired");
      const reheld = await post(baseUrl, "/api/holds", holdBody("u-lin", "st-r1-a5", range));
      assert.equal(reheld.status, 201, `expired hold must not keep blocking the slot: ${JSON.stringify(reheld.payload)}`);
    }
  },
  {
    id: "concurrency.parallel-holds-single-winner",
    family: "hold-concurrency",
    suites: ["repro", "contract"],
    async run(ctx) {
      const { baseUrl } = await ctx.getServerA();
      const range = slot(15, 16);
      const body = holdBody("u-lin", "st-r1-a6", range);
      const results = await Promise.all(Array.from({ length: 8 }, () => post(baseUrl, "/api/holds", body)));
      const created = results.filter((item) => item.status === 201);
      const conflicts = results.filter((item) => item.status === 409 && item.payload?.error === "SLOT_CONFLICT");
      assert.equal(created.length, 1, `exactly one concurrent hold must win, got statuses ${results.map((item) => item.status).join(",")}`);
      assert.equal(conflicts.length, 7, `all losing concurrent holds must be SLOT_CONFLICT, got ${conflicts.length}`);
      const holds = await api(baseUrl, "/api/holds?readerId=u-lin");
      const persisted = holds.payload.holds.filter((item) => item.seatId === "st-r1-a6" && item.startAt === range.startAt && item.status === "pending");
      assert.equal(persisted.length, 1, "only one pending hold row may exist after the race");
    }
  },
  {
    id: "concurrency.parallel-confirm-single-booking",
    family: "confirm-concurrency",
    suites: ["contract", "repro"],
    async run(ctx) {
      const { baseUrl } = await ctx.getServerA();
      const range = slot(11, 12);
      const hold = await createHold(baseUrl, "u-lin", "st-r2-b3", range);
      const results = await Promise.all([confirmHold(baseUrl, hold.id), confirmHold(baseUrl, hold.id)]);
      const statuses = results.map((item) => item.status).sort((a, b) => a - b);
      assert.deepEqual(statuses, [200, 409], `parallel confirms must yield one 200 and one 409, got ${statuses.join(",")}`);
      const conflict = results.find((item) => item.status === 409);
      assert.equal(conflict.payload.error, "HOLD_NOT_PENDING");
      const bookings = await api(baseUrl, "/api/bookings?readerId=u-lin");
      const duplicates = bookings.payload.bookings.filter((item) => item.seatId === "st-r2-b3" && item.startAt === range.startAt);
      assert.equal(duplicates.length, 1, "only one booking may be created by parallel confirms");
    }
  },
  {
    id: "contract.api-validation-errors",
    family: "validation",
    suites: ["contract"],
    async run(ctx) {
      const { baseUrl } = await ctx.getServerA();
      const rooms = await api(baseUrl, "/api/rooms");
      assert.equal(rooms.status, 200);
      assert.equal(rooms.payload.rooms.length, 3);
      const readers = await api(baseUrl, "/api/readers");
      assert.equal(readers.status, 200);
      assert.equal(readers.payload.readers.length, 6);
      const initial = await availability(baseUrl);
      assert.ok(initial.room?.id && initial.reader?.id && !Number.isNaN(Date.parse(initial.serverNow)), "availability must expose room, reader and serverNow");
      expectError(await api(baseUrl, "/api/availability?roomId=r-missing&readerId=u-lin"), 404, "ROOM_NOT_FOUND");
      expectError(await api(baseUrl, "/api/availability?roomId=r-songfeng&readerId=u-missing"), 404, "READER_NOT_FOUND");
      expectError(await confirmHold(baseUrl, "h-missing"), 404, "HOLD_NOT_FOUND");
      expectError(await post(baseUrl, "/api/holds/h-missing/cancel"), 404, "HOLD_NOT_FOUND");

      const holdsBefore = await api(baseUrl, "/api/holds?readerId=u-lin");
      const bookingsBefore = await api(baseUrl, "/api/bookings?readerId=u-lin");
      assert.ok(Array.isArray(holdsBefore.payload.holds));
      assert.ok(Array.isArray(bookingsBefore.payload.bookings));
      for (const item of holdsBefore.payload.holds) {
        assert.ok(item.id && typeof item.status === "string" && !Number.isNaN(Date.parse(item.expiresAt)), "hold rows need id, status and expiresAt");
      }
      for (const item of bookingsBefore.payload.bookings) {
        assert.ok(item.id && item.seatId && item.roomName && item.seatLabel, "booking rows need seat and room labels");
      }
      const holdCountBefore = holdsBefore.payload.holds.length;
      const bookingCountBefore = bookingsBefore.payload.bookings.length;

      expectErrorOneOf(
        await post(baseUrl, "/api/holds", { readerId: "u-lin", seatId: "st-r3-c1" }),
        422,
        ["INVALID_RANGE", "INVALID_BODY"]
      );
      expectError(
        await post(baseUrl, "/api/holds", { seatId: "st-r3-c1", startAt: "2030-05-18T10:00:00.000Z", endAt: "2030-05-18T11:00:00.000Z" }),
        422,
        "INVALID_BODY"
      );
      expectError(
        await post(baseUrl, "/api/holds", { readerId: "u-lin", startAt: "2030-05-18T10:00:00.000Z", endAt: "2030-05-18T11:00:00.000Z" }),
        422,
        "INVALID_BODY"
      );
      const badJson = await api(baseUrl, "/api/holds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{"
      });
      expectError(badJson, 400, "INVALID_JSON");
      expectError(
        await post(baseUrl, "/api/holds", { readerId: "u-missing", seatId: "st-r3-c1", startAt: "2030-05-18T10:00:00.000Z", endAt: "2030-05-18T11:00:00.000Z" }),
        404,
        "READER_NOT_FOUND"
      );
      expectError(
        await post(baseUrl, "/api/holds", { readerId: "u-lin", seatId: "st-missing", startAt: "2030-05-18T10:00:00.000Z", endAt: "2030-05-18T11:00:00.000Z" }),
        404,
        "SEAT_NOT_FOUND"
      );
      const holdsAfterInvalid = await api(baseUrl, "/api/holds?readerId=u-lin");
      const bookingsAfterInvalid = await api(baseUrl, "/api/bookings?readerId=u-lin");
      assert.equal(holdsAfterInvalid.payload.holds.length, holdCountBefore, "rejected body/JSON/404 requests must not add holds");
      assert.equal(bookingsAfterInvalid.payload.bookings.length, bookingCountBefore, "rejected requests must not add bookings");

      const offsetRange = { startAt: "2030-05-18T18:00:00+08:00", endAt: "2030-05-18T19:00:00+08:00" };
      const created = await createHold(baseUrl, "u-lin", "st-r3-c1", offsetRange);
      assert.equal(created.startAt, "2030-05-18T10:00:00.000Z", "offset ISO start must normalize to UTC");
      assert.equal(created.endAt, "2030-05-18T11:00:00.000Z", "offset ISO end must normalize to UTC");
      const mine = await availability(baseUrl, "r-jiubao", "u-lin");
      const mineCell = cellFor(mine, "C1", "s2");
      assert.equal(mineCell.status, "pending");
      assert.equal(mineCell.holdId, created.id);
      assert.ok(mineCell.expiresAt && !Number.isNaN(Date.parse(mineCell.expiresAt)), "pending cells must expose expiresAt");
      const other = await availability(baseUrl, "r-jiubao", "u-qi");
      assert.equal(cellFor(other, "C1", "s2").status, "held", "another reader must see held, not pending");
      const confirmed = await confirmHold(baseUrl, created.id);
      assert.equal(confirmed.status, 200, JSON.stringify(confirmed.payload));
      expectError(await post(baseUrl, `/api/holds/${created.id}/cancel`), 409, "HOLD_NOT_PENDING");

      const defaultServer = await ctx.getServerDefault();
      const defaultHold = await createHold(defaultServer.baseUrl, "u-tang", "st-r3-c4", { startAt: "2030-05-18T09:00:00.000Z", endAt: "2030-05-18T10:00:00.000Z" });
      const ttl = Date.parse(defaultHold.expiresAt) - Date.parse(defaultHold.createdAt);
      assert.ok(ttl >= 899000 && ttl <= 901000, `default hold TTL should be about 900000ms, got ${ttl}`);
    }
  },
  {
    id: "ui.dialog-accessibility-and-confirm",
    family: "ui-interaction",
    suites: ["contract"],
    async run(ctx) {
      const { baseUrl } = await ctx.getServerA();
      await withPage(ctx, async (page) => {
        await page.goto(baseUrl + "/");
        assert.equal(await page.eval("document.querySelectorAll('[role=tab]').length"), 3);
        assert.equal(await page.eval("document.querySelectorAll('[role=grid] button[data-seat]').length"), 30);
        const gridShape = await page.eval(`(() => ({ rows: document.querySelectorAll('[role=grid] [role=row]').length, headers: Array.from(document.querySelectorAll('[role=grid] [role=columnheader]')).map((el) => (el.textContent || '').trim()) }))()`);
        assert.equal(gridShape.rows, 7, "grid must have one header row and six seat rows");
        assert.equal(gridShape.headers.length, 6, "grid must have a seat column plus five time columns");
        assert.ok(gridShape.headers[0].includes("座位"), "first header must be the seat column");
        const seedButton = await page.eval(`(() => { const el = document.querySelector('button[data-seat="A3"][data-slot="s1"]'); return el ? { label: el.getAttribute('aria-label'), disabled: el.disabled, state: el.getAttribute('data-state') } : null; })()`);
        assert.deepEqual(seedButton, { label: "A3 09:00–10:00 已约", disabled: true, state: "booked" });

        await selectRoom(page, "r-dengxia");
        await page.clickButton({ ariaStarts: "B4 ", ariaIncludes: "14:00–15:00", ariaEnds: " 留座" });
        await page.waitFor("document.querySelector('[role=dialog]')", 5000, "hold dialog");
        const dialog = await page.dialogInfo();
        assert.equal(dialog.role, "dialog");
        assert.equal(dialog.modal, "true");
        assert.equal(dialog.label, "确认留座");
        const dialogButtons = await page.eval(`Array.from(document.querySelectorAll('[role="dialog"] button')).map((el) => (el.textContent || '').replace(/\\s+/g, ' ').trim())`);
        assert.deepEqual(dialogButtons, ["确认留座", "取消暂留", "关闭"], "dialog must expose the three action buttons");
        await page.waitFor("document.activeElement?.tagName === 'BUTTON' && document.activeElement?.closest('[role=dialog]') && document.activeElement?.textContent?.includes('确认留座')", 2000, "confirm button focus");
        await page.clickButton({ text: "确认留座", withinDialog: true });
        await page.waitForGone("document.querySelector('[role=dialog]')", 5000, "dialog close after confirm");
        const confirmedNotice = await page.notice();
        assert.equal(confirmedNotice.role, "status");
        assert.ok(confirmedNotice.text.includes("已确认"));
        await page.waitFor("document.activeElement?.getAttribute('role') === 'tab' && document.activeElement?.getAttribute('data-room-id') === 'r-dengxia'", 3000, "focus returns to active room tab");
        await page.waitFor("document.querySelector('button[data-seat=\"B4\"][data-slot=\"s4\"]')?.getAttribute('data-state') === 'booked'", 5000, "booked cell");
        const cell = await page.eval(`(() => { const el = document.querySelector('button[data-seat="B4"][data-slot="s4"]'); return { label: el.getAttribute('aria-label'), disabled: el.disabled }; })()`);
        assert.deepEqual(cell, { label: "B4 14:00–15:00 已约", disabled: true });
        await page.waitFor("document.querySelector('[aria-labelledby=\"history-heading\"]')?.innerText.includes('B4')", 4000, "history record");
      });
    }
  },
  {
    id: "ui-focus.tab-stays-inside-modal",
    family: "ui-focus",
    suites: ["repro", "contract"],
    async run(ctx) {
      const { baseUrl } = await ctx.getServerA();
      await withPage(ctx, async (page) => {
        await page.goto(baseUrl + "/");
        await selectRoom(page, "r-dengxia");
        await page.clickButton({ ariaStarts: "B1 ", ariaIncludes: "14:00–15:00", ariaEnds: " 留座" });
        await page.waitFor("document.querySelector('[role=dialog]')", 5000, "hold dialog");
        await page.waitFor("document.activeElement?.tagName === 'BUTTON' && document.activeElement?.closest('[role=dialog]')", 2000, "initial dialog button focus");
        const seen = new Set();
        const before = await page.activeElement();
        seen.add(before.text);
        for (let index = 0; index < 4; index += 1) {
          await page.press("Tab");
          const active = await page.activeElement();
          assert.equal(active.insideDialog, true, `Tab ${index + 1} escaped the modal: ${JSON.stringify(active)}`);
          assert.equal(active.tag, "BUTTON", `Tab ${index + 1} must land on a dialog button: ${JSON.stringify(active)}`);
          seen.add(active.text);
        }
        assert.deepEqual(Array.from(seen).sort(), ["关闭", "取消暂留", "确认留座"].sort(), "forward Tab must cycle through all three dialog actions");
        for (let index = 0; index < 2; index += 1) {
          await page.press("Tab", { shiftKey: true });
          const active = await page.activeElement();
          assert.equal(active.insideDialog, true, `Shift+Tab ${index + 1} escaped the modal: ${JSON.stringify(active)}`);
          assert.equal(active.tag, "BUTTON", `Shift+Tab ${index + 1} must land on a dialog button: ${JSON.stringify(active)}`);
        }
      });
    }
  },
  {
    id: "ui-focus.escape-returns-to-trigger",
    family: "ui-focus",
    suites: ["repro", "contract"],
    async run(ctx) {
      const { baseUrl } = await ctx.getServerA();
      await withPage(ctx, async (page) => {
        await page.goto(baseUrl + "/");
        await selectRoom(page, "r-dengxia");
        await page.clickButton({ ariaStarts: "B5 ", ariaIncludes: "14:00–15:00", ariaEnds: " 留座" });
        await page.waitFor("document.querySelector('[role=dialog]')", 5000, "hold dialog");
        await page.waitFor("document.activeElement?.closest('[role=dialog]')", 2000, "initial dialog focus");
        await page.press("Escape");
        await page.waitForGone("document.querySelector('[role=dialog]')", 4000, "dialog close with Escape");
        await sleep(100);
        const active = await page.activeElement();
        assert.equal(active.tag, "BUTTON", `focus must return to the cell action, got ${JSON.stringify(active)}`);
        assert.equal(active.seat, "B5");
        assert.equal(active.slot, "s4");
        assert.equal(active.state, "pending");
        assert.ok(active.ariaLabel?.endsWith("待确认"), "focused cell action must remain the trigger for the pending hold");
      });
    }
  },
  {
    id: "ui-race.latest-room-selection-wins",
    family: "ui-stale-response",
    suites: ["repro", "contract"],
    async run(ctx) {
      const { baseUrl } = await ctx.getServerA();
      await withPage(ctx, async (page) => {
        await page.goto(baseUrl + "/");
        await page.waitFor("document.querySelector('[role=grid]')?.getAttribute('data-room-id') === 'r-songfeng'", 4000, "initial room");
        await page.delayRequests("roomId=r-dengxia", 650);
        await page.clickSelector('[role="tab"][data-room-id="r-dengxia"]');
        await sleep(40);
        await page.clickSelector('[role="tab"][data-room-id="r-songfeng"]');
        await page.waitFor("document.querySelector('[role=grid]')?.getAttribute('data-room-id') === 'r-songfeng'", 3500, "latest room rendered");
        await sleep(850);
        assert.ok(page.delayedRequestCount >= 1, "the old room request must have been delayed at the network layer");
        const finalState = await page.eval(`(() => ({ gridRoom: document.querySelector('[role=grid]')?.getAttribute('data-room-id') || null, heading: document.getElementById('room-heading')?.textContent || '', selectedTab: document.querySelector('[role=tab][aria-selected="true"]')?.getAttribute('data-room-id') || null }))()`);
        assert.equal(finalState.gridRoom, "r-songfeng", `late response overwrote latest room: ${JSON.stringify(finalState)}`);
        assert.equal(finalState.heading, "松风阅览室");
        assert.equal(finalState.selectedTab, "r-songfeng");
      });
    }
  },
  {
    id: "ui-expiry.server-error-alert-and-focus",
    family: "hold-expiry",
    suites: ["contract"],
    async run(ctx) {
      const { baseUrl } = await ctx.getServerB();
      await withPage(ctx, async (page) => {
        await page.goto(baseUrl + "/");
        await selectRoom(page, "r-dengxia");
        await page.clickButton({ ariaStarts: "B2 ", ariaIncludes: "14:00–15:00", ariaEnds: " 留座" });
        await page.waitFor("document.querySelector('[role=dialog]')", 5000, "hold dialog");
        await page.waitFor("document.activeElement?.tagName === 'BUTTON' && document.activeElement?.textContent?.includes('确认留座')", 2000, "confirm focus");
        await sleep(950);
        await page.waitFor("document.querySelector('[role=dialog]')?.innerText.includes('已过期')", 2000, "expired countdown");
        await page.clickButton({ text: "确认留座", withinDialog: true });
        await page.waitForGone("document.querySelector('[role=dialog]')", 5000, "expired dialog closes");
        const alert = await page.notice();
        assert.ok(alert, "expired confirmation must expose an alert notice");
        assert.equal(alert.role, "alert");
        assert.ok(alert.text.includes("已过期"), `alert should explain expiry, got: ${alert.text}`);
        await page.waitFor("document.querySelector('[role=dialog]') === null && document.activeElement?.getAttribute('data-seat') === 'B2'", 3000, "focus restored after expiry");
        const active = await page.activeElement();
        assert.equal(active.seat, "B2");
        assert.equal(active.slot, "s4");
        assert.equal(active.state, "available");
        assert.ok(active.ariaLabel?.endsWith("留座"), "focus should land on the refreshed seat action");
      });
    }
  },
  {
    id: "ui.cancel-close-and-rehold",
    family: "ui-focus",
    suites: ["contract"],
    async run(ctx) {
      const { baseUrl } = await ctx.getServerA();
      await withPage(ctx, async (page) => {
        await page.goto(baseUrl + "/");
        await selectRoom(page, "r-dengxia");
        await page.clickButton({ ariaStarts: "B6 ", ariaIncludes: "14:00–15:00", ariaEnds: " 留座" });
        await page.waitFor("document.querySelector('[role=dialog]')", 5000, "hold dialog");
        await page.clickButton({ text: "取消暂留", withinDialog: true });
        await page.waitForGone("document.querySelector('[role=dialog]')", 5000, "dialog closes after cancel");
        const cancelNotice = await page.notice();
        assert.equal(cancelNotice.role, "status");
        assert.ok(cancelNotice.text.includes("取消") && cancelNotice.text.includes("留座"), `cancel notice should mention releasing the slot, got: ${cancelNotice.text}`);
        await page.waitFor("document.querySelector('button[data-seat=\"B6\"][data-slot=\"s4\"]')?.getAttribute('data-state') === 'available'", 4000, "cell released after cancel");
        await page.waitFor("document.activeElement?.getAttribute('data-seat') === 'B6' && document.activeElement?.getAttribute('data-slot') === 's4'", 3000, "focus returns after cancel");
        let active = await page.activeElement();
        assert.equal(active.state, "available");
        assert.ok(active.ariaLabel?.endsWith("留座"));

        await page.clickButton({ ariaStarts: "B6 ", ariaIncludes: "14:00–15:00", ariaEnds: " 留座" });
        await page.waitFor("document.querySelector('[role=dialog]')", 5000, "rehold dialog");
        await page.clickButton({ text: "关闭", withinDialog: true });
        await page.waitForGone("document.querySelector('[role=dialog]')", 5000, "dialog closes with close button");
        await page.waitFor("document.activeElement?.getAttribute('data-seat') === 'B6' && document.activeElement?.getAttribute('data-slot') === 's4'", 3000, "focus returns after close button");
        active = await page.activeElement();
        assert.equal(active.tag, "BUTTON");
        assert.equal(active.state, "pending");
        assert.ok(active.ariaLabel?.endsWith("待确认"));
      });
    }
  }
];

export async function runChecks(appDir, options = {}) {
  const suite = options.suite || "contract";
  const selected = checks.filter((item) => item.suites.includes(suite));
  const state = {
    appDir,
    serverA: null,
    serverB: null,
    serverD: null,
    browser: null,
    serverAError: null,
    serverBError: null,
    serverDError: null,
    browserError: null
  };

  async function getOrStart(kind) {
    if (kind === "A") {
      if (state.serverA) return state.serverA;
      if (state.serverAError) throw state.serverAError;
      try {
        state.serverA = await startApp(appDir, { ttlMs: 900000 });
        return state.serverA;
      } catch (error) {
        state.serverAError = error;
        throw error;
      }
    }
    if (kind === "D") {
      if (state.serverD) return state.serverD;
      if (state.serverDError) throw state.serverDError;
      try {
        state.serverD = await startApp(appDir, { omitTtlEnv: true });
        return state.serverD;
      } catch (error) {
        state.serverDError = error;
        throw error;
      }
    }
    if (state.serverB) return state.serverB;
    if (state.serverBError) throw state.serverBError;
    try {
      state.serverB = await startApp(appDir, { ttlMs: 650 });
      return state.serverB;
    } catch (error) {
      state.serverBError = error;
      throw error;
    }
  }

  const ctx = {
    appDir,
    getServerA: () => getOrStart("A"),
    getServerB: () => getOrStart("B"),
    getServerDefault: () => getOrStart("D"),
    async getBrowser() {
      if (state.browser) return state.browser;
      if (state.browserError) throw state.browserError;
      try {
        state.browser = await launchBrowser();
        return state.browser;
      } catch (error) {
        state.browserError = error;
        throw error;
      }
    }
  };

  const results = [];
  try {
    for (const check of selected) {
      const startedAt = Date.now();
      let passed = true;
      let detail = "ok";
      try {
        await check.run(ctx);
      } catch (error) {
        passed = false;
        detail = String(error?.message || error).split("\n").slice(0, 12).join("\n");
      }
      const result = {
        id: check.id,
        family: check.family,
        passed,
        detail,
        durationMs: Date.now() - startedAt
      };
      results.push(result);
      if (options.onProgress) options.onProgress(result);
    }
  } finally {
    try { if (state.browser) await state.browser.close(); } catch { /* best effort */ }
    try { if (state.serverA) await state.serverA.stop(); } catch { /* best effort */ }
    try { if (state.serverB) await state.serverB.stop(); } catch { /* best effort */ }
    try { if (state.serverD) await state.serverD.stop(); } catch { /* best effort */ }
  }

  const failed = results.filter((item) => !item.passed);
  return {
    appDir,
    suite,
    passed: failed.length === 0,
    checkCount: results.length,
    passedCount: results.length - failed.length,
    results
  };
}

export const knownChecks = checks.map((item) => ({ id: item.id, family: item.family, suites: item.suites }));
