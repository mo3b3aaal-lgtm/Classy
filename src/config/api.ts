/**
 * Centralized API & Cloud Configuration for Classy
 *
 * Single source of truth for Cloudflare Workers + D1 + R2 backend endpoints,
 * personal Google Drive backup API routes, and Android Capacitor networking.
 */
import { Capacitor } from '@capacitor/core';

const envWorkerUrl =
  typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_CLOUDFLARE_WORKER_URL
    ? String((import.meta as any).env.VITE_CLOUDFLARE_WORKER_URL).trim().replace(/\/+$/, '')
    : '';

/**
 * Deployed Classy API (Cloudflare Workers + D1 + R2). VITE_CLOUDFLARE_WORKER_URL
 * still wins when it is set at build time; this default keeps packaged builds
 * (Android APK) and static deployments pointing at the live backend.
 */
export const DEFAULT_PRODUCTION_WORKER_URL = 'https://classy-api.classy-center.workers.dev';

export const CLOUD_CONFIG = {
  provider: 'cloudflare-workers-d1-r2' as const,
  serviceName: 'classy-api',
  d1DatabaseName: 'classy-db',
  r2BucketName: 'classy-files',
  permanentProductionUrl: envWorkerUrl || DEFAULT_PRODUCTION_WORKER_URL,
};

const STORAGE_KEY_CUSTOM_API_URL = 'tm_custom_api_base_url';

export function getPermanentProductionApiUrl(): string {
  if (typeof window !== 'undefined' && window.localStorage) {
    const custom = window.localStorage.getItem(STORAGE_KEY_CUSTOM_API_URL);
    if (custom && custom.startsWith('http')) {
      return custom.replace(/\/+$/, '');
    }
  }

  const isNative = Capacitor.isNativePlatform();
  if (
    isNative ||
    (typeof window !== 'undefined' &&
      (window.location.protocol === 'capacitor:' ||
        window.location.protocol === 'file:' ||
        (window.location.hostname === 'localhost' && window.location.port !== '3000')))
  ) {
    return CLOUD_CONFIG.permanentProductionUrl;
  }

  if (envWorkerUrl) {
    return envWorkerUrl;
  }

  if (typeof window !== 'undefined' && window.location.origin && window.location.origin.startsWith('http')) {
    return window.location.origin;
  }

  return CLOUD_CONFIG.permanentProductionUrl;
}

export function isCloudApiConfigured(): boolean {
  return Boolean(getPermanentProductionApiUrl());
}

export function setCustomProductionApiUrl(url: string | null): void {
  if (typeof window !== 'undefined' && window.localStorage) {
    if (url && url.trim()) {
      window.localStorage.setItem(STORAGE_KEY_CUSTOM_API_URL, url.trim().replace(/\/+$/, ''));
    } else {
      window.localStorage.removeItem(STORAGE_KEY_CUSTOM_API_URL);
    }
  }
}

export function getFullApiUrl(endpointPath: string, customBaseUrl?: string): string {
  const cleanPath = endpointPath.startsWith('/') ? endpointPath : `/${endpointPath}`;
  const baseUrl = customBaseUrl !== undefined ? customBaseUrl : getPermanentProductionApiUrl();
  if (!baseUrl) return cleanPath;
  return `${baseUrl}${cleanPath}`;
}

export const API_ROUTES = {
  HEALTH: '/api/health',
  LOGIN: '/api/auth/login',
  REGISTER: '/api/auth/register',
  REFRESH: '/api/auth/refresh',
  LOGOUT: '/api/auth/logout',
  ME: '/api/auth/me',
  RESET_PASSWORD: '/api/auth/reset-password',
  ASSISTANT_HEALTH: '/api/assistant/health',
  ASSISTANT_CHAT: '/api/assistant/chat',
  ASSISTANT_APPLY: '/api/assistant/apply',
  ASSISTANT_BACKFILL_PREVIEW: '/api/assistant/backfill/preview',
  ASSISTANT_BACKFILL_APPLY: '/api/assistant/backfill/apply',
  SYNC_OPS: '/api/sync/ops',
  SYNC_DELTA: '/api/sync/delta',
  SYNC_RESET: '/api/sync/reset',
  FILES_UPLOAD_INIT: '/api/files/uploads/init',
  FILES_UPLOAD_COMPLETE: (uploadId: string) => `/api/files/uploads/${encodeURIComponent(uploadId)}/complete`,
  FILES_LIST: '/api/files',
  FILES_META: (fileId: string) => `/api/files/${encodeURIComponent(fileId)}`,
  FILES_DOWNLOAD: (fileId: string) => `/api/files/${encodeURIComponent(fileId)}/download`,
  FILES_DELETE: (fileId: string) => `/api/files/${encodeURIComponent(fileId)}`,
  FILES_CLEANUP: '/api/files/cleanup',
  TEACHER_SETTINGS: '/api/teacher/settings',
  DRIVE_OAUTH_URL: '/api/drive/oauth/url',
  DRIVE_OAUTH_CALLBACK: '/api/drive/oauth/callback',
  DRIVE_CLIENT_SESSION: '/api/drive/client-session',
  DRIVE_STATUS: '/api/drive/status',
  DRIVE_DISCONNECT: '/api/drive/disconnect',
  DRIVE_SETTINGS: '/api/drive/settings',
  DRIVE_RECOVERY_KEY: '/api/drive/recovery-key',
  DRIVE_RECOVERY_KEY_ROTATE: '/api/drive/recovery-key/rotate',
  DRIVE_BACKUP: '/api/drive/backup',
  DRIVE_BACKUPS: '/api/drive/backups',
  AI_LESSON_PLAN: '/api/ai/lesson-plan',
  AI_QUIZ: '/api/ai/quiz',
  AI_REPORT: '/api/ai/report',
  AI_HOMEWORK_HELP: '/api/ai/homework-help',
} as const;
