/**
 * Zod input and model validation schemas.
 * Enforces length bounds, coordinate ranges, non-future ISO timestamps,
 * allowed image MIME types, compressed size limits, and control-character stripping.
 */

import { z } from 'zod';
import { CONFIG } from '../config/index.js';
import { ITEM_CATEGORIES } from './types.js';

/** Strips ASCII control characters (except standard newlines/tabs normalized to spaces). */
export function sanitizeText(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim();
}

const cleanString = (min: number, max: number) =>
  z.string().transform(sanitizeText).pipe(z.string().min(min).max(max));

export const isoPastTimestampSchema = z
  .string()
  .refine((val) => !Number.isNaN(Date.parse(val)), {
    message: 'Must be a valid ISO-8601 date/time string.',
  })
  .refine((val) => Date.parse(val) <= Date.now() + 60_000, {
    message: 'Timestamp cannot be in the future.',
  });

export const geoLocationSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  label: cleanString(1, CONFIG.validation.locationLabelMaxLength),
});

/** Validates optional base64 data URL image (jpeg/png/webp, <= 300 KB compressed). */
export const imageThumbSchema = z
  .string()
  .optional()
  .refine(
    (val) => {
      if (!val) return true;
      const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(val);
      if (!match) return false;
      const base64Data = match[2];
      const estimatedBytes = Math.ceil((base64Data.length * 3) / 4);
      return estimatedBytes <= CONFIG.validation.maxCompressedImageBytes;
    },
    {
      message: 'Image must be a JPEG, PNG, or WebP base64 data URL under 300 KB after compression.',
    },
  );

export const createLostReportSchema = z.object({
  title: cleanString(CONFIG.validation.titleMinLength, CONFIG.validation.titleMaxLength),
  description: cleanString(
    CONFIG.validation.descriptionMinLength,
    CONFIG.validation.descriptionMaxLength,
  ),
  category: z.enum(ITEM_CATEGORIES).optional(),
  lostAt: isoPastTimestampSchema,
  location: geoLocationSchema,
  imageThumb: imageThumbSchema,
});

export const createFoundItemSchema = z.object({
  title: cleanString(CONFIG.validation.titleMinLength, CONFIG.validation.titleMaxLength),
  description: cleanString(
    CONFIG.validation.descriptionMinLength,
    CONFIG.validation.descriptionMaxLength,
  ),
  category: z.enum(ITEM_CATEGORIES).optional(),
  foundAt: isoPastTimestampSchema,
  location: geoLocationSchema,
  imageThumb: imageThumbSchema,
  currentHolding: z.enum(['with_finder', 'security_desk', 'other']).default('with_finder'),
});

export const submitVerificationAnswersSchema = z.object({
  answers: z
    .array(cleanString(CONFIG.validation.answerMinLength, CONFIG.validation.answerMaxLength))
    .length(CONFIG.verification.questionsCount),
});

export const createHandoverSchema = z.object({
  matchId: z.string().min(1).max(128),
  pickupPointId: z.string().min(1).max(64).optional(),
});

export const confirmHandoverSchema = z.object({
  pickupCode: cleanString(4, 16),
});

export const adminResolveSchema = z.object({
  matchId: z.string().min(1).max(128),
  decision: z.enum(['approve', 'reject', 'close']),
  notes: cleanString(2, 300).optional(),
});

export const intakeExtractionSchema = z.object({
  category: z.enum(ITEM_CATEGORIES),
  brand: z.string().max(80).nullable().optional().transform((v) => v ?? null),
  color: z.string().max(60).nullable().optional().transform((v) => v ?? null),
  visible_text: z.string().max(240).nullable().optional().transform((v) => v ?? null),
  condition: z.string().max(120).nullable().optional().transform((v) => v ?? null),
  distinctive_marks: z.string().max(240).nullable().optional().transform((v) => v ?? null),
  public_attributes: z.string().min(2).max(400),
  hidden_attributes: z.array(z.string().min(2).max(200)).min(1).max(6),
  confidence: z.number().min(0).max(1),
});
