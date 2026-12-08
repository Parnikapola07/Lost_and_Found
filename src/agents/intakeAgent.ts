/**
 * Intake Agent
 * Analyses submitted photos and text descriptions with Gemini vision
 * (structured JSON output) first, feeds visual + textual details + photo into
 * Gemini multimodal embeddings, and computes a deterministic SHA-256 image hash.
 */

import { CONFIG } from '../config/index.js';
import type { IntakeExtraction, ItemCategory } from '../models/types.js';
import type { GeminiClientInterface } from '../services/geminiClient.js';
import { computeImageHash } from '../utils/crypto.js';

export interface IntakeInput {
  title: string;
  description: string;
  categoryHint?: ItemCategory;
  imageThumb?: string;
}

export interface IntakeOutput {
  extraction: IntakeExtraction;
  embedding: number[];
  imageHash?: string;
  usedFallback: boolean;
}

export class IntakeAgent {
  constructor(private readonly gemini: GeminiClientInterface) {}

  /**
   * Runs vision/attribute extraction first, then builds an enriched multimodal
   * embedding combining text, vision-extracted features, and optional image bytes.
   */
  async process(input: IntakeInput): Promise<IntakeOutput> {
    const extraction = await this.gemini.extractItemAttributes({
      title: input.title,
      description: input.description,
      categoryHint: input.categoryHint,
      imageBase64DataUrl: input.imageThumb,
    });

    const finalCategory = input.categoryHint ?? extraction.category;
    const embeddingText = [
      finalCategory,
      input.title,
      input.description,
      extraction.brand ?? '',
      extraction.color ?? '',
      extraction.visible_text ?? '',
      extraction.condition ?? '',
      extraction.distinctive_marks ?? '',
      extraction.public_attributes,
    ]
      .filter((s) => Boolean(s && s.trim()))
      .join(' | ');

    const embedResult = await this.gemini.embedText(embeddingText, input.imageThumb);
    const imageHash = computeImageHash(input.imageThumb);
    const usedFallback = Boolean(extraction.usedFallback || embedResult.usedFallback);

    const normalizedConfidence = Math.min(
      1,
      Math.max(0, Number.isFinite(extraction.confidence) ? extraction.confidence : 0.7),
    );

    return {
      extraction: {
        ...extraction,
        confidence: normalizedConfidence,
        hidden_attributes:
          extraction.hidden_attributes.length > 0
            ? extraction.hidden_attributes
            : [`Specific detail about ${input.title}`],
      },
      embedding: embedResult.embedding,
      imageHash,
      usedFallback,
    };
  }
}

export const INTAKE_AGENT_CONFIG = {
  model: CONFIG.gemini.textAndVisionModel,
  embeddingModel: CONFIG.gemini.embeddingModel,
};
