import { describe, expect, it } from 'vitest';
import { computeImageHash } from '../../src/utils/crypto.js';
import {
  deterministicConceptEmbed,
  extractConceptTokens,
  gradeVerificationWithContext,
  lightStem,
} from '../../src/utils/semanticMatch.js';

describe('Semantic Match & Synonym Normalization Utilities', () => {
  it('stems plurals/suffixes and maps domain synonyms into canonical concept tokens', () => {
    expect(lightStem('bottles')).toBe('bottle');
    expect(lightStem('scratches')).toBe('scratch');
    expect(lightStem('berries')).toBe('berry');
    expect(lightStem('scratched')).toBe('scratch');
    expect(lightStem('cracking')).toBe('crack');

    const tokensA = extractConceptTokens('navy insulated flask with kitty stickers');
    const tokensB = extractConceptTokens('blue water bottle with cat decal');

    expect(tokensA.has('syn:blue')).toBe(true);
    expect(tokensA.has('syn:bottle')).toBe(true);
    expect(tokensA.has('syn:cat')).toBe(true);
    expect(tokensA.has('syn:sticker')).toBe(true);
    expect(tokensB.has('syn:blue')).toBe(true);
    expect(tokensB.has('syn:bottle')).toBe(true);
    expect(tokensB.has('syn:cat')).toBe(true);
    expect(tokensB.has('syn:sticker')).toBe(true);

    const v1 = deterministicConceptEmbed('navy insulated flask with kitty sticker');
    const v2 = deterministicConceptEmbed('blue water bottle with cat decal');
    expect(v1.length).toBe(64);
    let dot = 0;
    for (let i = 0; i < v1.length; i += 1) dot += v1[i] * v2[i];
    expect(dot).toBeGreaterThan(0.35);
  });

  it('computes identical SHA-256 hashes for identical data URLs and returns undefined for empty inputs', () => {
    const samplePng =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const h1 = computeImageHash(samplePng);
    const h2 = computeImageHash(samplePng);
    expect(h1).toHaveLength(64);
    expect(h1).toBe(h2);
    expect(computeImageHash(undefined)).toBeUndefined();
    expect(computeImageHash('   ')).toBeUndefined();
  });

  it('grades paraphrased answers across lost+found context, image identity, and rejects junk answers', () => {
    const passedRes = gradeVerificationWithContext({
      expectedAnswers: [
        'Green Hyderabad Metro smart card inside front slot',
        'Folded library receipt and 200 rupee note inside',
        'Embossed initials A.S. on inner leather flap',
      ],
      claimantAnswers: [
        'hyd subway transit pass in front pocket',
        'two hundred cash bill and library slip',
        'monogram AS inside',
      ],
      lostContext: {
        title: 'Black Leather Bi-Fold Wallet',
        description: 'Lost near Canteen with metro card and 200 rs inside',
        publicAttributes: 'black leather wallet',
        imageHash: 'abc123',
      },
      foundContext: {
        title: 'Found Black Wallet',
        description: 'Found wallet with metro card and library receipt',
        hiddenAttributes: [
          'Green Hyderabad Metro smart card inside front slot',
          'Folded library receipt and 200 rupee note inside',
          'Embossed initials A.S. on inner leather flap',
        ],
        imageHash: 'abc123',
      },
    });
    expect(passedRes.passed).toBe(true);
    expect(passedRes.correctCount).toBeGreaterThanOrEqual(2);
    expect(passedRes.confidence).toBeGreaterThanOrEqual(0.92);

    const rejectedRes = gradeVerificationWithContext({
      expectedAnswers: [
        'Green Hyderabad Metro smart card inside front slot',
        'Folded library receipt and 200 rupee note inside',
        'Embossed initials A.S. on inner leather flap',
      ],
      claimantAnswers: ['wrong one', 'idk', 'not sure'],
      lostContext: {
        title: 'Black Leather Wallet',
        description: 'Lost wallet at Canteen',
        publicAttributes: 'black leather wallet',
      },
    });
    expect(rejectedRes.passed).toBe(false);
    expect(rejectedRes.correctCount).toBe(0);
  });
});
