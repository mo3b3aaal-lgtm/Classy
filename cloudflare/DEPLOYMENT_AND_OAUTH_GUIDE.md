# Classy — Cloudflare Workers + D1 & Personal Google Drive Deployment Guide

This guide covers manual deployment of the independent **Cloudflare Workers + D1** backend, **Google Cloud OAuth 2.0** configuration for personal teacher Google Drive backups, **Cloudflare Pages** frontend hosting, and **Android APK** building.

> **Safety Note:** Nothing in this migration touches or deletes your legacy Google Cloud Run service (`teacher-manager` in `europe-west2`) or Firestore database (`ai-studio-teacherskdb-2ab7b23f-628d-4bc7-9c38-f649ca7153f9`). Keep them running until every teacher has migrated cleanly.

---

## 1. Create & Migrate Cloudflare D1 Database

From the `/cloudflare` directory:

```bash
cd cloudflare
npm install
npx wrangler login

# 1. Create the D1 SQLite database
npx wrangler d1 create classy-db
```

Copy the returned `database_id` into `cloudflare/wrangler.toml`:

```toml
[[d1_databases]]
binding = "DB"
database_name = "classy-db"
database_id = "<YOUR_D1_DATABASE_ID>"
migrations_dir = "migrations"
```

Apply the initial normalized SQL schema (`0001_initial.sql`):

```bash
# Apply to local dev D1 (for testing with wrangler dev)
npx wrangler d1 migrations apply classy-db --local

# Apply to production remote D1
npx wrangler d1 migrations apply classy-db --remote
```

---

## 2. Configure Google Cloud OAuth 2.0 (`drive.file`)

1. Open **Google Cloud Console** -> **APIs & Services** -> **Library** and enable **Google Drive API**.
2. Go to **Google Auth Platform / OAuth Consent Screen**:
   - User Type: **External**
   - App Name: **Classy**
   - Scope requested: `https://www.googleapis.com/auth/drive.file`
     > `drive.file` is a **non-sensitive** per-file scope restricted strictly to files and folders created by Classy (`Classy Backups/`). Classy cannot see or read any other files on the teacher's Drive.
   - Add test users while in **Testing** status, or submit **Publish App** for general release.
3. Go to **Credentials** -> **OAuth 2.0 Client IDs** (Web Application client `184120684671-ga9fqvbf12mee7fabkkgci5s0hphsave.apps.googleusercontent.com` or your production client):
   - Add Authorized Redirect URI:
     - `https://classy-api.<your-subdomain>.workers.dev/api/drive/oauth/callback`
     - (Optional local testing) `http://127.0.0.1:8787/api/drive/oauth/callback`
     - (Optional local preview Express) `http://localhost:3000/api/drive/oauth/callback`
   - Copy the **Client Secret** for Step 3 below.

---

## 3. Set Cloudflare Worker Secrets

Generate strong random 32-byte keys (never commit these to Git):

```bash
openssl rand -hex 32    # JWT_HMAC_SECRET
openssl rand -base64 32 # DRIVE_TOKEN_ENCRYPTION_KEY
openssl rand -base64 32 # BACKUP_KEK_MASTER_SECRET
```

Upload all secrets to Cloudflare Workers (`cd cloudflare`):

```bash
npx wrangler secret put JWT_HMAC_SECRET
npx wrangler secret put DRIVE_TOKEN_ENCRYPTION_KEY
npx wrangler secret put BACKUP_KEK_MASTER_SECRET
npx wrangler secret put GOOGLE_OAUTH_CLIENT_ID
npx wrangler secret put GOOGLE_OAUTH_CLIENT_SECRET
npx wrangler secret put GEMINI_API_KEY
```

---

## 4. Deploy Cloudflare Worker & Frontend (Cloudflare Pages)

Deploy the backend API Worker:

```bash
cd cloudflare
npx wrangler deploy
# Outputs: https://classy-api.<your-subdomain>.workers.dev
```

Verify health endpoint:

```bash
curl -s https://classy-api.<your-subdomain>.workers.dev/api/health?strict=1
```

Build and deploy the web frontend to Cloudflare Pages (from repository root):

```bash
VITE_CLOUDFLARE_WORKER_URL="https://classy-api.<your-subdomain>.workers.dev" npm run build
npx wrangler pages deploy dist --project-name classy-web
```

---

## 5. Build the Updated Android APK

Before compiling the release APK locally (requires JDK 17+ and Android SDK):

1. Set the production Worker URL in `.env.production` (or pass it inline):
   ```bash
   VITE_CLOUDFLARE_WORKER_URL="https://classy-api.<your-subdomain>.workers.dev" npm run build
   ```
2. Update `DEFAULT_SERVER_URL` in `android/app/src/main/java/com/teachermanager/app/SyncWorker.java` and `src/config/api.ts` if not using `VITE_CLOUDFLARE_WORKER_URL`.
3. Sync web assets & plugins to Android:
   ```bash
   npx cap sync android
   ```
4. Compile the APK:
   ```bash
   cd android
   ./gradlew assembleDebug
   # Or for signed Play Store / distribution release:
   # ./gradlew assembleRelease
   ```
   Output APK paths:
   - Debug: `android/app/build/outputs/apk/debug/app-debug.apk`
   - Release: `android/app/build/outputs/apk/release/app-release.apk`

---

## 6. Cloudflare Free-Tier Limits & Capacity Estimates

- **Cloudflare Workers Free Tier**: 100,000 requests/day. Because Classy batches pending mutations through `POST /api/sync/ops` with delta cursors (`sinceSeq`), an active teacher uses ~10–40 requests/day.
- **Cloudflare D1 Free Tier**: 5 GB storage, 5,000,000 rows read/day, 100,000 rows written/day.
  - A typical teacher account (150 students, 12 groups, 1,200 sessions, 4,000 attendance rows, 1,500 payments) occupies **~1.5–2.5 MB** in D1 and reads only changed rows via `sync_change_log` after initial login.
  - Personal Google Drive backups are stored inside the **teacher's own Google Drive** (`Classy Backups/`), consuming zero Cloudflare R2 or D1 blob storage.

---

## 7. Rollback Instructions

- **Web Rollback**: Redeploy the prior Cloudflare Pages deployment from the Cloudflare Dashboard (**Pages -> Deployments -> Rollback**).
- **Worker Rollback**: Run `npx wrangler rollback` inside `cloudflare/`.
- **Temporary Legacy Fallback**: Your previous Cloud Run URL (`https://teacher-manager-623166426191.europe-west2.run.app`) remains untouched; existing v2.0 APK installs continue communicating with it unless upgraded to v2.1, or teachers can temporarily set a custom server URL via Settings / `localStorage.setItem('tm_custom_api_base_url', ...)` if needed.
