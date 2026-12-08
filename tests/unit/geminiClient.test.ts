import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GoogleGenAI } from '@google/genai';
import { Orchestrator } from '../../src/orchestrator/orchestrator.js';
import { loadDemoSeedData } from '../../src/seed/demoData.js';
import {
  GeminiClient,
  isQuotaExceededError,
  isRetryableError,
  type GeminiClientInterface,
} from '../../src/services/geminiClient.js';
import { InMemoryRepository } from '../../src/services/repository.js';

describe('GeminiClient quota resilience and demo seed protection', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('classifies 429 RESOURCE_EXHAUSTED as quota-exceeded and non-retryable while keeping 5xx retryable', () => {
    const quotaErr = new Error(
      '{"error":{"code":429,"message":"You exceeded your current quota","status":"RESOURCE_EXHAUSTED"}}',
    );
    expect(isQuotaExceededError(quotaErr)).toBe(true);
    expect(isRetryableError(quotaErr)).toBe(false);
    expect(isRetryableError({ status: 429 })).toBe(false);
    expect(isRetryableError({ status: 503 })).toBe(true);
    expect(isRetryableError({ status: 403 })).toBe(false);
  });

  it('does not retry 429 errors, trips cooldown circuit-breaker once, and logs only a single clean info notice', async () => {
    let generateCalls = 0;
    let embedCalls = 0;
    const mockAi = {
      models: {
        generateContent: async () => {
          generateCalls += 1;
          throw new Error(
            '{"error":{"code":429,"message":"Quota exceeded","status":"RESOURCE_EXHAUSTED"}}',
          );
        },
        embedContent: async () => {
          embedCalls += 1;
          throw new Error('should not be called once cooldown is active');
        },
      },
    } as unknown as GoogleGenAI;

    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const client = new GeminiClient({
      isDemoMode: () => false,
      aiClient: mockAi,
      quotaCooldownMs: 60_000,
    });

    const first = await client.explainMatch({
      lostSummary: 'Black leather wallet',
      foundSummary: 'Black wallet near canteen',
      score: 88,
    });
    expect(first.usedFallback).toBe(true);
    expect(generateCalls).toBe(1); // Not retried!

    // Subsequent calls must skip the upstream SDK completely during cooldown
    const second = await client.explainMatch({
      lostSummary: 'Blue water bottle',
      foundSummary: 'Blue bottle',
      score: 84,
    });
    const third = await client.embedText('Silver MacBook Pro');
    const fourth = await client.extractItemAttributes({
      title: 'Red Keys',
      description: 'Hostel keys with red tag',
    });

    expect(second.usedFallback).toBe(true);
    expect(third.usedFallback).toBe(true);
    expect(fourth.usedFallback).toBe(true);
    expect(generateCalls).toBe(1);
    expect(embedCalls).toBe(0);

    // Logged cleanly once without spamming warnings
    expect(infoSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy).not.toHaveBeenCalled();

    const status = client.getQuotaStatus();
    expect(status.quotaExceeded).toBe(true);
    expect(status.cooldownUntil).toBeTruthy();
    expect(status.message).toContain('Settings > Secrets');
  });

  it('loadDemoSeedData invokes zero live Gemini explainMatch or multimodal calls', async () => {
    let aiExplainCalls = 0;
    let aiVisionCalls = 0;

    const spyGemini: GeminiClientInterface = {
      async extractItemAttributes() {
        throw new Error('extractItemAttributes should not be called during demo seed');
      },
      async embedText() {
        throw new Error('embedText should not be called during demo seed');
      },
      async explainMatch({ score }) {
        aiExplainCalls += 1;
        return { reason: `Score ${score}`, usedFallback: false };
      },
      async compareItemsMultimodal() {
        aiVisionCalls += 1;
        return {
          visualSimilarity: 0.9,
          detailMatchScore: 0.9,
          sameItem: true,
          reason: 'Visual match',
          usedFallback: false,
        };
      },
      async generateVerificationQuestions() {
        throw new Error('generateVerificationQuestions should not be called during demo seed');
      },
      async gradeVerificationAnswers() {
        throw new Error('gradeVerificationAnswers should not be called during demo seed');
      },
    };

    const repo = new InMemoryRepository();
    const orchestrator = new Orchestrator(repo, spyGemini);
    const summary = await loadDemoSeedData(orchestrator, 'demo_student');

    expect(summary.lostCount).toBe(8);
    expect(summary.foundCount).toBe(10);
    expect(summary.matchesCreated).toBeGreaterThanOrEqual(8);
    expect(aiExplainCalls).toBe(0);
    expect(aiVisionCalls).toBe(0);
  });
});
