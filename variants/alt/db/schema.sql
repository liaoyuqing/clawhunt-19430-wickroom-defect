PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

CREATE TABLE rooms (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  hint TEXT NOT NULL,
  sort_order INTEGER NOT NULL
);

CREATE TABLE seats (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES rooms(id),
  label TEXT NOT NULL,
  sort_order INTEGER NOT NULL,
  UNIQUE (room_id, label)
);

CREATE TABLE readers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  sort_order INTEGER NOT NULL
);

CREATE TABLE slots (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  start_at TEXT NOT NULL,
  end_at TEXT NOT NULL,
  sort_order INTEGER NOT NULL
);

CREATE TABLE bookings (
  id TEXT PRIMARY KEY,
  reader_id TEXT NOT NULL REFERENCES readers(id),
  seat_id TEXT NOT NULL REFERENCES seats(id),
  start_at TEXT NOT NULL,
  end_at TEXT NOT NULL,
  source_hold_id TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE holds (
  id TEXT PRIMARY KEY,
  reader_id TEXT NOT NULL REFERENCES readers(id),
  seat_id TEXT NOT NULL REFERENCES seats(id),
  start_at TEXT NOT NULL,
  end_at TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'confirmed', 'cancelled', 'expired')),
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  confirmed_at TEXT
);

CREATE TABLE occupancies (
  id TEXT PRIMARY KEY,
  seat_id TEXT NOT NULL REFERENCES seats(id),
  start_at TEXT NOT NULL,
  end_at TEXT NOT NULL,
  owner_type TEXT NOT NULL CHECK (owner_type IN ('booking', 'hold')),
  owner_id TEXT NOT NULL,
  expires_at TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX idx_occupancies_seat_time ON occupancies(seat_id, start_at, end_at);
CREATE INDEX idx_occupancies_owner ON occupancies(owner_type, owner_id);
CREATE INDEX idx_bookings_seat_time ON bookings(seat_id, start_at, end_at);
CREATE INDEX idx_holds_seat_status ON holds(seat_id, status, start_at, end_at);
CREATE INDEX idx_holds_reader ON holds(reader_id, created_at);
CREATE INDEX idx_bookings_reader ON bookings(reader_id, start_at);
