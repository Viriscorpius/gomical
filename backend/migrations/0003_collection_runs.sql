CREATE TABLE collection_runs (
  started_at TEXT PRIMARY KEY,
  outcome TEXT NOT NULL CHECK (outcome IN ('ok', 'failed')),
  accepted INTEGER NOT NULL DEFAULT 0
);
