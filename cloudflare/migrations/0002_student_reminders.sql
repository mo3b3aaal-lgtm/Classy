-- =============================================================================
-- Migration: 0002_student_reminders.sql
-- Additive schema for Student-Specific Reminders (تنبيهات الطالب)
-- =============================================================================

CREATE TABLE IF NOT EXISTS student_reminders (
  teacher_id TEXT NOT NULL,
  id TEXT NOT NULL,
  student_id TEXT NOT NULL,
  title TEXT NOT NULL,
  schedule_mode TEXT NOT NULL CHECK (schedule_mode IN ('fixed', 'next_lesson')),
  target_date TEXT,
  target_time TEXT,
  scheduled_at TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed')),
  completed_at TEXT,
  notified_at TEXT,
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0, 1)),
  deleted_at TEXT,
  server_seq INTEGER NOT NULL DEFAULT 0,
  data_json TEXT NOT NULL,
  PRIMARY KEY (teacher_id, id),
  FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_student_reminders_student
  ON student_reminders(teacher_id, deleted, student_id, status);
