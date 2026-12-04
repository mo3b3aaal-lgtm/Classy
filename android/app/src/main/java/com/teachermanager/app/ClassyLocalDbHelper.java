package com.teachermanager.app;

import android.content.ContentValues;
import android.content.Context;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;
import android.util.Log;
import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TimeZone;

public class ClassyLocalDbHelper extends SQLiteOpenHelper {
    private static final String TAG = "ClassyLocalDb";
    private static final String DB_NAME = "classy_local.db";
    private static final int DB_VERSION = 3;
    public static final String AUTH_PREFS = "TeacherManagerAuthPrefs";

    private static volatile ClassyLocalDbHelper instance;
    public static final Object DB_LOCK = new Object();

    public static ClassyLocalDbHelper getInstance(Context context) {
        if (instance == null) {
            synchronized (ClassyLocalDbHelper.class) {
                if (instance == null) {
                    instance = new ClassyLocalDbHelper(context.getApplicationContext());
                }
            }
        }
        return instance;
    }

    private ClassyLocalDbHelper(Context context) {
        super(context, DB_NAME, null, DB_VERSION);
    }

    @Override
    public void onConfigure(SQLiteDatabase db) {
        super.onConfigure(db);
        db.setForeignKeyConstraintsEnabled(true);
        db.enableWriteAheadLogging();
    }

    @Override
    public void onOpen(SQLiteDatabase db) {
        super.onOpen(db);
        try (Cursor c = db.rawQuery("PRAGMA synchronous = FULL;", null)) {
            if (c != null) c.moveToFirst();
        } catch (Exception e) {
            Log.w(TAG, "PRAGMA synchronous=FULL skipped: " + e.getMessage());
        }
    }

    @Override
    public void onCreate(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE IF NOT EXISTS schema_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)");

        db.execSQL("CREATE TABLE IF NOT EXISTS accounts (" +
                "id TEXT PRIMARY KEY, " +
                "email TEXT, " +
                "name TEXT, " +
                "phone TEXT, " +
                "offline_password_hash TEXT, " +
                "recovery_pin TEXT, " +
                "auth_token TEXT, " +
                "refresh_token TEXT, " +
                "data_json TEXT NOT NULL, " +
                "updated_at TEXT NOT NULL)");

        db.execSQL("CREATE TABLE IF NOT EXISTS app_kv (" +
                "key TEXT PRIMARY KEY, " +
                "user_id TEXT, " +
                "value TEXT NOT NULL, " +
                "updated_at TEXT NOT NULL)");

        db.execSQL("CREATE TABLE IF NOT EXISTS students (" +
                "id TEXT PRIMARY KEY, " +
                "user_id TEXT NOT NULL, " +
                "name TEXT NOT NULL, " +
                "status TEXT NOT NULL, " +
                "grade_level TEXT, " +
                "phone TEXT, " +
                "parent_phone TEXT, " +
                "revision INTEGER NOT NULL DEFAULT 1, " +
                "created_at TEXT NOT NULL, " +
                "updated_at TEXT NOT NULL, " +
                "data_json TEXT NOT NULL)");
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_students_user ON students(user_id, status)");

        db.execSQL("CREATE TABLE IF NOT EXISTS groups (" +
                "id TEXT PRIMARY KEY, " +
                "user_id TEXT NOT NULL, " +
                "name TEXT NOT NULL, " +
                "type TEXT NOT NULL, " +
                "billing_type TEXT NOT NULL, " +
                "default_price REAL NOT NULL, " +
                "revision INTEGER NOT NULL DEFAULT 1, " +
                "created_at TEXT NOT NULL, " +
                "updated_at TEXT NOT NULL, " +
                "data_json TEXT NOT NULL)");
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_groups_user ON groups(user_id)");

        db.execSQL("CREATE TABLE IF NOT EXISTS enrollments (" +
                "id TEXT PRIMARY KEY, " +
                "user_id TEXT NOT NULL, " +
                "student_id TEXT NOT NULL, " +
                "group_id TEXT NOT NULL, " +
                "service_type TEXT NOT NULL, " +
                "billing_type TEXT NOT NULL, " +
                "custom_price REAL NOT NULL, " +
                "status TEXT NOT NULL, " +
                "revision INTEGER NOT NULL DEFAULT 1, " +
                "joined_at TEXT NOT NULL, " +
                "updated_at TEXT NOT NULL, " +
                "data_json TEXT NOT NULL)");
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_enrollments_user ON enrollments(user_id, student_id, group_id)");

        db.execSQL("CREATE TABLE IF NOT EXISTS private_lessons (" +
                "id TEXT PRIMARY KEY, " +
                "user_id TEXT NOT NULL, " +
                "student_id TEXT NOT NULL, " +
                "enrollment_id TEXT, " +
                "subject TEXT NOT NULL, " +
                "billing_mode TEXT NOT NULL, " +
                "custom_price REAL NOT NULL, " +
                "status TEXT NOT NULL, " +
                "revision INTEGER NOT NULL DEFAULT 1, " +
                "created_at TEXT NOT NULL, " +
                "updated_at TEXT NOT NULL, " +
                "data_json TEXT NOT NULL)");
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_private_lessons_user ON private_lessons(user_id, student_id)");

        db.execSQL("CREATE TABLE IF NOT EXISTS sessions (" +
                "id TEXT PRIMARY KEY, " +
                "user_id TEXT NOT NULL, " +
                "group_id TEXT NOT NULL, " +
                "enrollment_id TEXT, " +
                "student_id TEXT, " +
                "title TEXT NOT NULL, " +
                "date TEXT NOT NULL, " +
                "start_time TEXT, " +
                "status TEXT NOT NULL, " +
                "session_units REAL, " +
                "hours REAL, " +
                "revision INTEGER NOT NULL DEFAULT 1, " +
                "created_at TEXT NOT NULL, " +
                "updated_at TEXT NOT NULL, " +
                "data_json TEXT NOT NULL)");
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_sessions_user_date ON sessions(user_id, date)");

        db.execSQL("CREATE TABLE IF NOT EXISTS attendance (" +
                "id TEXT PRIMARY KEY, " +
                "user_id TEXT NOT NULL, " +
                "session_id TEXT NOT NULL, " +
                "student_id TEXT NOT NULL, " +
                "enrollment_id TEXT, " +
                "status TEXT NOT NULL, " +
                "is_charged INTEGER NOT NULL DEFAULT 1, " +
                "session_units REAL, " +
                "hours REAL, " +
                "revision INTEGER NOT NULL DEFAULT 1, " +
                "recorded_at TEXT NOT NULL, " +
                "updated_at TEXT NOT NULL, " +
                "data_json TEXT NOT NULL)");
        db.execSQL("CREATE UNIQUE INDEX IF NOT EXISTS idx_attendance_unique ON attendance(user_id, session_id, student_id)");

        db.execSQL("CREATE TABLE IF NOT EXISTS payments (" +
                "id TEXT PRIMARY KEY, " +
                "user_id TEXT NOT NULL, " +
                "student_id TEXT NOT NULL, " +
                "enrollment_id TEXT, " +
                "group_id TEXT, " +
                "amount REAL NOT NULL, " +
                "payment_type TEXT NOT NULL, " +
                "date TEXT NOT NULL, " +
                "revision INTEGER NOT NULL DEFAULT 1, " +
                "created_at TEXT NOT NULL, " +
                "updated_at TEXT NOT NULL, " +
                "data_json TEXT NOT NULL)");
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_payments_user ON payments(user_id, student_id)");

        db.execSQL("CREATE TABLE IF NOT EXISTS credit_logs (" +
                "id TEXT PRIMARY KEY, " +
                "user_id TEXT NOT NULL, " +
                "enrollment_id TEXT NOT NULL, " +
                "student_id TEXT NOT NULL, " +
                "group_id TEXT NOT NULL, " +
                "type TEXT NOT NULL, " +
                "sessions_delta REAL NOT NULL, " +
                "balance_after REAL NOT NULL, " +
                "date TEXT NOT NULL, " +
                "revision INTEGER NOT NULL DEFAULT 1, " +
                "created_at TEXT NOT NULL, " +
                "updated_at TEXT NOT NULL, " +
                "data_json TEXT NOT NULL)");
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_credit_logs_user ON credit_logs(user_id, enrollment_id)");

        db.execSQL("CREATE TABLE IF NOT EXISTS behavior_logs (" +
                "id TEXT PRIMARY KEY, " +
                "user_id TEXT NOT NULL, " +
                "student_id TEXT NOT NULL, " +
                "group_id TEXT, " +
                "session_id TEXT, " +
                "category TEXT NOT NULL, " +
                "tag TEXT NOT NULL, " +
                "timestamp TEXT NOT NULL, " +
                "revision INTEGER NOT NULL DEFAULT 1, " +
                "created_at TEXT NOT NULL, " +
                "updated_at TEXT NOT NULL, " +
                "data_json TEXT NOT NULL)");
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_behavior_logs_user ON behavior_logs(user_id, student_id)");

        db.execSQL("CREATE TABLE IF NOT EXISTS student_reminders (" +
                "id TEXT PRIMARY KEY, " +
                "user_id TEXT NOT NULL, " +
                "student_id TEXT NOT NULL, " +
                "title TEXT NOT NULL, " +
                "schedule_mode TEXT NOT NULL, " +
                "target_date TEXT, " +
                "target_time TEXT, " +
                "scheduled_at TEXT, " +
                "status TEXT NOT NULL DEFAULT 'pending', " +
                "completed_at TEXT, " +
                "notified_at TEXT, " +
                "revision INTEGER NOT NULL DEFAULT 1, " +
                "created_at TEXT NOT NULL, " +
                "updated_at TEXT NOT NULL, " +
                "data_json TEXT NOT NULL)");
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_student_reminders_user ON student_reminders(user_id, student_id, status)");

        db.execSQL("CREATE TABLE IF NOT EXISTS homework_tests (" +
                "id TEXT PRIMARY KEY, " +
                "user_id TEXT NOT NULL, " +
                "title TEXT NOT NULL, " +
                "status TEXT NOT NULL, " +
                "revision INTEGER NOT NULL DEFAULT 1, " +
                "created_at TEXT NOT NULL, " +
                "updated_at TEXT NOT NULL, " +
                "data_json TEXT NOT NULL)");

        db.execSQL("CREATE TABLE IF NOT EXISTS homework_assignments (" +
                "id TEXT PRIMARY KEY, " +
                "user_id TEXT NOT NULL, " +
                "test_id TEXT NOT NULL, " +
                "student_id TEXT NOT NULL, " +
                "group_id TEXT, " +
                "status TEXT NOT NULL, " +
                "revision INTEGER NOT NULL DEFAULT 1, " +
                "created_at TEXT NOT NULL, " +
                "updated_at TEXT NOT NULL, " +
                "data_json TEXT NOT NULL)");

        db.execSQL("CREATE TABLE IF NOT EXISTS homework_question_results (" +
                "id TEXT PRIMARY KEY, " +
                "user_id TEXT NOT NULL, " +
                "assignment_id TEXT NOT NULL, " +
                "question_id TEXT NOT NULL, " +
                "is_correct INTEGER NOT NULL, " +
                "points_scored REAL NOT NULL, " +
                "points_available REAL NOT NULL, " +
                "revision INTEGER NOT NULL DEFAULT 1, " +
                "data_json TEXT NOT NULL)");

        db.execSQL("CREATE TABLE IF NOT EXISTS monthly_invoices (" +
                "id TEXT PRIMARY KEY, " +
                "user_id TEXT NOT NULL, " +
                "student_id TEXT NOT NULL, " +
                "enrollment_id TEXT, " +
                "month_key TEXT NOT NULL, " +
                "status TEXT NOT NULL, " +
                "amount_due REAL NOT NULL, " +
                "amount_paid REAL NOT NULL, " +
                "revision INTEGER NOT NULL DEFAULT 1, " +
                "created_at TEXT NOT NULL, " +
                "updated_at TEXT NOT NULL, " +
                "data_json TEXT NOT NULL)");
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_monthly_invoices_user ON monthly_invoices(user_id, student_id, month_key)");

        db.execSQL("CREATE TABLE IF NOT EXISTS tombstones (" +
                "composite_key TEXT PRIMARY KEY, " +
                "id TEXT NOT NULL, " +
                "user_id TEXT NOT NULL, " +
                "entity_type TEXT NOT NULL, " +
                "deleted_at TEXT NOT NULL)");
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_tombstones_user ON tombstones(user_id)");

        db.execSQL("CREATE TABLE IF NOT EXISTS outbox_ops (" +
                "op_id TEXT PRIMARY KEY, " +
                "user_id TEXT NOT NULL, " +
                "entity_type TEXT NOT NULL, " +
                "entity_id TEXT NOT NULL, " +
                "op_type TEXT NOT NULL, " +
                "payload_json TEXT NOT NULL, " +
                "base_revision INTEGER, " +
                "op_status TEXT, " +
                "result_code TEXT, " +
                "client_ts TEXT NOT NULL, " +
                "local_seq INTEGER NOT NULL, " +
                "status TEXT NOT NULL DEFAULT 'pending', " +
                "retry_count INTEGER NOT NULL DEFAULT 0, " +
                "next_retry_at TEXT, " +
                "last_error TEXT, " +
                "last_http_status INTEGER, " +
                "created_at TEXT NOT NULL, " +
                "updated_at TEXT NOT NULL, " +
                "synced_at TEXT)");
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_outbox_pending ON outbox_ops(user_id, status, local_seq)");

        db.execSQL("CREATE TABLE IF NOT EXISTS sync_cursors (" +
                "user_id TEXT PRIMARY KEY, " +
                "last_server_seq INTEGER NOT NULL DEFAULT 0, " +
                "cursor_epoch INTEGER NOT NULL DEFAULT 1, " +
                "updated_at TEXT NOT NULL)");

        db.execSQL("CREATE TABLE IF NOT EXISTS files (" +
                "id TEXT PRIMARY KEY, " +
                "user_id TEXT NOT NULL, " +
                "entity_type TEXT NOT NULL, " +
                "entity_id TEXT NOT NULL, " +
                "category TEXT NOT NULL, " +
                "file_name TEXT NOT NULL, " +
                "content_type TEXT NOT NULL, " +
                "byte_size INTEGER NOT NULL, " +
                "sha256 TEXT NOT NULL, " +
                "r2_key TEXT NOT NULL, " +
                "status TEXT NOT NULL, " +
                "created_at TEXT NOT NULL, " +
                "updated_at TEXT NOT NULL)");
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_files_entity ON files(user_id, entity_type, entity_id, status)");

        db.execSQL("CREATE TABLE IF NOT EXISTS file_upload_queue (" +
                "queue_id TEXT PRIMARY KEY, " +
                "user_id TEXT NOT NULL, " +
                "entity_type TEXT NOT NULL, " +
                "entity_id TEXT NOT NULL, " +
                "category TEXT NOT NULL, " +
                "file_name TEXT NOT NULL, " +
                "content_type TEXT NOT NULL, " +
                "byte_size INTEGER NOT NULL, " +
                "base64_data TEXT NOT NULL, " +
                "sha256 TEXT NOT NULL, " +
                "status TEXT NOT NULL DEFAULT 'pending', " +
                "file_id TEXT, " +
                "retry_count INTEGER NOT NULL DEFAULT 0, " +
                "last_error TEXT, " +
                "created_at TEXT NOT NULL, " +
                "updated_at TEXT NOT NULL)");
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_file_queue_pending ON file_upload_queue(user_id, status, created_at)");

        db.execSQL("CREATE TABLE IF NOT EXISTS legacy_backups (" +
                "id TEXT PRIMARY KEY, " +
                "created_at TEXT NOT NULL, " +
                "checksum TEXT NOT NULL, " +
                "snapshot_json TEXT NOT NULL, " +
                "verified INTEGER NOT NULL DEFAULT 0)");

        ContentValues meta = new ContentValues();
        meta.put("key", "schema_version");
        meta.put("value", String.valueOf(DB_VERSION));
        db.insertWithOnConflict("schema_meta", null, meta, SQLiteDatabase.CONFLICT_REPLACE);
    }

    private void tryAlterColumn(SQLiteDatabase db, String sql) {
        try {
            db.execSQL(sql);
        } catch (Exception ignored) {
            // Column already exists
        }
    }

    @Override
    public void onUpgrade(SQLiteDatabase db, int oldVersion, int newVersion) {
        if (oldVersion < 2) {
            onCreate(db);
            String[] revisionTables = {
                    "students", "groups", "enrollments", "sessions", "attendance",
                    "payments", "credit_logs", "behavior_logs", "homework_tests",
                    "homework_assignments", "homework_question_results"
            };
            for (String tbl : revisionTables) {
                tryAlterColumn(db, "ALTER TABLE " + tbl + " ADD COLUMN revision INTEGER NOT NULL DEFAULT 1");
            }
            tryAlterColumn(db, "ALTER TABLE outbox_ops ADD COLUMN base_revision INTEGER");
            tryAlterColumn(db, "ALTER TABLE outbox_ops ADD COLUMN op_status TEXT");
            tryAlterColumn(db, "ALTER TABLE outbox_ops ADD COLUMN result_code TEXT");

            ContentValues prevMeta = new ContentValues();
            prevMeta.put("key", "upgraded_from_schema_version");
            prevMeta.put("value", String.valueOf(oldVersion));
            db.insertWithOnConflict("schema_meta", null, prevMeta, SQLiteDatabase.CONFLICT_REPLACE);
        } else {
            onCreate(db);
        }
    }

    public static String nowIso() {
        SimpleDateFormat sdf = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
        sdf.setTimeZone(TimeZone.getTimeZone("UTC"));
        return sdf.format(new Date());
    }

    public static String tableForEntityType(String entityType) {
        if (entityType == null) return null;
        switch (entityType) {
            case "student": return "students";
            case "group": return "groups";
            case "enrollment": return "enrollments";
            case "privateLesson": return "private_lessons";
            case "session": return "sessions";
            case "attendance": return "attendance";
            case "payment": return "payments";
            case "creditLog": return "credit_logs";
            case "behaviorLog": return "behavior_logs";
            case "studentReminder": return "student_reminders";
            case "homeworkTest": return "homework_tests";
            case "homeworkAssignment": return "homework_assignments";
            case "homeworkQuestionResult": return "homework_question_results";
            case "monthlyInvoice": return "monthly_invoices";
            default: return null;
        }
    }

    public void executeBatchTransaction(JSONArray commands) throws Exception {
        if (commands == null || commands.length() == 0) return;
        synchronized (DB_LOCK) {
            SQLiteDatabase db = getWritableDatabase();
            db.beginTransaction();
            try {
                for (int i = 0; i < commands.length(); i++) {
                    JSONObject cmd = commands.getJSONObject(i);
                    applySingleCommand(db, cmd);
                }
                db.setTransactionSuccessful();
            } finally {
                db.endTransaction();
            }
        }
    }

    private void applySingleCommand(SQLiteDatabase db, JSONObject cmd) throws Exception {
        String kind = cmd.optString("kind", "");
        String now = nowIso();
        switch (kind) {
            case "upsertEntity": {
                String entityType = cmd.getString("entityType");
                String userId = cmd.getString("userId");
                JSONObject data = cmd.getJSONObject("data");
                upsertEntityRow(db, entityType, userId, data, now);
                break;
            }
            case "deleteEntity": {
                String entityType = cmd.getString("entityType");
                String userId = cmd.getString("userId");
                String id = cmd.getString("id");
                String table = tableForEntityType(entityType);
                if (table != null) {
                    db.delete(table, "id = ? AND user_id = ?", new String[]{id, userId});
                }
                break;
            }
            case "deleteAttendanceBySession": {
                String userId = cmd.getString("userId");
                String sessionId = cmd.getString("sessionId");
                db.delete("attendance", "session_id = ? AND user_id = ?", new String[]{sessionId, userId});
                break;
            }
            case "deleteByField": {
                String entityType = cmd.getString("entityType");
                String userId = cmd.getString("userId");
                String column = cmd.getString("column");
                String value = cmd.getString("value");
                String table = tableForEntityType(entityType);
                if (table != null && isAllowedFilterColumn(column)) {
                    db.delete(table, column + " = ? AND user_id = ?", new String[]{value, userId});
                }
                break;
            }
            case "clearUserEntities": {
                String userId = cmd.getString("userId");
                String[] tables = {
                        "students", "groups", "enrollments", "private_lessons", "sessions", "attendance",
                        "payments", "credit_logs", "behavior_logs", "student_reminders", "homework_tests",
                        "homework_assignments", "homework_question_results", "monthly_invoices", "tombstones"
                };
                for (String t : tables) {
                    db.delete(t, "user_id = ?", new String[]{userId});
                }
                break;
            }
            case "upsertTombstone": {
                String userId = cmd.getString("userId");
                String entityType = cmd.getString("entityType");
                String id = cmd.getString("id");
                String deletedAt = cmd.optString("deletedAt", now);
                ContentValues cv = new ContentValues();
                cv.put("composite_key", userId + ":" + entityType + ":" + id);
                cv.put("id", id);
                cv.put("user_id", userId);
                cv.put("entity_type", entityType);
                cv.put("deleted_at", deletedAt);
                db.insertWithOnConflict("tombstones", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
                break;
            }
            case "deleteTombstone": {
                String userId = cmd.getString("userId");
                String entityType = cmd.getString("entityType");
                String id = cmd.getString("id");
                db.delete("tombstones", "composite_key = ?", new String[]{userId + ":" + entityType + ":" + id});
                break;
            }
            case "upsertAccount": {
                JSONObject acc = cmd.getJSONObject("account");
                ContentValues cv = new ContentValues();
                cv.put("id", acc.getString("id"));
                cv.put("email", acc.optString("email", ""));
                cv.put("name", acc.optString("name", ""));
                cv.put("phone", acc.optString("phone", ""));
                cv.put("offline_password_hash", acc.optString("offlinePasswordHash", ""));
                cv.put("recovery_pin", acc.optString("recoveryPin", ""));
                cv.put("auth_token", acc.optString("authToken", ""));
                cv.put("refresh_token", acc.optString("refreshToken", ""));
                cv.put("data_json", acc.toString());
                cv.put("updated_at", now);
                db.insertWithOnConflict("accounts", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
                break;
            }
            case "replaceAccounts": {
                JSONArray list = cmd.getJSONArray("accounts");
                db.delete("accounts", null, null);
                for (int j = 0; j < list.length(); j++) {
                    JSONObject acc = list.getJSONObject(j);
                    ContentValues cv = new ContentValues();
                    cv.put("id", acc.getString("id"));
                    cv.put("email", acc.optString("email", ""));
                    cv.put("name", acc.optString("name", ""));
                    cv.put("phone", acc.optString("phone", ""));
                    cv.put("offline_password_hash", acc.optString("offlinePasswordHash", ""));
                    cv.put("recovery_pin", acc.optString("recoveryPin", ""));
                    cv.put("auth_token", acc.optString("authToken", ""));
                    cv.put("refresh_token", acc.optString("refreshToken", ""));
                    cv.put("data_json", acc.toString());
                    cv.put("updated_at", now);
                    db.insertWithOnConflict("accounts", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
                }
                break;
            }
            case "setKv": {
                String key = cmd.getString("key");
                String userId = cmd.optString("userId", "");
                String value = cmd.getString("value");
                ContentValues cv = new ContentValues();
                cv.put("key", key);
                cv.put("user_id", userId);
                cv.put("value", value);
                cv.put("updated_at", now);
                db.insertWithOnConflict("app_kv", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
                break;
            }
            case "deleteKv": {
                String key = cmd.getString("key");
                db.delete("app_kv", "key = ?", new String[]{key});
                break;
            }
            case "setMeta": {
                String key = cmd.getString("key");
                String value = cmd.getString("value");
                ContentValues cv = new ContentValues();
                cv.put("key", key);
                cv.put("value", value);
                db.insertWithOnConflict("schema_meta", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
                break;
            }
            case "enqueueOutbox": {
                JSONObject op = cmd.getJSONObject("op");
                ContentValues cv = new ContentValues();
                cv.put("op_id", op.getString("opId"));
                cv.put("user_id", op.getString("userId"));
                cv.put("entity_type", op.getString("entityType"));
                cv.put("entity_id", op.getString("entityId"));
                cv.put("op_type", op.getString("opType"));
                cv.put("payload_json", op.getString("payloadJson"));
                if (op.has("baseRevision") && !op.isNull("baseRevision")) {
                    cv.put("base_revision", op.optInt("baseRevision"));
                }
                cv.put("client_ts", op.getString("clientTs"));
                cv.put("local_seq", op.getLong("localSeq"));
                cv.put("status", op.optString("status", "pending"));
                cv.put("retry_count", op.optInt("retryCount", 0));
                if (!op.isNull("nextRetryAt")) cv.put("next_retry_at", op.optString("nextRetryAt", null));
                if (!op.isNull("lastError")) cv.put("last_error", op.optString("lastError", null));
                if (!op.isNull("lastHttpStatus")) cv.put("last_http_status", op.optInt("lastHttpStatus"));
                cv.put("created_at", op.optString("createdAt", now));
                cv.put("updated_at", op.optString("updatedAt", now));
                if (!op.isNull("syncedAt")) cv.put("synced_at", op.optString("syncedAt", null));
                db.insertWithOnConflict("outbox_ops", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
                break;
            }
            case "updateOutboxStatus": {
                JSONArray opIds = cmd.getJSONArray("opIds");
                String status = cmd.getString("status");
                String syncedAt = cmd.optString("syncedAt", "");
                String lastError = cmd.optString("lastError", "");
                String nextRetryAt = cmd.optString("nextRetryAt", "");
                String opStatus = cmd.optString("opStatus", "");
                String resultCode = cmd.optString("resultCode", "");
                int httpStatus = cmd.optInt("httpStatus", 0);
                boolean incRetry = cmd.optBoolean("incrementRetry", false);
                for (int j = 0; j < opIds.length(); j++) {
                    String opId = opIds.getString(j);
                    if (incRetry) {
                        db.execSQL(
                                "UPDATE outbox_ops SET status = ?, retry_count = retry_count + 1, next_retry_at = ?, last_error = ?, last_http_status = ?, op_status = COALESCE(NULLIF(?, ''), op_status), result_code = COALESCE(NULLIF(?, ''), result_code), updated_at = ? WHERE op_id = ?",
                                new Object[]{
                                        status,
                                        nextRetryAt.isEmpty() ? null : nextRetryAt,
                                        lastError.isEmpty() ? null : lastError,
                                        httpStatus > 0 ? httpStatus : null,
                                        opStatus,
                                        resultCode,
                                        now,
                                        opId
                                }
                        );
                    } else {
                        ContentValues cv = new ContentValues();
                        cv.put("status", status);
                        cv.put("updated_at", now);
                        if (!syncedAt.isEmpty()) cv.put("synced_at", syncedAt);
                        if (!opStatus.isEmpty()) cv.put("op_status", opStatus);
                        if (!resultCode.isEmpty()) cv.put("result_code", resultCode);
                        if (!lastError.isEmpty()) cv.put("last_error", lastError);
                        else if ("synced".equals(status)) cv.putNull("last_error");
                        if ("synced".equals(status)) cv.putNull("next_retry_at");
                        if (httpStatus > 0) cv.put("last_http_status", httpStatus);
                        db.update("outbox_ops", cv, "op_id = ?", new String[]{opId});
                    }
                }
                break;
            }
            case "clearUserOutbox": {
                String userId = cmd.getString("userId");
                db.delete("outbox_ops", "user_id = ?", new String[]{userId});
                break;
            }
            case "setSyncCursor": {
                String userId = cmd.getString("userId");
                long lastSeq = cmd.optLong("lastServerSeq", 0);
                int cursorEpoch = cmd.optInt("cursorEpoch", 1);
                setSyncCursorRow(db, userId, lastSeq, cursorEpoch, now);
                break;
            }
            case "upsertFile": {
                String userId = cmd.getString("userId");
                JSONObject file = cmd.getJSONObject("file");
                ContentValues cv = new ContentValues();
                cv.put("id", file.getString("id"));
                cv.put("user_id", userId);
                cv.put("entity_type", file.optString("entityType", ""));
                cv.put("entity_id", file.optString("entityId", ""));
                cv.put("category", file.optString("category", "student_attachment"));
                cv.put("file_name", file.optString("originalFileName", file.optString("fileName", "file")));
                cv.put("content_type", file.optString("contentType", "application/octet-stream"));
                cv.put("byte_size", file.optLong("byteSize", 0));
                cv.put("sha256", file.optString("sha256", ""));
                cv.put("r2_key", file.optString("r2Key", ""));
                cv.put("status", file.optString("status", "ACTIVE"));
                cv.put("created_at", file.optString("createdAt", now));
                cv.put("updated_at", file.optString("updatedAt", now));
                db.insertWithOnConflict("files", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
                break;
            }
            case "deleteFile": {
                String userId = cmd.getString("userId");
                String fileId = cmd.getString("fileId");
                db.delete("files", "id = ? AND user_id = ?", new String[]{fileId, userId});
                break;
            }
            case "clearUserFiles": {
                String userId = cmd.getString("userId");
                db.delete("files", "user_id = ?", new String[]{userId});
                db.delete("file_upload_queue", "user_id = ?", new String[]{userId});
                break;
            }
            case "enqueueFileUpload":
            case "upsertFileUploadQueue": {
                JSONObject item = cmd.getJSONObject("item");
                ContentValues cv = new ContentValues();
                cv.put("queue_id", item.getString("queueId"));
                cv.put("user_id", item.getString("userId"));
                cv.put("entity_type", item.getString("entityType"));
                cv.put("entity_id", item.getString("entityId"));
                cv.put("category", item.getString("category"));
                cv.put("file_name", item.getString("fileName"));
                cv.put("content_type", item.getString("contentType"));
                cv.put("byte_size", item.optLong("byteSize", 0));
                cv.put("base64_data", item.getString("base64Data"));
                cv.put("sha256", item.optString("sha256", ""));
                cv.put("status", item.optString("status", "pending"));
                if (!item.isNull("fileId")) cv.put("file_id", item.optString("fileId", null));
                cv.put("retry_count", item.optInt("retryCount", 0));
                if (!item.isNull("lastError")) cv.put("last_error", item.optString("lastError", null));
                cv.put("created_at", item.optString("createdAt", now));
                cv.put("updated_at", item.optString("updatedAt", now));
                db.insertWithOnConflict("file_upload_queue", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
                break;
            }
            case "updateFileUploadStatus": {
                String queueId = cmd.getString("queueId");
                String status = cmd.getString("status");
                String fileId = cmd.isNull("fileId") ? null : cmd.optString("fileId", null);
                String lastError = cmd.isNull("lastError") ? null : cmd.optString("lastError", null);
                boolean incRetry = cmd.optBoolean("incrementRetry", false);
                if (incRetry) {
                    db.execSQL(
                            "UPDATE file_upload_queue SET status = ?, file_id = COALESCE(?, file_id), last_error = ?, retry_count = retry_count + 1, updated_at = ? WHERE queue_id = ?",
                            new Object[]{status, fileId, lastError, now, queueId}
                    );
                } else {
                    db.execSQL(
                            "UPDATE file_upload_queue SET status = ?, file_id = COALESCE(?, file_id), last_error = ?, updated_at = ? WHERE queue_id = ?",
                            new Object[]{status, fileId, lastError, now, queueId}
                    );
                }
                break;
            }
            case "removeFileUpload":
            case "removeFileUploadQueue": {
                String userId = cmd.optString("userId", "");
                String queueId = cmd.getString("queueId");
                if (userId.isEmpty()) {
                    db.delete("file_upload_queue", "queue_id = ?", new String[]{queueId});
                } else {
                    db.delete("file_upload_queue", "queue_id = ? AND user_id = ?", new String[]{queueId, userId});
                }
                break;
            }
            case "saveLegacyBackup": {
                String id = cmd.getString("id");
                String checksum = cmd.getString("checksum");
                String snapshotJson = cmd.getString("snapshotJson");
                int verified = cmd.optInt("verified", 0);
                ContentValues cv = new ContentValues();
                cv.put("id", id);
                cv.put("created_at", now);
                cv.put("checksum", checksum);
                cv.put("snapshot_json", snapshotJson);
                cv.put("verified", verified);
                db.insertWithOnConflict("legacy_backups", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
                break;
            }
            default:
                throw new IllegalArgumentException("Unknown sqlite command kind: " + kind);
        }
    }

    private boolean isAllowedFilterColumn(String col) {
        return "student_id".equals(col) || "group_id".equals(col) || "enrollment_id".equals(col)
                || "session_id".equals(col) || "assignment_id".equals(col);
    }

    public void upsertEntityRow(SQLiteDatabase db, String entityType, String userId, JSONObject data, String now) throws Exception {
        String id = data.getString("id");
        String createdAt = data.optString("createdAt", data.optString("recordedAt", now));
        String updatedAt = data.optString("updatedAt", data.optString("recordedAt", now));
        int revision = Math.max(1, data.optInt("revision", 1));
        String jsonStr = data.toString();
        ContentValues cv = new ContentValues();
        cv.put("id", id);
        cv.put("user_id", userId);
        cv.put("revision", revision);
        cv.put("data_json", jsonStr);

        switch (entityType) {
            case "student":
                cv.put("name", data.optString("name", ""));
                cv.put("status", data.optString("status", "active"));
                cv.put("grade_level", data.optString("gradeLevel", ""));
                cv.put("phone", data.optString("phone", ""));
                cv.put("parent_phone", data.optString("parentPhone", ""));
                cv.put("created_at", createdAt);
                cv.put("updated_at", updatedAt);
                db.insertWithOnConflict("students", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
                break;
            case "group":
                cv.put("name", data.optString("name", ""));
                cv.put("type", data.optString("type", "group"));
                cv.put("billing_type", data.optString("billingType", "monthly"));
                cv.put("default_price", data.optDouble("defaultPrice", 0));
                cv.put("created_at", createdAt);
                cv.put("updated_at", updatedAt);
                db.insertWithOnConflict("groups", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
                break;
            case "enrollment":
                cv.put("student_id", data.optString("studentId", ""));
                cv.put("group_id", data.optString("groupId", ""));
                cv.put("service_type", data.optString("serviceType", "group"));
                cv.put("billing_type", data.optString("billingType", "monthly"));
                cv.put("custom_price", data.optDouble("customPrice", 0));
                cv.put("status", data.optString("status", "active"));
                cv.put("joined_at", data.optString("joinedAt", createdAt));
                cv.put("updated_at", updatedAt);
                db.insertWithOnConflict("enrollments", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
                break;
            case "privateLesson":
                cv.put("student_id", data.optString("studentId", ""));
                cv.put("enrollment_id", data.isNull("enrollmentId") ? null : data.optString("enrollmentId", null));
                cv.put("subject", data.optString("subject", ""));
                cv.put("billing_mode", data.optString("billingMode", data.optString("billingType", "postpaid")));
                cv.put("custom_price", data.optDouble("customPrice", data.optDouble("sessionPrice", 0)));
                cv.put("status", data.optString("status", "active"));
                cv.put("created_at", createdAt);
                cv.put("updated_at", updatedAt);
                db.insertWithOnConflict("private_lessons", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
                break;
            case "session":
                cv.put("group_id", data.optString("groupId", ""));
                cv.put("enrollment_id", data.isNull("enrollmentId") ? null : data.optString("enrollmentId", null));
                cv.put("student_id", data.isNull("studentId") ? null : data.optString("studentId", null));
                cv.put("title", data.optString("title", ""));
                cv.put("date", data.optString("date", ""));
                cv.put("start_time", data.optString("startTime", ""));
                cv.put("status", data.optString("status", "scheduled"));
                if (data.has("sessionUnits") && !data.isNull("sessionUnits")) cv.put("session_units", data.optDouble("sessionUnits"));
                if (data.has("hours") && !data.isNull("hours")) cv.put("hours", data.optDouble("hours"));
                cv.put("created_at", createdAt);
                cv.put("updated_at", updatedAt);
                db.insertWithOnConflict("sessions", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
                break;
            case "attendance":
                cv.put("session_id", data.optString("sessionId", ""));
                cv.put("student_id", data.optString("studentId", ""));
                cv.put("enrollment_id", data.isNull("enrollmentId") ? null : data.optString("enrollmentId", null));
                cv.put("status", data.optString("status", "present"));
                cv.put("is_charged", data.optBoolean("isCharged", true) ? 1 : 0);
                if (data.has("sessionUnits") && !data.isNull("sessionUnits")) cv.put("session_units", data.optDouble("sessionUnits"));
                if (data.has("hours") && !data.isNull("hours")) cv.put("hours", data.optDouble("hours"));
                cv.put("recorded_at", data.optString("recordedAt", now));
                cv.put("updated_at", updatedAt);
                db.insertWithOnConflict("attendance", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
                break;
            case "payment":
                cv.put("student_id", data.optString("studentId", ""));
                cv.put("enrollment_id", data.isNull("enrollmentId") ? null : data.optString("enrollmentId", null));
                cv.put("group_id", data.isNull("groupId") ? null : data.optString("groupId", null));
                cv.put("amount", data.optDouble("amount", 0));
                cv.put("payment_type", data.optString("paymentType", "custom_amount"));
                cv.put("date", data.optString("date", ""));
                cv.put("created_at", createdAt);
                cv.put("updated_at", updatedAt);
                db.insertWithOnConflict("payments", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
                break;
            case "creditLog":
                cv.put("enrollment_id", data.optString("enrollmentId", ""));
                cv.put("student_id", data.optString("studentId", ""));
                cv.put("group_id", data.optString("groupId", ""));
                cv.put("type", data.optString("type", "adjustment"));
                cv.put("sessions_delta", data.optDouble("sessionsDelta", 0));
                cv.put("balance_after", data.optDouble("balanceAfter", 0));
                cv.put("date", data.optString("date", ""));
                cv.put("created_at", createdAt);
                cv.put("updated_at", updatedAt);
                db.insertWithOnConflict("credit_logs", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
                break;
            case "behaviorLog":
                cv.put("student_id", data.optString("studentId", ""));
                cv.put("group_id", data.isNull("groupId") ? null : data.optString("groupId", null));
                cv.put("session_id", data.isNull("sessionId") ? null : data.optString("sessionId", null));
                cv.put("category", data.optString("category", "neutral"));
                cv.put("tag", data.optString("tag", ""));
                cv.put("timestamp", data.optString("timestamp", createdAt));
                cv.put("created_at", createdAt);
                cv.put("updated_at", updatedAt);
                db.insertWithOnConflict("behavior_logs", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
                break;
            case "studentReminder":
                cv.put("student_id", data.optString("studentId", ""));
                cv.put("title", data.optString("title", ""));
                cv.put("schedule_mode", "next_lesson".equals(data.optString("scheduleMode", "fixed")) ? "next_lesson" : "fixed");
                cv.put("target_date", data.isNull("targetDate") ? null : data.optString("targetDate", null));
                cv.put("target_time", data.isNull("targetTime") ? null : data.optString("targetTime", null));
                cv.put("scheduled_at", data.isNull("scheduledAt") ? null : data.optString("scheduledAt", null));
                cv.put("status", "completed".equals(data.optString("status", "pending")) ? "completed" : "pending");
                cv.put("completed_at", data.isNull("completedAt") ? null : data.optString("completedAt", null));
                cv.put("notified_at", data.isNull("notifiedAt") ? null : data.optString("notifiedAt", null));
                cv.put("created_at", createdAt);
                cv.put("updated_at", updatedAt);
                db.insertWithOnConflict("student_reminders", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
                break;
            case "homeworkTest":
                cv.put("title", data.optString("title", ""));
                cv.put("status", data.optString("status", "active"));
                cv.put("created_at", createdAt);
                cv.put("updated_at", updatedAt);
                db.insertWithOnConflict("homework_tests", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
                break;
            case "homeworkAssignment":
                cv.put("test_id", data.optString("testId", ""));
                cv.put("student_id", data.optString("studentId", ""));
                cv.put("group_id", data.isNull("groupId") ? null : data.optString("groupId", null));
                cv.put("status", data.optString("status", "PENDING"));
                cv.put("created_at", createdAt);
                cv.put("updated_at", updatedAt);
                db.insertWithOnConflict("homework_assignments", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
                break;
            case "homeworkQuestionResult":
                cv.put("assignment_id", data.optString("assignmentId", ""));
                cv.put("question_id", String.valueOf(data.opt("questionId")));
                cv.put("is_correct", data.optBoolean("isCorrect", false) ? 1 : 0);
                cv.put("points_scored", data.optDouble("pointsScored", 0));
                cv.put("points_available", data.optDouble("pointsAvailable", 0));
                db.insertWithOnConflict("homework_question_results", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
                break;
            case "monthlyInvoice":
                cv.put("student_id", data.optString("studentId", ""));
                cv.put("enrollment_id", data.isNull("enrollmentId") ? null : data.optString("enrollmentId", null));
                cv.put("month_key", data.optString("monthKey", ""));
                cv.put("status", data.optString("status", "unpaid"));
                cv.put("amount_due", data.optDouble("amountDue", 0));
                cv.put("amount_paid", data.optDouble("amountPaid", 0));
                cv.put("created_at", createdAt);
                cv.put("updated_at", updatedAt);
                db.insertWithOnConflict("monthly_invoices", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
                break;
            default:
                break;
        }
    }

    public JSONObject loadFullSnapshot() throws Exception {
        synchronized (DB_LOCK) {
            SQLiteDatabase db = getReadableDatabase();
            JSONObject root = new JSONObject();

            root.put("schemaMeta", readMetaMap(db));
            root.put("kv", readKvMap(db));
            root.put("accounts", readJsonArrayColumn(db, "SELECT data_json FROM accounts ORDER BY updated_at DESC", null));
            root.put("students", readJsonArrayColumn(db, "SELECT data_json FROM students", null));
            root.put("groups", readJsonArrayColumn(db, "SELECT data_json FROM groups", null));
            root.put("enrollments", readJsonArrayColumn(db, "SELECT data_json FROM enrollments", null));
            root.put("privateLessons", readJsonArrayColumn(db, "SELECT data_json FROM private_lessons", null));
            root.put("sessions", readJsonArrayColumn(db, "SELECT data_json FROM sessions", null));
            root.put("attendance", readJsonArrayColumn(db, "SELECT data_json FROM attendance", null));
            root.put("payments", readJsonArrayColumn(db, "SELECT data_json FROM payments", null));
            root.put("creditLogs", readJsonArrayColumn(db, "SELECT data_json FROM credit_logs", null));
            root.put("behaviorLogs", readJsonArrayColumn(db, "SELECT data_json FROM behavior_logs", null));
            root.put("studentReminders", readJsonArrayColumn(db, "SELECT data_json FROM student_reminders", null));
            root.put("homeworkTests", readJsonArrayColumn(db, "SELECT data_json FROM homework_tests", null));
            root.put("homeworkAssignments", readJsonArrayColumn(db, "SELECT data_json FROM homework_assignments", null));
            root.put("homeworkQuestionResults", readJsonArrayColumn(db, "SELECT data_json FROM homework_question_results", null));
            root.put("monthlyInvoices", readJsonArrayColumn(db, "SELECT data_json FROM monthly_invoices", null));
            root.put("syncCursors", readSyncCursors(db));
            root.put("files", readFiles(db));
            root.put("fileUploadQueue", readFileUploadQueue(db));
            root.put("tombstones", readTombstones(db));
            root.put("outboxOps", readOutboxArray(db, null));
            return root;
        }
    }

    public JSONArray readOutboxArray(SQLiteDatabase db, String userId) throws Exception {
        JSONArray arr = new JSONArray();
        String sql = userId == null
                ? "SELECT op_id, user_id, entity_type, entity_id, op_type, payload_json, client_ts, local_seq, base_revision, status, op_status, result_code, retry_count, next_retry_at, last_error, last_http_status, created_at, updated_at, synced_at FROM outbox_ops WHERE status != 'synced' ORDER BY local_seq ASC"
                : "SELECT op_id, user_id, entity_type, entity_id, op_type, payload_json, client_ts, local_seq, base_revision, status, op_status, result_code, retry_count, next_retry_at, last_error, last_http_status, created_at, updated_at, synced_at FROM outbox_ops WHERE user_id = ? AND status != 'synced' ORDER BY local_seq ASC";
        try (Cursor c = db.rawQuery(sql, userId == null ? null : new String[]{userId})) {
            while (c.moveToNext()) {
                JSONObject o = new JSONObject();
                o.put("opId", c.getString(0));
                o.put("userId", c.getString(1));
                o.put("entityType", c.getString(2));
                o.put("entityId", c.getString(3));
                o.put("opType", c.getString(4));
                o.put("payloadJson", c.getString(5));
                o.put("clientTs", c.getString(6));
                o.put("localSeq", c.getLong(7));
                if (!c.isNull(8)) o.put("baseRevision", c.getInt(8));
                o.put("status", c.getString(9));
                if (!c.isNull(10)) o.put("opStatus", c.getString(10));
                if (!c.isNull(11)) o.put("resultCode", c.getString(11));
                o.put("retryCount", c.getInt(12));
                if (!c.isNull(13)) o.put("nextRetryAt", c.getString(13));
                if (!c.isNull(14)) o.put("lastError", c.getString(14));
                if (!c.isNull(15)) o.put("lastHttpStatus", c.getInt(15));
                o.put("createdAt", c.getString(16));
                o.put("updatedAt", c.getString(17));
                if (!c.isNull(18)) o.put("syncedAt", c.getString(18));
                arr.put(o);
            }
        }
        return arr;
    }

    public List<JSONObject> getPendingOutboxForWorker(String userId, int limit, boolean ignoreBackoff) throws Exception {
        synchronized (DB_LOCK) {
            SQLiteDatabase db = getReadableDatabase();
            String now = nowIso();
            List<JSONObject> list = new ArrayList<>();
            String sql = ignoreBackoff
                    ? "SELECT op_id, user_id, entity_type, entity_id, op_type, payload_json, client_ts, local_seq, base_revision FROM outbox_ops WHERE user_id = ? AND status IN ('pending','failed','syncing') AND (op_status IS NULL OR op_status != 'validation_error') ORDER BY local_seq ASC LIMIT ?"
                    : "SELECT op_id, user_id, entity_type, entity_id, op_type, payload_json, client_ts, local_seq, base_revision FROM outbox_ops WHERE user_id = ? AND status IN ('pending','failed','syncing') AND (op_status IS NULL OR op_status != 'validation_error') AND (next_retry_at IS NULL OR next_retry_at <= ?) ORDER BY local_seq ASC LIMIT ?";
            String[] args = ignoreBackoff
                    ? new String[]{userId, String.valueOf(limit)}
                    : new String[]{userId, now, String.valueOf(limit)};
            try (Cursor c = db.rawQuery(sql, args)) {
                while (c.moveToNext()) {
                    JSONObject o = new JSONObject();
                    o.put("opId", c.getString(0));
                    o.put("userId", c.getString(1));
                    o.put("entityType", c.getString(2));
                    o.put("entityId", c.getString(3));
                    o.put("opType", c.getString(4));
                    o.put("payload", new JSONObject(c.getString(5)));
                    o.put("clientTs", c.getString(6));
                    o.put("localSeq", c.getLong(7));
                    if (!c.isNull(8)) o.put("baseRevision", c.getInt(8));
                    list.add(o);
                }
            }
            return list;
        }
    }

    public String getSyncCursor(String userId) {
        synchronized (DB_LOCK) {
            SQLiteDatabase db = getReadableDatabase();
            try (Cursor c = db.rawQuery("SELECT last_server_seq FROM sync_cursors WHERE user_id = ?", new String[]{userId})) {
                if (c.moveToFirst()) return String.valueOf(c.getLong(0));
            } catch (Exception ignored) {}
            try (Cursor c = db.rawQuery("SELECT value FROM app_kv WHERE key = ?", new String[]{"tm_v2_server_seq_" + userId})) {
                if (c.moveToFirst()) return c.getString(0);
            } catch (Exception ignored) {}
            return "0";
        }
    }

    public int getSyncCursorEpoch(String userId) {
        synchronized (DB_LOCK) {
            SQLiteDatabase db = getReadableDatabase();
            try (Cursor c = db.rawQuery("SELECT cursor_epoch FROM sync_cursors WHERE user_id = ?", new String[]{userId})) {
                if (c.moveToFirst()) return Math.max(1, c.getInt(0));
            } catch (Exception ignored) {}
            return 1;
        }
    }

    private void setSyncCursorRow(SQLiteDatabase db, String userId, long lastSeq, int cursorEpoch, String now) {
        ContentValues cv = new ContentValues();
        cv.put("user_id", userId);
        cv.put("last_server_seq", Math.max(0L, lastSeq));
        cv.put("cursor_epoch", Math.max(1, cursorEpoch));
        cv.put("updated_at", now);
        db.insertWithOnConflict("sync_cursors", null, cv, SQLiteDatabase.CONFLICT_REPLACE);

        ContentValues seqKv = new ContentValues();
        seqKv.put("key", "tm_v2_server_seq_" + userId);
        seqKv.put("user_id", userId);
        seqKv.put("value", String.valueOf(Math.max(0L, lastSeq)));
        seqKv.put("updated_at", now);
        db.insertWithOnConflict("app_kv", null, seqKv, SQLiteDatabase.CONFLICT_REPLACE);
    }

    public void resetSyncCursorForEpoch(String userId, int newEpoch) {
        synchronized (DB_LOCK) {
            SQLiteDatabase db = getWritableDatabase();
            setSyncCursorRow(db, userId, 0L, Math.max(1, newEpoch), nowIso());
        }
    }

    public void applyWorkerSyncResult(String userId, List<String> ackedOpIds, JSONArray deltaRecords, long nextServerSeq) throws Exception {
        applyWorkerSyncResultV2(userId, ackedOpIds, null, deltaRecords, nextServerSeq, getSyncCursorEpoch(userId), false);
    }

    public void applyWorkerSyncResultV2(
            String userId,
            List<String> ackedOpIds,
            JSONArray opResults,
            JSONArray deltaRecords,
            long nextServerSeq,
            int nextCursorEpoch,
            boolean forceCursorReset
    ) throws Exception {
        synchronized (DB_LOCK) {
            SQLiteDatabase db = getWritableDatabase();
            String now = nowIso();
            db.beginTransaction();
            try {
                if (opResults != null && opResults.length() > 0) {
                    for (int i = 0; i < opResults.length(); i++) {
                        JSONObject r = opResults.getJSONObject(i);
                        String opId = r.optString("opId", "");
                        String outcome = r.optString("status", "");
                        if (opId.isEmpty()) continue;

                        if ("accepted".equals(outcome) || "already_applied".equals(outcome)
                                || "applied".equals(outcome) || "idempotent_replay".equals(outcome) || "conflict".equals(outcome)) {
                            ContentValues cv = new ContentValues();
                            cv.put("status", "synced");
                            cv.put("op_status", outcome);
                            if (r.has("errorCode") && !r.isNull("errorCode")) cv.put("result_code", r.optString("errorCode"));
                            cv.put("synced_at", now);
                            cv.put("updated_at", now);
                            cv.putNull("last_error");
                            cv.putNull("next_retry_at");
                            db.update("outbox_ops", cv, "op_id = ?", new String[]{opId});

                            if (("conflict".equals(outcome) || "rejected".equals(outcome)) && !r.isNull("serverRecord")) {
                                String entityType = r.optString("entityType", "");
                                String entityId = r.optString("entityId", "");
                                JSONObject srv = r.getJSONObject("serverRecord");
                                srv.put("userId", userId);
                                upsertEntityRow(db, entityType, userId, srv, now);
                                db.delete("tombstones", "composite_key = ?", new String[]{userId + ":" + entityType + ":" + entityId});
                            }
                        } else if ("rejected".equals(outcome) || "validation_error".equals(outcome)
                                || "forbidden".equals(outcome) || "not_found".equals(outcome)) {
                            ContentValues cv = new ContentValues();
                            cv.put("status", "failed");
                            cv.put("op_status", outcome);
                            if (r.has("errorCode") && !r.isNull("errorCode")) cv.put("result_code", r.optString("errorCode"));
                            cv.put("last_error", r.optString("error", outcome));
                            cv.put("updated_at", now);
                            db.update("outbox_ops", cv, "op_id = ?", new String[]{opId});
                            if (!r.isNull("serverRecord")) {
                                String entityType = r.optString("entityType", "");
                                String entityId = r.optString("entityId", "");
                                JSONObject srv = r.getJSONObject("serverRecord");
                                srv.put("userId", userId);
                                upsertEntityRow(db, entityType, userId, srv, now);
                                db.delete("tombstones", "composite_key = ?", new String[]{userId + ":" + entityType + ":" + entityId});
                            }
                        }
                    }
                } else {
                    for (String opId : ackedOpIds) {
                        ContentValues cv = new ContentValues();
                        cv.put("status", "synced");
                        cv.put("op_status", "applied");
                        cv.put("synced_at", now);
                        cv.put("updated_at", now);
                        cv.putNull("last_error");
                        cv.putNull("next_retry_at");
                        db.update("outbox_ops", cv, "op_id = ?", new String[]{opId});
                    }
                }

                // Reconcile server delta records WITHOUT overwriting entities that still have pending local outbox ops
                if (deltaRecords != null) {
                    Map<String, Boolean> dirtyEntityKeys = new HashMap<>();
                    try (Cursor dc = db.rawQuery(
                            "SELECT entity_type, entity_id FROM outbox_ops WHERE user_id = ? AND status != 'synced'",
                            new String[]{userId})) {
                        while (dc.moveToNext()) {
                            dirtyEntityKeys.put(dc.getString(0) + ":" + dc.getString(1), Boolean.TRUE);
                        }
                    }

                    for (int i = 0; i < deltaRecords.length(); i++) {
                        JSONObject rec = deltaRecords.getJSONObject(i);
                        String entityType = rec.optString("entityType", "");
                        String entityId = rec.optString("entityId", "");
                        if (dirtyEntityKeys.containsKey(entityType + ":" + entityId)) {
                            continue;
                        }
                        boolean deleted = rec.optBoolean("deleted", false);
                        if ("teacherProfile".equals(entityType) && !deleted && !rec.isNull("data")) {
                            ContentValues kv = new ContentValues();
                            kv.put("key", "tm_v2_teacher_profile_" + userId);
                            kv.put("user_id", userId);
                            kv.put("value", rec.getJSONObject("data").toString());
                            kv.put("updated_at", now);
                            db.insertWithOnConflict("app_kv", null, kv, SQLiteDatabase.CONFLICT_REPLACE);
                            continue;
                        }
                        String table = tableForEntityType(entityType);
                        if (table == null) continue;
                        if (deleted) {
                            db.delete(table, "id = ? AND user_id = ?", new String[]{entityId, userId});
                            ContentValues tv = new ContentValues();
                            tv.put("composite_key", userId + ":" + entityType + ":" + entityId);
                            tv.put("id", entityId);
                            tv.put("user_id", userId);
                            tv.put("entity_type", entityType);
                            tv.put("deleted_at", rec.optString("deletedAt", now));
                            db.insertWithOnConflict("tombstones", null, tv, SQLiteDatabase.CONFLICT_REPLACE);
                        } else if (!rec.isNull("data")) {
                            JSONObject data = rec.getJSONObject("data");
                            data.put("userId", userId);
                            if (rec.has("revision") && !data.has("revision")) {
                                data.put("revision", rec.optInt("revision", 1));
                            }
                            upsertEntityRow(db, entityType, userId, data, now);
                            db.delete("tombstones", "composite_key = ?", new String[]{userId + ":" + entityType + ":" + entityId});
                        }
                    }
                }

                if (forceCursorReset || nextServerSeq > 0 || nextCursorEpoch > 1) {
                    setSyncCursorRow(db, userId, nextServerSeq, nextCursorEpoch, now);
                }

                // Prune synced outbox ops keeping recent audit history lean
                db.delete("outbox_ops", "user_id = ? AND status = 'synced' AND rowid NOT IN (SELECT rowid FROM outbox_ops WHERE user_id = ? AND status = 'synced' ORDER BY local_seq DESC LIMIT 50)", new String[]{userId, userId});

                db.setTransactionSuccessful();
            } finally {
                db.endTransaction();
            }
        }
    }

    public void markWorkerBatchFailed(List<String> opIds, int httpStatus, String errMsg, String nextRetryIso) {
        if (opIds == null || opIds.isEmpty()) return;
        synchronized (DB_LOCK) {
            SQLiteDatabase db = getWritableDatabase();
            String now = nowIso();
            db.beginTransaction();
            try {
                for (String opId : opIds) {
                    db.execSQL(
                            "UPDATE outbox_ops SET status = 'failed', retry_count = retry_count + 1, next_retry_at = ?, last_error = ?, last_http_status = ?, updated_at = ? WHERE op_id = ?",
                            new Object[]{nextRetryIso, errMsg, httpStatus > 0 ? httpStatus : null, now, opId}
                    );
                }
                db.setTransactionSuccessful();
            } finally {
                db.endTransaction();
            }
        }
    }

    public static void saveAuthPrefs(Context context, String userId, String authToken, String refreshToken, String serverUrl, boolean authExpired) {
        SharedPreferences prefs = context.getSharedPreferences(AUTH_PREFS, Context.MODE_PRIVATE);
        SharedPreferences.Editor ed = prefs.edit();
        if (userId != null && !userId.isEmpty()) ed.putString("activeUserId", userId);
        if (authToken != null && !authToken.isEmpty()) ed.putString("authToken_" + userId, authToken);
        if (refreshToken != null && !refreshToken.isEmpty()) ed.putString("refreshToken_" + userId, refreshToken);
        if (serverUrl != null && !serverUrl.isEmpty()) ed.putString("serverUrl", serverUrl);
        ed.putBoolean("authExpired_" + userId, authExpired);
        ed.apply();
    }

    public static void clearAuthPrefs(Context context, String userId) {
        SharedPreferences prefs = context.getSharedPreferences(AUTH_PREFS, Context.MODE_PRIVATE);
        SharedPreferences.Editor ed = prefs.edit();
        if (userId != null && !userId.isEmpty()) {
            ed.remove("authToken_" + userId);
            ed.remove("refreshToken_" + userId);
            ed.remove("authExpired_" + userId);
        }
        ed.remove("activeUserId");
        ed.apply();
    }

    private JSONObject readMetaMap(SQLiteDatabase db) {
        JSONObject obj = new JSONObject();
        try (Cursor c = db.rawQuery("SELECT key, value FROM schema_meta", null)) {
            while (c.moveToNext()) {
                obj.put(c.getString(0), c.getString(1));
            }
        } catch (Exception ignored) {}
        return obj;
    }

    private JSONObject readKvMap(SQLiteDatabase db) {
        JSONObject obj = new JSONObject();
        try (Cursor c = db.rawQuery("SELECT key, value FROM app_kv", null)) {
            while (c.moveToNext()) {
                obj.put(c.getString(0), c.getString(1));
            }
        } catch (Exception ignored) {}
        return obj;
    }

    private JSONArray readJsonArrayColumn(SQLiteDatabase db, String sql, String[] args) {
        JSONArray arr = new JSONArray();
        try (Cursor c = db.rawQuery(sql, args)) {
            while (c.moveToNext()) {
                try {
                    arr.put(new JSONObject(c.getString(0)));
                } catch (Exception ignored) {}
            }
        } catch (Exception ignored) {}
        return arr;
    }

    private JSONArray readTombstones(SQLiteDatabase db) {
        JSONArray arr = new JSONArray();
        try (Cursor c = db.rawQuery("SELECT id, user_id, entity_type, deleted_at FROM tombstones", null)) {
            while (c.moveToNext()) {
                JSONObject o = new JSONObject();
                o.put("id", c.getString(0));
                o.put("userId", c.getString(1));
                o.put("entityType", c.getString(2));
                o.put("deletedAt", c.getString(3));
                arr.put(o);
            }
        } catch (Exception ignored) {}
        return arr;
    }

    private JSONArray readSyncCursors(SQLiteDatabase db) {
        JSONArray arr = new JSONArray();
        try (Cursor c = db.rawQuery("SELECT user_id, last_server_seq, cursor_epoch, updated_at FROM sync_cursors", null)) {
            while (c.moveToNext()) {
                JSONObject o = new JSONObject();
                o.put("userId", c.getString(0));
                o.put("lastServerSeq", c.getLong(1));
                o.put("cursorEpoch", c.getInt(2));
                o.put("updatedAt", c.getString(3));
                arr.put(o);
            }
        } catch (Exception ignored) {}
        return arr;
    }

    private JSONArray readFiles(SQLiteDatabase db) {
        JSONArray arr = new JSONArray();
        try (Cursor c = db.rawQuery("SELECT id, user_id, entity_type, entity_id, category, file_name, content_type, byte_size, sha256, r2_key, status, created_at, updated_at FROM files", null)) {
            while (c.moveToNext()) {
                JSONObject o = new JSONObject();
                o.put("id", c.getString(0));
                o.put("teacherId", c.getString(1));
                o.put("entityType", c.getString(2));
                o.put("entityId", c.getString(3));
                o.put("category", c.getString(4));
                o.put("fileName", c.getString(5));
                o.put("contentType", c.getString(6));
                o.put("byteSize", c.getLong(7));
                o.put("sha256", c.getString(8));
                o.put("r2Key", c.getString(9));
                o.put("status", c.getString(10));
                o.put("createdAt", c.getString(11));
                o.put("updatedAt", c.getString(12));
                arr.put(o);
            }
        } catch (Exception ignored) {}
        return arr;
    }

    private JSONArray readFileUploadQueue(SQLiteDatabase db) {
        JSONArray arr = new JSONArray();
        try (Cursor c = db.rawQuery("SELECT queue_id, user_id, entity_type, entity_id, category, file_name, content_type, byte_size, base64_data, sha256, status, file_id, retry_count, last_error, created_at, updated_at FROM file_upload_queue", null)) {
            while (c.moveToNext()) {
                JSONObject o = new JSONObject();
                o.put("queueId", c.getString(0));
                o.put("userId", c.getString(1));
                o.put("entityType", c.getString(2));
                o.put("entityId", c.getString(3));
                o.put("category", c.getString(4));
                o.put("fileName", c.getString(5));
                o.put("contentType", c.getString(6));
                o.put("byteSize", c.getLong(7));
                o.put("base64Data", c.getString(8));
                o.put("sha256", c.getString(9));
                o.put("status", c.getString(10));
                if (!c.isNull(11)) o.put("fileId", c.getString(11));
                o.put("retryCount", c.getInt(12));
                if (!c.isNull(13)) o.put("lastError", c.getString(13));
                o.put("createdAt", c.getString(14));
                o.put("updatedAt", c.getString(15));
                arr.put(o);
            }
        } catch (Exception ignored) {}
        return arr;
    }
}
