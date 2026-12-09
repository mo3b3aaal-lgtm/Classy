import { getActiveUserId, performFullSync } from './storage';

export interface PostWritePullResult {
  ok: boolean;
  error?: string;
}

/**
 * Some assistant flows write straight to the server (backfill apply, confirmed
 * assistant actions). Those rows live in D1 until the phone pulls them, and the
 * default auto-sync is daily with no sync on app resume, so a write would look
 * like it never happened.
 *
 * Call this immediately after a successful server-side write, before telling
 * the user it is done: it pulls the server state into the local database, so the
 * new rows show up in the app at once.
 */
export async function pullAfterServerWrite(): Promise<PostWritePullResult> {
  try {
    const result = await performFullSync(getActiveUserId(), false);
    if (result && result.success) {
      return { ok: true };
    }
    return { ok: false, error: result?.message || result?.error || '' };
  } catch (err) {
    return { ok: false, error: String((err as { message?: string })?.message || err || '') };
  }
}
