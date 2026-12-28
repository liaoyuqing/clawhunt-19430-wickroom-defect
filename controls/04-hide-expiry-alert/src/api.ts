export interface Room {
  id: string;
  name: string;
  hint: string;
}

export interface Reader {
  id: string;
  name: string;
}

export interface Slot {
  id: string;
  label: string;
  startAt: string;
  endAt: string;
}

export type CellStatus = "available" | "pending" | "held" | "booked";

export interface Cell {
  slotId: string;
  status: CellStatus;
  holdId?: string;
  expiresAt?: string;
}

export interface Seat {
  id: string;
  label: string;
  roomId: string;
  cells: Cell[];
}

export interface Availability {
  room: Room & { date: string };
  reader: Reader;
  slots: Slot[];
  seats: Seat[];
  serverNow: string;
}

export interface Hold {
  id: string;
  readerId: string;
  seatId: string;
  startAt: string;
  endAt: string;
  status: "pending" | "confirmed" | "cancelled" | "expired";
  createdAt: string;
  expiresAt: string;
  confirmedAt: string | null;
}

export interface Booking {
  id: string;
  readerId: string;
  seatId: string;
  startAt: string;
  endAt: string;
  sourceHoldId: string | null;
  createdAt: string;
  seatLabel?: string;
  roomName?: string;
}

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiError(0, "NETWORK_ERROR", "网络请求失败，请确认本地服务正在运行。");
  }
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  if (!response.ok) {
    const body = payload as { error?: string; message?: string } | null;
    throw new ApiError(
      response.status,
      body?.error || "HTTP_ERROR",
      body?.message || `请求未成功（状态码 ${response.status}）。`
    );
  }
  return payload as T;
}

function jsonPost<T>(path: string, body?: unknown): Promise<T> {
  return request<T>(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
}

export async function getRooms(): Promise<Room[]> {
  return (await request<{ rooms: Room[] }>("/api/rooms")).rooms;
}

export async function getReaders(): Promise<Reader[]> {
  return (await request<{ readers: Reader[] }>("/api/readers")).readers;
}

export async function getAvailability(roomId: string, readerId: string, signal?: AbortSignal): Promise<Availability> {
  const query = new URLSearchParams({ roomId, readerId }).toString();
  return request<Availability>(`/api/availability?${query}`, { signal });
}

export async function getBookings(readerId: string): Promise<Booking[]> {
  const query = new URLSearchParams({ readerId }).toString();
  return (await request<{ bookings: Booking[] }>(`/api/bookings?${query}`)).bookings;
}

export async function createHold(input: {
  readerId: string;
  seatId: string;
  startAt: string;
  endAt: string;
}): Promise<{ hold: Hold }> {
  return jsonPost<{ hold: Hold }>("/api/holds", input);
}

export async function confirmHold(id: string): Promise<{ booking: Booking }> {
  return jsonPost<{ booking: Booking }>(`/api/holds/${encodeURIComponent(id)}/confirm`);
}

export async function cancelHold(id: string): Promise<{ hold: Hold }> {
  return jsonPost<{ hold: Hold }>(`/api/holds/${encodeURIComponent(id)}/cancel`);
}
