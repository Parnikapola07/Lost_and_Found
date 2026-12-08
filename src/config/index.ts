/**
 * Central configuration module for Lost & Found Detective.
 * All scoring weights, thresholds, time windows, distances, attempt limits,
 * and campus pickup points live here—never hard-coded in agents or routes.
 */

import type { ItemCategory } from '../models/types.js';

export interface ScoringWeights {
  semantic: number;
  attributes: number;
  time: number;
  location: number;
}

export interface PickupPoint {
  id: string;
  name: string;
  locationLabel: string;
  lat: number;
  lng: number;
  hours: string;
}

export const CONFIG = {
  /** Default campus coordinates (NIAT Kapil Kavuri Hub, Hyderabad) */
  campusCenter: {
    lat: 17.4486,
    lng: 78.3908,
    label: 'NIAT KKH Campus, Hyderabad',
  },

  /** Matching weighted score (must sum to 1.0) */
  scoringWeights: {
    semantic: 0.35,
    attributes: 0.30,
    time: 0.15,
    location: 0.20,
  } satisfies ScoringWeights,

  /** Matching thresholds & limits */
  matching: {
    minMatchScore: 60,
    topNCandidates: 5,
    topRerankCount: 3,
    maxTimeWindowDays: 14,
    foundBeforeLostToleranceHours: 12,
    maxDistanceKm: 2.0,
  },

  /** Ownership verification safeguards */
  verification: {
    questionsCount: 3,
    minCorrectToPass: 2,
    maxAttempts: 3,
  },

  /** Handover configuration */
  handover: {
    codeLength: 6,
    codeExpiryHours: 48,
    pickupPoints: [
      {
        id: 'security-desk',
        name: 'Main Gate Security Desk',
        locationLabel: 'Security Desk, Main Gate',
        lat: 17.4481,
        lng: 78.3901,
        hours: '24/7 Campus Security',
      },
      {
        id: 'library-help',
        name: 'Central Library Help Desk',
        locationLabel: 'Library Ground Floor',
        lat: 17.4492,
        lng: 78.3914,
        hours: '08:00 AM – 09:00 PM',
      },
      {
        id: 'admin-block',
        name: 'Admin Block Student Support',
        locationLabel: 'Block A, Room 104',
        lat: 17.4488,
        lng: 78.3921,
        hours: '09:00 AM – 06:00 PM',
      },
    ] satisfies PickupPoint[],
  },

  /** Input validation boundaries */
  validation: {
    titleMinLength: 2,
    titleMaxLength: 120,
    descriptionMinLength: 5,
    descriptionMaxLength: 1500,
    locationLabelMaxLength: 200,
    answerMinLength: 1,
    answerMaxLength: 400,
    maxRawImageBytes: 5 * 1024 * 1024,
    maxCompressedImageBytes: 300 * 1024,
    allowedImageMimeTypes: ['image/jpeg', 'image/png', 'image/webp'] as const,
  },

  /** Gemini models (never use deprecated 1.5/2.0 models) */
  gemini: {
    textAndVisionModel: 'gemini-4-hydrogen',
    embeddingModel: 'gemini-embedding-2',
    maxRetries: 2,
    baseBackoffMs: 400,
    timeoutMs: 12000,
  },

  /** Compatible category pairs for cheap pre-filtering */
  compatibleCategories: {
    id_card: ['id_card', 'wallet', 'other'],
    phone: ['phone', 'accessory', 'other'],
    laptop: ['laptop', 'bag', 'accessory'],
    wallet: ['wallet', 'id_card', 'bag'],
    book: ['book', 'bag', 'other'],
    keys: ['keys', 'accessory', 'other'],
    bag: ['bag', 'laptop', 'book'],
    accessory: ['accessory', 'phone', 'keys', 'other'],
    other: ['other', 'id_card', 'phone', 'laptop', 'wallet', 'book', 'keys', 'bag', 'accessory'],
  } satisfies Record<ItemCategory, ItemCategory[]>,
} as const;
