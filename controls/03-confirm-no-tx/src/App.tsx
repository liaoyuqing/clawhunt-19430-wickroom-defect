import { useCallback, useEffect, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent, MouseEvent as ReactMouseEvent } from "react";
import {
  ApiError,
  cancelHold,
  confirmHold,
  createHold,
  getAvailability,
  getBookings,
  getReaders,
  getRooms
} from "./api.ts";
import type { Availability, Booking, Cell, Hold, Reader, Room, Seat, Slot } from "./api.ts";

type Notice = { kind: "error" | "success"; text: string };

interface ModalState {
  hold: Hold;
  roomId: string;
  roomName: string;
  seatId: string;
  seatLabel: string;
  slotId: string;
  slotLabel: string;
}

interface FocusRequest {
  roomId: string;
  seatId: string;
  slotId: string;
  nonce: number;
}

function formatRemaining(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function actionLabel(cell: Cell): string {
  if (cell.status === "available") return "留座";
  if (cell.status === "pending") return "待确认";
  if (cell.status === "booked") return "已约";
  return "暂留中";
}

function cellClass(cell: Cell): string {
  return `seat-cell seat-cell--${cell.status}`;
}

interface HoldDialogProps {
  modal: ModalState;
  remainingMs: number;
  busy: boolean;
  onConfirm: () => void;
  onCancelHold: () => void;
  onClose: () => void;
}

function HoldDialog({ modal, remainingMs, busy, onConfirm, onCancelHold, onClose }: HoldDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => confirmRef.current?.focus(), 0);
    return () => window.clearTimeout(timer);
  }, [modal.hold.id]);

  function handleKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Tab") return;
    const root = dialogRef.current;
    if (!root) return;
    const focusable = Array.from(root.querySelectorAll<HTMLElement>("button:not([disabled])"));
    if (focusable.length === 0) {
      event.preventDefault();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || !root.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !root.contains(active))) {
      event.preventDefault();
      first.focus();
    }
  }

  const expired = remainingMs <= 0;

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="hold-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="hold-dialog-title"
        aria-describedby="hold-dialog-desc"
        onKeyDown={handleKeyDown}
      >
        <p className="eyebrow">留灯 · 暂留确认</p>
        <h2 id="hold-dialog-title">确认留座</h2>
        <p id="hold-dialog-desc" className="dialog-lead">
          {modal.roomName} · {modal.seatLabel} 座 · {modal.slotLabel}
        </p>
        <dl className="dialog-facts">
          <div>
            <dt>暂留状态</dt>
            <dd>{modal.hold.status === "pending" ? "已为你保留" : modal.hold.status}</dd>
          </div>
          <div>
            <dt>到期时刻</dt>
            <dd>{new Date(modal.hold.expiresAt).toISOString().slice(11, 19)} UTC</dd>
          </div>
        </dl>
        <p className={expired ? "countdown countdown--expired" : "countdown"} aria-live="polite">
          暂留剩余 <strong>{expired ? "已过期" : formatRemaining(remainingMs)}</strong>
        </p>
        <p className="dialog-hint">到期后服务端会拒绝确认，且不会生成预约。确认后会写入你的已确认记录。</p>
        <div className="dialog-actions">
          <button ref={confirmRef} type="button" className="primary-button" disabled={busy} onClick={onConfirm}>
            {busy ? "正在确认…" : "确认留座"}
          </button>
          <button type="button" className="secondary-button" disabled={busy} onClick={onCancelHold}>
            取消暂留
          </button>
          <button type="button" className="ghost-button" disabled={busy} onClick={onClose}>
            关闭
          </button>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [readers, setReaders] = useState<Reader[]>([]);
  const [roomId, setRoomId] = useState("");
  const [readerId, setReaderId] = useState("");
  const [availability, setAvailability] = useState<Availability | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [modal, setModal] = useState<ModalState | null>(null);
  const [busy, setBusy] = useState(false);
  const [remainingMs, setRemainingMs] = useState(0);
  const [focusRequest, setFocusRequest] = useState<FocusRequest | null>(null);

  const cellRefs = useRef(new Map<string, HTMLButtonElement>());
  const tabRefs = useRef(new Map<string, HTMLButtonElement>());

  useEffect(() => {
    let active = true;
    Promise.all([getRooms(), getReaders()])
      .then(([nextRooms, nextReaders]) => {
        if (!active) return;
        setRooms(nextRooms);
        setReaders(nextReaders);
        if (nextReaders[0]) setReaderId(nextReaders[0].id);
        if (nextRooms[0]) setRoomId(nextRooms[0].id);
      })
      .catch((error: unknown) => {
        if (active) setNotice({ kind: "error", text: error instanceof Error ? error.message : "初始化失败，请刷新页面。" });
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!roomId || !readerId) return;
    const controller = new AbortController();
    setAvailability(null);
    getAvailability(roomId, readerId, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setAvailability(data);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (error instanceof DOMException && error.name === "AbortError") return;
        setNotice({
          kind: "error",
          text: error instanceof Error ? error.message : "读取座位失败，请稍后重试。"
        });
      });
    return () => controller.abort();
  }, [roomId, readerId]);

  useEffect(() => {
    if (!readerId) return;
    let active = true;
    getBookings(readerId)
      .then((items) => {
        if (active) setBookings(items);
      })
      .catch(() => {
        if (active) setBookings([]);
      });
    return () => {
      active = false;
    };
  }, [readerId]);

  useEffect(() => {
    if (!modal) {
      setRemainingMs(0);
      return;
    }
    const update = () => setRemainingMs(Math.max(0, Date.parse(modal.hold.expiresAt) - Date.now()));
    update();
    const timer = window.setInterval(update, 250);
    return () => window.clearInterval(timer);
  }, [modal]);

  const refreshAvailability = useCallback(async (): Promise<void> => {
    if (!roomId || !readerId) return;
    try {
      const data = await getAvailability(roomId, readerId);
      setAvailability(data);
    } catch (error) {
      setNotice({
        kind: "error",
        text: error instanceof Error ? error.message : "刷新座位失败，请稍后重试。"
      });
    }
  }, [roomId, readerId]);

  const refreshBookings = useCallback(async (): Promise<void> => {
    if (!readerId) return;
    try {
      setBookings(await getBookings(readerId));
    } catch {
      setBookings([]);
    }
  }, [readerId]);

  const requestCellFocus = useCallback((target: { roomId: string; seatId: string; slotId: string }) => {
    setFocusRequest((previous) => ({ ...target, nonce: (previous?.nonce ?? 0) + 1 }));
  }, []);

  const closeModal = useCallback(() => {
    if (!modal || busy) return;
    const target = { roomId: modal.roomId, seatId: modal.seatId, slotId: modal.slotId };
    setModal(null);
    requestCellFocus(target);
  }, [modal, busy, requestCellFocus]);

  useEffect(() => {
    if (!modal) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      closeModal();
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [modal, closeModal]);

  useEffect(() => {
    if (!focusRequest || modal) return;
    const key = `${focusRequest.roomId}:${focusRequest.seatId}:${focusRequest.slotId}`;
    const cellButton = cellRefs.current.get(key);
    const tabButton = tabRefs.current.get(focusRequest.roomId);
    if (cellButton && !cellButton.disabled) cellButton.focus();
    else tabButton?.focus();
    setFocusRequest(null);
  }, [focusRequest, modal, availability]);

  function showError(error: unknown, fallback: string) {
    if (error instanceof ApiError) {
      setNotice({ kind: "error", text: error.message });
    } else if (error instanceof Error && error.message) {
      setNotice({ kind: "error", text: error.message });
    } else {
      setNotice({ kind: "error", text: fallback });
    }
  }

  function selectRoom(nextRoomId: string) {
    if (nextRoomId === roomId) return;
    setNotice(null);
    setRoomId(nextRoomId);
  }

  async function handleCellClick(event: ReactMouseEvent<HTMLButtonElement>, seat: Seat, slot: Slot, cell: Cell) {
    if (busy || !availability) return;
    if (cell.status === "pending" && cell.holdId && cell.expiresAt) {
      setNotice(null);
      setModal({
        hold: {
          id: cell.holdId,
          readerId,
          seatId: seat.id,
          startAt: slot.startAt,
          endAt: slot.endAt,
          status: "pending",
          createdAt: "",
          expiresAt: cell.expiresAt,
          confirmedAt: null
        },
        roomId: availability.room.id,
        roomName: availability.room.name,
        seatId: seat.id,
        seatLabel: seat.label,
        slotId: slot.id,
        slotLabel: slot.label
      });
      return;
    }
    if (cell.status !== "available") return;
    setBusy(true);
    setNotice(null);
    try {
      const { hold } = await createHold({
        readerId,
        seatId: seat.id,
        startAt: slot.startAt,
        endAt: slot.endAt
      });
      await refreshAvailability();
      setModal({
        hold,
        roomId: availability.room.id,
        roomName: availability.room.name,
        seatId: seat.id,
        seatLabel: seat.label,
        slotId: slot.id,
        slotLabel: slot.label
      });
    } catch (error) {
      showError(error, "留座失败，请稍后重试。");
      await refreshAvailability();
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirm() {
    if (!modal || busy) return;
    const target = modal;
    setBusy(true);
    try {
      await confirmHold(target.hold.id);
      await refreshAvailability();
      await refreshBookings();
      setModal(null);
      setNotice({ kind: "success", text: `已确认 ${target.roomName} ${target.seatLabel} 座，${target.slotLabel}。` });
      requestCellFocus({ roomId: target.roomId, seatId: target.seatId, slotId: target.slotId });
    } catch (error) {
      await refreshAvailability();
      setModal(null);
      if (error instanceof ApiError && error.code === "HOLD_EXPIRED") {
        setNotice({ kind: "error", text: "暂留已过期，本次未占用座位；请重新留座。" });
      } else {
        showError(error, "确认失败，请稍后重试。");
      }
      requestCellFocus({ roomId: target.roomId, seatId: target.seatId, slotId: target.slotId });
    } finally {
      setBusy(false);
    }
  }

  async function handleCancelHold() {
    if (!modal || busy) return;
    const target = modal;
    setBusy(true);
    try {
      await cancelHold(target.hold.id);
      await refreshAvailability();
      setModal(null);
      setNotice({ kind: "success", text: "已取消暂留，原时段可重新留座。" });
      requestCellFocus({ roomId: target.roomId, seatId: target.seatId, slotId: target.slotId });
    } catch (error) {
      await refreshAvailability();
      setModal(null);
      showError(error, "取消暂留失败，请稍后重试。");
      requestCellFocus({ roomId: target.roomId, seatId: target.seatId, slotId: target.slotId });
    } finally {
      setBusy(false);
    }
  }

  const currentReader = readers.find((reader) => reader.id === readerId);
  const ready = Boolean(availability && rooms.length > 0 && readers.length > 0);

  return (
    <div className="app-shell" data-app-ready={ready ? "true" : "false"}>
      <header className="site-header">
        <div className="brand-block">
          <span className="lamp-mark" aria-hidden="true" />
          <div>
            <p className="eyebrow">山城旧图书馆 · 夜间自习协作台</p>
            <h1>留灯 <span>WICKROOM</span></h1>
          </div>
        </div>
        <div className="header-tools">
          <div className="reader-badge">
            <span>当前读者</span>
            <strong>{currentReader?.name || "载入中"}</strong>
          </div>
          <label className="reader-picker">
            <span>切换读者</span>
            <select
              aria-label="切换当前读者"
              value={readerId}
              onChange={(event) => {
                setNotice(null);
                setReaderId(event.target.value);
              }}
            >
              {readers.map((reader) => (
                <option key={reader.id} value={reader.id}>
                  {reader.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>

      <main className="page-main">
        <section className="intro-card" aria-labelledby="intro-title">
          <div>
            <p className="eyebrow">2030 年 5 月 18 日 · 开放日</p>
            <h2 id="intro-title">先暂留，再确认。把一盏灯留给今晚的座位。</h2>
            <p className="intro-copy">
              每间阅览室六席，五个开放时段。点击「留座」创建十五分钟暂留；暂留到期前确认，才会写入正式预约。
            </p>
          </div>
          <ol className="step-strip" aria-label="留座步骤">
            <li><span>01</span>选择空位</li>
            <li><span>02</span>暂留十五分钟</li>
            <li><span>03</span>确认成约</li>
          </ol>
        </section>

        {notice && (
          <div
            className={notice.kind === "error" ? "notice notice--error" : "notice notice--success"}
            role={notice.kind === "error" ? "alert" : "status"}
            aria-live={notice.kind === "error" ? "assertive" : "polite"}
          >
            {notice.text}
          </div>
        )}

        <section className="room-panel" aria-labelledby="rooms-heading">
          <div className="section-heading">
            <div>
              <p className="eyebrow">阅览室</p>
              <h2 id="rooms-heading">今晚开放的座位</h2>
            </div>
            <p className="panel-note">半开时段 [开始, 结束)；首尾相接不算重叠。</p>
          </div>
          <div className="room-tabs" role="tablist" aria-label="选择阅览室">
            {rooms.map((room) => {
              const selected = room.id === roomId;
              return (
                <button
                  key={room.id}
                  ref={(node) => {
                    if (node) tabRefs.current.set(room.id, node);
                    else tabRefs.current.delete(room.id);
                  }}
                  id={`room-tab-${room.id}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls="availability-panel"
                  data-room-id={room.id}
                  className={selected ? "room-tab room-tab--active" : "room-tab"}
                  onClick={() => selectRoom(room.id)}
                >
                  <strong>{room.name}</strong>
                  <span>{room.hint}</span>
                </button>
              );
            })}
          </div>

          <div id="availability-panel" role="tabpanel" aria-live="polite">
            {!availability ? (
              <p className="loading-line" role="status">正在翻找这一间阅览室的空位…</p>
            ) : (
              <>
                <div className="availability-heading">
                  <div>
                    <h3 id="room-heading">{availability.room.name}</h3>
                    <p>{availability.room.hint} · 当前读者 {availability.reader.name}</p>
                  </div>
                  <div className="legend" aria-label="座位状态图例">
                    <span><i className="dot dot--available" />可留座</span>
                    <span><i className="dot dot--pending" />待确认</span>
                    <span><i className="dot dot--held" />他人暂留</span>
                    <span><i className="dot dot--booked" />已约</span>
                  </div>
                </div>

                <div className="grid-scroll">
                  <div
                    className="seat-grid"
                    role="grid"
                    aria-labelledby="room-heading"
                    data-room-id={availability.room.id}
                  >
                    <div className="seat-row seat-row--head" role="row">
                      <div className="seat-label seat-head" role="columnheader">座位</div>
                      {availability.slots.map((slot) => (
                        <div key={slot.id} className="slot-head" role="columnheader">{slot.label}</div>
                      ))}
                    </div>
                    {availability.seats.map((seat) => (
                      <div key={seat.id} className="seat-row" role="row">
                        <div className="seat-label" role="rowheader">{seat.label}</div>
                        {availability.slots.map((slot) => {
                          const cell = seat.cells.find((item) => item.slotId === slot.id) || { slotId: slot.id, status: "held" as const };
                          const key = `${availability.room.id}:${seat.id}:${slot.id}`;
                          const label = actionLabel(cell);
                          return (
                            <div key={slot.id} className="seat-cell-wrap" role="gridcell">
                              <button
                                ref={(node) => {
                                  if (node) cellRefs.current.set(key, node);
                                  else cellRefs.current.delete(key);
                                }}
                                type="button"
                                className={cellClass(cell)}
                                aria-label={`${seat.label} ${slot.label} ${label}`}
                                data-seat={seat.label}
                                data-slot={slot.id}
                                data-state={cell.status}
                                disabled={cell.status === "booked" || cell.status === "held"}
                                onClick={(event) => void handleCellClick(event, seat, slot, cell)}
                              >
                                {label}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </section>

        <section className="history-card" aria-labelledby="history-heading">
          <div className="section-heading">
            <div>
              <p className="eyebrow">我的记录</p>
              <h2 id="history-heading">已确认的座位</h2>
            </div>
          </div>
          {bookings.length === 0 ? (
            <p className="empty-line">{currentReader?.name || "你"} 还没有已确认的预约，先从上方选一个空位。</p>
          ) : (
            <ul className="booking-list">
              {bookings.map((booking) => (
                <li key={booking.id}>
                  <span className="booking-time">{booking.startAt.slice(11, 16)}–{booking.endAt.slice(11, 16)}</span>
                  <span>{booking.roomName} · {booking.seatLabel} 座</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>

      <footer className="site-footer">
        <p>留灯 WICKROOM · 虚构旧图书馆自习协作台 · 数据与故事均为原创合成</p>
        <p>服务端以 UTC 时刻判定暂留到期和时段重叠。</p>
      </footer>

      {modal && (
        <HoldDialog
          modal={modal}
          remainingMs={remainingMs}
          busy={busy}
          onConfirm={() => void handleConfirm()}
          onCancelHold={() => void handleCancelHold()}
          onClose={closeModal}
        />
      )}
    </div>
  );
}
