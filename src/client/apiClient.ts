/**
 * Typed frontend API client for Lost & Found Detective backend routes.
 */

import type {
  AgentLogEntry,
  EnrichedMatch,
  NotificationRecord,
  PublicFoundItem,
  PublicHandover,
  PublicLostReport,
  PublicVerificationSession,
  UserRole,
} from '../models/types.js';

export interface SessionInfo {
  token: string;
  user: {
    uid: string;
    email: string;
    displayName: string;
    role: UserRole;
    isDemo: boolean;
  };
  serverDemoMode?: boolean;
  hasGeminiKey?: boolean;
}

async function requestJson<T>(
  url: string,
  options: RequestInit & { token?: string } = {},
): Promise<T> {
  const { token, headers, ...rest } = options;
  const mergedHeaders = new Headers(headers);
  if (!mergedHeaders.has('Content-Type') && rest.body) {
    mergedHeaders.set('Content-Type', 'application/json');
  }
  if (token) {
    mergedHeaders.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(url, { ...rest, headers: mergedHeaders });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed with status ${res.status}`);
  }
  return data;
}

export const apiClient = {
  createDemoSession(role: 'student' | 'admin' = 'student') {
    return requestJson<SessionInfo>('/api/auth/demo-session', {
      method: 'POST',
      body: JSON.stringify({ role }),
    });
  },

  getHealth() {
    return requestJson<{ status: string; demoMode: boolean; geminiQuotaExceeded?: boolean }>(
      '/health',
    );
  },

  getDemoMode(token: string) {
    return requestJson<{
      demoMode: boolean;
      geminiQuotaExceeded?: boolean;
      geminiQuotaMessage?: string | null;
    }>('/api/demo/mode', { token });
  },

  setDemoMode(token: string, demoMode: boolean) {
    return requestJson<{
      demoMode: boolean;
      geminiQuotaExceeded?: boolean;
      geminiQuotaMessage?: string | null;
    }>('/api/demo/mode', {
      method: 'POST',
      token,
      body: JSON.stringify({ demoMode }),
    });
  },

  seedDemoData(token: string, reset = true) {
    return requestJson<{
      message: string;
      lostCount: number;
      foundCount: number;
      matchesCreated: number;
    }>(`/api/demo/seed?reset=${reset ? 'true' : 'false'}`, {
      method: 'POST',
      token,
    });
  },

  listLostReports(token: string) {
    return requestJson<{ reports: PublicLostReport[] }>('/api/reports', { token });
  },

  createLostReport(
    token: string,
    payload: {
      title: string;
      description: string;
      category?: string;
      lostAt: string;
      location: { lat: number; lng: number; label: string };
      imageThumb?: string;
    },
  ) {
    return requestJson<{ report: PublicLostReport; matches: EnrichedMatch[] }>('/api/reports', {
      method: 'POST',
      token,
      body: JSON.stringify(payload),
    });
  },

  listFoundItems(token: string) {
    return requestJson<{ items: PublicFoundItem[] }>('/api/found', { token });
  },

  createFoundItem(
    token: string,
    payload: {
      title: string;
      description: string;
      category?: string;
      foundAt: string;
      location: { lat: number; lng: number; label: string };
      imageThumb?: string;
      currentHolding: 'with_finder' | 'security_desk' | 'other';
    },
  ) {
    return requestJson<{ item: PublicFoundItem; matches: EnrichedMatch[] }>('/api/found', {
      method: 'POST',
      token,
      body: JSON.stringify(payload),
    });
  },

  listMatches(token: string) {
    return requestJson<{ matches: EnrichedMatch[] }>('/api/matches', { token });
  },

  startVerification(token: string, matchId: string) {
    return requestJson<{ session: PublicVerificationSession }>(
      `/api/verification/${encodeURIComponent(matchId)}`,
      { token },
    );
  },

  submitVerification(token: string, matchId: string, answers: string[]) {
    return requestJson<{
      session: PublicVerificationSession;
      handover: PublicHandover | null;
    }>(`/api/verification/${encodeURIComponent(matchId)}/submit`, {
      method: 'POST',
      token,
      body: JSON.stringify({ answers }),
    });
  },

  getHandover(token: string, matchId: string) {
    return requestJson<{ handover: PublicHandover }>(
      `/api/handover/${encodeURIComponent(matchId)}`,
      { token },
    );
  },

  confirmHandover(token: string, handoverId: string, pickupCode: string) {
    return requestJson<{ handover: PublicHandover; closed: boolean }>(
      `/api/handover/confirm/${encodeURIComponent(handoverId)}`,
      {
        method: 'POST',
        token,
        body: JSON.stringify({ pickupCode }),
      },
    );
  },

  listLogs(token: string) {
    return requestJson<{ logs: AgentLogEntry[] }>('/api/activity/logs', { token });
  },

  listNotifications(token: string) {
    return requestJson<{ notifications: NotificationRecord[]; unreadCount: number }>(
      '/api/activity/notifications',
      { token },
    );
  },

  markNotificationRead(token: string, id: string) {
    return requestJson<{ notification: NotificationRecord }>(
      `/api/activity/notifications/${encodeURIComponent(id)}/read`,
      { method: 'POST', token },
    );
  },

  getAdminOverview(token: string) {
    return requestJson<{
      lostReports: PublicLostReport[];
      foundItems: PublicFoundItem[];
      matches: EnrichedMatch[];
      handovers: PublicHandover[];
    }>('/api/admin/overview', { token });
  },

  adminResolve(token: string, matchId: string, decision: 'approve' | 'reject' | 'close') {
    return requestJson<{ status: string; handover?: PublicHandover }>('/api/admin/resolve', {
      method: 'POST',
      token,
      body: JSON.stringify({ matchId, decision }),
    });
  },
};
