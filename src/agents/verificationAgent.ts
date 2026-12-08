/**
 * Verification Agent
 * Challenges a claimant with 3 open-ended ownership questions derived strictly
 * from the finder's hidden attributes and photo, grades answers via Gemini
 * (cross-checking both Lost and Found text + images with synonym/wording tolerance),
 * enforces a strict 3-attempt limit before escalation, and never returns
 * hiddenAttributes or expectedAnswers to the claimant.
 */

import crypto from 'node:crypto';
import { CONFIG } from '../config/index.js';
import type {
  FoundItem,
  LostReport,
  MatchRecord,
  PublicVerificationSession,
  VerificationSession,
} from '../models/types.js';
import type { GeminiClientInterface } from '../services/geminiClient.js';

export function toPublicVerificationSession(
  session: VerificationSession,
): PublicVerificationSession {
  const { expectedAnswers: _omit, ...publicFields } = session;
  return publicFields;
}

export class VerificationAgent {
  constructor(private readonly gemini: GeminiClientInterface) {}

  /**
   * Generates a new verification session with 3 questions from hidden attributes & found image.
   */
  async createSession(
    match: MatchRecord,
    foundItem: FoundItem,
  ): Promise<{ session: VerificationSession; usedFallback: boolean }> {
    const generated = await this.gemini.generateVerificationQuestions({
      itemTitle: foundItem.title,
      publicSummary: foundItem.publicAttributes.public_attributes,
      hiddenAttributes: foundItem.hiddenAttributes,
      foundDescription: foundItem.description,
      foundImageBase64DataUrl: foundItem.imageThumb,
    });

    const now = new Date().toISOString();
    const session: VerificationSession = {
      id: `ver_${crypto.randomBytes(6).toString('hex')}`,
      matchId: match.id,
      claimantUid: match.claimantUid,
      questions: generated.questions,
      expectedAnswers: generated.expectedAnswers,
      answers: [],
      attemptsUsed: 0,
      locked: false,
      createdAt: now,
      updatedAt: now,
    };

    return { session, usedFallback: generated.usedFallback };
  }

  /**
   * Grades claimant answers while cross-checking both Lost Report and Found Item details + images.
   * Updates attempts and locks the claim after maxAttempts.
   */
  async evaluateAttempt(
    session: VerificationSession,
    claimantAnswers: string[],
    context?: {
      lostReport?: LostReport | null;
      foundItem?: FoundItem | null;
    },
  ): Promise<{
    updatedSession: VerificationSession;
    escalated: boolean;
    usedFallback: boolean;
  }> {
    if (session.locked || session.attemptsUsed >= CONFIG.verification.maxAttempts) {
      return {
        updatedSession: { ...session, locked: true },
        escalated: true,
        usedFallback: false,
      };
    }

    const lost = context?.lostReport;
    const found = context?.foundItem;

    const graded = await this.gemini.gradeVerificationAnswers({
      questions: session.questions,
      expectedAnswers: session.expectedAnswers,
      claimantAnswers,
      lostContext: lost
        ? {
            title: lost.title,
            description: lost.description,
            publicAttributes: lost.attributes.public_attributes,
            distinctiveMarks: lost.attributes.distinctive_marks,
            visibleText: lost.attributes.visible_text,
            imageHash: lost.imageHash,
            imageBase64DataUrl: lost.imageThumb,
          }
        : undefined,
      foundContext: found
        ? {
            title: found.title,
            description: found.description,
            publicAttributes: found.publicAttributes.public_attributes,
            hiddenAttributes: found.hiddenAttributes,
            distinctiveMarks: found.publicAttributes.distinctive_marks,
            visibleText: found.publicAttributes.visible_text,
            imageHash: found.imageHash,
            imageBase64DataUrl: found.imageThumb,
          }
        : undefined,
    });

    const nextAttempts = session.attemptsUsed + 1;
    const passed = graded.result.passed;
    const locked = !passed && nextAttempts >= CONFIG.verification.maxAttempts;

    const updatedSession: VerificationSession = {
      ...session,
      answers: claimantAnswers,
      result: graded.result,
      attemptsUsed: nextAttempts,
      locked,
      updatedAt: new Date().toISOString(),
    };

    return {
      updatedSession,
      escalated: locked,
      usedFallback: graded.usedFallback,
    };
  }
}
