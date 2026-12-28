// Alternative implementation: occupancy interval table, EXCLUSIVE transactions and request sequencing on the client.
import express from "express";
import type { NextFunction, Request, Response } from "express";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { DatabaseSync } from "node:sqlite";
import { openDb } from "./db.ts";

interface RoomRow { id: string; name: string; hint: string }
interface SeatRow { id: string; room_id: string; label: string }
interface ReaderRow { id: string; name: string }
interface SlotRow { id: string; label: string; start_at: string; end_at: string }
interface HoldRow {
  id: string;
  reader_id: string;
  seat_id: string;
  start_at: string;
  end_at: string;
  status: "pending" | "confirmed" | "cancelled" | "expired";
  created_at: string;
  expires_at: string;
  confirmed_at: string | null;
}
interface BookingRow {
  id: string;
  reader_id: string;
  seat_id: string;
  start_at: string;
  end_at: string;
  source_hold_id: string | null;
  created_at: string;
}
interface BookingView extends BookingRow {
  seat_label: string;
  room_name: string;
}
interface OccupancyRow {
  id: string;
  seat_id: string;
  start_at: string;
  end_at: string;
  owner_type: "booking" | "hold";
  owner_id: string;
  expires_at: string | null;
  hold_reader_id: string | null;
}

export interface AppOptions {
  dataDir?: string;
  now?: () => Date;
  holdTtlMs?: number;
}

interface Range { startAt: string; endAt: string }

function parseRange(input: unknown): Range | null {
  if (!input || typeof input !== "object") return null;
  const body = input as Record<string, unknown>;
  if (typeof body.startAt !== "string" || typeof body.endAt !== "string") return null;
  const start = Date.parse(body.startAt);
  const end = Date.parse(body.endAt);
  if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end) return null;
  return { startAt: new Date(start).toISOString(), endAt: new Date(end).toISOString() };
}

function overlaps(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return aStart < bEnd && aEnd > bStart;
}

function insertBooking(db: DatabaseSync, hold: HoldRow, nowIso: string): BookingRow {
  const id = "b-" + randomUUID();
  db.prepare(
    "INSERT INTO bookings (id, reader_id, seat_id, start_at, end_at, source_hold_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
  ).run(id, hold.reader_id, hold.seat_id, hold.start_at, hold.end_at, hold.id, nowIso);
  return {
    id,
    reader_id: hold.reader_id,
    seat_id: hold.seat_id,
    start_at: hold.start_at,
    end_at: hold.end_at,
    source_hold_id: hold.id,
    created_at: nowIso
  };
}

function serializeHold(row: HoldRow) {
  return {
    id: row.id,
    readerId: row.reader_id,
    seatId: row.seat_id,
    startAt: row.start_at,
    endAt: row.end_at,
    status: row.status,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    confirmedAt: row.confirmed_at
  };
}

function serializeBooking(row: BookingRow | BookingView) {
  const view = row as Partial<BookingView>;
  return {
    id: row.id,
    readerId: row.reader_id,
    seatId: row.seat_id,
    startAt: row.start_at,
    endAt: row.end_at,
    sourceHoldId: row.source_hold_id,
    createdAt: row.created_at,
    seatLabel: view.seat_label,
    roomName: view.room_name
  };
}

export function createApp(options: AppOptions = {}) {
  const db = openDb(options.dataDir);
  const clock = options.now ?? (() => new Date());
  const configuredTtl = Number(process.env.WICKROOM_HOLD_TTL_MS || 900000);
  const requestedTtl = options.holdTtlMs ?? configuredTtl;
  const holdTtlMs = Number.isFinite(requestedTtl) && requestedTtl >= 50 ? requestedTtl : 900000;

  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "32kb" }));

  function sendError(res: Response, status: number, code: string, message: string) {
    res.status(status).json({ error: code, message });
  }

  function rollback() {
    try { db.exec("ROLLBACK"); } catch { /* transaction already closed */ }
  }

  function findConflict(seatId: string, startAt: string, endAt: string, nowIso: string, excludeHoldId = "") {
    const row = db.prepare(
      "SELECT id FROM occupancies WHERE seat_id = ? AND start_at < ? AND end_at > ? AND (owner_type = 'booking' OR expires_at > ?) AND NOT (owner_type = 'hold' AND owner_id = ?) LIMIT 1"
    ).get(seatId, endAt, startAt, nowIso, excludeHoldId) as { id: string } | undefined;
    return row ? { kind: "occupancy", id: row.id } : null;
  }

  app.get("/api/health", (_req, res) => {
    const probe = db.prepare("SELECT 1 AS ok").get() as { ok: number };
    res.json({ ok: probe.ok === 1, service: "wickroom", seedVersion: "wickroom-2030-05-18-v1" });
  });

  app.get("/api/rooms", (_req, res) => {
    const rooms = db.prepare("SELECT id, name, hint FROM rooms ORDER BY sort_order").all() as unknown as RoomRow[];
    res.json({ rooms });
  });

  app.get("/api/readers", (_req, res) => {
    const readers = db.prepare("SELECT id, name FROM readers ORDER BY sort_order").all() as unknown as ReaderRow[];
    res.json({ readers });
  });

  app.get("/api/availability", (req, res) => {
    const roomId = typeof req.query.roomId === "string" && req.query.roomId ? req.query.roomId : "r-songfeng";
    const readerId = typeof req.query.readerId === "string" && req.query.readerId ? req.query.readerId : "u-lin";
    const room = db.prepare("SELECT id, name, hint FROM rooms WHERE id = ?").get(roomId) as RoomRow | undefined;
    if (!room) return sendError(res, 404, "ROOM_NOT_FOUND", "阅览室不存在。");
    const reader = db.prepare("SELECT id, name FROM readers WHERE id = ?").get(readerId) as ReaderRow | undefined;
    if (!reader) return sendError(res, 404, "READER_NOT_FOUND", "读者不存在。");

    const nowIso = clock().toISOString();
    const slots = db.prepare("SELECT id, label, start_at, end_at FROM slots ORDER BY sort_order").all() as unknown as SlotRow[];
    const seats = db.prepare("SELECT id, room_id, label FROM seats WHERE room_id = ? ORDER BY sort_order").all(roomId) as unknown as SeatRow[];
    const occupancies = db.prepare(
      "SELECT o.*, h.reader_id AS hold_reader_id FROM occupancies o JOIN seats s ON s.id = o.seat_id LEFT JOIN holds h ON h.id = o.owner_id AND o.owner_type = 'hold' WHERE s.room_id = ? AND (o.owner_type = 'booking' OR (o.owner_type = 'hold' AND o.expires_at > ?))"
    ).all(roomId, nowIso) as unknown as OccupancyRow[];

    const rows = seats.map((seat) => {
      const cells = slots.map((slot) => {
        const occupied = occupancies.find((item) => item.seat_id === seat.id && overlaps(item.start_at, item.end_at, slot.start_at, slot.end_at));
        if (!occupied) return { slotId: slot.id, status: "available" as const };
        if (occupied.owner_type === "booking" || !occupied.expires_at) return { slotId: slot.id, status: "booked" as const };
        if (occupied.hold_reader_id === readerId) {
          return { slotId: slot.id, status: "pending" as const, holdId: occupied.owner_id, expiresAt: occupied.expires_at };
        }
        return { slotId: slot.id, status: "held" as const };
      });
      return { id: seat.id, label: seat.label, roomId, cells };
    });

    res.json({
      room: { ...room, date: "2030-05-18" },
      reader: { id: reader.id, name: reader.name },
      slots: slots.map((slot) => ({ id: slot.id, label: slot.label, startAt: slot.start_at, endAt: slot.end_at })),
      seats: rows,
      serverNow: nowIso
    });
  });

  app.get("/api/holds", (req, res) => {
    const readerId = typeof req.query.readerId === "string" && req.query.readerId ? req.query.readerId : "u-lin";
    const rows = db.prepare("SELECT * FROM holds WHERE reader_id = ? ORDER BY created_at DESC, id DESC").all(readerId) as unknown as HoldRow[];
    res.json({ holds: rows.map(serializeHold) });
  });

  app.get("/api/bookings", (req, res) => {
    const readerId = typeof req.query.readerId === "string" && req.query.readerId ? req.query.readerId : "u-lin";
    const rows = db.prepare(
      "SELECT b.*, s.label AS seat_label, r.name AS room_name FROM bookings b JOIN seats s ON s.id = b.seat_id JOIN rooms r ON r.id = s.room_id WHERE b.reader_id = ? ORDER BY b.start_at, b.created_at, b.id"
    ).all(readerId) as unknown as BookingView[];
    res.json({ bookings: rows.map(serializeBooking) });
  });

  app.post("/api/holds", (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const readerId = typeof body.readerId === "string" ? body.readerId : "";
    const seatId = typeof body.seatId === "string" ? body.seatId : "";
    const range = parseRange(body);
    if (!range) return sendError(res, 422, "INVALID_RANGE", "起止时间必须是有效时刻，且开始时间早于结束时间。");
    if (!readerId) return sendError(res, 422, "INVALID_BODY", "缺少读者编号。");
    if (!seatId) return sendError(res, 422, "INVALID_BODY", "缺少座位编号。");
    const reader = db.prepare("SELECT id FROM readers WHERE id = ?").get(readerId);
    if (!reader) return sendError(res, 404, "READER_NOT_FOUND", "读者不存在。");
    const seat = db.prepare("SELECT id FROM seats WHERE id = ?").get(seatId);
    if (!seat) return sendError(res, 404, "SEAT_NOT_FOUND", "座位不存在。");

    const now = clock();
    const nowIso = now.toISOString();
    const expiresAt = new Date(now.getTime() + holdTtlMs).toISOString();
    const id = "h-" + randomUUID();

    db.exec("BEGIN EXCLUSIVE");
    try {
      const conflict = findConflict(seatId, range.startAt, range.endAt, nowIso);
      if (conflict) {
        rollback();
        return sendError(res, 409, "SLOT_CONFLICT", "该座位在所选时段已被占用或暂留。");
      }
      db.prepare(
        "INSERT INTO holds (id, reader_id, seat_id, start_at, end_at, status, created_at, expires_at, confirmed_at) VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, NULL)"
      ).run(id, readerId, seatId, range.startAt, range.endAt, nowIso, expiresAt);
      db.prepare(
        "INSERT INTO occupancies (id, seat_id, start_at, end_at, owner_type, owner_id, expires_at, created_at) VALUES (?, ?, ?, ?, 'hold', ?, ?, ?)"
      ).run("occ-" + randomUUID(), seatId, range.startAt, range.endAt, id, expiresAt, nowIso);
      db.exec("COMMIT");
      const row = db.prepare("SELECT * FROM holds WHERE id = ?").get(id) as HoldRow;
      res.status(201).json({ hold: serializeHold(row) });
    } catch (error) {
      rollback();
      console.error("create hold failed", error);
      sendError(res, 500, "INTERNAL_ERROR", "创建暂留失败，请重试。");
    }
  });

  app.post("/api/holds/:id/confirm", (req, res) => {
    const id = req.params.id;
    const nowIso = clock().toISOString();
    db.exec("BEGIN EXCLUSIVE");
    try {
      const hold = db.prepare("SELECT * FROM holds WHERE id = ?").get(id) as HoldRow | undefined;
      if (!hold) {
        rollback();
        return sendError(res, 404, "HOLD_NOT_FOUND", "暂留记录不存在。");
      }
      if (hold.status !== "pending") {
        rollback();
        return sendError(res, 409, "HOLD_NOT_PENDING", "该暂留已处理，不能再确认。");
      }
      if (nowIso >= hold.expires_at) {
        db.prepare("UPDATE holds SET status = 'expired' WHERE id = ?").run(id);
        db.prepare("DELETE FROM occupancies WHERE owner_type = 'hold' AND owner_id = ?").run(id);
        db.exec("COMMIT");
        return sendError(res, 409, "HOLD_EXPIRED", "暂留已过期，本次未占用座位，请重新留座。");
      }
      const conflict = findConflict(hold.seat_id, hold.start_at, hold.end_at, nowIso, hold.id);
      if (conflict) {
        rollback();
        return sendError(res, 409, "SLOT_CONFLICT", "该时段已被其他预约占用，无法确认。");
      }
      const booking = insertBooking(db, hold, nowIso);
      db.prepare("UPDATE holds SET status = 'confirmed', confirmed_at = ? WHERE id = ? AND status = 'pending'").run(nowIso, id);
      db.prepare("UPDATE occupancies SET owner_type = 'booking', owner_id = ?, expires_at = NULL WHERE owner_type = 'hold' AND owner_id = ?").run(booking.id, id);
      db.exec("COMMIT");
      res.json({ booking: serializeBooking(booking) });
    } catch (error) {
      rollback();
      console.error("confirm hold failed", error);
      sendError(res, 500, "INTERNAL_ERROR", "确认暂留失败，请重试。");
    }
  });

  app.post("/api/holds/:id/cancel", (req, res) => {
    const id = req.params.id;
    db.exec("BEGIN EXCLUSIVE");
    try {
      const hold = db.prepare("SELECT * FROM holds WHERE id = ?").get(id) as HoldRow | undefined;
      if (!hold) {
        rollback();
        return sendError(res, 404, "HOLD_NOT_FOUND", "暂留记录不存在。");
      }
      if (hold.status !== "pending") {
        rollback();
        return sendError(res, 409, "HOLD_NOT_PENDING", "该暂留已处理，不能再取消。");
      }
      db.prepare("UPDATE holds SET status = 'cancelled' WHERE id = ? AND status = 'pending'").run(id);
      db.prepare("DELETE FROM occupancies WHERE owner_type = 'hold' AND owner_id = ?").run(id);
      db.exec("COMMIT");
      const updated = db.prepare("SELECT * FROM holds WHERE id = ?").get(id) as HoldRow;
      res.json({ hold: serializeHold(updated) });
    } catch (error) {
      rollback();
      console.error("cancel hold failed", error);
      sendError(res, 500, "INTERNAL_ERROR", "取消暂留失败，请重试。");
    }
  });

  app.use("/api", (_req, res) => sendError(res, 404, "NOT_FOUND", "接口不存在。"));

  const here = dirname(fileURLToPath(import.meta.url));
  const clientDir = process.env.WICKROOM_CLIENT_DIR || resolve(process.cwd(), "release/client");
  const indexFile = resolve(clientDir, "index.html");
  if (existsSync(indexFile)) {
    app.use(express.static(clientDir, { index: false }));
    app.get(/^(?!\/api(?:\/|$)).*/, (_req, res) => res.sendFile(indexFile));
  } else {
    app.get("/", (_req, res) => res.status(503).type("text/plain").send("Client build not found. Run pnpm build first."));
  }

  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (error instanceof SyntaxError) {
      return sendError(res, 400, "INVALID_JSON", "请求体不是有效 JSON。");
    }
    console.error("unhandled request error", error, here);
    sendError(res, 500, "INTERNAL_ERROR", "服务暂时不可用，请重试。");
  });

  app.locals.db = db;
  return app;
}
