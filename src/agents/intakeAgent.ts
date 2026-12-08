/**
 * Intake Agent
 * Analyses submitted photos and text descriptions concurrently with Gemini vision
 * (structured JSON output) and Gemini embeddings, extracting public and hidden
 * attributes while redacting sensitive identifiers from public view.
 */

import { CONFIG } from '../config/index.js';
import type { IntakeExtraction, ItemCategory } from '../models/types.js';
import type { GeminiClientInterface } from '../services/geminiClient.js';

export interface IntakeInput {
  title: string;
  description: string;
  categoryHint?: ItemCategory;
  imageThumb?: string;
}

export interface IntakeOutput {
  extraction: IntakeExtraction;
  embedding: number[];
  usedFallback: boolean;
}

export class IntakeAgent {
  constructor(private readonly gemini: GeminiClientInterface) {}

  /**
   * Runs attribute extraction and embedding generation concurrently.
   */
  async process(input: IntakeInput): Promise<IntakeOutput> {
    const embeddingText = [
      input.categoryHint ?? '',
      input.title,
      input.description,
    ]
      .filter(Boolean)
      .join(' | ');

    const [extraction, embedResult] = await Promise.all([
      this.gemini.extractItemAttributes({
        title: input.title,
        description: input.description,
        categoryHint: input.categoryHint,
        imageBase64DataUrl: input.imageThumb,
      }),
      this.gemini.embedText(embeddingText),
    ]);

    const usedFallback = Boolean(extraction.usedFallback || embedResult.usedFallback);

    // Ensure non-empty confidence bounds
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
      usedFallback,
    };
  }
}

export const INTAKE_AGENT_CONFIG = {
  model: CONFIG.gemini.textAndVisionModel,
  embeddingModel: CONFIG.gemini.embeddingModel,
};
