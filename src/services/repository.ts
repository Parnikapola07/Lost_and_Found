/**
 * Repository abstraction for Lost & Found Detective data storage.
 * Supports dependency injection for clean unit/integration testing,
 * fast in-memory state in preview/demo mode, and Firestore-compatible document shapes.
 */

import type {
  AgentLogEntry,
  FoundItem,
  HandoverRecord,
  LostReport,
  MatchRecord,
  NotificationRecord,
  UserProfile,
  VerificationSession,
} from '../models/types.js';

export interface DataRepository {
  // Users
  upsertUser(user: UserProfile): Promise<UserProfile>;
  getUser(uid: string): Promise<UserProfile | null>;

  // Lost reports
  saveLostReport(report: LostReport): Promise<LostReport>;
  getLostReport(id: string): Promise<LostReport | null>;
  listLostReports(filter?: { ownerUid?: string; status?: string; limit?: number }): Promise<LostReport[]>;
  updateLostReportStatus(id: string, status: LostReport['status']): Promise<LostReport | null>;

  // Found items
  saveFoundItem(item: FoundItem): Promise<FoundItem>;
  getFoundItem(id: string): Promise<FoundItem | null>;
  listFoundItems(filter?: { finderUid?: string; status?: string; limit?: number }): Promise<FoundItem[]>;
  updateFoundItemStatus(id: string, status: FoundItem['status']): Promise<FoundItem | null>;

  // Matches
  saveMatch(match: MatchRecord): Promise<MatchRecord>;
  getMatch(id: string): Promise<MatchRecord | null>;
  listMatchesForUser(uid: string, isAdmin?: boolean): Promise<MatchRecord[]>;
  listAllMatches(): Promise<MatchRecord[]>;
  updateMatch(id: string, patch: Partial<MatchRecord>): Promise<MatchRecord | null>;

  // Verification sessions
  saveVerificationSession(session: VerificationSession): Promise<VerificationSession>;
  getVerificationByMatchId(matchId: string): Promise<VerificationSession | null>;
  updateVerificationSession(
    id: string,
    patch: Partial<VerificationSession>,
  ): Promise<VerificationSession | null>;

  // Notifications
  saveNotification(notif: NotificationRecord): Promise<NotificationRecord>;
  listNotifications(toUid: string, limit?: number): Promise<NotificationRecord[]>;
  markNotificationRead(id: string, toUid: string): Promise<NotificationRecord | null>;

  // Handovers
  saveHandover(handover: HandoverRecord): Promise<HandoverRecord>;
  getHandoverByMatchId(matchId: string): Promise<HandoverRecord | null>;
  getHandoverById(id: string): Promise<HandoverRecord | null>;
  updateHandover(id: string, patch: Partial<HandoverRecord>): Promise<HandoverRecord | null>;

  // Agent Activity Log
  appendAgentLog(entry: AgentLogEntry): Promise<AgentLogEntry>;
  listAgentLogs(limit?: number): Promise<AgentLogEntry[]>;

  // Reset / Seed helpers
  clearAll(): Promise<void>;
}

export class InMemoryRepository implements DataRepository {
  private users = new Map<string, UserProfile>();
  private lostReports = new Map<string, LostReport>();
  private foundItems = new Map<string, FoundItem>();
  private matches = new Map<string, MatchRecord>();
  private verifications = new Map<string, VerificationSession>();
  private notifications = new Map<string, NotificationRecord>();
  private handovers = new Map<string, HandoverRecord>();
  private logs: AgentLogEntry[] = [];

  async upsertUser(user: UserProfile): Promise<UserProfile> {
    this.users.set(user.uid, { ...user });
    return { ...user };
  }

  async getUser(uid: string): Promise<UserProfile | null> {
    const u = this.users.get(uid);
    return u ? { ...u } : null;
  }

  async saveLostReport(report: LostReport): Promise<LostReport> {
    this.lostReports.set(report.id, { ...report });
    return { ...report };
  }

  async getLostReport(id: string): Promise<LostReport | null> {
    const r = this.lostReports.get(id);
    return r ? { ...r } : null;
  }

  async listLostReports(filter?: {
    ownerUid?: string;
    status?: string;
    limit?: number;
  }): Promise<LostReport[]> {
    let items = Array.from(this.lostReports.values());
    if (filter?.ownerUid) {
      items = items.filter((r) => r.ownerUid === filter.ownerUid);
    }
    if (filter?.status) {
      items = items.filter((r) => r.status === filter.status);
    }
    items.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    if (filter?.limit) {
      items = items.slice(0, filter.limit);
    }
    return items.map((r) => ({ ...r }));
  }

  async updateLostReportStatus(
    id: string,
    status: LostReport['status'],
  ): Promise<LostReport | null> {
    const existing = this.lostReports.get(id);
    if (!existing) return null;
    const updated = { ...existing, status };
    this.lostReports.set(id, updated);
    return { ...updated };
  }

  async saveFoundItem(item: FoundItem): Promise<FoundItem> {
    this.foundItems.set(item.id, { ...item, hiddenAttributes: [...item.hiddenAttributes] });
    return { ...item };
  }

  async getFoundItem(id: string): Promise<FoundItem | null> {
    const f = this.foundItems.get(id);
    return f ? { ...f, hiddenAttributes: [...f.hiddenAttributes] } : null;
  }

  async listFoundItems(filter?: {
    finderUid?: string;
    status?: string;
    limit?: number;
  }): Promise<FoundItem[]> {
    let items = Array.from(this.foundItems.values());
    if (filter?.finderUid) {
      items = items.filter((f) => f.finderUid === filter.finderUid);
    }
    if (filter?.status) {
      items = items.filter((f) => f.status === filter.status);
    }
    items.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    if (filter?.limit) {
      items = items.slice(0, filter.limit);
    }
    return items.map((f) => ({ ...f, hiddenAttributes: [...f.hiddenAttributes] }));
  }

  async updateFoundItemStatus(
    id: string,
    status: FoundItem['status'],
  ): Promise<FoundItem | null> {
    const existing = this.foundItems.get(id);
    if (!existing) return null;
    const updated = { ...existing, status };
    this.foundItems.set(id, updated);
    return { ...updated };
  }

  async saveMatch(match: MatchRecord): Promise<MatchRecord> {
    this.matches.set(match.id, { ...match });
    return { ...match };
  }

  async getMatch(id: string): Promise<MatchRecord | null> {
    const m = this.matches.get(id);
    return m ? { ...m } : null;
  }

  async listMatchesForUser(uid: string, isAdmin = false): Promise<MatchRecord[]> {
    const all = Array.from(this.matches.values());
    const filtered = isAdmin
      ? all
      : all.filter((m) => m.claimantUid === uid || m.finderUid === uid);
    filtered.sort((a, b) => b.score - a.score);
    return filtered.map((m) => ({ ...m }));
  }

  async listAllMatches(): Promise<MatchRecord[]> {
    return Array.from(this.matches.values())
      .sort((a, b) => b.score - a.score)
      .map((m) => ({ ...m }));
  }

  async updateMatch(id: string, patch: Partial<MatchRecord>): Promise<MatchRecord | null> {
    const existing = this.matches.get(id);
    if (!existing) return null;
    const updated = { ...existing, ...patch };
    this.matches.set(id, updated);
    return { ...updated };
  }

  async saveVerificationSession(session: VerificationSession): Promise<VerificationSession> {
    this.verifications.set(session.id, {
      ...session,
      questions: [...session.questions],
      expectedAnswers: [...session.expectedAnswers],
      answers: [...session.answers],
    });
    return { ...session };
  }

  async getVerificationByMatchId(matchId: string): Promise<VerificationSession | null> {
    for (const s of this.verifications.values()) {
      if (s.matchId === matchId) {
        return {
          ...s,
          questions: [...s.questions],
          expectedAnswers: [...s.expectedAnswers],
          answers: [...s.answers],
        };
      }
    }
    return null;
  }

  async updateVerificationSession(
    id: string,
    patch: Partial<VerificationSession>,
  ): Promise<VerificationSession | null> {
    const existing = this.verifications.get(id);
    if (!existing) return null;
    const updated = { ...existing, ...patch };
    this.verifications.set(id, updated);
    return { ...updated };
  }

  async saveNotification(notif: NotificationRecord): Promise<NotificationRecord> {
    this.notifications.set(notif.id, { ...notif });
    return { ...notif };
  }

  async listNotifications(toUid: string, limit = 50): Promise<NotificationRecord[]> {
    return Array.from(this.notifications.values())
      .filter((n) => n.toUid === toUid)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .slice(0, limit)
      .map((n) => ({ ...n }));
  }

  async markNotificationRead(id: string, toUid: string): Promise<NotificationRecord | null> {
    const existing = this.notifications.get(id);
    if (!existing || existing.toUid !== toUid) return null;
    const updated = { ...existing, read: true };
    this.notifications.set(id, updated);
    return { ...updated };
  }

  async saveHandover(handover: HandoverRecord): Promise<HandoverRecord> {
    this.handovers.set(handover.id, { ...handover });
    return { ...handover };
  }

  async getHandoverByMatchId(matchId: string): Promise<HandoverRecord | null> {
    for (const h of this.handovers.values()) {
      if (h.matchId === matchId) return { ...h };
    }
    return null;
  }

  async getHandoverById(id: string): Promise<HandoverRecord | null> {
    const h = this.handovers.get(id);
    return h ? { ...h } : null;
  }

  async updateHandover(
    id: string,
    patch: Partial<HandoverRecord>,
  ): Promise<HandoverRecord | null> {
    const existing = this.handovers.get(id);
    if (!existing) return null;
    const updated = { ...existing, ...patch };
    this.handovers.set(id, updated);
    return { ...updated };
  }

  async appendAgentLog(entry: AgentLogEntry): Promise<AgentLogEntry> {
    this.logs.unshift({ ...entry });
    if (this.logs.length > 200) {
      this.logs = this.logs.slice(0, 200);
    }
    return { ...entry };
  }

  async listAgentLogs(limit = 60): Promise<AgentLogEntry[]> {
    return this.logs.slice(0, limit).map((l) => ({ ...l }));
  }

  async clearAll(): Promise<void> {
    this.users.clear();
    this.lostReports.clear();
    this.foundItems.clear();
    this.matches.clear();
    this.verifications.clear();
    this.notifications.clear();
    this.handovers.clear();
    this.logs = [];
  }
}
