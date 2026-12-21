CREATE TABLE collection_deliveries (
  device_id TEXT NOT NULL,
  day TEXT NOT NULL,
  claim TEXT NOT NULL,
  claimed_at INTEGER NOT NULL,
  sent INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (device_id, day)
);
