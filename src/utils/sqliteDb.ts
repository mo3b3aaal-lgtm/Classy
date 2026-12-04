import { Capacitor, registerPlugin } from '@capacitor/core';
import initSqlJs, { Database as SqlJsDatabase, SqlJsStatic } from 'sql.js';
import type {
  ClassyFileMetadata,
  FileUploadQueueItem,
  SyncEntityType,
  SyncOutboxOp,
} from '../types';

// ============================================================================
// Unified Local SQLite Engine (Android Native SQLite WAL + Web/Node sql.js)
// Shared schema & command protocol 1:1 with ClassyLocalDbHelper.java (v2)
// ============================================================================

export type SqliteCommand =
  | { kind: 'upsertEntity'; entityType: string; userId: string; data: any }
  | { kind: 'deleteEntity'; entityType: string; userId: string; id: string }
  | { kind: 'deleteAttendanceBySession'; userId: string; sessionId: string }
  | {
      kind: 'deleteByField';
      entityType: string;
      userId: string;
      column: 'student_id' | 'group_id' | 'enrollment_id' | 'session_id' | 'assignment_id';
      value: string;
    }
  | { kind: 'clearUserEntities'; userId: string }
  | { kind: 'upsertTombstone'; userId: string; entityType: string; id: string; deletedAt?: string }
  | { kind: 'deleteTombstone'; userId: string; entityType: string; id: string }
  | { kind: 'upsertAccount'; account: any }
  | { kind: 'replaceAccounts'; accounts: any[] }
  | { kind: 'setKv'; key: string; userId?: string; value: string }
  | { kind: 'deleteKv'; key: string }
  | { kind: 'setMeta'; key: string; value: string }
  | { kind: 'enqueueOutbox'; op: SyncOutboxOp }
  | {
      kind: 'updateOutboxStatus';
      opIds: string[];
      status: SyncOutboxOp['status'];
      opStatus?: SyncOutboxOp['opStatus'];
      resultCode?: string;
      syncedAt?: string;
      lastError?: string;
      nextRetryAt?: string;
      httpStatus?: number;
      incrementRetry?: boolean;
    }
  | { kind: 'clearUserOutbox'; userId: string }
  | { kind: 'setSyncCursor'; userId: string; lastServerSeq: number; cursorEpoch: number }
  | { kind: 'upsertFile'; userId: string; file: ClassyFileMetadata }
  | { kind: 'deleteFile'; userId: string; fileId: string }
  | { kind: 'clearUserFiles'; userId: string }
  | { kind: 'enqueueFileUpload'; item: FileUploadQueueItem }
  | {
      kind: 'updateFileUploadStatus';
      queueId: string;
      status: FileUploadQueueItem['status'];
      fileId?: string | null;
      lastError?: string | null;
      incrementRetry?: boolean;
    }
  | { kind: 'removeFileUpload'; queueId: string }
  | { kind: 'saveLegacyBackup'; id: string; checksum: string; snapshotJson: string; verified?: number };

export interface SqliteFullSnapshot {
  schemaMeta: Record<string, string>;
  kv: Record<string, string>;
  accounts: any[];
  students: any[];
  groups: any[];
  enrollments: any[];
  privateLessons: any[];
  sessions: any[];
  attendance: any[];
  payments: any[];
  creditLogs: any[];
  behaviorLogs: any[];
  studentReminders: any[];
  homeworkTests: any[];
  homeworkAssignments: any[];
  homeworkQuestionResults: any[];
  monthlyInvoices: any[];
  tombstones: any[];
  outboxOps: SyncOutboxOp[];
  files: ClassyFileMetadata[];
  fileUploadQueue: FileUploadQueueItem[];
  syncCursors: Record<string, { lastServerSeq: number; cursorEpoch: number }>;
}

export interface LocalDbNativePlugin {
  initDb(): Promise<{ success: boolean; engine: string }>;
  commitBatch(options: { commands: SqliteCommand[] }): Promise<{ success: boolean }>;
  loadFullSnapshot(): Promise<{ success: boolean; snapshot: SqliteFullSnapshot }>;
  getOutboxOps(options: { userId?: string }): Promise<{ success: boolean; ops: SyncOutboxOp[] }>;
  saveAuthCredentials(options: {
    userId: string;
    authToken: string;
    refreshToken: string;
    serverUrl: string;
    authExpired?: boolean;
  }): Promise<{ success: boolean }>;
  clearAuthCredentials(options: { userId?: string }): Promise<{ success: boolean }>;
  getIntegrityStats(): Promise<{ success: boolean; stats: Record<string, number> }>;
}

export const LocalDbNative = registerPlugin<LocalDbNativePlugin>('LocalDb');

export interface WebSqlitePersistenceAdapter {
  readBytes(): Promise<Uint8Array | null>;
  writeBytes(bytes: Uint8Array): Promise<void>;
  clearBytes?(): Promise<void>;
}

const DB_VERSION = 2;
const IDB_SQLITE_NAME = 'ClassySqliteWasmDB';
const IDB_SQLITE_VERSION = 1;
const IDB_SQLITE_STORE = 'sqlite_files';
const IDB_SQLITE_KEY = 'classy_local_db_v1';

const ALLOWED_FILTER_COLUMNS = new Set([
  'student_id',
  'group_id',
  'enrollment_id',
  'session_id',
  'assignment_id',
]);

export function tableForEntityType(entityType: string): string | null {
  switch (entityType) {
    case 'student':
      return 'students';
    case 'group':
      return 'groups';
    case 'enrollment':
      return 'enrollments';
    case 'privateLesson':
      return 'private_lessons';
    case 'session':
      return 'sessions';
    case 'attendance':
      return 'attendance';
    case 'payment':
      return 'payments';
    case 'creditLog':
      return 'credit_logs';
    case 'behaviorLog':
      return 'behavior_logs';
    case 'studentReminder':
      return 'student_reminders';
    case 'homeworkTest':
      return 'homework_tests';
    case 'homeworkAssignment':
      return 'homework_assignments';
    case 'homeworkQuestionResult':
      return 'homework_question_results';
    case 'monthlyInvoice':
      return 'monthly_invoices';
    default:
      return null;
  }
}

const DDL_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS schema_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS accounts (
    id TEXT PRIMARY KEY,
    email TEXT,
    name TEXT,
    phone TEXT,
    offline_password_hash TEXT,
    recovery_pin TEXT,
    auth_token TEXT,
    refresh_token TEXT,
    data_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS app_kv (
    key TEXT PRIMARY KEY,
    user_id TEXT,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS students (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    status TEXT NOT NULL,
    grade_level TEXT,
    phone TEXT,
    parent_phone TEXT,
    revision INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    data_json TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_students_user ON students(user_id, status)`,
  `CREATE TABLE IF NOT EXISTS groups (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    type TEXT NOT NULL,
    billing_type TEXT NOT NULL,
    default_price REAL NOT NULL,
    revision INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    data_json TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_groups_user ON groups(user_id)`,
  `CREATE TABLE IF NOT EXISTS enrollments (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    student_id TEXT NOT NULL,
    group_id TEXT NOT NULL,
    service_type TEXT NOT NULL,
    billing_type TEXT NOT NULL,
    custom_price REAL NOT NULL,
    status TEXT NOT NULL,
    revision INTEGER NOT NULL DEFAULT 1,
    joined_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    data_json TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_enrollments_user ON enrollments(user_id, student_id, group_id)`,
  `CREATE TABLE IF NOT EXISTS private_lessons (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    student_id TEXT NOT NULL,
    subject TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    revision INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    data_json TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_private_lessons_user ON private_lessons(user_id, student_id)`,
  `CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    group_id TEXT NOT NULL,
    enrollment_id TEXT,
    student_id TEXT,
    title TEXT NOT NULL,
    date TEXT NOT NULL,
    start_time TEXT,
    status TEXT NOT NULL,
    session_units REAL,
    hours REAL,
    revision INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    data_json TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_user_date ON sessions(user_id, date)`,
  `CREATE TABLE IF NOT EXISTS attendance (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    session_id TEXT NOT NULL,
    student_id TEXT NOT NULL,
    enrollment_id TEXT,
    status TEXT NOT NULL,
    is_charged INTEGER NOT NULL DEFAULT 1,
    session_units REAL,
    hours REAL,
    revision INTEGER NOT NULL DEFAULT 1,
    recorded_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    data_json TEXT NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_attendance_unique ON attendance(user_id, session_id, student_id)`,
  `CREATE TABLE IF NOT EXISTS payments (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    student_id TEXT NOT NULL,
    enrollment_id TEXT,
    group_id TEXT,
    amount REAL NOT NULL,
    payment_type TEXT NOT NULL,
    date TEXT NOT NULL,
    revision INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    data_json TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_payments_user ON payments(user_id, student_id)`,
  `CREATE TABLE IF NOT EXISTS credit_logs (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    enrollment_id TEXT NOT NULL,
    student_id TEXT NOT NULL,
    group_id TEXT NOT NULL,
    type TEXT NOT NULL,
    sessions_delta REAL NOT NULL,
    balance_after REAL NOT NULL,
    date TEXT NOT NULL,
    revision INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    data_json TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_credit_logs_user ON credit_logs(user_id, enrollment_id)`,
  `CREATE TABLE IF NOT EXISTS behavior_logs (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    student_id TEXT NOT NULL,
    group_id TEXT,
    session_id TEXT,
    category TEXT NOT NULL,
    tag TEXT NOT NULL,
    timestamp TEXT NOT NULL,
    revision INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    data_json TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_behavior_logs_user ON behavior_logs(user_id, student_id)`,
  `CREATE TABLE IF NOT EXISTS student_reminders (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    student_id TEXT NOT NULL,
    title TEXT NOT NULL,
    schedule_mode TEXT NOT NULL,
    target_date TEXT,
    target_time TEXT,
    scheduled_at TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    completed_at TEXT,
    notified_at TEXT,
    revision INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    data_json TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_student_reminders_user ON student_reminders(user_id, student_id, status)`,
  `CREATE TABLE IF NOT EXISTS homework_tests (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    status TEXT NOT NULL,
    revision INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    data_json TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS homework_assignments (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    test_id TEXT NOT NULL,
    student_id TEXT NOT NULL,
    group_id TEXT,
    status TEXT NOT NULL,
    revision INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    data_json TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS homework_question_results (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    assignment_id TEXT NOT NULL,
    question_id TEXT NOT NULL,
    is_correct INTEGER NOT NULL,
    points_scored REAL NOT NULL,
    points_available REAL NOT NULL,
    revision INTEGER NOT NULL DEFAULT 1,
    data_json TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS monthly_invoices (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    student_id TEXT NOT NULL,
    enrollment_id TEXT,
    month INTEGER NOT NULL,
    year INTEGER NOT NULL,
    status TEXT NOT NULL,
    revision INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    data_json TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_monthly_invoices_user ON monthly_invoices(user_id, student_id, year, month)`,
  `CREATE TABLE IF NOT EXISTS tombstones (
    composite_key TEXT PRIMARY KEY,
    id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    deleted_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_tombstones_user ON tombstones(user_id)`,
  `CREATE TABLE IF NOT EXISTS sync_cursors (
    user_id TEXT PRIMARY KEY,
    last_server_seq INTEGER NOT NULL DEFAULT 0,
    cursor_epoch INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS outbox_ops (
    op_id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    op_type TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    client_ts TEXT NOT NULL,
    local_seq INTEGER NOT NULL,
    base_revision INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'pending',
    op_status TEXT,
    result_code TEXT,
    retry_count INTEGER NOT NULL DEFAULT 0,
    next_retry_at TEXT,
    last_error TEXT,
    last_http_status INTEGER,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    synced_at TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS idx_outbox_pending ON outbox_ops(user_id, status, local_seq)`,
  `CREATE TABLE IF NOT EXISTS files (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    category TEXT NOT NULL,
    original_file_name TEXT NOT NULL,
    content_type TEXT NOT NULL,
    byte_size INTEGER NOT NULL DEFAULT 0,
    sha256 TEXT,
    status TEXT NOT NULL,
    replaced_by_file_id TEXT,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    data_json TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_files_user_entity ON files(user_id, entity_type, entity_id, status)`,
  `CREATE TABLE IF NOT EXISTS file_upload_queue (
    queue_id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    category TEXT NOT NULL,
    file_name TEXT NOT NULL,
    content_type TEXT NOT NULL,
    byte_size INTEGER NOT NULL DEFAULT 0,
    base64_data TEXT NOT NULL,
    sha256 TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    file_id TEXT,
    retry_count INTEGER NOT NULL DEFAULT 0,
    last_error TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_file_upload_queue_user ON file_upload_queue(user_id, status)`,
  `CREATE TABLE IF NOT EXISTS legacy_backups (
    id TEXT PRIMARY KEY,
    created_at TEXT NOT NULL,
    checksum TEXT NOT NULL,
    snapshot_json TEXT NOT NULL,
    verified INTEGER NOT NULL DEFAULT 0
  )`,
];

// ============================================================================
// IndexedDB binary store for Web/WebView sql.js durable persistence
// ============================================================================

let sqliteIdbPromise: Promise<IDBDatabase | null> | null = null;

function openSqliteIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (sqliteIdbPromise) return sqliteIdbPromise;
  sqliteIdbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open(IDB_SQLITE_NAME, IDB_SQLITE_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_SQLITE_STORE)) {
          db.createObjectStore(IDB_SQLITE_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return sqliteIdbPromise;
}

const defaultBrowserPersistenceAdapter: WebSqlitePersistenceAdapter = {
  async readBytes() {
    const idb = await openSqliteIdb();
    if (!idb) {
      return memoryFallbackBytes;
    }
    return await new Promise<Uint8Array | null>((resolve) => {
      try {
        const tx = idb.transaction(IDB_SQLITE_STORE, 'readonly');
        const req = tx.objectStore(IDB_SQLITE_STORE).get(IDB_SQLITE_KEY);
        req.onsuccess = () => {
          const val = req.result?.bytes;
          if (val instanceof Uint8Array) resolve(val);
          else if (val instanceof ArrayBuffer) resolve(new Uint8Array(val));
          else if (Array.isArray(val)) resolve(new Uint8Array(val));
          else resolve(null);
        };
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  },
  async writeBytes(bytes: Uint8Array) {
    memoryFallbackBytes = new Uint8Array(bytes);
    const idb = await openSqliteIdb();
    if (!idb) return;
    await new Promise<void>((resolve, reject) => {
      try {
        const tx = idb.transaction(IDB_SQLITE_STORE, 'readwrite');
        tx.objectStore(IDB_SQLITE_STORE).put({
          id: IDB_SQLITE_KEY,
          updatedAt: new Date().toISOString(),
          bytes: new Uint8Array(bytes),
        });
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error('IndexedDB sqlite commit error'));
        tx.onabort = () => reject(tx.error || new Error('IndexedDB sqlite commit aborted'));
      } catch (err) {
        reject(err);
      }
    });
  },
  async clearBytes() {
    memoryFallbackBytes = null;
    const idb = await openSqliteIdb();
    if (!idb) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = idb.transaction(IDB_SQLITE_STORE, 'readwrite');
        tx.objectStore(IDB_SQLITE_STORE).delete(IDB_SQLITE_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  },
};

let memoryFallbackBytes: Uint8Array | null = null;
let customWebAdapter: WebSqlitePersistenceAdapter | null = null;

export function setWebSqlitePersistenceAdapter(adapter: WebSqlitePersistenceAdapter | null): void {
  customWebAdapter = adapter;
}

function getWebAdapter(): WebSqlitePersistenceAdapter {
  return customWebAdapter || defaultBrowserPersistenceAdapter;
}

// ============================================================================
// Internal Web sql.js state & serialized write queue
// ============================================================================

let sqlJsStaticPromise: Promise<SqlJsStatic> | null = null;
let webDbInstance: SqlJsDatabase | null = null;
let initPromise: Promise<{ engine: string }> | null = null;
let writeQueue: Promise<void> = Promise.resolve();
let activeEngineName: string = 'uninitialized';

async function loadSqlJsStatic(): Promise<SqlJsStatic> {
  if (sqlJsStaticPromise) return sqlJsStaticPromise;
  sqlJsStaticPromise = (async () => {
    const isNode =
      typeof process !== 'undefined' &&
      Boolean((process as any).versions?.node);

    if (isNode) {
      // Load WASM directly from node_modules/public for headless Node/tsx/vitest tests
      const fs = await import(/* @vite-ignore */ 'node:fs');
      const path = await import(/* @vite-ignore */ 'node:path');
      const wasmPath = path.resolve(process.cwd(), 'node_modules/sql.js/dist/sql-wasm.wasm');
      const fallbackPublicPath = path.resolve(process.cwd(), 'public/sql-wasm.wasm');
      const resolvedPath = fs.existsSync(wasmPath) ? wasmPath : fallbackPublicPath;
      const wasmBinary = fs.readFileSync(resolvedPath);
      return await initSqlJs({ wasmBinary });
    }

    return await initSqlJs({
      locateFile: () => '/sql-wasm.wasm',
    });
  })();
  return sqlJsStaticPromise;
}

function ensureColumnExists(db: SqlJsDatabase, table: string, column: string, alterSql: string): void {
  const cols = queryRows(db, `PRAGMA table_info(${table})`);
  if (!cols.some((c) => String(c.name) === column)) {
    db.run(alterSql);
  }
}

function ensureWebSchema(db: SqlJsDatabase): void {
  db.run('PRAGMA foreign_keys = ON;');
  for (const stmt of DDL_STATEMENTS) {
    db.run(stmt);
  }

  // Check if upgrading from an existing v1 database BEFORE overwriting schema_version
  let prevVersion = '';
  try {
    const rows = queryRows(db, `SELECT value FROM schema_meta WHERE key = 'schema_version'`);
    if (rows.length > 0) prevVersion = String(rows[0].value || '');
  } catch {}

  if (prevVersion === '1') {
    db.run(
      `INSERT OR IGNORE INTO schema_meta (key, value) VALUES ('upgraded_from_schema_version', '1')`
    );
  }

  // Safe additive column migrations for v1 -> v2 SQLite files
  const entityTablesForRevision = [
    'students',
    'groups',
    'enrollments',
    'sessions',
    'attendance',
    'payments',
    'credit_logs',
    'behavior_logs',
    'homework_tests',
    'homework_assignments',
    'homework_question_results',
  ];
  for (const tbl of entityTablesForRevision) {
    ensureColumnExists(db, tbl, 'revision', `ALTER TABLE ${tbl} ADD COLUMN revision INTEGER NOT NULL DEFAULT 1`);
  }
  ensureColumnExists(db, 'outbox_ops', 'base_revision', `ALTER TABLE outbox_ops ADD COLUMN base_revision INTEGER NOT NULL DEFAULT 0`);
  ensureColumnExists(db, 'outbox_ops', 'op_status', `ALTER TABLE outbox_ops ADD COLUMN op_status TEXT`);
  ensureColumnExists(db, 'outbox_ops', 'result_code', `ALTER TABLE outbox_ops ADD COLUMN result_code TEXT`);

  db.run(
    `INSERT OR REPLACE INTO schema_meta (key, value) VALUES (?, ?)`,
    ['schema_version', String(DB_VERSION)]
  );
}

function applyCommandWeb(db: SqlJsDatabase, cmd: SqliteCommand, now: string): void {
  switch (cmd.kind) {
    case 'upsertEntity': {
      upsertEntityRowWeb(db, cmd.entityType, cmd.userId, cmd.data, now);
      break;
    }
    case 'deleteEntity': {
      const table = tableForEntityType(cmd.entityType);
      if (table) {
        db.run(`DELETE FROM ${table} WHERE id = ? AND user_id = ?`, [cmd.id, cmd.userId]);
      }
      break;
    }
    case 'deleteAttendanceBySession': {
      db.run(`DELETE FROM attendance WHERE session_id = ? AND user_id = ?`, [
        cmd.sessionId,
        cmd.userId,
      ]);
      break;
    }
    case 'deleteByField': {
      const table = tableForEntityType(cmd.entityType);
      if (table && ALLOWED_FILTER_COLUMNS.has(cmd.column)) {
        db.run(`DELETE FROM ${table} WHERE ${cmd.column} = ? AND user_id = ?`, [
          cmd.value,
          cmd.userId,
        ]);
      }
      break;
    }
    case 'clearUserEntities': {
      const tables = [
        'students',
        'groups',
        'enrollments',
        'private_lessons',
        'sessions',
        'attendance',
        'payments',
        'credit_logs',
        'behavior_logs',
        'student_reminders',
        'homework_tests',
        'homework_assignments',
        'homework_question_results',
        'monthly_invoices',
        'tombstones',
      ];
      for (const t of tables) {
        db.run(`DELETE FROM ${t} WHERE user_id = ?`, [cmd.userId]);
      }
      break;
    }
    case 'upsertTombstone': {
      const compositeKey = `${cmd.userId}:${cmd.entityType}:${cmd.id}`;
      db.run(
        `INSERT OR REPLACE INTO tombstones (composite_key, id, user_id, entity_type, deleted_at) VALUES (?, ?, ?, ?, ?)`,
        [compositeKey, cmd.id, cmd.userId, cmd.entityType, cmd.deletedAt || now]
      );
      break;
    }
    case 'deleteTombstone': {
      const compositeKey = `${cmd.userId}:${cmd.entityType}:${cmd.id}`;
      db.run(`DELETE FROM tombstones WHERE composite_key = ?`, [compositeKey]);
      break;
    }
    case 'upsertAccount': {
      const acc = cmd.account;
      db.run(
        `INSERT OR REPLACE INTO accounts (id, email, name, phone, offline_password_hash, recovery_pin, auth_token, refresh_token, data_json, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          acc.id,
          acc.email || '',
          acc.name || '',
          acc.phone || '',
          acc.offlinePasswordHash || '',
          acc.recoveryPin || '',
          acc.authToken || '',
          acc.refreshToken || '',
          JSON.stringify(acc),
          now,
        ]
      );
      break;
    }
    case 'replaceAccounts': {
      db.run(`DELETE FROM accounts`);
      for (const acc of cmd.accounts || []) {
        if (!acc || !acc.id) continue;
        db.run(
          `INSERT OR REPLACE INTO accounts (id, email, name, phone, offline_password_hash, recovery_pin, auth_token, refresh_token, data_json, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            acc.id,
            acc.email || '',
            acc.name || '',
            acc.phone || '',
            acc.offlinePasswordHash || '',
            acc.recoveryPin || '',
            acc.authToken || '',
            acc.refreshToken || '',
            JSON.stringify(acc),
            now,
          ]
        );
      }
      break;
    }
    case 'setKv': {
      db.run(
        `INSERT OR REPLACE INTO app_kv (key, user_id, value, updated_at) VALUES (?, ?, ?, ?)`,
        [cmd.key, cmd.userId || '', cmd.value, now]
      );
      break;
    }
    case 'deleteKv': {
      db.run(`DELETE FROM app_kv WHERE key = ?`, [cmd.key]);
      break;
    }
    case 'setMeta': {
      db.run(`INSERT OR REPLACE INTO schema_meta (key, value) VALUES (?, ?)`, [
        cmd.key,
        cmd.value,
      ]);
      break;
    }
    case 'enqueueOutbox': {
      const op = cmd.op;
      db.run(
        `INSERT OR REPLACE INTO outbox_ops (op_id, user_id, entity_type, entity_id, op_type, payload_json, client_ts, local_seq, base_revision, status, op_status, result_code, retry_count, next_retry_at, last_error, last_http_status, created_at, updated_at, synced_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          op.opId,
          op.userId,
          op.entityType,
          op.entityId,
          op.opType,
          op.payloadJson,
          op.clientTs,
          op.localSeq,
          Number(op.baseRevision || 0),
          op.status || 'pending',
          op.opStatus ?? null,
          op.resultCode ?? null,
          op.retryCount || 0,
          op.nextRetryAt ?? null,
          op.lastError ?? null,
          op.lastHttpStatus ?? null,
          op.createdAt || now,
          op.updatedAt || now,
          op.syncedAt ?? null,
        ]
      );
      break;
    }
    case 'updateOutboxStatus': {
      for (const opId of cmd.opIds || []) {
        if (cmd.incrementRetry) {
          db.run(
            `UPDATE outbox_ops SET status = ?, op_status = COALESCE(?, op_status), result_code = COALESCE(?, result_code), retry_count = retry_count + 1, next_retry_at = ?, last_error = ?, last_http_status = ?, updated_at = ? WHERE op_id = ?`,
            [
              cmd.status,
              cmd.opStatus ?? null,
              cmd.resultCode ?? null,
              cmd.nextRetryAt || null,
              cmd.lastError || null,
              cmd.httpStatus && cmd.httpStatus > 0 ? cmd.httpStatus : null,
              now,
              opId,
            ]
          );
        } else {
          db.run(
            `UPDATE outbox_ops SET status = ?, op_status = COALESCE(?, op_status), result_code = COALESCE(?, result_code), synced_at = COALESCE(?, synced_at), last_error = ?, next_retry_at = ?, last_http_status = COALESCE(?, last_http_status), updated_at = ? WHERE op_id = ?`,
            [
              cmd.status,
              cmd.opStatus ?? null,
              cmd.resultCode ?? null,
              cmd.syncedAt || null,
              cmd.status === 'synced' ? null : cmd.lastError || null,
              cmd.status === 'synced' ? null : cmd.nextRetryAt || null,
              cmd.httpStatus && cmd.httpStatus > 0 ? cmd.httpStatus : null,
              now,
              opId,
            ]
          );
        }
      }
      break;
    }
    case 'clearUserOutbox': {
      db.run(`DELETE FROM outbox_ops WHERE user_id = ?`, [cmd.userId]);
      break;
    }
    case 'setSyncCursor': {
      db.run(
        `INSERT OR REPLACE INTO sync_cursors (user_id, last_server_seq, cursor_epoch, updated_at) VALUES (?, ?, ?, ?)`,
        [cmd.userId, Number(cmd.lastServerSeq || 0), Number(cmd.cursorEpoch || 1), now]
      );
      break;
    }
    case 'upsertFile': {
      const f = cmd.file;
      const jsonStr = JSON.stringify({ ...f, teacherId: f.teacherId || cmd.userId });
      db.run(
        `INSERT OR REPLACE INTO files (id, user_id, entity_type, entity_id, category, original_file_name, content_type, byte_size, sha256, status, replaced_by_file_id, version, created_at, updated_at, deleted_at, data_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          f.id,
          cmd.userId,
          f.entityType || 'student',
          f.entityId || '',
          f.category || 'general',
          f.originalFileName || 'file',
          f.contentType || 'application/octet-stream',
          Number(f.byteSize || 0),
          f.sha256 ?? null,
          f.status || 'ACTIVE',
          f.replacedByFileId ?? null,
          Number(f.version || 1),
          f.createdAt || now,
          f.updatedAt || now,
          f.deletedAt ?? null,
          jsonStr,
        ]
      );
      break;
    }
    case 'deleteFile': {
      db.run(`DELETE FROM files WHERE id = ? AND user_id = ?`, [cmd.fileId, cmd.userId]);
      break;
    }
    case 'clearUserFiles': {
      db.run(`DELETE FROM files WHERE user_id = ?`, [cmd.userId]);
      db.run(`DELETE FROM file_upload_queue WHERE user_id = ?`, [cmd.userId]);
      break;
    }
    case 'enqueueFileUpload': {
      const item = cmd.item;
      db.run(
        `INSERT OR REPLACE INTO file_upload_queue (queue_id, user_id, entity_type, entity_id, category, file_name, content_type, byte_size, base64_data, sha256, status, file_id, retry_count, last_error, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          item.queueId,
          item.userId,
          item.entityType,
          item.entityId,
          item.category,
          item.fileName,
          item.contentType,
          Number(item.byteSize || 0),
          item.base64Data,
          item.sha256 ?? null,
          item.status || 'pending',
          item.fileId ?? null,
          Number(item.retryCount || 0),
          item.lastError ?? null,
          item.createdAt || now,
          item.updatedAt || now,
        ]
      );
      break;
    }
    case 'updateFileUploadStatus': {
      if (cmd.incrementRetry) {
        db.run(
          `UPDATE file_upload_queue SET status = ?, file_id = COALESCE(?, file_id), last_error = ?, retry_count = retry_count + 1, updated_at = ? WHERE queue_id = ?`,
          [cmd.status, cmd.fileId ?? null, cmd.lastError ?? null, now, cmd.queueId]
        );
      } else {
        db.run(
          `UPDATE file_upload_queue SET status = ?, file_id = COALESCE(?, file_id), last_error = ?, updated_at = ? WHERE queue_id = ?`,
          [cmd.status, cmd.fileId ?? null, cmd.lastError ?? null, now, cmd.queueId]
        );
      }
      break;
    }
    case 'removeFileUpload': {
      db.run(`DELETE FROM file_upload_queue WHERE queue_id = ?`, [cmd.queueId]);
      break;
    }
    case 'saveLegacyBackup': {
      db.run(
        `INSERT OR REPLACE INTO legacy_backups (id, created_at, checksum, snapshot_json, verified) VALUES (?, ?, ?, ?, ?)`,
        [cmd.id, now, cmd.checksum, cmd.snapshotJson, cmd.verified ?? 0]
      );
      break;
    }
    default:
      throw new Error(`Unknown sqlite command kind: ${(cmd as any).kind}`);
  }
}

function upsertEntityRowWeb(
  db: SqlJsDatabase,
  entityType: string,
  userId: string,
  data: any,
  now: string
): void {
  const id = String(data.id);
  const createdAt = String(data.createdAt || data.recordedAt || now);
  const updatedAt = String(data.updatedAt || data.recordedAt || now);
  const jsonStr = JSON.stringify({ ...data, userId: data.userId || userId });

  switch (entityType) {
    case 'student':
      db.run(
        `INSERT OR REPLACE INTO students (id, user_id, name, status, grade_level, phone, parent_phone, revision, created_at, updated_at, data_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          userId,
          String(data.name || ''),
          String(data.status || 'active'),
          data.gradeLevel || '',
          data.phone || '',
          data.parentPhone || '',
          Number(data.revision || 1),
          createdAt,
          updatedAt,
          jsonStr,
        ]
      );
      break;
    case 'group':
      db.run(
        `INSERT OR REPLACE INTO groups (id, user_id, name, type, billing_type, default_price, revision, created_at, updated_at, data_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          userId,
          String(data.name || ''),
          String(data.type || 'group'),
          String(data.billingType || 'monthly'),
          Number(data.defaultPrice || 0),
          Number(data.revision || 1),
          createdAt,
          updatedAt,
          jsonStr,
        ]
      );
      break;
    case 'enrollment':
      db.run(
        `INSERT OR REPLACE INTO enrollments (id, user_id, student_id, group_id, service_type, billing_type, custom_price, status, revision, joined_at, updated_at, data_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          userId,
          String(data.studentId || ''),
          String(data.groupId || ''),
          String(data.serviceType || 'group'),
          String(data.billingType || 'monthly'),
          Number(data.customPrice || 0),
          String(data.status || 'active'),
          Number(data.revision || 1),
          String(data.joinedAt || createdAt),
          updatedAt,
          jsonStr,
        ]
      );
      break;
    case 'privateLesson':
      db.run(
        `INSERT OR REPLACE INTO private_lessons (id, user_id, student_id, subject, status, revision, created_at, updated_at, data_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          userId,
          String(data.studentId || ''),
          String(data.subject || ''),
          String(data.status || 'active'),
          Number(data.revision || 1),
          createdAt,
          updatedAt,
          jsonStr,
        ]
      );
      break;
    case 'session':
      db.run(
        `INSERT OR REPLACE INTO sessions (id, user_id, group_id, enrollment_id, student_id, title, date, start_time, status, session_units, hours, revision, created_at, updated_at, data_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          userId,
          String(data.groupId || ''),
          data.enrollmentId ?? null,
          data.studentId ?? null,
          String(data.title || ''),
          String(data.date || ''),
          String(data.startTime || ''),
          String(data.status || 'scheduled'),
          data.sessionUnits !== undefined && data.sessionUnits !== null ? Number(data.sessionUnits) : null,
          data.hours !== undefined && data.hours !== null ? Number(data.hours) : null,
          Number(data.revision || 1),
          createdAt,
          updatedAt,
          jsonStr,
        ]
      );
      break;
    case 'attendance':
      db.run(
        `INSERT OR REPLACE INTO attendance (id, user_id, session_id, student_id, enrollment_id, status, is_charged, session_units, hours, revision, recorded_at, updated_at, data_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          userId,
          String(data.sessionId || ''),
          String(data.studentId || ''),
          data.enrollmentId ?? null,
          String(data.status || 'present'),
          data.isCharged === false ? 0 : 1,
          data.sessionUnits !== undefined && data.sessionUnits !== null ? Number(data.sessionUnits) : null,
          data.hours !== undefined && data.hours !== null ? Number(data.hours) : null,
          Number(data.revision || 1),
          String(data.recordedAt || now),
          updatedAt,
          jsonStr,
        ]
      );
      break;
    case 'payment':
      db.run(
        `INSERT OR REPLACE INTO payments (id, user_id, student_id, enrollment_id, group_id, amount, payment_type, date, revision, created_at, updated_at, data_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          userId,
          String(data.studentId || ''),
          data.enrollmentId ?? null,
          data.groupId ?? null,
          Number(data.amount || 0),
          String(data.paymentType || 'custom_amount'),
          String(data.date || ''),
          Number(data.revision || 1),
          createdAt,
          updatedAt,
          jsonStr,
        ]
      );
      break;
    case 'creditLog':
      db.run(
        `INSERT OR REPLACE INTO credit_logs (id, user_id, enrollment_id, student_id, group_id, type, sessions_delta, balance_after, date, revision, created_at, updated_at, data_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          userId,
          String(data.enrollmentId || ''),
          String(data.studentId || ''),
          String(data.groupId || ''),
          String(data.type || 'adjustment'),
          Number(data.sessionsDelta || 0),
          Number(data.balanceAfter || 0),
          String(data.date || ''),
          Number(data.revision || 1),
          createdAt,
          updatedAt,
          jsonStr,
        ]
      );
      break;
    case 'behaviorLog':
      db.run(
        `INSERT OR REPLACE INTO behavior_logs (id, user_id, student_id, group_id, session_id, category, tag, timestamp, revision, created_at, updated_at, data_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          userId,
          String(data.studentId || ''),
          data.groupId ?? null,
          data.sessionId ?? null,
          String(data.category || 'neutral'),
          String(data.tag || ''),
          String(data.timestamp || createdAt),
          Number(data.revision || 1),
          createdAt,
          updatedAt,
          jsonStr,
        ]
      );
      break;
    case 'studentReminder':
      db.run(
        `INSERT OR REPLACE INTO student_reminders (id, user_id, student_id, title, schedule_mode, target_date, target_time, scheduled_at, status, completed_at, notified_at, revision, created_at, updated_at, data_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          userId,
          String(data.studentId || ''),
          String(data.title || ''),
          data.scheduleMode === 'next_lesson' ? 'next_lesson' : 'fixed',
          data.targetDate ?? null,
          data.targetTime ?? null,
          data.scheduledAt ?? null,
          data.status === 'completed' ? 'completed' : 'pending',
          data.completedAt ?? null,
          data.notifiedAt ?? null,
          Number(data.revision || 1),
          createdAt,
          updatedAt,
          jsonStr,
        ]
      );
      break;
    case 'homeworkTest':
      db.run(
        `INSERT OR REPLACE INTO homework_tests (id, user_id, title, status, revision, created_at, updated_at, data_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, userId, String(data.title || ''), String(data.status || 'active'), Number(data.revision || 1), createdAt, updatedAt, jsonStr]
      );
      break;
    case 'homeworkAssignment':
      db.run(
        `INSERT OR REPLACE INTO homework_assignments (id, user_id, test_id, student_id, group_id, status, revision, created_at, updated_at, data_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          userId,
          String(data.testId || ''),
          String(data.studentId || ''),
          data.groupId ?? null,
          String(data.status || 'PENDING'),
          Number(data.revision || 1),
          createdAt,
          updatedAt,
          jsonStr,
        ]
      );
      break;
    case 'homeworkQuestionResult':
      db.run(
        `INSERT OR REPLACE INTO homework_question_results (id, user_id, assignment_id, question_id, is_correct, points_scored, points_available, revision, data_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          userId,
          String(data.assignmentId || ''),
          String(data.questionId ?? ''),
          data.isCorrect ? 1 : 0,
          Number(data.pointsScored || 0),
          Number(data.pointsAvailable || 0),
          Number(data.revision || 1),
          jsonStr,
        ]
      );
      break;
    case 'monthlyInvoice':
      db.run(
        `INSERT OR REPLACE INTO monthly_invoices (id, user_id, student_id, enrollment_id, month, year, status, revision, created_at, updated_at, data_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          userId,
          String(data.studentId || ''),
          data.enrollmentId ?? null,
          Number(data.month || 1),
          Number(data.year || 2026),
          String(data.status || 'unpaid'),
          Number(data.revision || 1),
          createdAt,
          updatedAt,
          jsonStr,
        ]
      );
      break;
    default:
      break;
  }
}

function queryRows(db: SqlJsDatabase, sql: string, params: any[] = []): any[] {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows: any[] = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject());
  }
  stmt.free();
  return rows;
}

function readJsonListWeb(db: SqlJsDatabase, table: string): any[] {
  const rows = queryRows(db, `SELECT data_json FROM ${table}`);
  const out: any[] = [];
  for (const r of rows) {
    try {
      out.push(JSON.parse(String(r.data_json)));
    } catch {}
  }
  return out;
}

function loadFullSnapshotWeb(db: SqlJsDatabase): SqliteFullSnapshot {
  const schemaMeta: Record<string, string> = {};
  for (const r of queryRows(db, `SELECT key, value FROM schema_meta`)) {
    schemaMeta[String(r.key)] = String(r.value);
  }

  const kv: Record<string, string> = {};
  for (const r of queryRows(db, `SELECT key, value FROM app_kv`)) {
    kv[String(r.key)] = String(r.value);
  }

  const tombstones = queryRows(
    db,
    `SELECT id, user_id, entity_type, deleted_at FROM tombstones`
  ).map((r) => ({
    id: String(r.id),
    userId: String(r.user_id),
    entityType: String(r.entity_type),
    deletedAt: String(r.deleted_at),
  }));

  const outboxOps: SyncOutboxOp[] = queryRows(
    db,
    `SELECT op_id, user_id, entity_type, entity_id, op_type, payload_json, client_ts, local_seq, base_revision, status, op_status, result_code, retry_count, next_retry_at, last_error, last_http_status, created_at, updated_at, synced_at
     FROM outbox_ops WHERE status != 'synced' ORDER BY local_seq ASC`
  ).map((r) => ({
    opId: String(r.op_id),
    userId: String(r.user_id),
    entityType: String(r.entity_type) as SyncEntityType,
    entityId: String(r.entity_id),
    opType: String(r.op_type) as SyncOutboxOp['opType'],
    payloadJson: String(r.payload_json),
    clientTs: String(r.client_ts),
    localSeq: Number(r.local_seq),
    baseRevision: Number(r.base_revision || 0),
    status: String(r.status) as SyncOutboxOp['status'],
    opStatus: (r.op_status ? String(r.op_status) : null) as SyncOutboxOp['opStatus'],
    resultCode: r.result_code ? String(r.result_code) : null,
    retryCount: Number(r.retry_count || 0),
    nextRetryAt: r.next_retry_at ? String(r.next_retry_at) : null,
    lastError: r.last_error ? String(r.last_error) : null,
    lastHttpStatus: r.last_http_status !== null && r.last_http_status !== undefined ? Number(r.last_http_status) : null,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
    syncedAt: r.synced_at ? String(r.synced_at) : null,
  }));

  const files = readJsonListWeb(db, 'files');
  const fileUploadQueue: FileUploadQueueItem[] = queryRows(
    db,
    `SELECT queue_id, user_id, entity_type, entity_id, category, file_name, content_type, byte_size, base64_data, sha256, status, file_id, retry_count, last_error, created_at, updated_at
     FROM file_upload_queue WHERE status != 'completed' ORDER BY created_at ASC`
  ).map((r) => ({
    queueId: String(r.queue_id),
    userId: String(r.user_id),
    entityType: String(r.entity_type),
    entityId: String(r.entity_id),
    category: String(r.category) as FileUploadQueueItem['category'],
    fileName: String(r.file_name),
    contentType: String(r.content_type),
    byteSize: Number(r.byte_size || 0),
    base64Data: String(r.base64_data),
    sha256: r.sha256 ? String(r.sha256) : undefined,
    status: String(r.status) as FileUploadQueueItem['status'],
    fileId: r.file_id ? String(r.file_id) : null,
    retryCount: Number(r.retry_count || 0),
    lastError: r.last_error ? String(r.last_error) : null,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  }));

  const syncCursors: Record<string, { lastServerSeq: number; cursorEpoch: number }> = {};
  for (const r of queryRows(db, `SELECT user_id, last_server_seq, cursor_epoch FROM sync_cursors`)) {
    syncCursors[String(r.user_id)] = {
      lastServerSeq: Number(r.last_server_seq || 0),
      cursorEpoch: Number(r.cursor_epoch || 1),
    };
  }

  return {
    schemaMeta,
    kv,
    accounts: readJsonListWeb(db, 'accounts'),
    students: readJsonListWeb(db, 'students'),
    groups: readJsonListWeb(db, 'groups'),
    enrollments: readJsonListWeb(db, 'enrollments'),
    privateLessons: readJsonListWeb(db, 'private_lessons'),
    sessions: readJsonListWeb(db, 'sessions'),
    attendance: readJsonListWeb(db, 'attendance'),
    payments: readJsonListWeb(db, 'payments'),
    creditLogs: readJsonListWeb(db, 'credit_logs'),
    behaviorLogs: readJsonListWeb(db, 'behavior_logs'),
    studentReminders: readJsonListWeb(db, 'student_reminders'),
    homeworkTests: readJsonListWeb(db, 'homework_tests'),
    homeworkAssignments: readJsonListWeb(db, 'homework_assignments'),
    homeworkQuestionResults: readJsonListWeb(db, 'homework_question_results'),
    monthlyInvoices: readJsonListWeb(db, 'monthly_invoices'),
    tombstones,
    outboxOps,
    files,
    fileUploadQueue,
    syncCursors,
  };
}

// ============================================================================
// Public Unified SQLite API
// ============================================================================

export function isNativeSqlitePlatform(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function getActiveSqliteEngineName(): string {
  return activeEngineName;
}

export async function initSqliteEngine(): Promise<{ engine: string }> {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    if (isNativeSqlitePlatform()) {
      const res = await LocalDbNative.initDb();
      activeEngineName = res?.engine || 'android-sqlite-wal';
      return { engine: activeEngineName };
    }

    const SQL = await loadSqlJsStatic();
    const savedBytes = await getWebAdapter().readBytes();
    if (savedBytes && savedBytes.byteLength > 0) {
      webDbInstance = new SQL.Database(savedBytes);
    } else {
      webDbInstance = new SQL.Database();
    }
    ensureWebSchema(webDbInstance);
    await getWebAdapter().writeBytes(webDbInstance.export());
    activeEngineName = 'web-sqljs-indexeddb';
    return { engine: activeEngineName };
  })();

  try {
    return await initPromise;
  } catch (err) {
    initPromise = null;
    throw err;
  }
}

/**
 * Closes and reloads the Web sql.js instance from persistent storage (IndexedDB or test file/memory adapter)
 * so integration tests can truly simulate process termination and cold restart.
 */
export async function closeAndReopenWebSqliteForTests(): Promise<void> {
  if (webDbInstance) {
    try {
      webDbInstance.close();
    } catch {}
    webDbInstance = null;
  }
  initPromise = null;
  writeQueue = Promise.resolve();
  activeEngineName = 'uninitialized';
  await initSqliteEngine();
}

export async function resetWebSqliteForTests(clearPersistedBytes = true): Promise<void> {
  if (webDbInstance) {
    try {
      webDbInstance.close();
    } catch {}
    webDbInstance = null;
  }
  initPromise = null;
  writeQueue = Promise.resolve();
  activeEngineName = 'uninitialized';
  if (clearPersistedBytes) {
    memoryFallbackBytes = null;
    await getWebAdapter().clearBytes?.();
  }
}

export function commitSqliteBatch(commands: SqliteCommand[]): Promise<void> {
  if (!commands || commands.length === 0) return Promise.resolve();

  const runTask = async () => {
    await initSqliteEngine();
    if (isNativeSqlitePlatform()) {
      const res = await LocalDbNative.commitBatch({ commands });
      if (!res?.success) {
        throw new Error('Native SQLite batch commit returned false');
      }
      return;
    }

    if (!webDbInstance) {
      throw new Error('Web SQLite instance not initialized');
    }

    const now = new Date().toISOString();
    webDbInstance.run('BEGIN IMMEDIATE TRANSACTION;');
    try {
      for (const cmd of commands) {
        applyCommandWeb(webDbInstance, cmd, now);
      }
      webDbInstance.run('COMMIT;');
    } catch (err) {
      try {
        webDbInstance.run('ROLLBACK;');
      } catch {}
      throw err;
    }

    // Flush exported SQLite binary cleanly to durable storage BEFORE resolving
    const bytes = webDbInstance.export();
    await getWebAdapter().writeBytes(bytes);
  };

  // Serialize writes strictly in FIFO order; recover queue even if a previous batch failed
  const chained = writeQueue.then(runTask, runTask);
  writeQueue = chained.catch(() => {});
  return chained;
}

export async function loadSqliteFullSnapshot(): Promise<SqliteFullSnapshot> {
  await initSqliteEngine();
  if (isNativeSqlitePlatform()) {
    const res = await LocalDbNative.loadFullSnapshot();
    if (!res?.success || !res.snapshot) {
      throw new Error('Native SQLite snapshot load failed');
    }
    return res.snapshot;
  }

  // Wait for any pending write transaction to flush first
  await writeQueue;
  if (!webDbInstance) {
    throw new Error('Web SQLite instance not initialized');
  }
  return loadFullSnapshotWeb(webDbInstance);
}

export async function getSqliteIntegrityStats(): Promise<Record<string, number>> {
  await initSqliteEngine();
  if (isNativeSqlitePlatform()) {
    const res = await LocalDbNative.getIntegrityStats();
    return res?.stats || {};
  }
  await writeQueue;
  if (!webDbInstance) return {};
  const tables = [
    'students',
    'groups',
    'enrollments',
    'sessions',
    'attendance',
    'payments',
    'credit_logs',
    'behavior_logs',
    'student_reminders',
    'homework_tests',
    'homework_assignments',
    'homework_question_results',
    'outbox_ops',
  ];
  const stats: Record<string, number> = {};
  for (const t of tables) {
    const rows = queryRows(webDbInstance, `SELECT COUNT(*) as cnt FROM ${t}`);
    stats[t] = Number(rows[0]?.cnt || 0);
  }
  return stats;
}

export async function saveNativeAuthCredentials(params: {
  userId: string;
  authToken: string;
  refreshToken: string;
  serverUrl: string;
  authExpired?: boolean;
}): Promise<void> {
  if (!isNativeSqlitePlatform()) return;
  try {
    await LocalDbNative.saveAuthCredentials(params);
  } catch (err) {
    console.warn('[SQLite] Failed saving native auth prefs:', err);
  }
}

export async function clearNativeAuthCredentials(userId?: string): Promise<void> {
  if (!isNativeSqlitePlatform()) return;
  try {
    await LocalDbNative.clearAuthCredentials({ userId });
  } catch (err) {
    console.warn('[SQLite] Failed clearing native auth prefs:', err);
  }
}
