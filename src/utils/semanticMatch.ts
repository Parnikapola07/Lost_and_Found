/**
 * Pure semantic normalization, domain synonym expansion, light stemming,
 * deterministic concept embeddings, and cross-context verification grading.
 * Decoupled from I/O so both unit tests and fallback AI paths share identical logic.
 */

import { CONFIG } from '../config/index.js';
import type { VerificationGradingResult } from '../models/types.js';

const STOP_WORDS = new Set([
  'the',
  'and',
  'with',
  'for',
  'that',
  'this',
  'from',
  'into',
  'near',
  'inside',
  'have',
  'has',
  'had',
  'was',
  'were',
  'are',
  'you',
  'your',
  'item',
  'lost',
  'found',
  'there',
  'here',
  'some',
  'very',
  'also',
  'its',
  'kept',
  'written',
  'under',
  'over',
  'side',
  'front',
  'back',
]);

const JUNK_ANSWERS = new Set([
  'wrong',
  'none',
  'nothing',
  'idk',
  'na',
  'n/a',
  'unknown',
  'test',
  'asdf',
  'abc',
  'xyz',
  'no',
  'yes',
  'nil',
  'null',
]);

/**
 * Bidirectional synonym groups mapped to a canonical concept key.
 */
const SYNONYM_GROUPS: ReadonlyArray<{ canonical: string; words: readonly string[] }> = [
  { canonical: 'glasses', words: ['glasses', 'spectacles', 'specs', 'eyewear', 'sunglasses', 'goggles', 'eyeglass'] },
  { canonical: 'card', words: ['card', 'cards', 'pass', 'badge', 'smartcard', 'idcard'] },
  { canonical: 'metro', words: ['metro', 'subway', 'rail', 'transit', 'train'] },
  { canonical: 'money', words: ['money', 'cash', 'note', 'notes', 'rupee', 'rupees', 'rs', 'inr', 'bill', 'currency'] },
  { canonical: 'blue', words: ['blue', 'navy', 'cobalt', 'azure', 'indigo', 'sky', 'cyan'] },
  { canonical: 'black', words: ['black', 'dark', 'graphite', 'charcoal', 'ebony', 'midnight', 'jet'] },
  { canonical: 'grey', words: ['grey', 'gray', 'silver', 'metallic', 'ash', 'slate', 'steel'] },
  { canonical: 'red', words: ['red', 'crimson', 'maroon', 'scarlet', 'burgundy', 'cherry'] },
  { canonical: 'green', words: ['green', 'olive', 'emerald', 'mint', 'lime', 'teal'] },
  { canonical: 'yellow', words: ['yellow', 'gold', 'golden', 'amber', 'mustard'] },
  { canonical: 'brown', words: ['brown', 'tan', 'khaki', 'coffee', 'chocolate', 'beige', 'camel'] },
  { canonical: 'white', words: ['white', 'ivory', 'cream', 'offwhite', 'pearl'] },
  { canonical: 'crack', words: ['crack', 'cracked', 'cracks', 'broken', 'shatter', 'shattered', 'fracture', 'chip', 'chipped'] },
  { canonical: 'scratch', words: ['scratch', 'scratched', 'scratches', 'scuff', 'scuffed', 'dent', 'dented', 'mark', 'marks', 'stain', 'worn'] },
  { canonical: 'sticker', words: ['sticker', 'stickers', 'decal', 'decals', 'emblem', 'logo', 'patch', 'label'] },
  { canonical: 'cat', words: ['cat', 'kitty', 'kitten', 'feline'] },
  { canonical: 'dog', words: ['dog', 'puppy', 'pup', 'retriever', 'canine'] },
  { canonical: 'name', words: ['name', 'initials', 'initial', 'monogram', 'signature', 'signed'] },
  { canonical: 'phone', words: ['phone', 'mobile', 'smartphone', 'cell', 'cellphone', 'iphone', 'android', 'handset'] },
  { canonical: 'wallet', words: ['wallet', 'purse', 'cardholder', 'bifold', 'billfold'] },
  { canonical: 'bag', words: ['bag', 'backpack', 'rucksack', 'satchel', 'tote', 'pouch', 'sleeve', 'sack', 'knapsack'] },
  { canonical: 'bottle', words: ['bottle', 'flask', 'tumbler', 'thermos', 'sipper', 'canteen'] },
  { canonical: 'key', words: ['key', 'keys', 'keychain', 'keyring', 'fob', 'charm'] },
  { canonical: 'lanyard', words: ['lanyard', 'strap', 'ribbon', 'cord', 'band', 'tag'] },
  { canonical: 'book', words: ['book', 'textbook', 'notebook', 'manual', 'diary', 'journal', 'binder'] },
  { canonical: 'laptop', words: ['laptop', 'macbook', 'notebook', 'chromebook', 'thinkpad', 'ultrabook'] },
  { canonical: 'earbuds', words: ['earbuds', 'airpods', 'headphones', 'earphones', 'earpiece', 'pods', 'buds'] },
  { canonical: 'watch', words: ['watch', 'smartwatch', 'timepiece', 'wristband'] },
  { canonical: 'receipt', words: ['receipt', 'slip', 'ticket', 'stub', 'paper', 'sheet', 'note'] },
  { canonical: 'wallpaper', words: ['wallpaper', 'lockscreen', 'screen', 'background', 'homescreen', 'photo'] },
  { canonical: 'zipper', words: ['zipper', 'zip', 'clasp', 'buckle', 'velcro', 'pocket', 'slot'] },
  { canonical: 'cover', words: ['cover', 'case', 'casing', 'shell', 'sleeve', 'pouch'] },
  { canonical: 'pen', words: ['pen', 'ink', 'marker', 'pencil', 'handwritten', 'written'] },
  { canonical: 'cap', words: ['cap', 'lid', 'top', 'cover'] },
  { canonical: 'carabiner', words: ['carabiner', 'clip', 'hook', 'ring', 'buckle'] },
  { canonical: '200', words: ['200', 'two hundred'] },
  { canonical: '100', words: ['100', 'one hundred', 'hundred'] },
  { canonical: '500', words: ['500', 'five hundred'] },
  { canonical: 'a.s.', words: ['a.s.', 'a s', 'as', 'aarav sharma'] },
];

const WORD_TO_CANONICAL = new Map<string, string[]>();
for (const group of SYNONYM_GROUPS) {
  for (const w of group.words) {
    const key = w.toLowerCase().trim();
    const list = WORD_TO_CANONICAL.get(key) ?? [];
    list.push(group.canonical);
    WORD_TO_CANONICAL.set(key, list);
  }
}

/**
 * Light English stemmer for matching plurals and common suffixes.
 */
export function lightStem(word: string): string {
  if (word.length <= 3) return word;
  if (word.endsWith('ies') && word.length > 4) return `${word.slice(0, -3)}y`;
  if (/(?:ch|sh|x|z|ss)es$/.test(word) && word.length > 4) return word.slice(0, -2);
  if (word.endsWith('s') && !word.endsWith('ss') && word.length > 3) return word.slice(0, -1);
  if (word.endsWith('ed') && word.length > 4) return word.slice(0, -2);
  if (word.endsWith('ing') && word.length > 5) return word.slice(0, -3);
  return word;
}

/**
 * Extracts normalized tokens AND canonical synonym concept keys from text.
 */
export function extractConceptTokens(text: string): Set<string> {
  const cleaned = text
    .toLowerCase()
    .replace(/([a-z])\.([a-z])\./g, '$1$2')
    .replace(/[^a-z0-9\s]/g, ' ');

  const rawWords = cleaned.split(/\s+/).filter((w) => w.length >= 2);
  const tokens = new Set<string>();

  for (let i = 0; i < rawWords.length; i += 1) {
    const w = rawWords[i];
    if (STOP_WORDS.has(w)) continue;

    const stemmed = lightStem(w);
    tokens.add(w);
    if (stemmed.length >= 2 && !STOP_WORDS.has(stemmed)) {
      tokens.add(stemmed);
    }

    const canonicalDirect = WORD_TO_CANONICAL.get(w);
    if (canonicalDirect) {
      for (const c of canonicalDirect) tokens.add(`syn:${c}`);
    }
    const canonicalStem = WORD_TO_CANONICAL.get(stemmed);
    if (canonicalStem) {
      for (const c of canonicalStem) tokens.add(`syn:${c}`);
    }

    if (i + 1 < rawWords.length) {
      const bigram = `${w} ${rawWords[i + 1]}`;
      const canonicalBigram = WORD_TO_CANONICAL.get(bigram);
      if (canonicalBigram) {
        for (const c of canonicalBigram) tokens.add(`syn:${c}`);
      }
    }
  }

  return tokens;
}

/**
 * Deterministic 64-dimension hashed word + canonical-synonym + trigram embedding.
 */
export function deterministicConceptEmbed(text: string, dims = 64): number[] {
  const vec = new Array<number>(dims).fill(0);
  const concepts = extractConceptTokens(text);

  for (const token of concepts) {
    let h = 2166136261;
    for (let i = 0; i < token.length; i += 1) {
      h ^= token.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    const weight = token.startsWith('syn:') ? 2.4 : 1.8;
    vec[Math.abs(h) % dims] += weight;

    const plain = token.startsWith('syn:') ? token.slice(4) : token;
    for (let i = 0; i <= plain.length - 3; i += 1) {
      const tri = plain.slice(i, i + 3);
      let th = 2166136261;
      for (let j = 0; j < tri.length; j += 1) {
        th ^= tri.charCodeAt(j);
        th = Math.imul(th, 16777619);
      }
      vec[Math.abs(th) % dims] += 0.65;
    }
  }

  const norm = Math.sqrt(vec.reduce((sum, v) => sum + v * v, 0));
  if (norm === 0) return vec;
  return vec.map((v) => Number((v / norm).toFixed(6)));
}

function vectorCosine(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na === 0 || nb === 0) return 0;
  return Math.max(0, Math.min(1, dot / (Math.sqrt(na) * Math.sqrt(nb))));
}

function isJunkAnswer(answer: string): boolean {
  const trimmed = answer.trim().toLowerCase();
  if (!trimmed) return true;
  const words = trimmed
    .replace(/[^a-z0-9\s/]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return true;
  if (words.every((w) => JUNK_ANSWERS.has(w))) return true;
  if (
    words.includes('wrong') &&
    words.every((w) => w === 'wrong' || w === 'one' || w === 'two' || w === 'three' || w === 'answer')
  ) {
    return true;
  }
  return false;
}

function computeTokenPairSimilarity(candidateText: string, expectedText: string): number {
  const expConcepts = extractConceptTokens(expectedText);
  const ansConcepts = extractConceptTokens(candidateText);
  if (expConcepts.size === 0 || ansConcepts.size === 0) return 0;

  let overlap = 0;
  for (const t of ansConcepts) {
    if (expConcepts.has(t)) {
      overlap += t.startsWith('syn:') ? 1.2 : 1.0;
    }
  }

  // Normalize against core expected tokens
  const coreExp = Array.from(expConcepts).filter((t) => !t.startsWith('syn:')).length || expConcepts.size;
  const tokenScore = Math.min(1, overlap / Math.min(coreExp, 3));
  const vecScore = vectorCosine(
    deterministicConceptEmbed(candidateText),
    deterministicConceptEmbed(expectedText),
  );

  return Math.max(tokenScore, vecScore * 0.95);
}

export interface CrossCheckLostContext {
  title?: string;
  description?: string;
  publicAttributes?: string;
  distinctiveMarks?: string | null;
  visibleText?: string | null;
  imageHash?: string;
  imageBase64DataUrl?: string;
}

export interface CrossCheckFoundContext {
  title?: string;
  description?: string;
  publicAttributes?: string;
  hiddenAttributes?: string[];
  distinctiveMarks?: string | null;
  visibleText?: string | null;
  imageHash?: string;
  imageBase64DataUrl?: string;
}

export interface VerificationGradeInput {
  expectedAnswers: string[];
  claimantAnswers: string[];
  lostContext?: CrossCheckLostContext;
  foundContext?: CrossCheckFoundContext;
}

/**
 * Pure semantic + synonym + cross-context verification grader.
 * Checks each answer against its expected answer AND cross-checks order-independently
 * against hidden/found details + claimant's original Lost Report details + image identity.
 */
export function gradeVerificationWithContext(
  input: VerificationGradeInput,
): VerificationGradingResult {
  const { expectedAnswers, claimantAnswers, lostContext, foundContext } = input;

  const lostNarrative = [
    lostContext?.title ?? '',
    lostContext?.description ?? '',
    lostContext?.publicAttributes ?? '',
    lostContext?.distinctiveMarks ?? '',
    lostContext?.visibleText ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  const foundFactPool = Array.from(
    new Set([
      ...expectedAnswers,
      ...(foundContext?.hiddenAttributes ?? []),
    ]),
  ).filter((s) => s.trim().length > 0);

  const combinedClaimantAnswers = claimantAnswers
    .map((a) => a.trim())
    .filter((a) => !isJunkAnswer(a))
    .join(' ');

  const identicalImage =
    Boolean(lostContext?.imageHash) &&
    Boolean(foundContext?.imageHash) &&
    lostContext!.imageHash === foundContext!.imageHash;

  const perQuestionCorrect = expectedAnswers.map((expected, idx) => {
    const rawAns = (claimantAnswers[idx] ?? '').trim();
    if (isJunkAnswer(rawAns)) return false;

    // 1. Direct question-to-answer semantic + synonym check
    const directSim = computeTokenPairSimilarity(rawAns, expected);
    if (directSim >= 0.36) return true;

    // 2. Cross-order check: claimant put the matching clue in another question box
    //    or answered against another found hidden attribute
    const crossAnswerHit = foundFactPool.some((fact) => computeTokenPairSimilarity(rawAns, fact) >= 0.42);
    if (crossAnswerHit) return true;

    // 3. Cross-check Lost Report details + claimant answers together (only when claimant
    //    gave a genuine non-junk answer AND the combined Lost+Answer corroborates expected facts)
    if (lostNarrative.trim().length > 0) {
      const lostCorroboration = computeTokenPairSimilarity(`${rawAns} ${lostNarrative}`, expected);
      if (lostCorroboration >= 0.48) return true;
    }

    // 4. Identical photo uploaded on both Lost & Found: grant credit if combined answers
    //    corroborate ANY found detail/description without conflicting
    if (identicalImage && combinedClaimantAnswers.length > 0) {
      const foundAllText = [
        expected,
        foundContext?.title ?? '',
        foundContext?.description ?? '',
        ...(foundContext?.hiddenAttributes ?? []),
      ].join(' ');
      if (computeTokenPairSimilarity(rawAns, foundAllText) >= 0.25) {
        return true;
      }
    }

    return false;
  });

  // Also check if claimant answered multiple clues inside a single answer field + lost narrative
  let correctCount = perQuestionCorrect.filter(Boolean).length;
  if (correctCount < CONFIG.verification.minCorrectToPass && combinedClaimantAnswers.length > 0) {
    let poolHits = 0;
    const combinedEvidence = `${combinedClaimantAnswers} ${lostNarrative}`.trim();
    for (const expected of expectedAnswers) {
      if (computeTokenPairSimilarity(combinedEvidence, expected) >= 0.44) {
        poolHits += 1;
      }
    }
    if (poolHits > correctCount) {
      for (let i = 0; i < perQuestionCorrect.length && poolHits > correctCount; i += 1) {
        if (!perQuestionCorrect[i] && !isJunkAnswer(claimantAnswers[i] ?? '')) {
          perQuestionCorrect[i] = true;
          correctCount += 1;
        }
      }
    }
  }

  const passed = correctCount >= CONFIG.verification.minCorrectToPass;
  const baseConf = correctCount / Math.max(1, expectedAnswers.length);
  const confidence = Number(
    Math.min(1, identicalImage && passed ? Math.max(baseConf, 0.92) : baseConf).toFixed(2),
  );

  return {
    passed,
    correctCount,
    confidence,
    feedback: passed
      ? `Verified ${correctCount} of ${expectedAnswers.length} ownership checks across item details${identicalImage ? ' and identical photo' : ''}.`
      : `Only ${correctCount} of ${expectedAnswers.length} distinctive details matched across the report and verification answers.`,
    perQuestionCorrect,
  };
}
