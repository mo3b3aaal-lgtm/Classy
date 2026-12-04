-- =============================================================================
-- Classy Education Management — Clean Cloudflare D1 + R2 Relational Schema
-- Migration: 0001_clean_schema.sql
-- Clean start: zero legacy Firestore/Cloud Run artifacts.
-- =============================================================================

PRAGMA foreign_keys = ON;

-- -----------------------------------------------------------------------------
-- 1. Application Metadata & Teacher Identities
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS app_metadata (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

INSERT OR IGNORE INTO app_metadata (key, value, updated_at)
VALUES ('schema_version', '2.0', '2026-01-01T00:00:00.000Z');

CREATE TABLE IF NOT EXISTS teachers (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  subject TEXT NOT NULL DEFAULT 'عام',
  center_or_school TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL DEFAULT '',
  recovery_pin TEXT NOT NULL DEFAULT '123456',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  last_login_at TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_teachers_email_lower ON teachers(LOWER(email));
CREATE INDEX IF NOT EXISTS idx_teachers_phone ON teachers(phone);

-- Multi-device revocable auth & refresh sessions (stores SHA-256 digests only)
CREATE TABLE IF NOT EXISTS auth_sessions (
  token_hash TEXT PRIMARY KEY,
  refresh_token_hash TEXT NOT NULL UNIQUE,
  teacher_id TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  refresh_expires_at TEXT NOT NULL,
  revoked_at TEXT,
  created_at TEXT NOT NULL,
  last_used_at TEXT NOT NULL,
  FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_auth_sessions_teacher ON auth_sessions(teacher_id, revoked_at);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_refresh ON auth_sessions(refresh_token_hash);

-- -----------------------------------------------------------------------------
-- 2. Teacher Settings & Optimistic-CAS Sync Metadata
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sync_meta (
  teacher_id TEXT PRIMARY KEY,
  server_seq INTEGER NOT NULL DEFAULT 0 CHECK (server_seq >= 0),
  earliest_valid_seq INTEGER NOT NULL DEFAULT 0 CHECK (earliest_valid_seq >= 0),
  cursor_epoch INTEGER NOT NULL DEFAULT 1 CHECK (cursor_epoch >= 1),
  reset_all_before TEXT,
  teacher_profile_json TEXT,
  version TEXT NOT NULL DEFAULT '2.0',
  updated_at TEXT NOT NULL,
  FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS teacher_settings (
  teacher_id TEXT PRIMARY KEY,
  teacher_profile_json TEXT,
  notification_settings_json TEXT,
  app_settings_json TEXT,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE CASCADE
);

-- -----------------------------------------------------------------------------
-- 3. Core Educational Domain Tables (Strict teacher_id tenant isolation)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS students (
  teacher_id TEXT NOT NULL,
  id TEXT NOT NULL,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'archived', 'suspended')),
  grade_level TEXT,
  phone TEXT,
  parent_phone TEXT,
  profile_photo_file_id TEXT,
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
CREATE INDEX IF NOT EXISTS idx_students_teacher_status ON students(teacher_id, deleted, status);

CREATE TABLE IF NOT EXISTS groups (
  teacher_id TEXT NOT NULL,
  id TEXT NOT NULL,
  name TEXT NOT NULL,
  subject TEXT,
  type TEXT NOT NULL DEFAULT 'group' CHECK (type IN ('group', 'private')),
  billing_type TEXT NOT NULL DEFAULT 'monthly',
  default_price REAL NOT NULL DEFAULT 0,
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
CREATE INDEX IF NOT EXISTS idx_groups_teacher ON groups(teacher_id, deleted);

CREATE TABLE IF NOT EXISTS enrollments (
  teacher_id TEXT NOT NULL,
  id TEXT NOT NULL,
  student_id TEXT NOT NULL,
  group_id TEXT NOT NULL,
  service_type TEXT NOT NULL DEFAULT 'group' CHECK (service_type IN ('group', 'private')),
  billing_type TEXT NOT NULL DEFAULT 'monthly',
  status TEXT NOT NULL DEFAULT 'active',
  custom_price REAL NOT NULL DEFAULT 0,
  joined_at TEXT NOT NULL,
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
CREATE INDEX IF NOT EXISTS idx_enrollments_teacher ON enrollments(teacher_id, deleted, student_id, group_id);

-- Strict Private Lesson entity (never mixed into group enrollments)
CREATE TABLE IF NOT EXISTS private_lessons (
  teacher_id TEXT NOT NULL,
  id TEXT NOT NULL,
  student_id TEXT NOT NULL,
  subject TEXT NOT NULL,
  billing_mode TEXT NOT NULL,
  price_per_session REAL NOT NULL DEFAULT 0,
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
CREATE INDEX IF NOT EXISTS idx_private_lessons_teacher ON private_lessons(teacher_id, deleted, student_id);

CREATE TABLE IF NOT EXISTS sessions (
  teacher_id TEXT NOT NULL,
  id TEXT NOT NULL,
  group_id TEXT NOT NULL,
  enrollment_id TEXT,
  student_id TEXT,
  date TEXT NOT NULL,
  start_time TEXT NOT NULL,
  month INTEGER NOT NULL,
  year INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'completed', 'cancelled')),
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
CREATE INDEX IF NOT EXISTS idx_sessions_teacher_date ON sessions(teacher_id, deleted, date);

CREATE TABLE IF NOT EXISTS attendance (
  teacher_id TEXT NOT NULL,
  id TEXT NOT NULL,
  session_id TEXT NOT NULL,
  student_id TEXT NOT NULL,
  enrollment_id TEXT,
  status TEXT NOT NULL,
  is_charged INTEGER NOT NULL DEFAULT 1 CHECK (is_charged IN (0, 1)),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
  recorded_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0, 1)),
  deleted_at TEXT,
  server_seq INTEGER NOT NULL DEFAULT 0,
  data_json TEXT NOT NULL,
  PRIMARY KEY (teacher_id, id),
  FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_attendance_session ON attendance(teacher_id, deleted, session_id);
CREATE INDEX IF NOT EXISTS idx_attendance_student ON attendance(teacher_id, deleted, student_id);

CREATE TABLE IF NOT EXISTS payments (
  teacher_id TEXT NOT NULL,
  id TEXT NOT NULL,
  student_id TEXT NOT NULL,
  enrollment_id TEXT,
  group_id TEXT,
  amount REAL NOT NULL DEFAULT 0,
  payment_type TEXT NOT NULL,
  date TEXT NOT NULL,
  month INTEGER NOT NULL,
  year INTEGER NOT NULL,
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
CREATE INDEX IF NOT EXISTS idx_payments_student ON payments(teacher_id, deleted, student_id, date);

CREATE TABLE IF NOT EXISTS credit_logs (
  teacher_id TEXT NOT NULL,
  id TEXT NOT NULL,
  enrollment_id TEXT NOT NULL,
  student_id TEXT NOT NULL,
  group_id TEXT NOT NULL,
  type TEXT NOT NULL,
  sessions_delta REAL NOT NULL DEFAULT 0,
  date TEXT NOT NULL,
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
CREATE INDEX IF NOT EXISTS idx_credit_logs_enrollment ON credit_logs(teacher_id, deleted, enrollment_id);

CREATE TABLE IF NOT EXISTS behavior_logs (
  teacher_id TEXT NOT NULL,
  id TEXT NOT NULL,
  student_id TEXT NOT NULL,
  group_id TEXT,
  session_id TEXT,
  category TEXT NOT NULL,
  points REAL NOT NULL DEFAULT 0,
  timestamp TEXT NOT NULL,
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
CREATE INDEX IF NOT EXISTS idx_behavior_logs_student ON behavior_logs(teacher_id, deleted, student_id);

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
CREATE INDEX IF NOT EXISTS idx_student_reminders_student ON student_reminders(teacher_id, deleted, student_id, status);

CREATE TABLE IF NOT EXISTS homework_tests (
  teacher_id TEXT NOT NULL,
  id TEXT NOT NULL,
  title TEXT NOT NULL,
  subject TEXT,
  status TEXT NOT NULL DEFAULT 'active',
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

CREATE TABLE IF NOT EXISTS homework_assignments (
  teacher_id TEXT NOT NULL,
  id TEXT NOT NULL,
  test_id TEXT NOT NULL,
  student_id TEXT NOT NULL,
  group_id TEXT,
  status TEXT NOT NULL,
  assigned_at TEXT NOT NULL,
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

CREATE TABLE IF NOT EXISTS homework_question_results (
  teacher_id TEXT NOT NULL,
  id TEXT NOT NULL,
  assignment_id TEXT NOT NULL,
  is_correct INTEGER NOT NULL DEFAULT 0 CHECK (is_correct IN (0, 1)),
  points_scored REAL NOT NULL DEFAULT 0,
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

CREATE TABLE IF NOT EXISTS monthly_invoices (
  teacher_id TEXT NOT NULL,
  id TEXT NOT NULL,
  student_id TEXT NOT NULL,
  enrollment_id TEXT,
  month INTEGER NOT NULL,
  year INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'unpaid',
  amount_due REAL NOT NULL DEFAULT 0,
  amount_paid REAL NOT NULL DEFAULT 0,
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
CREATE INDEX IF NOT EXISTS idx_monthly_invoices_student ON monthly_invoices(teacher_id, deleted, student_id, year, month);

-- -----------------------------------------------------------------------------
-- 4. Authoritative Sync Operation Log, Delta Change Log & Tombstones
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sync_operations (
  teacher_id TEXT NOT NULL,
  op_id TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  op_type TEXT NOT NULL,
  outcome_status TEXT NOT NULL CHECK (outcome_status IN ('accepted', 'rejected', 'validation_error')),
  server_seq INTEGER NOT NULL DEFAULT 0,
  resulting_revision INTEGER NOT NULL DEFAULT 0,
  error_code TEXT,
  error_message TEXT,
  client_ts TEXT NOT NULL,
  applied_at TEXT NOT NULL,
  PRIMARY KEY (teacher_id, op_id),
  FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_sync_operations_seq ON sync_operations(teacher_id, server_seq);

CREATE TABLE IF NOT EXISTS sync_change_log (
  teacher_id TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  server_seq INTEGER NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  deleted INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0, 1)),
  deleted_at TEXT,
  client_updated_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  data_json TEXT,
  PRIMARY KEY (teacher_id, entity_type, entity_id),
  FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_sync_change_log_seq ON sync_change_log(teacher_id, server_seq);

CREATE TABLE IF NOT EXISTS tombstones (
  teacher_id TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  deleted_at TEXT NOT NULL,
  server_seq INTEGER NOT NULL DEFAULT 0,
  revision INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (teacher_id, entity_type, entity_id),
  FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE CASCADE
);

-- -----------------------------------------------------------------------------
-- 5. Cloudflare R2 Binary File Metadata & Upload Sessions
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS files (
  id TEXT PRIMARY KEY,
  teacher_id TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('student_profile_photo', 'student_attachment', 'homework_attachment', 'general')),
  original_file_name TEXT NOT NULL,
  content_type TEXT NOT NULL,
  byte_size INTEGER NOT NULL DEFAULT 0 CHECK (byte_size >= 0),
  sha256 TEXT,
  r2_key TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'PENDING_UPLOAD' CHECK (
    status IN ('PENDING_UPLOAD', 'UPLOADED', 'VERIFIED', 'ACTIVE', 'PENDING_DELETE', 'DELETED', 'FAILED')
  ),
  replaced_by_file_id TEXT,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  verified_at TEXT,
  deleted_at TEXT,
  FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_files_teacher_entity ON files(teacher_id, entity_type, entity_id, status);
CREATE INDEX IF NOT EXISTS idx_files_status_created ON files(status, created_at);

CREATE TABLE IF NOT EXISTS file_upload_sessions (
  upload_id TEXT PRIMARY KEY,
  file_id TEXT NOT NULL,
  teacher_id TEXT NOT NULL,
  r2_key TEXT NOT NULL,
  content_type TEXT NOT NULL,
  max_bytes INTEGER NOT NULL CHECK (max_bytes > 0),
  expected_sha256 TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING_UPLOAD' CHECK (
    status IN ('PENDING_UPLOAD', 'UPLOADED', 'COMPLETED', 'EXPIRED', 'ABORTED')
  ),
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  completed_at TEXT,
  FOREIGN KEY (file_id) REFERENCES files(id) ON DELETE CASCADE,
  FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_file_upload_sessions_teacher ON file_upload_sessions(teacher_id, status, expires_at);

-- -----------------------------------------------------------------------------
-- 6. Personal Google Drive Connections, OAuth CSRF States, Key Escrow & Backups
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS google_drive_connections (
  teacher_id TEXT PRIMARY KEY,
  google_email TEXT,
  google_name TEXT,
  drive_folder_id TEXT,
  drive_folder_name TEXT NOT NULL DEFAULT 'Classy Backups',
  encrypted_refresh_token TEXT,
  status TEXT NOT NULL DEFAULT 'disconnected' CHECK (status IN ('connected', 'expired', 'revoked', 'disconnected', 'error')),
  last_error TEXT,
  auto_daily_enabled INTEGER NOT NULL DEFAULT 0 CHECK (auto_daily_enabled IN (0, 1)),
  backup_every_n_syncs INTEGER NOT NULL DEFAULT 0,
  syncs_since_last_backup INTEGER NOT NULL DEFAULT 0,
  retention_count INTEGER NOT NULL DEFAULT 30,
  last_backup_at TEXT,
  last_backup_file_id TEXT,
  last_backup_checksum TEXT,
  connected_at TEXT,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS oauth_states (
  state_hash TEXT PRIMARY KEY,
  teacher_id TEXT NOT NULL,
  platform TEXT NOT NULL DEFAULT 'web' CHECK (platform IN ('web', 'android')),
  redirect_origin TEXT,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_oauth_states_expires ON oauth_states(expires_at);

CREATE TABLE IF NOT EXISTS backup_key_escrow (
  teacher_id TEXT PRIMARY KEY,
  kdf_salt TEXT NOT NULL,
  recovery_key_verifier_hash TEXT NOT NULL,
  wrapped_master_key_server TEXT NOT NULL,
  wrapped_master_key_user TEXT NOT NULL,
  has_custom_passphrase INTEGER NOT NULL DEFAULT 0 CHECK (has_custom_passphrase IN (0, 1)),
  key_version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS drive_backup_history (
  id TEXT PRIMARY KEY,
  teacher_id TEXT NOT NULL,
  drive_file_id TEXT,
  file_name TEXT NOT NULL,
  schema_version TEXT NOT NULL DEFAULT '1.0',
  app_version TEXT NOT NULL DEFAULT '2.1.0',
  trigger_type TEXT NOT NULL DEFAULT 'manual' CHECK (trigger_type IN ('manual', 'daily', 'post_sync')),
  status TEXT NOT NULL DEFAULT 'uploading' CHECK (status IN ('uploading', 'verified', 'failed', 'pruned')),
  checksum_sha256 TEXT NOT NULL,
  byte_size INTEGER NOT NULL DEFAULT 0,
  record_counts_json TEXT NOT NULL,
  encryption_mode TEXT NOT NULL DEFAULT 'AES-256-GCM',
  kdf_salt TEXT,
  wrapped_dek_escrow TEXT,
  error_message TEXT,
  created_at TEXT NOT NULL,
  verified_at TEXT,
  FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_drive_backups_teacher ON drive_backup_history(teacher_id, status, created_at);
