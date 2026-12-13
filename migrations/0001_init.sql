CREATE TABLE slots (
  id TEXT PRIMARY KEY,
  starts_at TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL CHECK (status IN ('open', 'booked'))
);

CREATE TABLE bookings (
  id TEXT PRIMARY KEY,
  slot_id TEXT NOT NULL UNIQUE REFERENCES slots (id),
  student_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  topic TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
