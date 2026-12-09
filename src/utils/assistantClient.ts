import { API_ROUTES, getFullApiUrl } from '../config/api';
import { getActiveUserId, getAuthTokenForUser } from './storage';

const authToken = () => getAuthTokenForUser(getActiveUserId());

async function post(path: string, body: any) {
  const token = authToken();
  const res = await fetch(getFullApiUrl(path), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body || {}),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false) {
    throw new Error(json.error || `HTTP ${res.status}`);
  }
  return json;
}

export interface AssistantProposal { actionId: string; tool: string; summaryAr: string; opCount: number }

/** One lesson row as the confirm screen shows it, straight from the Worker's preview. */
export interface BackfillRowPreview {
  date: string;
  time: string | null;
  status: string;
  serviceAr: string | null;
  groupName: string | null;
  matched: boolean;
}

export interface BackfillPreviewResponse {
  success?: boolean;
  studentId: string | null;
  studentCreatedBefore: boolean;
  possibleDuplicate: { id: string; name: string } | null;
  rows: BackfillRowPreview[];
  matchedCount: number;
  unmatchedCount: number;
}

export interface BackfillApplyResponse {
  success?: boolean;
  studentId: string;
  studentCreated: boolean;
  written: number;
  alreadyRecorded: number;
  skippedNoTime: number;
  unmatched: BackfillRowPreview[];
}

export interface BackfillRequestPayload {
  reportKey: string;
  studentId?: string | null;
  header: { name: string; gradeLevel?: string | null; parentName?: string | null; parentPhone?: string | null };
  lessons: Array<{
    date: string;
    time?: string | null;
    status?: string;
    serviceAr?: string | null;
    rawAr?: string | null;
    /** lesson quantity for this row: 1, 1.5, 2, ... (the report's duration cell, read back) */
    units: number;
  }>;
}

export const assistantClient = {
  chat: (message: string, threadId?: string, studentId?: string) =>
    post(API_ROUTES.ASSISTANT_CHAT, { message, threadId, studentId }) as Promise<{
      reply: string; threadId: string; proposals: AssistantProposal[]; model: string;
    }>,
  apply: (actionId: string, decision: 'apply' | 'reject' = 'apply') =>
    post(API_ROUTES.ASSISTANT_APPLY, { actionId, decision }) as Promise<{ success: boolean; status: string }>,
  /** Read-only: what the confirm list shows before anything is written. */
  backfillPreview: (payload: BackfillRequestPayload) =>
    post(API_ROUTES.ASSISTANT_BACKFILL_PREVIEW, payload) as Promise<BackfillPreviewResponse>,
  /** Writes the lessons the teacher confirmed. The only call in this screen that saves anything. */
  backfillApply: (payload: BackfillRequestPayload) =>
    post(API_ROUTES.ASSISTANT_BACKFILL_APPLY, payload) as Promise<BackfillApplyResponse>,
  health: async () => {
    const token = authToken();
    const res = await fetch(getFullApiUrl(API_ROUTES.ASSISTANT_HEALTH), {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    return res.json();
  },
};
