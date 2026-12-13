-- 5400 seconds is one lesson plus the 30-minute travel gap.
CREATE TRIGGER slots_keep_travel_gap
BEFORE INSERT ON slots
FOR EACH ROW
WHEN EXISTS (
  SELECT 1 FROM slots
  WHERE id != NEW.id
    AND unixepoch(starts_at) > unixepoch(NEW.starts_at) - 5400
    AND unixepoch(starts_at) < unixepoch(NEW.starts_at) + 5400
)
BEGIN
  SELECT RAISE(ROLLBACK, 'travel gap');
END;

CREATE TRIGGER bookings_keep_travel_gap
BEFORE UPDATE OF status ON slots
FOR EACH ROW
WHEN NEW.status = 'booked'
 AND EXISTS (
  SELECT 1 FROM slots
  WHERE id != NEW.id
    AND status = 'booked'
    AND unixepoch(starts_at) > unixepoch(NEW.starts_at) - 5400
    AND unixepoch(starts_at) < unixepoch(NEW.starts_at) + 5400
)
BEGIN
  SELECT RAISE(ROLLBACK, 'travel gap');
END;

CREATE TABLE login_attempts (
  ip TEXT PRIMARY KEY,
  failures INTEGER NOT NULL,
  window_start TEXT NOT NULL
);
