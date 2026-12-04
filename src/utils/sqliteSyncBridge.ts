import { getServerApiBaseUrl } from './network';
import {
  logPersistenceDiag,
  purgeLeakedSessionBackups,
  PersistentSyncQueueState,
  createDefaultSyncQueueState,
  getSyncQueueState,
  saveSyncQueueState,
  setDurableKvBridge,
} from './durableStorageHelper';
import {
  commitSqliteBatch,
  getSqliteIntegrityStats,
  initSqliteEngine,
  isNativeSqlitePlatform,
  loadSqliteFullSnapshot,
  resetWebSqliteForTests,
  saveNativeAuthCredentials,
  clearNativeAuthCredentials,
  SqliteCommand,
  SqliteFullSnapshot,
  tableForEntityType,
} from './sqliteDb';
import type {
  ClassyFileMetadata,
  FileUploadQueueItem,
  SyncDeltaRecord,
  SyncEntityType,
  SyncOutboxOp,
  SyncOutboxSummary,
  UserAccount,
} from '../types';

export const CORE_KV_PREFIXES = [
  'tm_v2_teacher_profile',
  'tm_v2_notification_settings',
  'tm_v2_notification_states',
  'tm_v2_auto_sync_config',
  'tm_v2_auth_token_',
  'tm_v2_refresh_token_',
  'tm_v2_last_sync_',
  'tm_v2_reset_all_before',
  'tm_v2_pending_reset_',
  'tm_v2_pending_resets_list',
  'tm_v2_sync_queue_',
  'tm_v2_server_seq_',
  'tm_v2_current_session',
  'classy_smart_memory_quantity_',
  'classy_language',
];

export const ENTITY_STORAGE_KEY_MAP: Record<string, SyncEntityType> = {
  tm_v2_students: 'student',
  tm_v2_groups: 'group',
  tm_v2_enrollments: 'enrollment',
  tm_v2_private_lessons: 'privateLesson',
  tm_v2_sessions: 'session',
  tm_v2_attendance: 'attendance',
  tm_v2_payments: 'payment',
  tm_v2_session_credit_logs: 'creditLog',
  tm_v2_student_behavior_logs: 'behaviorLog',
  tm_v2_student_reminders: 'studentReminder',
  tm_v2_homework_tests: 'homeworkTest',
  tm_v2_homework_assignments: 'homeworkAssignment',
  tm_v2_homework_question_results: 'homeworkQuestionResult',
  tm_v2_monthly_invoices: 'monthlyInvoice',
};

export const SNAPSHOT_KEY_MAP: Record<string, keyof SqliteFullSnapshot> = {
  tm_v2_accounts: 'accounts',
  tm_v2_students: 'students',
  tm_v2_groups: 'groups',
  tm_v2_enrollments: 'enrollments',
  tm_v2_private_lessons: 'privateLessons',
  tm_v2_sessions: 'sessions',
  tm_v2_attendance: 'attendance',
  tm_v2_payments: 'payments',
  tm_v2_session_credit_logs: 'creditLogs',
  tm_v2_student_behavior_logs: 'behaviorLogs',
  tm_v2_student_reminders: 'studentReminders',
  tm_v2_homework_tests: 'homeworkTests',
  tm_v2_homework_assignments: 'homeworkAssignments',
  tm_v2_homework_question_results: 'homeworkQuestionResults',
  tm_v2_monthly_invoices: 'monthlyInvoices',
  tm_v2_deletion_tombstones: 'tombstones',
};

let sqliteBooted = false;
let sqliteBootPromise: Promise<{
  engine: string;
  migrated: boolean;
  stats: Record<string, number>;
}> | null = null;

const memoryKvStore = new Map<string, string>();
const memorySchemaMeta = new Map<string, string>();
const memoryOutboxByUser = new Map<string, SyncOutboxOp[]>();
const lastLocalSeqByUser = new Map<string, number>();
const serverSeqByUser = new Map<string, number>();
const cursorEpochByUser = new Map<string, number>();
const filesByUser = new Map<string, ClassyFileMetadata[]>();
const fileUploadQueueByUser = new Map<string, FileUploadQueueItem[]>();
let trackedCommitChain: Promise<void> = Promise.resolve();

function computeSimpleChecksum(text: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= ch + (i & 255);
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

export function isSqliteBooted(): boolean {
  return sqliteBooted;
}

export function getKvFromSqliteCache(key: string): string | null {
  if (memoryKvStore.has(key)) {
    return memoryKvStore.get(key) ?? null;
  }
  if (typeof localStorage !== 'undefined') {
    try {
      const val = localStorage.getItem(key);
      if (val !== null) {
        memoryKvStore.set(key, val);
      }
      return val;
    } catch {}
  }
  return null;
}

export function setKvInSqliteCache(key: string, value: string, userId = '', persistImmediately = true): void {
  memoryKvStore.set(key, value);
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(key, value);
    } catch {}
  }
  if (sqliteBooted && persistImmediately) {
    trackSqliteCommit(commitSqliteBatch([{ kind: 'setKv', key, userId, value }]));
  }
}

export function deleteKvInSqliteCache(key: string, persistImmediately = true): void {
  memoryKvStore.delete(key);
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.removeItem(key);
    } catch {}
  }
  if (sqliteBooted && persistImmediately) {
    trackSqliteCommit(commitSqliteBatch([{ kind: 'deleteKv', key }]));
  }
}

export function trackSqliteCommit(promise: Promise<void>): Promise<void> {
  const next = trackedCommitChain.then(
    () => promise,
    () => promise
  );
  trackedCommitChain = next.catch(() => {});
  return next;
}

export async function flushPendingSqliteWrites(): Promise<void> {
  await trackedCommitChain;
}

export function getUserServerSeq(userId: string): number {
  const uid = userId || 'acc_master_teacher';
  if (serverSeqByUser.has(uid)) {
    return serverSeqByUser.get(uid) || 0;
  }
  const kvVal = getKvFromSqliteCache(`tm_v2_server_seq_${uid}`);
  const num = kvVal ? Number(kvVal) || 0 : 0;
  serverSeqByUser.set(uid, num);
  return num;
}

export function getUserCursorEpoch(userId: string): number {
  const uid = userId || 'acc_master_teacher';
  if (cursorEpochByUser.has(uid)) {
    return cursorEpochByUser.get(uid) || 1;
  }
  return 1;
}

export function setUserSyncCursor(
  userId: string,
  seq: number,
  cursorEpoch = getUserCursorEpoch(userId),
  forceReset = false
): void {
  const uid = userId || 'acc_master_teacher';
  const targetEpoch = Math.max(1, Number(cursorEpoch) || 1);
  const currentEpoch = getUserCursorEpoch(uid);
  const epochChanged = targetEpoch !== currentEpoch;
  const safeSeq =
    forceReset || epochChanged
      ? Math.max(0, Number(seq) || 0)
      : Math.max(getUserServerSeq(uid), Number(seq) || 0);

  serverSeqByUser.set(uid, safeSeq);
  cursorEpochByUser.set(uid, targetEpoch);
  setKvInSqliteCache(`tm_v2_server_seq_${uid}`, String(safeSeq), uid);
  if (sqliteBooted) {
    trackSqliteCommit(
      commitSqliteBatch([
        {
          kind: 'setSyncCursor',
          userId: uid,
          lastServerSeq: safeSeq,
          cursorEpoch: targetEpoch,
        },
      ])
    );
  }
}

export function setUserServerSeq(userId: string, seq: number, cursorEpoch?: number, forceReset = false): void {
  setUserSyncCursor(userId, seq, cursorEpoch ?? getUserCursorEpoch(userId), forceReset);
}

// ============================================================================
// Files & Offline R2 Upload Queue Memory Caches (backed by SQLite v2 tables)
// ============================================================================

export function getUserFiles(userId: string): ClassyFileMetadata[] {
  const uid = userId || 'acc_master_teacher';
  return (filesByUser.get(uid) || []).filter((f) => f.status !== 'DELETED' && f.status !== 'PENDING_DELETE');
}

export function upsertLocalFileMetadata(userId: string, file: ClassyFileMetadata, persist = true): void {
  const uid = userId || 'acc_master_teacher';
  const cur = filesByUser.get(uid) || [];
  const next = cur.filter((f) => f.id !== file.id);
  next.unshift({ ...file, teacherId: file.teacherId || uid });
  filesByUser.set(uid, next);
  if (sqliteBooted && persist) {
    trackSqliteCommit(commitSqliteBatch([{ kind: 'upsertFile', userId: uid, file }]));
  }
}

export function removeLocalFileMetadata(userId: string, fileId: string, persist = true): void {
  const uid = userId || 'acc_master_teacher';
  const cur = filesByUser.get(uid) || [];
  filesByUser.set(
    uid,
    cur.filter((f) => f.id !== fileId)
  );
  if (sqliteBooted && persist) {
    trackSqliteCommit(commitSqliteBatch([{ kind: 'deleteFile', userId: uid, fileId }]));
  }
}

export function getPendingFileUploads(userId: string): FileUploadQueueItem[] {
  const uid = userId || 'acc_master_teacher';
  return (fileUploadQueueByUser.get(uid) || []).filter((item) => item.status !== 'completed');
}

export function upsertLocalFileUploadQueueItem(item: FileUploadQueueItem, persist = true): void {
  const uid = item.userId || 'acc_master_teacher';
  const cur = fileUploadQueueByUser.get(uid) || [];
  const next = cur.filter((q) => q.queueId !== item.queueId);
  next.push(item);
  fileUploadQueueByUser.set(uid, next);
  if (sqliteBooted && persist) {
    trackSqliteCommit(commitSqliteBatch([{ kind: 'enqueueFileUpload', item }]));
  }
}

export function updateLocalFileUploadQueueItem(
  userId: string,
  queueId: string,
  patch: Partial<FileUploadQueueItem> & { incrementRetry?: boolean },
  persist = true
): void {
  const uid = userId || 'acc_master_teacher';
  const cur = fileUploadQueueByUser.get(uid) || [];
  const now = new Date().toISOString();
  const next = cur
    .map((item) => {
      if (item.queueId !== queueId) return item;
      return {
        ...item,
        ...patch,
        retryCount: patch.incrementRetry ? (item.retryCount || 0) + 1 : patch.retryCount ?? item.retryCount,
        updatedAt: now,
      };
    })
    .filter((item) => item.status !== 'completed');
  fileUploadQueueByUser.set(uid, next);
  if (sqliteBooted && persist) {
    if (patch.status === 'completed') {
      trackSqliteCommit(commitSqliteBatch([{ kind: 'removeFileUpload', queueId }]));
    } else if (patch.status) {
      trackSqliteCommit(
        commitSqliteBatch([
          {
            kind: 'updateFileUploadStatus',
            queueId,
            status: patch.status,
            fileId: patch.fileId,
            lastError: patch.lastError,
            incrementRetry: patch.incrementRetry,
          },
        ])
      );
    }
  }
}

export function removeLocalFileUploadQueueItem(userId: string, queueId: string, persist = true): void {
  const uid = userId || 'acc_master_teacher';
  const cur = fileUploadQueueByUser.get(uid) || [];
  fileUploadQueueByUser.set(
    uid,
    cur.filter((item) => item.queueId !== queueId)
  );
  if (sqliteBooted && persist) {
    trackSqliteCommit(commitSqliteBatch([{ kind: 'removeFileUpload', queueId }]));
  }
}

export function nextUserLocalSeq(userId: string): number {
  const uid = userId || 'acc_master_teacher';
  const cur = lastLocalSeqByUser.get(uid) || 0;
  const next = cur + 1;
  lastLocalSeqByUser.set(uid, next);
  return next;
}

export function getMemoryOutboxOps(userId: string): SyncOutboxOp[] {
  const uid = userId || 'acc_master_teacher';
  return (memoryOutboxByUser.get(uid) || []).filter((o) => o.status !== 'synced');
}

export function upsertMemoryOutboxOps(userId: string, ops: SyncOutboxOp[]): void {
  const uid = userId || 'acc_master_teacher';
  const cur = (memoryOutboxByUser.get(uid) || []).filter((o) => o.status !== 'synced');
  const map = new Map<string, SyncOutboxOp>();
  for (const existing of cur) map.set(existing.opId, existing);
  for (const op of ops) {
    if (op.status !== 'synced') {
      map.set(op.opId, op);
    } else {
      map.delete(op.opId);
    }
    if (op.localSeq > (lastLocalSeqByUser.get(uid) || 0)) {
      lastLocalSeqByUser.set(uid, op.localSeq);
    }
  }
  const sorted = Array.from(map.values()).sort((a, b) => a.localSeq - b.localSeq);
  memoryOutboxByUser.set(uid, sorted);
}

export function updateMemoryOutboxStatus(
  userId: string,
  opIds: string[],
  status: SyncOutboxOp['status'],
  opts?: {
    lastError?: string;
    nextRetryAt?: string;
    httpStatus?: number;
    syncedAt?: string;
    incrementRetry?: boolean;
    opStatus?: SyncOutboxOp['opStatus'];
    resultCode?: string;
  }
): void {
  const uid = userId || 'acc_master_teacher';
  const idSet = new Set(opIds);
  const now = new Date().toISOString();
  const cur = memoryOutboxByUser.get(uid) || [];
  const next: SyncOutboxOp[] = [];
  for (const op of cur) {
    if (!idSet.has(op.opId)) {
      if (op.status !== 'synced') next.push(op);
      continue;
    }
    if (status === 'synced') {
      continue;
    }
    next.push({
      ...op,
      status,
      opStatus: opts?.opStatus ?? op.opStatus,
      resultCode: opts?.resultCode ?? op.resultCode,
      retryCount: opts?.incrementRetry ? (op.retryCount || 0) + 1 : op.retryCount,
      nextRetryAt: opts?.nextRetryAt ?? op.nextRetryAt,
      lastError: opts?.lastError ?? op.lastError,
      lastHttpStatus: opts?.httpStatus ?? op.lastHttpStatus,
      updatedAt: now,
    });
  }
  memoryOutboxByUser.set(uid, next);
}

export function clearMemoryOutboxForUser(userId: string): void {
  const uid = userId || 'acc_master_teacher';
  memoryOutboxByUser.set(uid, []);
}

export function getOutboxSummaryForUser(userId: string, queueState?: PersistentSyncQueueState): SyncOutboxSummary {
  const uid = userId || 'acc_master_teacher';
  const ops = getMemoryOutboxOps(uid);
  let pendingCount = 0;
  let failedCount = 0;
  let syncingCount = 0;
  let lastError: string | null = queueState?.lastError || null;

  for (const op of ops) {
    if (op.status === 'failed') {
      failedCount++;
      if (!lastError && op.lastError) lastError = op.lastError;
    } else if (op.status === 'syncing') {
      syncingCount++;
    } else {
      pendingCount++;
    }
  }

  return {
    pendingCount,
    failedCount,
    syncingCount,
    totalUnsyncedCount: ops.length,
    lastServerSeq: getUserServerSeq(uid),
    cursorEpoch: getUserCursorEpoch(uid),
    authExpired: Boolean(queueState?.authExpired),
    lastError,
    lastAttemptAt: queueState?.lastAttemptAt || null,
  };
}

export function buildOutboxOp(params: {
  userId: string;
  entityType: SyncEntityType;
  entityId: string;
  opType: SyncOutboxOp['opType'];
  payload: any;
  clientTs?: string;
  baseRevision?: number;
}): SyncOutboxOp {
  const now = new Date().toISOString();
  const localSeq = nextUserLocalSeq(params.userId);
  const inferredRevision =
    params.baseRevision !== undefined
      ? params.baseRevision
      : typeof params.payload?.revision === 'number'
      ? params.payload.revision
      : 0;
  return {
    opId: `op_${Date.now()}_${localSeq}_${Math.random().toString(36).slice(2, 8)}`,
    userId: params.userId,
    entityType: params.entityType,
    entityId: params.entityId,
    opType: params.opType,
    payloadJson: JSON.stringify(params.payload ?? {}),
    clientTs: params.clientTs || now,
    localSeq,
    baseRevision: inferredRevision,
    status: 'pending',
    opStatus: null,
    resultCode: null,
    retryCount: 0,
    nextRetryAt: null,
    lastError: null,
    lastHttpStatus: null,
    createdAt: now,
    updatedAt: now,
    syncedAt: null,
  };
}

// ============================================================================
// Controlled First-Launch Backend Transition (v1 Legacy -> v2 Cloudflare D1/R2)
// ============================================================================

export function needsBackendTransitionV2(snapshot?: SqliteFullSnapshot, userId?: string): boolean {
  const ack = snapshot
    ? snapshot.schemaMeta.backend_transition_v2_ack
    : memorySchemaMeta.get('backend_transition_v2_ack');
  if (ack === 'true') {
    return false;
  }

  const upgradedFrom = snapshot
    ? snapshot.schemaMeta.upgraded_from_schema_version
    : memorySchemaMeta.get('upgraded_from_schema_version');
  if (upgradedFrom === '1') {
    return true;
  }

  if (snapshot) {
    const hasEntities =
      snapshot.students.length +
        snapshot.groups.length +
        snapshot.enrollments.length +
        snapshot.sessions.length +
        snapshot.attendance.length +
        snapshot.payments.length >
      0;
    const hasOutbox = snapshot.outboxOps.length > 0;
    const uid = userId || 'acc_master_teacher';
    const legacySeq = Number(snapshot.kv[`tm_v2_server_seq_${uid}`] || 0);
    return hasEntities || hasOutbox || legacySeq > 0;
  }

  return false;
}

export async function acknowledgeBackendTransitionV2(): Promise<void> {
  memorySchemaMeta.set('backend_transition_v2_ack', 'true');
  if (sqliteBooted) {
    await commitSqliteBatch([{ kind: 'setMeta', key: 'backend_transition_v2_ack', value: 'true' }]);
  }
}

export async function executeControlledBackendTransition(
  userId: string,
  mode: 'start_fresh' | 'keep_and_requeue',
  hydrateStorageCallback: (snapshot: SqliteFullSnapshot) => void
): Promise<{
  mode: 'start_fresh' | 'keep_and_requeue';
  requeuedOps: number;
}> {
  const uid = userId || 'acc_master_teacher';
  const snapshot = await loadSqliteFullSnapshot();
  const commands: SqliteCommand[] = [];
  let requeuedOps = 0;

  if (mode === 'start_fresh') {
    commands.push({ kind: 'clearUserEntities', userId: uid });
    commands.push({ kind: 'clearUserOutbox', userId: uid });
    commands.push({ kind: 'clearUserFiles', userId: uid });
    commands.push({ kind: 'setSyncCursor', userId: uid, lastServerSeq: 0, cursorEpoch: 1 });
    commands.push({ kind: 'setKv', key: `tm_v2_server_seq_${uid}`, userId: uid, value: '0' });
    commands.push({ kind: 'deleteKv', key: `tm_v2_last_sync_${uid}` });
    commands.push({ kind: 'deleteKv', key: `tm_v2_user_backup_${uid}` });
    commands.push({ kind: 'setMeta', key: 'backend_transition_v2_ack', value: 'true' });

    await commitSqliteBatch(commands);
    clearMemoryOutboxForUser(uid);
    filesByUser.set(uid, []);
    fileUploadQueueByUser.set(uid, []);
    serverSeqByUser.set(uid, 0);
    cursorEpochByUser.set(uid, 1);
    lastLocalSeqByUser.set(uid, 0);
    memorySchemaMeta.set('backend_transition_v2_ack', 'true');

    saveSyncQueueState({
      ...createDefaultSyncQueueState(uid),
      cursorEpoch: 1,
    });
  } else {
    // 'keep_and_requeue': Keep valid local SQLite entities, reset old cursors & stale outbox, enqueue clean v2 ops
    commands.push({ kind: 'clearUserOutbox', userId: uid });
    commands.push({ kind: 'setSyncCursor', userId: uid, lastServerSeq: 0, cursorEpoch: 1 });
    commands.push({ kind: 'setKv', key: `tm_v2_server_seq_${uid}`, userId: uid, value: '0' });
    commands.push({ kind: 'deleteKv', key: `tm_v2_last_sync_${uid}` });
    commands.push({ kind: 'setMeta', key: 'backend_transition_v2_ack', value: 'true' });

    clearMemoryOutboxForUser(uid);
    serverSeqByUser.set(uid, 0);
    cursorEpochByUser.set(uid, 1);
    lastLocalSeqByUser.set(uid, 0);

    const newOutboxOps: SyncOutboxOp[] = [];
    const enqueueCollection = (entityType: SyncEntityType, items: any[]) => {
      for (const item of items || []) {
        if (!item || !item.id) continue;
        const itemUid = item.userId || 'acc_master_teacher';
        if (itemUid !== uid) continue;
        const op = buildOutboxOp({
          userId: uid,
          entityType,
          entityId: String(item.id),
          opType: 'upsert',
          payload: { ...item, userId: uid },
          clientTs: item.updatedAt || item.recordedAt || item.createdAt || new Date().toISOString(),
          baseRevision: 0,
        });
        newOutboxOps.push(op);
        commands.push({ kind: 'enqueueOutbox', op });
        requeuedOps++;
      }
    };

    enqueueCollection('student', snapshot.students);
    enqueueCollection('group', snapshot.groups);
    // Strict private vs group isolation: only re-queue valid enrollments
    enqueueCollection('enrollment', snapshot.enrollments);
    enqueueCollection('privateLesson', snapshot.privateLessons);
    enqueueCollection('session', snapshot.sessions);
    enqueueCollection('attendance', snapshot.attendance);
    enqueueCollection('payment', snapshot.payments);
    enqueueCollection('creditLog', snapshot.creditLogs);
    enqueueCollection('behaviorLog', snapshot.behaviorLogs);
    enqueueCollection('studentReminder', snapshot.studentReminders);
    enqueueCollection('homeworkTest', snapshot.homeworkTests);
    enqueueCollection('homeworkAssignment', snapshot.homeworkAssignments);
    enqueueCollection('homeworkQuestionResult', snapshot.homeworkQuestionResults);
    enqueueCollection('monthlyInvoice', snapshot.monthlyInvoices);

    await commitSqliteBatch(commands);
    upsertMemoryOutboxOps(uid, newOutboxOps);
    memorySchemaMeta.set('backend_transition_v2_ack', 'true');

    saveSyncQueueState({
      ...createDefaultSyncQueueState(uid),
      localMutationSeq: requeuedOps,
      lastSyncedMutationSeq: 0,
      cursorEpoch: 1,
      dirtySince: requeuedOps > 0 ? new Date().toISOString() : null,
    });
  }

  logPersistenceDiag(
    'sync_cursor_reset',
    `Controlled v2 backend transition (${mode}), requeuedOps=${requeuedOps}`,
    uid
  );

  const refreshedSnap = await loadSqliteFullSnapshot();
  hydrateStorageCallback(refreshedSnap);
  return { mode, requeuedOps };
}

// ============================================================================
// Legacy localStorage -> SQLite Non-Destructive Migration (no IDB mirror)
// ============================================================================

function readLegacyJsonArray<T = any>(key: string): T[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function dedupeMergeById<T extends { id?: string; updatedAt?: string; createdAt?: string; recordedAt?: string }>(
  primary: T[],
  secondary: T[],
  fallbackUserId: string
): any[] {
  const map = new Map<string, any>();
  const pickNewer = (a: any, b: any) => {
    const ta = new Date(a.updatedAt || a.recordedAt || a.createdAt || 0).getTime() || 0;
    const tb = new Date(b.updatedAt || b.recordedAt || b.createdAt || 0).getTime() || 0;
    return tb > ta ? b : a;
  };
  for (const item of [...primary, ...secondary]) {
    if (!item || !item.id) continue;
    const normalized = { ...item, userId: (item as any).userId || fallbackUserId };
    const prev = map.get(normalized.id);
    map.set(normalized.id, prev ? pickNewer(prev, normalized) : normalized);
  }
  return Array.from(map.values());
}

async function runLegacyMigrationIfNeeded(
  snapshot: SqliteFullSnapshot
): Promise<{ migrated: boolean; snapshot: SqliteFullSnapshot }> {
  const alreadyMigrated = Boolean(snapshot.schemaMeta.migration_v1_completed_at);
  const sqliteTotalEntities =
    snapshot.students.length +
    snapshot.groups.length +
    snapshot.enrollments.length +
    snapshot.sessions.length +
    snapshot.attendance.length +
    snapshot.payments.length;

  const lsStudents = readLegacyJsonArray('tm_v2_students');
  const lsGroups = readLegacyJsonArray('tm_v2_groups');
  const lsEnrollments = readLegacyJsonArray('tm_v2_enrollments');
  const lsSessions = readLegacyJsonArray('tm_v2_sessions');
  const lsAttendance = readLegacyJsonArray('tm_v2_attendance');
  const lsPayments = readLegacyJsonArray('tm_v2_payments');
  const lsCreditLogs = readLegacyJsonArray('tm_v2_session_credit_logs');
  const lsBehaviorLogs = readLegacyJsonArray('tm_v2_student_behavior_logs');
  const lsStudentReminders = readLegacyJsonArray('tm_v2_student_reminders');
  const lsHwTests = readLegacyJsonArray('tm_v2_homework_tests');
  const lsHwAssignments = readLegacyJsonArray('tm_v2_homework_assignments');
  const lsHwResults = readLegacyJsonArray('tm_v2_homework_question_results');
  const lsAccounts = readLegacyJsonArray<UserAccount>('tm_v2_accounts');
  const lsTombstones = readLegacyJsonArray('tm_v2_deletion_tombstones');

  const hasLegacyLocalData =
    lsStudents.length +
      lsGroups.length +
      lsEnrollments.length +
      lsSessions.length +
      lsAttendance.length +
      lsPayments.length +
      lsAccounts.length >
    0;

  if (alreadyMigrated && (sqliteTotalEntities > 0 || !hasLegacyLocalData)) {
    return { migrated: false, snapshot };
  }

  // Brand-new clean install: mark migration completed AND automatically acknowledge v2 backend
  if (!hasLegacyLocalData && sqliteTotalEntities === 0) {
    const kvCmds: SqliteCommand[] = [];
    if (typeof localStorage !== 'undefined') {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k) continue;
        if (CORE_KV_PREFIXES.some((p) => k === p || k.startsWith(p))) {
          const val = localStorage.getItem(k);
          if (val !== null) {
            kvCmds.push({ kind: 'setKv', key: k, userId: '', value: val });
          }
        }
      }
    }
    kvCmds.push({ kind: 'setMeta', key: 'migration_v1_completed_at', value: new Date().toISOString() });
    kvCmds.push({ kind: 'setMeta', key: 'backend_transition_v2_ack', value: 'true' });
    await commitSqliteBatch(kvCmds);
    const updatedSnap = await loadSqliteFullSnapshot();
    return { migrated: true, snapshot: updatedSnap };
  }

  let activeUid = 'acc_master_teacher';
  if (typeof localStorage !== 'undefined') {
    try {
      const curRaw = localStorage.getItem('tm_v2_current_session');
      if (curRaw) {
        const parsed = JSON.parse(curRaw);
        if (parsed?.id) activeUid = parsed.id;
      }
    } catch {}
  }

  const mergedStudents = dedupeMergeById(lsStudents, snapshot.students, 'acc_master_teacher');
  const mergedGroups = dedupeMergeById(lsGroups, snapshot.groups, 'acc_master_teacher');
  const mergedEnrollments = dedupeMergeById(lsEnrollments, snapshot.enrollments, 'acc_master_teacher');
  const mergedSessions = dedupeMergeById(lsSessions, snapshot.sessions, 'acc_master_teacher');
  const mergedAttendance = dedupeMergeById(lsAttendance, snapshot.attendance, 'acc_master_teacher');
  const mergedPayments = dedupeMergeById(lsPayments, snapshot.payments, 'acc_master_teacher');
  const mergedCreditLogs = dedupeMergeById(lsCreditLogs, snapshot.creditLogs, 'acc_master_teacher');
  const mergedBehaviorLogs = dedupeMergeById(lsBehaviorLogs, snapshot.behaviorLogs, 'acc_master_teacher');
  const mergedStudentReminders = dedupeMergeById(lsStudentReminders, snapshot.studentReminders || [], 'acc_master_teacher');
  const mergedHwTests = dedupeMergeById(lsHwTests, snapshot.homeworkTests, 'acc_master_teacher');
  const mergedHwAssignments = dedupeMergeById(lsHwAssignments, snapshot.homeworkAssignments, 'acc_master_teacher');

  const assignmentUserMap = new Map<string, string>();
  mergedHwAssignments.forEach((a) => assignmentUserMap.set(a.id, a.userId || 'acc_master_teacher'));
  const mergedHwResults = dedupeMergeById(lsHwResults, snapshot.homeworkQuestionResults, activeUid).map(
    (r) => ({ ...r, userId: r.userId || assignmentUserMap.get(r.assignmentId) || activeUid })
  );

  const accMap = new Map<string, UserAccount>();
  for (const acc of [...snapshot.accounts, ...lsAccounts]) {
    if (!acc || !acc.id) continue;
    const { syncedData: _drop, ...clean } = acc;
    accMap.set(clean.id, clean);
  }
  const mergedAccounts = Array.from(accMap.values());

  const backupSnapshotObj = {
    capturedAt: new Date().toISOString(),
    students: mergedStudents.length,
    groups: mergedGroups.length,
    enrollments: mergedEnrollments.length,
    sessions: mergedSessions.length,
    attendance: mergedAttendance.length,
    payments: mergedPayments.length,
    data: {
      accounts: mergedAccounts,
      students: mergedStudents,
      groups: mergedGroups,
      enrollments: mergedEnrollments,
      sessions: mergedSessions,
      attendance: mergedAttendance,
      payments: mergedPayments,
      creditLogs: mergedCreditLogs,
      behaviorLogs: mergedBehaviorLogs,
      studentReminders: mergedStudentReminders,
      homeworkTests: mergedHwTests,
      homeworkAssignments: mergedHwAssignments,
      homeworkQuestionResults: mergedHwResults,
      tombstones: lsTombstones,
    },
  };
  const backupJson = JSON.stringify(backupSnapshotObj);
  const checksum = computeSimpleChecksum(backupJson);

  const commands: SqliteCommand[] = [];
  commands.push({
    kind: 'saveLegacyBackup',
    id: `legacy_mig_v1_${Date.now()}`,
    checksum,
    snapshotJson: backupJson,
    verified: 0,
  });

  if (mergedAccounts.length > 0) {
    commands.push({ kind: 'replaceAccounts', accounts: mergedAccounts });
  }

  const pushEntityBatch = (entityType: SyncEntityType, items: any[]) => {
    for (const item of items) {
      const uid = item.userId || 'acc_master_teacher';
      commands.push({ kind: 'upsertEntity', entityType, userId: uid, data: { ...item, userId: uid } });
    }
  };

  pushEntityBatch('student', mergedStudents);
  pushEntityBatch('group', mergedGroups);
  pushEntityBatch('enrollment', mergedEnrollments);
  pushEntityBatch('session', mergedSessions);
  pushEntityBatch('attendance', mergedAttendance);
  pushEntityBatch('payment', mergedPayments);
  pushEntityBatch('creditLog', mergedCreditLogs);
  pushEntityBatch('behaviorLog', mergedBehaviorLogs);
  pushEntityBatch('studentReminder', mergedStudentReminders);
  pushEntityBatch('homeworkTest', mergedHwTests);
  pushEntityBatch('homeworkAssignment', mergedHwAssignments);
  pushEntityBatch('homeworkQuestionResult', mergedHwResults);

  for (const t of [...lsTombstones, ...snapshot.tombstones]) {
    if (!t || !t.id || !t.entityType) continue;
    const uid = t.userId || 'acc_master_teacher';
    commands.push({ kind: 'upsertTombstone', userId: uid, entityType: t.entityType, id: t.id, deletedAt: t.deletedAt });
  }

  if (typeof localStorage !== 'undefined') {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      if (CORE_KV_PREFIXES.some((p) => k === p || k.startsWith(p))) {
        const val = localStorage.getItem(k);
        if (val !== null) {
          commands.push({ kind: 'setKv', key: k, userId: '', value: val });
        }
      }
    }
  }

  // Flag that pre-rebuild data was imported so controlled transition modal is shown before first cloud sync
  commands.push({ kind: 'setMeta', key: 'upgraded_from_schema_version', value: '1' });

  await commitSqliteBatch(commands);

  const stats = await getSqliteIntegrityStats();
  if (
    (stats.students ?? 0) < mergedStudents.length ||
    (stats.groups ?? 0) < mergedGroups.length ||
    (stats.sessions ?? 0) < mergedSessions.length ||
    (stats.attendance ?? 0) < mergedAttendance.length
  ) {
    throw new Error(
      `SQLite migration count verification mismatch: expected >= (${mergedStudents.length}/${mergedGroups.length}/${mergedSessions.length}/${mergedAttendance.length}), got (${stats.students}/${stats.groups}/${stats.sessions}/${stats.attendance})`
    );
  }

  const completedAt = new Date().toISOString();
  await commitSqliteBatch([
    {
      kind: 'saveLegacyBackup',
      id: `legacy_mig_v1_verified_${Date.now()}`,
      checksum,
      snapshotJson: JSON.stringify({ verifiedAt: completedAt, stats }),
      verified: 1,
    },
    { kind: 'setMeta', key: 'migration_v1_completed_at', value: completedAt },
  ]);

  try {
    purgeLeakedSessionBackups(false);
  } catch {}

  logPersistenceDiag(
    'sqlite_recovery',
    `SQLite migration verified: ${stats.students} students, ${stats.sessions} sessions, ${stats.attendance} attendance`,
    activeUid
  );

  const verifiedSnapshot = await loadSqliteFullSnapshot();
  return { migrated: true, snapshot: verifiedSnapshot };
}

// ============================================================================
// Boot & Hydrate Entry Point
// ============================================================================

export async function bootSqliteAndHydrate(
  hydrateStorageCallback: (snapshot: SqliteFullSnapshot) => void
): Promise<{
  engine: string;
  migrated: boolean;
  requiresBackendTransition: boolean;
  stats: Record<string, number>;
}> {
  if (sqliteBootPromise) {
    return sqliteBootPromise as Promise<{
      engine: string;
      migrated: boolean;
      requiresBackendTransition: boolean;
      stats: Record<string, number>;
    }>;
  }
  sqliteBootPromise = (async () => {
    setDurableKvBridge({
      get: getKvFromSqliteCache,
      set: setKvInSqliteCache,
    });
    const { engine } = await initSqliteEngine();
    let snapshot = await loadSqliteFullSnapshot();
    const migration = await runLegacyMigrationIfNeeded(snapshot);
    snapshot = migration.snapshot;

    memoryKvStore.clear();
    memorySchemaMeta.clear();
    memoryOutboxByUser.clear();
    lastLocalSeqByUser.clear();
    serverSeqByUser.clear();
    cursorEpochByUser.clear();
    filesByUser.clear();
    fileUploadQueueByUser.clear();

    for (const [k, v] of Object.entries(snapshot.schemaMeta || {})) {
      memorySchemaMeta.set(k, v);
    }

    for (const [k, v] of Object.entries(snapshot.kv || {})) {
      memoryKvStore.set(k, v);
      if (k.startsWith('tm_v2_server_seq_')) {
        const uid = k.replace('tm_v2_server_seq_', '');
        serverSeqByUser.set(uid, Number(v) || 0);
      }
      if (k.startsWith('tm_v2_sync_queue_')) {
        const uid = k.replace('tm_v2_sync_queue_', '');
        try {
          const parsedQ = JSON.parse(v);
          lastLocalSeqByUser.set(uid, Number(parsedQ.localMutationSeq) || 0);
        } catch {}
      }
    }

    // Hydrate sync_cursors table (authoritative over KV cache)
    for (const [uid, cursor] of Object.entries(snapshot.syncCursors || {})) {
      serverSeqByUser.set(uid, Number(cursor.lastServerSeq || 0));
      cursorEpochByUser.set(uid, Number(cursor.cursorEpoch || 1));
    }

    // Hydrate files and pending file upload queue
    for (const f of snapshot.files || []) {
      const uid = f.teacherId || 'acc_master_teacher';
      const arr = filesByUser.get(uid) || [];
      arr.push(f);
      filesByUser.set(uid, arr);
    }
    for (const qItem of snapshot.fileUploadQueue || []) {
      const uid = qItem.userId || 'acc_master_teacher';
      const arr = fileUploadQueueByUser.get(uid) || [];
      arr.push(qItem);
      fileUploadQueueByUser.set(uid, arr);
    }

    for (const op of snapshot.outboxOps || []) {
      upsertMemoryOutboxOps(op.userId || 'acc_master_teacher', [op]);
    }

    hydrateStorageCallback(snapshot);

    let activeBootUid = 'acc_master_teacher';
    try {
      const curRaw = memoryKvStore.get('tm_v2_current_session');
      if (curRaw) {
        const curUser = JSON.parse(curRaw);
        if (curUser?.id) activeBootUid = String(curUser.id);
      }
    } catch {}

    if (isNativeSqlitePlatform()) {
      try {
        const curRaw = memoryKvStore.get('tm_v2_current_session');
        if (curRaw) {
          const curUser = JSON.parse(curRaw);
          if (curUser?.id) {
            const uid = String(curUser.id);
            const authToken = memoryKvStore.get(`tm_v2_auth_token_${uid}`) || curUser.authToken || '';
            const refreshToken = memoryKvStore.get(`tm_v2_refresh_token_${uid}`) || curUser.refreshToken || '';
            let authExpired = false;
            try {
              const rawQ = memoryKvStore.get(`tm_v2_sync_queue_${uid}`);
              if (rawQ) authExpired = Boolean(JSON.parse(rawQ).authExpired);
            } catch {}
            await saveNativeAuthCredentials({
              userId: uid,
              authToken,
              refreshToken,
              serverUrl: getServerApiBaseUrl(),
              authExpired,
            });
          }
        }
      } catch {}
    }

    const stats = await getSqliteIntegrityStats();
    sqliteBooted = true;
    const requiresBackendTransition = needsBackendTransitionV2(snapshot, activeBootUid);
    return { engine, migrated: migration.migrated, requiresBackendTransition, stats };
  })();

  try {
    return await (sqliteBootPromise as Promise<{
      engine: string;
      migrated: boolean;
      requiresBackendTransition: boolean;
      stats: Record<string, number>;
    }>);
  } catch (err) {
    sqliteBootPromise = null;
    sqliteBooted = false;
    throw err;
  }
}

export async function resetSqliteBridgeForTests(clearPersistedBytes = true): Promise<void> {
  sqliteBooted = false;
  sqliteBootPromise = null;
  setDurableKvBridge(null);
  memoryKvStore.clear();
  memorySchemaMeta.clear();
  memoryOutboxByUser.clear();
  lastLocalSeqByUser.clear();
  serverSeqByUser.clear();
  cursorEpochByUser.clear();
  filesByUser.clear();
  fileUploadQueueByUser.clear();
  trackedCommitChain = Promise.resolve();
  await resetWebSqliteForTests(clearPersistedBytes);
}

export async function syncNativeCredentialsHelper(params: {
  userId: string;
  authToken?: string;
  refreshToken?: string;
  authExpired?: boolean;
}): Promise<void> {
  if (!isNativeSqlitePlatform()) return;
  const uid = params.userId || 'acc_master_teacher';
  const authToken = params.authToken ?? getKvFromSqliteCache(`tm_v2_auth_token_${uid}`) ?? '';
  const refreshToken = params.refreshToken ?? getKvFromSqliteCache(`tm_v2_refresh_token_${uid}`) ?? '';
  await saveNativeAuthCredentials({
    userId: uid,
    authToken,
    refreshToken,
    serverUrl: getServerApiBaseUrl(),
    authExpired: Boolean(params.authExpired),
  });
}

export async function clearNativeCredentialsHelper(userId?: string): Promise<void> {
  await clearNativeAuthCredentials(userId);
}

export function buildDeltaReconcileCommands(
  userId: string,
  deltaRecords: SyncDeltaRecord[]
): { commands: SqliteCommand[]; affectedEntityTypes: Set<SyncEntityType> } {
  const commands: SqliteCommand[] = [];
  const affectedEntityTypes = new Set<SyncEntityType>();
  const activeOutbox = getMemoryOutboxOps(userId);
  const dirtyKeys = new Set(activeOutbox.map((o) => `${o.entityType}:${o.entityId}`));
  const now = new Date().toISOString();

  for (const rec of deltaRecords || []) {
    if (!rec || !rec.entityType || !rec.entityId) continue;
    if (dirtyKeys.has(`${rec.entityType}:${rec.entityId}`)) {
      continue;
    }

    if (rec.entityType === 'teacherProfile' && !rec.deleted && rec.data) {
      const profileJson = JSON.stringify(rec.data);
      memoryKvStore.set(`tm_v2_teacher_profile_${userId}`, profileJson);
      commands.push({
        kind: 'setKv',
        key: `tm_v2_teacher_profile_${userId}`,
        userId,
        value: profileJson,
      });
      affectedEntityTypes.add('teacherProfile');
      continue;
    }

    if (rec.entityType === 'systemReset') {
      continue;
    }

    const table = tableForEntityType(rec.entityType);
    if (!table) continue;

    if (rec.deleted) {
      commands.push({
        kind: 'deleteEntity',
        entityType: rec.entityType,
        userId,
        id: rec.entityId,
      });
      commands.push({
        kind: 'upsertTombstone',
        userId,
        entityType: rec.entityType,
        id: rec.entityId,
        deletedAt: rec.deletedAt || rec.updatedAt || now,
      });
    } else if (rec.data) {
      const revision =
        typeof (rec as any).revision === 'number'
          ? (rec as any).revision
          : typeof rec.data.revision === 'number'
          ? rec.data.revision
          : 1;
      const dataWithUser = { ...rec.data, userId, revision };
      commands.push({
        kind: 'upsertEntity',
        entityType: rec.entityType,
        userId,
        data: dataWithUser,
      });
      commands.push({
        kind: 'deleteTombstone',
        userId,
        entityType: rec.entityType,
        id: rec.entityId,
      });
    }
    affectedEntityTypes.add(rec.entityType);
  }

  return { commands, affectedEntityTypes };
}
