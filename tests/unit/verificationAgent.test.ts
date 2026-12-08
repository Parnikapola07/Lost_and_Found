import { describe, expect, it } from 'vitest';
import {
  VerificationAgent,
  toPublicVerificationSession,
} from '../../src/agents/verificationAgent.js';
import type { FoundItem, MatchRecord } from '../../src/models/types.js';
import type { GeminiClientInterface } from '../../src/services/geminiClient.js';

function createMockGemini(passSequence: boolean[]): GeminiClientInterface {
  let callIndex = 0;
  return {
    async extractItemAttributes() {
      throw new Error('Not used in verification test');
    },
    async embedText() {
      return { embedding: [1, 0, 0], usedFallback: false };
    },
    async explainMatch() {
      return { reason: 'Match reason', usedFallback: false };
    },
    async generateVerificationQuestions() {
      return {
        questions: [
          { id: 'q1', prompt: 'What card is in the front slot?' },
          { id: 'q2', prompt: 'What initials are embossed inside?' },
          { id: 'q3', prompt: 'What receipt or cash is kept inside?' },
        ],
        expectedAnswers: ['Hyderabad Metro card', 'A.S.', '200 rupee note and library receipt'],
        usedFallback: false,
      };
    },
    async gradeVerificationAnswers() {
      const shouldPass = passSequence[Math.min(callIndex, passSequence.length - 1)] ?? false;
      callIndex += 1;
      return {
        result: {
          passed: shouldPass,
          correctCount: shouldPass ? 3 : 0,
          confidence: shouldPass ? 0.95 : 0.15,
          feedback: shouldPass ? 'All 3 details verified.' : 'Details did not match hidden items.',
          perQuestionCorrect: shouldPass ? [true, true, true] : [false, false, false],
        },
        usedFallback: false,
      };
    },
  };
}

const sampleMatch: MatchRecord = {
  id: 'match_1',
  lostId: 'lost_1',
  foundId: 'found_1',
  claimantUid: 'student_1',
  finderUid: 'finder_1',
  score: 91,
  breakdown: { semantic: 95, attributes: 90, time: 88, location: 90 },
  reason: 'Strong match',
  status: 'suggested',
  attempts: 0,
  createdAt: new Date().toISOString(),
};

const sampleFound: FoundItem = {
  id: 'found_1',
  finderUid: 'finder_1',
  title: 'Black Leather Wallet',
  description: 'Found near Canteen',
  category: 'wallet',
  foundAt: new Date().toISOString(),
  location: { lat: 17.4483, lng: 78.3905, label: 'Canteen' },
  publicAttributes: {
    category: 'wallet',
    brand: 'Fossil',
    color: 'black',
    visible_text: null,
    condition: 'worn',
    distinctive_marks: 'silver zipper',
    public_attributes: 'black leather wallet',
    confidence: 0.94,
  },
  hiddenAttributes: ['Hyderabad Metro card', 'Embossed A.S.', '200 rupee note'],
  embedding: [1, 0, 0],
  currentHolding: 'security_desk',
  status: 'open',
  createdAt: new Date().toISOString(),
};

describe('VerificationAgent', () => {
  it('strips expectedAnswers from public session payload and passes valid answers', async () => {
    const agent = new VerificationAgent(createMockGemini([true]));
    const { session } = await agent.createSession(sampleMatch, sampleFound);

    const publicView = toPublicVerificationSession(session);
    expect('expectedAnswers' in publicView).toBe(false);
    expect(publicView.questions).toHaveLength(3);

    const evalRes = await agent.evaluateAttempt(session, [
      'Green Hyderabad Metro card',
      'A.S.',
      '200 note',
    ]);
    expect(evalRes.updatedSession.result?.passed).toBe(true);
    expect(evalRes.updatedSession.attemptsUsed).toBe(1);
    expect(evalRes.updatedSession.locked).toBe(false);
    expect(evalRes.escalated).toBe(false);
  });

  it('locks and escalates the verification session after 3 failed attempts', async () => {
    const agent = new VerificationAgent(createMockGemini([false, false, false]));
    const { session } = await agent.createSession(sampleMatch, sampleFound);

    const first = await agent.evaluateAttempt(session, ['a', 'b', 'c']);
    expect(first.updatedSession.attemptsUsed).toBe(1);
    expect(first.updatedSession.locked).toBe(false);
    expect(first.escalated).toBe(false);

    const second = await agent.evaluateAttempt(first.updatedSession, ['d', 'e', 'f']);
    expect(second.updatedSession.attemptsUsed).toBe(2);
    expect(second.updatedSession.locked).toBe(false);

    const third = await agent.evaluateAttempt(second.updatedSession, ['g', 'h', 'i']);
    expect(third.updatedSession.attemptsUsed).toBe(3);
    expect(third.updatedSession.locked).toBe(true);
    expect(third.escalated).toBe(true);

    // Subsequent call remains locked without grading
    const fourth = await agent.evaluateAttempt(third.updatedSession, ['j', 'k', 'l']);
    expect(fourth.updatedSession.locked).toBe(true);
    expect(fourth.escalated).toBe(true);
    expect(fourth.updatedSession.attemptsUsed).toBe(3);
  });
});
