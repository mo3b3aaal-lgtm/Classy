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

export const assistantClient = {
  chat: (message: string, threadId?: string, studentId?: string) =>
    post(API_ROUTES.ASSISTANT_CHAT, { message, threadId, studentId }) as Promise<{
      reply: string; threadId: string; proposals: AssistantProposal[]; model: string;
    }>,
  apply: (actionId: string, decision: 'apply' | 'reject' = 'apply') =>
    post(API_ROUTES.ASSISTANT_APPLY, { actionId, decision }) as Promise<{ success: boolean; status: string }>,
  health: async () => {
    const token = authToken();
    const res = await fetch(getFullApiUrl(API_ROUTES.ASSISTANT_HEALTH), {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    return res.json();
  },
};
