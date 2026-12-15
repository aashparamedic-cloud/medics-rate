CREATE TABLE IF NOT EXISTS records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  email TEXT NOT NULL,
  role TEXT, name TEXT, phone TEXT,
  license_no TEXT, license_data TEXT, license_type TEXT,
  kind TEXT, category TEXT, priority TEXT,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'جديد'
);
