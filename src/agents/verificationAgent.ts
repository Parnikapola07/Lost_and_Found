/**
 * Verification Agent
 * Challenges a claimant with 3 open-ended ownership questions derived strictly
 * from the finder's hidden attributes, grades answers via Gemini (semantic match),
 * enforces a strict 3-attempt limit before escalation, and never returns
 * hiddenAttributes or expectedAnswers to the claimant.
 */

import crypto from 'node:crypto';
import { CONFIG } from '../config/index.js';
import type {
  FoundItem,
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
   * Generates a new verification session with 3 questions from hidden attributes.
   */
  async createSession(
    match: MatchRecord,
    foundItem: FoundItem,
  ): Promise<{ session: VerificationSession; usedFallback: boolean }> {
    const generated = await this.gemini.generateVerificationQuestions({
      itemTitle: foundItem.title,
      publicSummary: foundItem.publicAttributes.public_attributes,
      hiddenAttributes: foundItem.hiddenAttributes,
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
   * Grades claimant answers, updates attempts, and locks the claim after maxAttempts.
   */
  async evaluateAttempt(
    session: VerificationSession,
    claimantAnswers: string[],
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

    const graded = await this.gemini.gradeVerificationAnswers({
      questions: session.questions,
      expectedAnswers: session.expectedAnswers,
      claimantAnswers,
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
