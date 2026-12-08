// =============================================================================
// Cloudflare Workers + D1 + R2 Core Type Definitions for Classy
// =============================================================================

export interface D1Meta {
  duration: number;
  changes: number;
  last_row_id: number;
  rows_read?: number;
  rows_written?: number;
}

export interface D1Result<T = Record<string, unknown>> {
  results: T[];
  success: boolean;
  meta: D1Meta;
}

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  run<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]>;
  exec?(query: string): Promise<unknown>;
}

// Cloudflare R2 Binding Minimal Web-Standard Types
export interface R2HttpMetadata {
  contentType?: string;
  contentDisposition?: string;
  cacheControl?: string;
}

export interface R2PutOptions {
  httpMetadata?: R2HttpMetadata;
  customMetadata?: Record<string, string>;
  sha256?: ArrayBuffer | Uint8Array | string;
}

export interface R2Object {
  key: string;
  size: number;
  etag: string;
  httpMetadata?: R2HttpMetadata;
  customMetadata?: Record<string, string>;
  uploaded?: Date;
}

export interface R2ObjectBody extends R2Object {
  body: ReadableStream<Uint8Array>;
  arrayBuffer(): Promise<ArrayBuffer>;
}

export interface R2Objects {
  objects: R2Object[];
  truncated: boolean;
  cursor?: string;
}

export interface R2ListOptions {
  prefix?: string;
  limit?: number;
  cursor?: string;
}

export interface R2Bucket {
  head(key: string): Promise<R2Object | null>;
  get(key: string): Promise<R2ObjectBody | null>;
  put(
    key: string,
    value: ArrayBuffer | Uint8Array | ReadableStream<Uint8Array> | string | null,
    options?: R2PutOptions
  ): Promise<R2Object | null>;
  delete(keys: string | string[]): Promise<void>;
  list(options?: R2ListOptions): Promise<R2Objects>;
}

export interface AssetsFetcher {
  fetch(request: Request): Promise<Response>;
}

/** Minimal shape of the Workers AI binding. Declared here so the type does not
 *  depend on the exact name a given @cloudflare/workers-types version ships. */
export interface AiBinding {
  run(model: string, input: Record<string, any>): Promise<any>;
}

export interface Env {
  DB: D1Database;
  /** Workers AI binding - the assistant's model */
  AI: AiBinding;
  ASSISTANT_MODEL?: string;
  ASSISTANT_MAX_STEPS?: string;
  BUCKET?: R2Bucket;
  ASSETS?: AssetsFetcher;
  APP_VERSION?: string;
  BACKUP_SCHEMA_VERSION?: string;
  GOOGLE_DRIVE_FOLDER_NAME?: string;
  DEFAULT_BACKUP_RETENTION?: string;
  ALLOWED_ORIGINS?: string;
  JWT_HMAC_SECRET?: string;
  DRIVE_TOKEN_ENCRYPTION_KEY?: string;
  BACKUP_KEK_MASTER_SECRET?: string;
  GOOGLE_OAUTH_CLIENT_ID?: string;
  GOOGLE_OAUTH_CLIENT_SECRET?: string;
  GOOGLE_OAUTH_REDIRECT_URI?: string;
  GEMINI_API_KEY?: string;
  /** Optional custom Google API endpoints for isolated unit/E2E testing */
  __TEST_GOOGLE_OAUTH_URL__?: string;
  __TEST_GOOGLE_TOKEN_URL__?: string;
  __TEST_GOOGLE_DRIVE_API_URL__?: string;
  __TEST_GOOGLE_DRIVE_UPLOAD_URL__?: string;
}

export interface TeacherRow {
  id: string;
  email: string;
  name: string;
  phone: string;
  subject: string;
  center_or_school: string;
  password_hash: string;
  recovery_pin: string;
  created_at: string;
  updated_at: string;
  last_login_at?: string | null;
}

export type SyncOpOutcomeStatus =
  | 'accepted'
  | 'already_applied'
  | 'rejected'
  | 'retryable_failure'
  | 'validation_error';

export interface IncomingSyncOperation {
  opId: string;
  entityType: string;
  entityId: string;
  opType: 'upsert' | 'delete' | 'profile' | 'reset';
  baseRevision?: number;
  payload?: any;
  payloadJson?: string;
  clientTs?: string;
  localSeq?: number;
}

export interface SyncOpResult {
  opId: string;
  entityType: string;
  entityId: string;
  status: SyncOpOutcomeStatus;
  serverSeq?: number;
  revision?: number;
  errorCode?: string;
  error?: string;
  conflictWinner?: 'server' | 'client' | 'merged';
}

export interface SyncDeltaRecord {
  entityType: string;
  entityId: string;
  deleted: boolean;
  deletedAt: string | null;
  clientUpdatedAt: string;
  updatedAt: string;
  serverSeq: number;
  revision: number;
  data: any | null;
}

export type FileCategory =
  | 'student_profile_photo'
  | 'student_attachment'
  | 'homework_attachment'
  | 'general';

export type FileLifecycleStatus =
  | 'PENDING_UPLOAD'
  | 'UPLOADED'
  | 'VERIFIED'
  | 'ACTIVE'
  | 'PENDING_DELETE'
  | 'DELETED'
  | 'FAILED';

export interface SyncFileRecord {
  id: string;
  teacherId: string;
  entityType: string;
  entityId: string;
  category: FileCategory;
  originalFileName: string;
  contentType: string;
  byteSize: number;
  sha256: string | null;
  status: FileLifecycleStatus;
  replacedByFileId: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
  verifiedAt: string | null;
  deletedAt: string | null;
  downloadUrl: string;
}

export type BackupTriggerType = 'manual' | 'daily' | 'post_sync';
export type ConflictResolutionMode = 'merge_prefer_cloud' | 'merge_prefer_backup' | 'replace_all';

export interface BackupRecordCounts {
  students: number;
  groups: number;
  enrollments: number;
  privateLessons: number;
  sessions: number;
  attendance: number;
  payments: number;
  creditLogs: number;
  behaviorLogs: number;
  studentReminders: number;
  homeworkTests: number;
  homeworkAssignments: number;
  homeworkQuestionResults: number;
  monthlyInvoices: number;
  tombstones: number;
}

export interface TeacherBackupSnapshot {
  schemaVersion: string;
  appCompatibilityVersion: string;
  teacherId: string;
  teacherMeta: {
    name: string;
    email: string;
    subject?: string;
    centerOrSchool?: string;
  };
  createdAt: string;
  recordCounts: BackupRecordCounts;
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
  teacherProfile: Record<string, any> | null;
  notificationSettings: Record<string, any> | null;
  appSettings: Record<string, any> | null;
  resetAllBefore?: string | null;
}

export interface EncryptedBackupEnvelope {
  format: 'classy-encrypted-backup-v1';
  schemaVersion: string;
  appCompatibilityVersion: string;
  teacherId: string;
  createdAt: string;
  triggerType: BackupTriggerType;
  encryption: {
    algorithm: 'AES-256-GCM';
    kdf: 'PBKDF2-SHA256';
    kdfIterations: number;
    kdfSalt: string;
    iv: string;
    wrappedDekUser: string;
    wrappedDekServer?: string | null;
    keyVersion: number;
  };
  recordCounts: BackupRecordCounts;
  checksumSha256: string;
  ciphertext: string;
}

export class DatabaseUnavailableError extends Error {
  public readonly status = 503;
  public readonly retryable = true;
  public readonly errorCode = 'DATABASE_UNAVAILABLE';
  public readonly causeCode?: string;

  constructor(
    message = 'تعذر الاتصال بقاعدة البيانات السحابية حالياً؛ تم تأمين بياناتك محلياً وسيُعاد المحاولة تلقائياً.',
    causeCode?: string
  ) {
    super(message);
    this.name = 'DatabaseUnavailableError';
    this.causeCode = causeCode;
  }
}

export class StorageUnavailableError extends Error {
  public readonly status = 503;
  public readonly retryable = true;
  public readonly errorCode = 'R2_STORAGE_UNAVAILABLE';

  constructor(message = 'خدمة تخزين الملفات السحابية R2 غير متاحة حالياً.') {
    super(message);
    this.name = 'StorageUnavailableError';
  }
}

export class AuthDomainError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(message: string, status = 401, code = 'AUTHENTICATION_FAILED') {
    super(message);
    this.name = 'AuthDomainError';
    this.status = status;
    this.code = code;
  }
}

export class SyncDomainError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly extra?: Record<string, unknown>;

  constructor(
    message: string,
    status = 400,
    code = 'SYNC_ERROR',
    extra?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'SyncDomainError';
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

export class FileDomainError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(message: string, status = 400, code = 'FILE_ERROR') {
    super(message);
    this.name = 'FileDomainError';
    this.status = status;
    this.code = code;
  }
}

export class DriveDomainError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly needsReconnect: boolean;

  constructor(
    message: string,
    status = 400,
    code = 'DRIVE_ERROR',
    needsReconnect = false
  ) {
    super(message);
    this.name = 'DriveDomainError';
    this.status = status;
    this.code = code;
    this.needsReconnect = needsReconnect;
  }
}
