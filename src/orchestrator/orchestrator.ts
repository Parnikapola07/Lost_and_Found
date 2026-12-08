/**
 * Multi-Agent Orchestrator
 * Coordinates the five cooperating agents (Intake, Matching, Verification,
 * Notification, Handover) in sequence and writes every execution step to the
 * live Agent Activity Log. Handles failures gracefully with fallback reporting.
 */

import crypto from 'node:crypto';
import { HandoverAgent } from '../agents/handoverAgent.js';
import { IntakeAgent } from '../agents/intakeAgent.js';
import { MatchingAgent } from '../agents/matchingAgent.js';
import { NotificationAgent } from '../agents/notificationAgent.js';
import { VerificationAgent } from '../agents/verificationAgent.js';
import { CONFIG } from '../config/index.js';
import type {
  AgentLogEntry,
  AgentName,
  AgentStepStatus,
  FoundItem,
  GeoLocation,
  HandoverRecord,
  HoldingLocation,
  ItemCategory,
  LostReport,
  MatchRecord,
  PublicFoundItem,
  PublicLostReport,
  VerificationSession,
} from '../models/types.js';
import type { GeminiClientInterface } from '../services/geminiClient.js';
import type { DataRepository } from '../services/repository.js';

export function toPublicFoundItem(item: FoundItem): PublicFoundItem {
  const { hiddenAttributes: _hidden, embedding: _emb, ...pub } = item;
  return pub;
}

export function toPublicLostReport(report: LostReport): PublicLostReport {
  const { embedding: _emb, ...pub } = report;
  return pub;
}

export class Orchestrator {
  public readonly intake: IntakeAgent;
  public readonly matching: MatchingAgent;
  public readonly verification: VerificationAgent;
  public readonly notification: NotificationAgent;
  public readonly handover: HandoverAgent;

  constructor(
    public readonly repo: DataRepository,
    public readonly gemini: GeminiClientInterface,
  ) {
    this.intake = new IntakeAgent(gemini);
    this.matching = new MatchingAgent(gemini);
    this.verification = new VerificationAgent(gemini);
    this.notification = new NotificationAgent(repo);
    this.handover = new HandoverAgent();
  }

  private async logStep(params: {
    agent: AgentName;
    action: string;
    summary: string;
    status: AgentStepStatus;
    relatedIds: string[];
    startedAt: number;
    fallbackMode?: boolean;
  }): Promise<AgentLogEntry> {
    return this.repo.appendAgentLog({
      id: `log_${crypto.randomBytes(5).toString('hex')}`,
      timestamp: new Date().toISOString(),
      agent: params.agent,
      action: params.action,
      summary: params.summary,
      status: params.status,
      relatedIds: params.relatedIds,
      durationMs: Math.max(1, Date.now() - params.startedAt),
      fallbackMode: params.fallbackMode,
    });
  }

  /**
   * Processes a new Lost Report through Intake -> Matching -> Notification.
   */
  async submitLostReport(input: {
    ownerUid: string;
    ownerDisplayName?: string;
    title: string;
    description: string;
    category?: ItemCategory;
    lostAt: string;
    location: GeoLocation;
    imageThumb?: string;
  }): Promise<{ report: LostReport; matches: MatchRecord[] }> {
    const reportId = `lost_${crypto.randomBytes(6).toString('hex')}`;
    const intakeStart = Date.now();

    const intakeResult = await this.intake.process({
      title: input.title,
      description: input.description,
      categoryHint: input.category,
      imageThumb: input.imageThumb,
    });

    const finalCategory = input.category ?? intakeResult.extraction.category;

    await this.logStep({
      agent: 'Intake',
      action: 'analyze_lost_report',
      summary: `Extracted ${finalCategory} attributes (${intakeResult.extraction.public_attributes})${intakeResult.usedFallback ? ' [fallback mode]' : ''}.`,
      status: 'success',
      relatedIds: [reportId],
      startedAt: intakeStart,
      fallbackMode: intakeResult.usedFallback,
    });

    const report: LostReport = {
      id: reportId,
      ownerUid: input.ownerUid,
      ownerDisplayName: input.ownerDisplayName,
      title: input.title,
      description: input.description,
      category: finalCategory,
      lostAt: input.lostAt,
      location: input.location,
      imageThumb: input.imageThumb,
      imageHash: intakeResult.imageHash,
      attributes: {
        category: finalCategory,
        brand: intakeResult.extraction.brand,
        color: intakeResult.extraction.color,
        visible_text: intakeResult.extraction.visible_text,
        condition: intakeResult.extraction.condition,
        distinctive_marks: intakeResult.extraction.distinctive_marks,
        public_attributes: intakeResult.extraction.public_attributes,
        confidence: intakeResult.extraction.confidence,
      },
      embedding: intakeResult.embedding,
      status: 'open',
      createdAt: new Date().toISOString(),
    };

    await this.repo.saveLostReport(report);

    // Matching Agent
    const matchStart = Date.now();
    const [openFound, allMatches] = await Promise.all([
      this.repo.listFoundItems(),
      this.repo.listAllMatches(),
    ]);
    const matchOutcome = await this.matching.findMatchesForLost(report, openFound, allMatches);

    const savedMatches: MatchRecord[] = [];
    for (const m of matchOutcome.matches) {
      const saved = await this.repo.saveMatch(m);
      savedMatches.push(saved);
    }

    if (savedMatches.length > 0) {
      await this.repo.updateLostReportStatus(report.id, 'matched');
      report.status = 'matched';
      for (const m of savedMatches) {
        await this.repo.updateFoundItemStatus(m.foundId, 'matched');
      }
    }

    await this.logStep({
      agent: 'Matching',
      action: 'match_lost_against_found',
      summary: `Pre-filtered ${matchOutcome.candidatesEvaluated} found items; produced ${savedMatches.length} candidate match(es)${matchOutcome.usedFallback ? ' [fallback mode]' : ''}.`,
      status: 'success',
      relatedIds: [report.id, ...savedMatches.map((m) => m.id)],
      startedAt: matchStart,
      fallbackMode: matchOutcome.usedFallback,
    });

    // Notification Agent
    const notifStart = Date.now();
    if (savedMatches.length > 0) {
      const top = savedMatches[0];
      await this.notification.notify({
        toUid: report.ownerUid,
        type: 'match_found',
        message: `Possible match (${top.score}/100) found for "${report.title}". Complete ownership verification to claim.`,
        relatedId: top.id,
      });
      // Notify finder without leaking claimant PII
      await this.notification.notify({
        toUid: top.finderUid,
        type: 'match_found',
        message: `A user reported a lost item matching your found submission (${top.score}/100). Awaiting ownership verification.`,
        relatedId: top.id,
      });
      await this.logStep({
        agent: 'Notification',
        action: 'notify_match_candidates',
        summary: `Sent match alerts to claimant and finder without exposing private contact info.`,
        status: 'success',
        relatedIds: [report.id, top.id],
        startedAt: notifStart,
      });
    } else {
      await this.logStep({
        agent: 'Notification',
        action: 'notify_match_candidates',
        summary: `No candidate crossed the ${CONFIG.matching.minMatchScore}/100 threshold yet; monitoring future submissions.`,
        status: 'skipped',
        relatedIds: [report.id],
        startedAt: notifStart,
      });
    }

    return { report, matches: savedMatches };
  }

  /**
   * Processes a new Found Item submission through Intake -> Matching -> Notification.
   */
  async submitFoundItem(input: {
    finderUid: string;
    finderDisplayName?: string;
    title: string;
    description: string;
    category?: ItemCategory;
    foundAt: string;
    location: GeoLocation;
    imageThumb?: string;
    currentHolding: HoldingLocation;
  }): Promise<{ item: FoundItem; matches: MatchRecord[] }> {
    const itemId = `found_${crypto.randomBytes(6).toString('hex')}`;
    const intakeStart = Date.now();

    const intakeResult = await this.intake.process({
      title: input.title,
      description: input.description,
      categoryHint: input.category,
      imageThumb: input.imageThumb,
    });

    const finalCategory = input.category ?? intakeResult.extraction.category;

    await this.logStep({
      agent: 'Intake',
      action: 'analyze_found_item',
      summary: `Extracted ${finalCategory} public attributes + ${intakeResult.extraction.hidden_attributes.length} server-only hidden attributes${intakeResult.usedFallback ? ' [fallback mode]' : ''}.`,
      status: 'success',
      relatedIds: [itemId],
      startedAt: intakeStart,
      fallbackMode: intakeResult.usedFallback,
    });

    const item: FoundItem = {
      id: itemId,
      finderUid: input.finderUid,
      finderDisplayName: input.finderDisplayName,
      title: input.title,
      description: input.description,
      category: finalCategory,
      foundAt: input.foundAt,
      location: input.location,
      imageThumb: input.imageThumb,
      imageHash: intakeResult.imageHash,
      publicAttributes: {
        category: finalCategory,
        brand: intakeResult.extraction.brand,
        color: intakeResult.extraction.color,
        visible_text: intakeResult.extraction.visible_text,
        condition: intakeResult.extraction.condition,
        distinctive_marks: intakeResult.extraction.distinctive_marks,
        public_attributes: intakeResult.extraction.public_attributes,
        confidence: intakeResult.extraction.confidence,
      },
      hiddenAttributes: intakeResult.extraction.hidden_attributes,
      embedding: intakeResult.embedding,
      currentHolding: input.currentHolding,
      status: 'open',
      createdAt: new Date().toISOString(),
    };

    await this.repo.saveFoundItem(item);

    // Matching Agent
    const matchStart = Date.now();
    const [openLost, allMatches] = await Promise.all([
      this.repo.listLostReports(),
      this.repo.listAllMatches(),
    ]);
    const matchOutcome = await this.matching.findMatchesForFound(item, openLost, allMatches);

    const savedMatches: MatchRecord[] = [];
    for (const m of matchOutcome.matches) {
      const saved = await this.repo.saveMatch(m);
      savedMatches.push(saved);
    }

    if (savedMatches.length > 0) {
      await this.repo.updateFoundItemStatus(item.id, 'matched');
      item.status = 'matched';
      for (const m of savedMatches) {
        await this.repo.updateLostReportStatus(m.lostId, 'matched');
      }
    }

    await this.logStep({
      agent: 'Matching',
      action: 'match_found_against_lost',
      summary: `Pre-filtered ${matchOutcome.candidatesEvaluated} lost reports; produced ${savedMatches.length} candidate match(es)${matchOutcome.usedFallback ? ' [fallback mode]' : ''}.`,
      status: 'success',
      relatedIds: [item.id, ...savedMatches.map((m) => m.id)],
      startedAt: matchStart,
      fallbackMode: matchOutcome.usedFallback,
    });

    // Notification Agent
    const notifStart = Date.now();
    if (savedMatches.length > 0) {
      const top = savedMatches[0];
      await this.notification.notify({
        toUid: top.claimantUid,
        type: 'verification_required',
        message: `Found item "${item.title}" matched your lost report (${top.score}/100). Answer 3 ownership questions to verify.`,
        relatedId: top.id,
      });
      await this.notification.notify({
        toUid: item.finderUid,
        type: 'match_found',
        message: `Potential owner matched for "${item.title}" (${top.score}/100). Private details remain hidden until verified.`,
        relatedId: top.id,
      });
      await this.logStep({
        agent: 'Notification',
        action: 'notify_potential_owner',
        summary: `Dispatched verification challenge alert for match ${top.id}.`,
        status: 'success',
        relatedIds: [item.id, top.id],
        startedAt: notifStart,
      });
    } else {
      await this.logStep({
        agent: 'Notification',
        action: 'notify_potential_owner',
        summary: `Item logged safely; no open lost report crossed threshold ${CONFIG.matching.minMatchScore} yet.`,
        status: 'skipped',
        relatedIds: [item.id],
        startedAt: notifStart,
      });
    }

    return { item, matches: savedMatches };
  }

  /**
   * Starts or retrieves an ownership VerificationSession for a match.
   */
  async startVerification(matchId: string): Promise<VerificationSession> {
    const existing = await this.repo.getVerificationByMatchId(matchId);
    if (existing) return existing;

    const match = await this.repo.getMatch(matchId);
    if (!match) {
      throw new Error('Match not found.');
    }

    const foundItem = await this.repo.getFoundItem(match.foundId);
    if (!foundItem) {
      throw new Error('Found item not found.');
    }

    const start = Date.now();
    const { session, usedFallback } = await this.verification.createSession(match, foundItem);
    await this.repo.saveVerificationSession(session);
    await this.repo.updateMatch(match.id, { status: 'verifying' });
    await this.repo.updateLostReportStatus(match.lostId, 'verifying');
    await this.repo.updateFoundItemStatus(match.foundId, 'verifying');

    await this.logStep({
      agent: 'Verification',
      action: 'generate_ownership_questions',
      summary: `Generated ${session.questions.length} open-ended ownership questions from server-only hidden attributes${usedFallback ? ' [fallback mode]' : ''}.`,
      status: 'success',
      relatedIds: [match.id, session.id],
      startedAt: start,
      fallbackMode: usedFallback,
    });

    return session;
  }

  /**
   * Grades verification answers; on pass, invokes HandoverAgent and NotificationAgent.
   */
  async submitVerificationAnswers(
    matchId: string,
    answers: string[],
  ): Promise<{ session: VerificationSession; handover: HandoverRecord | null }> {
    const session = await this.startVerification(matchId);
    const match = await this.repo.getMatch(matchId);
    if (!match) throw new Error('Match not found.');

    const [lostReport, foundItem] = await Promise.all([
      this.repo.getLostReport(match.lostId),
      this.repo.getFoundItem(match.foundId),
    ]);

    const start = Date.now();
    const { updatedSession, escalated, usedFallback } = await this.verification.evaluateAttempt(
      session,
      answers,
      { lostReport, foundItem },
    );
    await this.repo.updateVerificationSession(session.id, updatedSession);
    await this.repo.updateMatch(match.id, { attempts: updatedSession.attemptsUsed });

    if (updatedSession.result?.passed) {
      await this.repo.updateMatch(match.id, { status: 'verified' });
      await this.logStep({
        agent: 'Verification',
        action: 'grade_ownership_answers',
        summary: `Verification PASSED (${updatedSession.result.correctCount}/3 correct, confidence ${Math.round(updatedSession.result.confidence * 100)}%)${usedFallback ? ' [fallback mode]' : ''}.`,
        status: 'success',
        relatedIds: [match.id, session.id],
        startedAt: start,
        fallbackMode: usedFallback,
      });

      // Automatically initiate Handover
      const handover = await this.initiateHandover(match.id);
      return { session: updatedSession, handover };
    }

    if (escalated) {
      await this.repo.updateMatch(match.id, { status: 'rejected' });

      // Release lost report & found item back to open/matched unless another active claim holds them
      const allMatchesAfterReject = await this.repo.listAllMatches();
      const otherFoundActive = allMatchesAfterReject.some(
        (m) =>
          m.id !== match.id &&
          m.foundId === match.foundId &&
          (m.status === 'verifying' || m.status === 'verified' || m.status === 'handed_over'),
      );
      const otherFoundSuggested = allMatchesAfterReject.some(
        (m) => m.id !== match.id && m.foundId === match.foundId && m.status === 'suggested',
      );
      if (!otherFoundActive) {
        await this.repo.updateFoundItemStatus(
          match.foundId,
          otherFoundSuggested ? 'matched' : 'open',
        );
      }

      const otherLostActive = allMatchesAfterReject.some(
        (m) =>
          m.id !== match.id &&
          m.lostId === match.lostId &&
          (m.status === 'verifying' || m.status === 'verified' || m.status === 'handed_over'),
      );
      const otherLostSuggested = allMatchesAfterReject.some(
        (m) => m.id !== match.id && m.lostId === match.lostId && m.status === 'suggested',
      );
      if (!otherLostActive) {
        await this.repo.updateLostReportStatus(
          match.lostId,
          otherLostSuggested ? 'matched' : 'open',
        );
      }

      // Immediately attempt rematching so waiting lost reports or alternate found items can match
      const [releasedFound, releasedLost, openLostPool, openFoundPool] = await Promise.all([
        this.repo.getFoundItem(match.foundId),
        this.repo.getLostReport(match.lostId),
        this.repo.listLostReports(),
        this.repo.listFoundItems(),
      ]);

      const rematchRecords: MatchRecord[] = [];
      if (releasedFound && ['open', 'matched'].includes(releasedFound.status)) {
        const foundRematch = await this.matching.findMatchesForFound(
          releasedFound,
          openLostPool,
          allMatchesAfterReject,
        );
        for (const m of foundRematch.matches) {
          const saved = await this.repo.saveMatch(m);
          rematchRecords.push(saved);
          await this.repo.updateFoundItemStatus(saved.foundId, 'matched');
          await this.repo.updateLostReportStatus(saved.lostId, 'matched');
          await this.notification.notify({
            toUid: saved.claimantUid,
            type: 'match_found',
            message: `Match (${saved.score}/100) found for your lost report after item release. Answer 3 ownership questions to verify.`,
            relatedId: saved.id,
          });
        }
      }

      if (releasedLost && ['open', 'matched'].includes(releasedLost.status)) {
        const latestMatches = await this.repo.listAllMatches();
        const lostRematch = await this.matching.findMatchesForLost(
          releasedLost,
          openFoundPool,
          latestMatches,
        );
        for (const m of lostRematch.matches) {
          const saved = await this.repo.saveMatch(m);
          rematchRecords.push(saved);
          await this.repo.updateLostReportStatus(saved.lostId, 'matched');
          await this.repo.updateFoundItemStatus(saved.foundId, 'matched');
          await this.notification.notify({
            toUid: saved.claimantUid,
            type: 'match_found',
            message: `Alternate candidate match (${saved.score}/100) found for "${releasedLost.title}".`,
            relatedId: saved.id,
          });
        }
      }

      await this.logStep({
        agent: 'Verification',
        action: 'escalate_locked_claim',
        summary: `Claim locked after ${CONFIG.verification.maxAttempts} failed attempts and escalated to Security Desk. Released items for re-matching (${rematchRecords.length} new match(es)).`,
        status: 'failure',
        relatedIds: [match.id, session.id, ...rematchRecords.map((m) => m.id)],
        startedAt: start,
        fallbackMode: usedFallback,
      });
      await this.notification.notify({
        toUid: match.claimantUid,
        type: 'verification_failed',
        message: `Verification locked after ${CONFIG.verification.maxAttempts} attempts. Case escalated to Campus Security Desk.`,
        relatedId: match.id,
      });
    } else {
      await this.logStep({
        agent: 'Verification',
        action: 'grade_ownership_answers',
        summary: `Verification attempt ${updatedSession.attemptsUsed}/${CONFIG.verification.maxAttempts} did not pass (${updatedSession.result?.correctCount ?? 0}/3 correct).`,
        status: 'failure',
        relatedIds: [match.id, session.id],
        startedAt: start,
        fallbackMode: usedFallback,
      });
      await this.notification.notify({
        toUid: match.claimantUid,
        type: 'verification_failed',
        message: `Ownership check did not pass (${CONFIG.verification.maxAttempts - updatedSession.attemptsUsed} attempt(s) remaining).`,
        relatedId: match.id,
      });
    }

    return { session: updatedSession, handover: null };
  }

  /**
   * Creates or fetches a Handover record with pickup point, one-time code, and window.
   */
  async initiateHandover(matchId: string, pickupPointId?: string): Promise<HandoverRecord> {
    const existing = await this.repo.getHandoverByMatchId(matchId);
    if (existing && !pickupPointId) return existing;

    const match = await this.repo.getMatch(matchId);
    if (!match) throw new Error('Match not found.');

    const foundItem = await this.repo.getFoundItem(match.foundId);
    const start = Date.now();
    const handover = this.handover.createHandover(match, foundItem, pickupPointId);
    await this.repo.saveHandover(handover);

    await this.logStep({
      agent: 'Handover',
      action: 'schedule_pickup_and_code',
      summary: `Assigned pickup point "${handover.pickupPoint}" with hashed one-time verification code.`,
      status: 'success',
      relatedIds: [match.id, handover.id],
      startedAt: start,
    });

    await this.notification.notify({
      toUid: match.claimantUid,
      type: 'handover_ready',
      message: `Ownership verified! Pickup scheduled at ${handover.pickupPoint}. Use code ${handover.pickupCodeDisplay} at collection.`,
      relatedId: handover.id,
    });

    await this.notification.notify({
      toUid: match.finderUid,
      type: 'handover_ready',
      message: `Claimant verified for match ${match.id}. Shared pickup code: ${handover.pickupCodeDisplay}. Check the claimant's code at ${handover.pickupPoint} to confirm return and close the case.`,
      relatedId: handover.id,
    });

    return handover;
  }

  /**
   * Confirms handover using the one-time pickup code (finder or admin verification) and closes both items.
   */
  async confirmHandover(
    handoverId: string,
    pickupCode: string,
    actorRole: 'claimant' | 'finder' | 'admin',
  ): Promise<{ handover: HandoverRecord; closed: boolean }> {
    const existing = await this.repo.getHandoverById(handoverId);
    if (!existing) throw new Error('Handover record not found.');

    const start = Date.now();
    const check = this.handover.verifyAndConfirm(existing, pickupCode, actorRole);
    if (!check.valid || !check.updated) {
      await this.logStep({
        agent: 'Handover',
        action: 'verify_pickup_code',
        summary: `Rejected handover confirmation: ${check.reason ?? 'Invalid code'}.`,
        status: 'failure',
        relatedIds: [existing.id, existing.matchId],
        startedAt: start,
      });
      throw new Error(check.reason ?? 'Invalid pickup code.');
    }

    await this.repo.updateHandover(existing.id, check.updated);
    const match = await this.repo.getMatch(existing.matchId);
    const closed = check.updated.status === 'completed';

    if (closed && match) {
      await this.repo.updateMatch(match.id, { status: 'handed_over' });
      await this.repo.updateLostReportStatus(match.lostId, 'returned');
      await this.repo.updateFoundItemStatus(match.foundId, 'closed');

      // Close out any competing suggested/verifying matches on the same lost/found pair
      const allMatches = await this.repo.listAllMatches();
      for (const other of allMatches) {
        if (
          other.id !== match.id &&
          (other.lostId === match.lostId || other.foundId === match.foundId) &&
          (other.status === 'suggested' || other.status === 'verifying')
        ) {
          await this.repo.updateMatch(other.id, { status: 'rejected' });
        }
      }

      await this.notification.notify({
        toUid: match.claimantUid,
        type: 'case_closed',
        message: `Item handover complete at ${check.updated.pickupPoint}. Case closed.`,
        relatedId: match.id,
      });
      await this.notification.notify({
        toUid: match.finderUid,
        type: 'case_closed',
        message: `Thank you! Item successfully returned to verified owner and case closed.`,
        relatedId: match.id,
      });
    }

    await this.logStep({
      agent: 'Handover',
      action: closed ? 'complete_handover_close_case' : 'partial_handover_confirmation',
      summary: closed
        ? `Handover confirmed with valid one-time code; lost report and found item marked returned/closed.`
        : `Handover confirmed by ${actorRole}; awaiting counterpart confirmation.`,
      status: 'success',
      relatedIds: [existing.id, existing.matchId],
      startedAt: start,
    });

    return { handover: check.updated, closed };
  }
}
