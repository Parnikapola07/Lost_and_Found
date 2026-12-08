import test from 'node:test';
import assert from 'node:assert/strict';
import { computeImageHash } from './crypto';
import { deterministicConceptEmbed, gradeVerificationWithContext } from './semanticMatch';

test('computeImageHash returns identical SHA-256 digests for identical image payloads', () => {
  const samplePng =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const h1 = computeImageHash(samplePng);
  const h2 = computeImageHash(samplePng);
  assert.ok(h1 && h1.length === 64);
  assert.equal(h1, h2);
  assert.equal(computeImageHash(undefined), undefined);
});

test('gradeVerificationWithContext passes paraphrased/synonym answers and cross-checked lost+found details', () => {
  const res = gradeVerificationWithContext({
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
    },
    foundContext: {
      title: 'Found Black Wallet',
      description: 'Found wallet with metro card and library receipt',
      hiddenAttributes: [
        'Green Hyderabad Metro smart card inside front slot',
        'Folded library receipt and 200 rupee note inside',
        'Embossed initials A.S. on inner leather flap',
      ],
    },
  });

  assert.equal(res.passed, true);
  assert.ok(res.correctCount >= 2);
});

test('gradeVerificationWithContext rejects unrelated or junk answers even with lostContext present', () => {
  const res = gradeVerificationWithContext({
    expectedAnswers: [
      'Green Hyderabad Metro smart card inside front slot',
      'Folded library receipt and 200 rupee note inside',
      'Embossed initials A.S. on inner leather flap',
    ],
    claimantAnswers: ['wrong one', 'wrong two', 'wrong three'],
    lostContext: {
      title: 'Black Leather Wallet',
      description: 'Lost my wallet at Canteen',
      publicAttributes: 'black leather wallet',
    },
  });

  assert.equal(res.passed, false);
  assert.equal(res.correctCount, 0);
});

test('deterministicConceptEmbed produces non-zero vectors for synonyms like navy flask and blue bottle', () => {
  const v1 = deterministicConceptEmbed('navy insulated flask with kitty sticker');
  const v2 = deterministicConceptEmbed('blue water bottle with cat decal');
  let dot = 0;
  for (let i = 0; i < v1.length; i += 1) {
    dot += v1[i] * v2[i];
  }
  assert.ok(dot > 0.35, `Expected synonym cosine > 0.35, got ${dot}`);
});
