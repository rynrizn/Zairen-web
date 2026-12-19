-- Aplicar únicamente a la base D1 vinculada como CONTACT_DB.
CREATE TABLE IF NOT EXISTS contact_delivery (
  submission TEXT PRIMARY KEY,
  origin_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  touched_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 1,
  sent INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS contact_delivery_window ON contact_delivery(created_at);
CREATE INDEX IF NOT EXISTS contact_delivery_origin_window ON contact_delivery(origin_hash, created_at);

CREATE TABLE IF NOT EXISTS contact_attempt (
  id INTEGER PRIMARY KEY,
  origin_hash TEXT NOT NULL,
  attempted_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS contact_attempt_window ON contact_attempt(attempted_at);
CREATE INDEX IF NOT EXISTS contact_attempt_origin_window ON contact_attempt(origin_hash, attempted_at);
