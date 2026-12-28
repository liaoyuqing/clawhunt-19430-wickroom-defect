-- Synthetic seed data. All names, rooms, dates and bookings are fictional.
INSERT INTO rooms (id, name, hint, sort_order) VALUES
  ('r-songfeng', '松风阅览室', '靠窗木桌，安静翻阅', 1),
  ('r-dengxia', '灯下自习室', '暖光长桌，适合长时自习', 2),
  ('r-jiubao', '旧报阅览廊', '合订本与期刊旁的回廊', 3);

INSERT INTO seats (id, room_id, label, sort_order) VALUES
  ('st-r1-a1', 'r-songfeng', 'A1', 1),
  ('st-r1-a2', 'r-songfeng', 'A2', 2),
  ('st-r1-a3', 'r-songfeng', 'A3', 3),
  ('st-r1-a4', 'r-songfeng', 'A4', 4),
  ('st-r1-a5', 'r-songfeng', 'A5', 5),
  ('st-r1-a6', 'r-songfeng', 'A6', 6),
  ('st-r2-b1', 'r-dengxia', 'B1', 1),
  ('st-r2-b2', 'r-dengxia', 'B2', 2),
  ('st-r2-b3', 'r-dengxia', 'B3', 3),
  ('st-r2-b4', 'r-dengxia', 'B4', 4),
  ('st-r2-b5', 'r-dengxia', 'B5', 5),
  ('st-r2-b6', 'r-dengxia', 'B6', 6),
  ('st-r3-c1', 'r-jiubao', 'C1', 1),
  ('st-r3-c2', 'r-jiubao', 'C2', 2),
  ('st-r3-c3', 'r-jiubao', 'C3', 3),
  ('st-r3-c4', 'r-jiubao', 'C4', 4),
  ('st-r3-c5', 'r-jiubao', 'C5', 5),
  ('st-r3-c6', 'r-jiubao', 'C6', 6);

INSERT INTO readers (id, name, sort_order) VALUES
  ('u-lin', '林栖', 1),
  ('u-mo', '莫迟', 2),
  ('u-tang', '唐棠', 3),
  ('u-qi', '祈言', 4),
  ('u-shen', '沈砚', 5),
  ('u-an', '安禾', 6);

INSERT INTO slots (id, label, start_at, end_at, sort_order) VALUES
  ('s1', '09:00–10:00', '2030-05-18T09:00:00.000Z', '2030-05-18T10:00:00.000Z', 1),
  ('s2', '10:00–11:00', '2030-05-18T10:00:00.000Z', '2030-05-18T11:00:00.000Z', 2),
  ('s3', '11:00–12:00', '2030-05-18T11:00:00.000Z', '2030-05-18T12:00:00.000Z', 3),
  ('s4', '14:00–15:00', '2030-05-18T14:00:00.000Z', '2030-05-18T15:00:00.000Z', 4),
  ('s5', '15:00–16:00', '2030-05-18T15:00:00.000Z', '2030-05-18T16:00:00.000Z', 5);

INSERT INTO bookings (id, reader_id, seat_id, start_at, end_at, source_hold_id, created_at) VALUES
  ('b-seed-a3-mo', 'u-mo', 'st-r1-a3', '2030-05-18T09:00:00.000Z', '2030-05-18T10:00:00.000Z', NULL, '2030-05-17T08:00:00.000Z');

INSERT INTO occupancies (id, seat_id, start_at, end_at, owner_type, owner_id, expires_at, created_at) VALUES
  ('occ-seed-a3-mo', 'st-r1-a3', '2030-05-18T09:00:00.000Z', '2030-05-18T10:00:00.000Z', 'booking', 'b-seed-a3-mo', NULL, '2030-05-17T08:00:00.000Z');
