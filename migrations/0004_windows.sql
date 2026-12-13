CREATE TABLE windows (
  id TEXT PRIMARY KEY,
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL
);

ALTER TABLE slots ADD COLUMN window_id TEXT;
