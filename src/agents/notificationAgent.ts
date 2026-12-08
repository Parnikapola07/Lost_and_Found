/**
 * Notification Agent
 * Emits in-app notifications stored via the repository for match discovery,
 * verification prompts/outcomes, handover readiness, and case closure.
 * Privacy invariant: finder notifications never include claimant PII until verified.
 */

import crypto from 'node:crypto';
import type { NotificationRecord, NotificationType } from '../models/types.js';
import type { DataRepository } from '../services/repository.js';

export interface NotificationInput {
  toUid: string;
  type: NotificationType;
  message: string;
  relatedId: string;
}

export class NotificationAgent {
  constructor(private readonly repo: DataRepository) {}

  /**
   * Sends and persists an in-app notification.
   */
  async notify(input: NotificationInput): Promise<NotificationRecord> {
    const record: NotificationRecord = {
      id: `notif_${crypto.randomBytes(6).toString('hex')}`,
      toUid: input.toUid,
      type: input.type,
      message: input.message.slice(0, 500),
      read: false,
      createdAt: new Date().toISOString(),
      relatedId: input.relatedId,
    };

    return this.repo.saveNotification(record);
  }
}
