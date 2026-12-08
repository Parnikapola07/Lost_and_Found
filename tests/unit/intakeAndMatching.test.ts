import { describe, expect, it } from 'vitest';
import { IntakeAgent } from '../../src/agents/intakeAgent.js';
import { MatchingAgent } from '../../src/agents/matchingAgent.js';
import { NotificationAgent } from '../../src/agents/notificationAgent.js';
import type { FoundItem, LostReport, MatchRecord } from '../../src/models/types.js';
import {
  deterministicEmbed,
  deterministicExtractAttributes,
  deterministicGradeAnswers,
  type GeminiClientInterface,
} from '../../src/services/geminiClient.js';
import { InMemoryRepository } from '../../src/services/repository.js';

const SAMPLE_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

function createStubGemini(overrides: Partial<GeminiClientInterface> = {}): GeminiClientInterface {
  return {
    async extractItemAttributes(input) {
      return {
        ...deterministicExtractAttributes(input),
        confidence: 1.4, // intentional out-of-range check for clamping
        hidden_attributes: [],
        usedFallback: false,
      };
    },
    async embedText(text) {
      return { embedding: deterministicEmbed(text), usedFallback: false };
    },
    async explainMatch({ score }) {
      return { reason: `Matched cleanly (${score}/100).`, usedFallback: false };
    },
    async generateVerificationQuestions({ hiddenAttributes }) {
      return {
        questions: [
          { id: 'q1', prompt: 'Q1' },
          { id: 'q2', prompt: 'Q2' },
          { id: 'q3', prompt: 'Q3' },
        ],
        expectedAnswers: hiddenAttributes.slice(0, 3),
        usedFallback: false,
      };
    },
    async gradeVerificationAnswers({ expectedAnswers, claimantAnswers }) {
      return {
        result: deterministicGradeAnswers(expectedAnswers, claimantAnswers),
        usedFallback: false,
      };
    },
    ...overrides,
  };
}

describe('IntakeAgent, MatchingAgent & NotificationAgent', () => {
  it('IntakeAgent clamps confidence, guarantees hidden attributes, and hashes photos', async () => {
    const intake = new IntakeAgent(createStubGemini());
    const out = await intake.process({
      title: 'Black Wireless Earbuds',
      description: 'Found near Library staircase',
      imageThumb: SAMPLE_PNG,
    });

    expect(out.extraction.confidence).toBe(1);
    expect(out.extraction.hidden_attributes.length).toBeGreaterThanOrEqual(1);
    expect(out.imageHash).toHaveLength(64);
    expect(out.embedding.length).toBeGreaterThan(0);
    expect(out.usedFallback).toBe(false);
  });

  it('MatchingAgent scores 100 for identical imageHash even across category mismatch, and uses multimodal comparison boost', async () => {
    const nowIso = new Date().toISOString();
    const baseLost: LostReport = {
      id: 'lost_1',
      ownerUid: 'u_lost',
      title: 'Navy Steel Flask',
      description: 'Lost insulated flask at Library',
      category: 'accessory',
      lostAt: nowIso,
      location: { lat: 17.4492, lng: 78.3914, label: 'Library' },
      imageThumb: SAMPLE_PNG,
      imageHash: 'deadbeef'.repeat(8),
      attributes: deterministicExtractAttributes({
        title: 'Navy Steel Flask',
        description: 'Lost insulated flask at Library',
      }),
      embedding: [1, 0, 0, 0], // mismatched dim vs 32 to test semantic fallback too
      status: 'open',
      createdAt: nowIso,
    };

    const identicalPhotoFound: FoundItem = {
      id: 'found_exact',
      finderUid: 'u_found',
      title: 'Water Bottle',
      description: 'Found near Library entrance',
      category: 'other',
      foundAt: nowIso,
      location: { lat: 17.4493, lng: 78.3915, label: 'Library Entrance' },
      imageThumb: SAMPLE_PNG,
      imageHash: 'deadbeef'.repeat(8),
      publicAttributes: deterministicExtractAttributes({
        title: 'Water Bottle',
        description: 'Found near Library entrance',
      }),
      hiddenAttributes: ['Small scratch underneath'],
      embedding: deterministicEmbed('Water Bottle'),
      currentHolding: 'security_desk',
      status: 'open',
      createdAt: nowIso,
    };

    const agent = new MatchingAgent(createStubGemini());
    const exactRes = await agent.findMatchesForLost(baseLost, [identicalPhotoFound]);
    expect(exactRes.matches).toHaveLength(1);
    expect(exactRes.matches[0].score).toBe(100);
    expect(exactRes.matches[0].reason).toContain('100% match');

    // Multimodal boost when hashes differ but compareItemsMultimodal confirms sameItem
    const mmAgent = new MatchingAgent(
      createStubGemini({
        async compareItemsMultimodal() {
          return {
            sameItem: true,
            visualSimilarity: 0.97,
            detailMatchScore: 0.92,
            reason: 'Visual comparison confirms identical flask and cat decal.',
            usedFallback: false,
          };
        },
      }),
    );

    const diffHashLost: LostReport = {
      ...baseLost,
      imageHash: 'aaaa'.repeat(16),
      embedding: deterministicEmbed('Navy Steel Flask Library'),
    };
    const diffHashFound: FoundItem = {
      ...identicalPhotoFound,
      id: 'found_mm',
      imageHash: 'bbbb'.repeat(16),
      category: 'accessory',
      imageThumb: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
    };

    const mmRes = await mmAgent.findMatchesForFound(diffHashFound, [diffHashLost]);
    expect(mmRes.matches).toHaveLength(1);
    expect(mmRes.matches[0].score).toBe(100);
    expect(mmRes.matches[0].reason).toContain('Visual comparison confirms');
  });

  it('MatchingAgent skips already rejected pairs and locked items while matching waiting reports on verifying items', async () => {
    const nowIso = new Date().toISOString();
    const attrs = deterministicExtractAttributes({
      title: 'Black Leather Wallet',
      description: 'Black leather bi-fold wallet near canteen',
      categoryHint: 'wallet',
    });

    const lostOpen: LostReport = {
      id: 'lost_waiting',
      ownerUid: 'u_2',
      title: 'Black Leather Wallet',
      description: 'Lost black leather wallet near canteen',
      category: 'wallet',
      lostAt: nowIso,
      location: { lat: 17.4483, lng: 78.3905, label: 'Canteen' },
      attributes: attrs,
      embedding: deterministicEmbed('wallet black leather canteen'),
      status: 'open',
      createdAt: nowIso,
    };

    const foundVerifying: FoundItem = {
      id: 'found_verifying',
      finderUid: 'u_finder',
      title: 'Black Leather Wallet',
      description: 'Found black leather wallet near canteen',
      category: 'wallet',
      foundAt: nowIso,
      location: { lat: 17.4483, lng: 78.3905, label: 'Canteen' },
      publicAttributes: attrs,
      hiddenAttributes: ['Metro card'],
      embedding: deterministicEmbed('wallet black leather canteen'),
      currentHolding: 'security_desk',
      status: 'verifying',
      createdAt: nowIso,
    };

    const foundLocked: FoundItem = {
      ...foundVerifying,
      id: 'found_verified',
      status: 'matched',
    };

    const existingMatches: MatchRecord[] = [
      {
        id: 'match_locked',
        lostId: 'lost_other',
        foundId: 'found_verified',
        claimantUid: 'u_other',
        finderUid: 'u_finder',
        score: 90,
        breakdown: { semantic: 90, attributes: 90, time: 90, location: 90 },
        reason: 'Verified claim',
        status: 'verified',
        attempts: 1,
        createdAt: nowIso,
      },
      {
        id: 'match_rejected_pair',
        lostId: 'lost_waiting',
        foundId: 'found_excluded',
        claimantUid: 'u_2',
        finderUid: 'u_finder',
        score: 85,
        breakdown: { semantic: 85, attributes: 85, time: 85, location: 85 },
        reason: 'Previously rejected',
        status: 'rejected',
        attempts: 3,
        createdAt: nowIso,
      },
    ];

    const foundExcluded: FoundItem = {
      ...foundVerifying,
      id: 'found_excluded',
      status: 'open',
    };

    const agent = new MatchingAgent(createStubGemini());
    const outcome = await agent.findMatchesForLost(
      lostOpen,
      [foundVerifying, foundLocked, foundExcluded],
      existingMatches,
    );

    expect(outcome.matches).toHaveLength(1);
    expect(outcome.matches[0].foundId).toBe('found_verifying');
  });

  it('NotificationAgent persists bounded notifications to repository', async () => {
    const repo = new InMemoryRepository();
    const notifier = new NotificationAgent(repo);
    const longMessage = 'X'.repeat(650);

    const saved = await notifier.notify({
      toUid: 'uid_student',
      type: 'match_found',
      message: longMessage,
      relatedId: 'match_123',
    });

    expect(saved.id).toMatch(/^notif_/);
    expect(saved.message).toHaveLength(500);
    expect(saved.read).toBe(false);

    const listed = await repo.listNotifications('uid_student');
    expect(listed).toHaveLength(1);
  });
});
