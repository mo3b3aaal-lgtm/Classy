-- Assistant conversations and confirmed proposals.
-- Nothing here duplicates school data: rows point at the existing tables.

CREATE TABLE IF NOT EXISTS assistant_threads (
  id TEXT PRIMARY KEY,
  teacher_id TEXT NOT NULL,
  title TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS assistant_messages (
  id TEXT PRIMARY KEY,
  thread_id TEXT NOT NULL,
  teacher_id TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'tool')),
  content TEXT NOT NULL,
  tool_name TEXT,
  tool_args_json TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (thread_id) REFERENCES assistant_threads(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_assistant_messages_thread
  ON assistant_messages (thread_id, created_at);

-- One row per proposal the assistant made. status: proposed -> applied | rejected | failed
CREATE TABLE IF NOT EXISTS assistant_actions (
  id TEXT PRIMARY KEY,
  teacher_id TEXT NOT NULL,
  thread_id TEXT,
  tool_name TEXT NOT NULL,
  args_json TEXT NOT NULL,
  ops_json TEXT NOT NULL,
  summary_ar TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'proposed'
    CHECK (status IN ('proposed', 'applied', 'rejected', 'failed')),
  result_json TEXT,
  created_at TEXT NOT NULL,
  applied_at TEXT,
  FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_assistant_actions_teacher
  ON assistant_actions (teacher_id, status, created_at);
