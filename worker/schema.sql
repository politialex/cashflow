CREATE TABLE IF NOT EXISTS submissions (
  id TEXT PRIMARY KEY,
  digest TEXT NOT NULL,
  client TEXT NOT NULL,
  created INTEGER NOT NULL,
  confirmed INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS submissions_created ON submissions(created);
