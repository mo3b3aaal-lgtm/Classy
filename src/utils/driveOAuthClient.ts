// =============================================================================
// Client-Side Google Drive Session Token Memory Helper (Zero Firebase SDK)
// Follows least-privilege scope: https://www.googleapis.com/auth/drive.file
// Access token lives strictly in memory (never localStorage/sessionStorage).
// =============================================================================

export const GOOGLE_DRIVE_SCOPES = ['https://www.googleapis.com/auth/drive.file'] as const;

let cachedDriveAccessToken: string | null = null;
let cachedDriveTokenExpiresAtMs = 0;

export function clearInMemoryDriveAccessToken(): void {
  cachedDriveAccessToken = null;
  cachedDriveTokenExpiresAtMs = 0;
}

export function getInMemoryDriveAccessToken(): string | null {
  if (!cachedDriveAccessToken) return null;
  if (Date.now() >= cachedDriveTokenExpiresAtMs) {
    clearInMemoryDriveAccessToken();
    return null;
  }
  return cachedDriveAccessToken;
}

export function setInMemoryDriveAccessToken(token: string, ttlMs = 55 * 60 * 1000): void {
  const clean = String(token || '').trim();
  if (!clean) return;
  cachedDriveAccessToken = clean;
  cachedDriveTokenExpiresAtMs = Date.now() + ttlMs;
}
