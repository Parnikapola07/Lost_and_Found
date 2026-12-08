/**
 * Shared TypeScript domain models for Lost & Found Detective.
 */

export const ITEM_CATEGORIES = [
  'id_card',
  'phone',
  'laptop',
  'wallet',
  'book',
  'keys',
  'bag',
  'accessory',
  'other',
] as const;

export type ItemCategory = (typeof ITEM_CATEGORIES)[number];

export type UserRole = 'student' | 'staff' | 'admin';

export type ItemStatus = 'open' | 'matched' | 'verifying' | 'returned' | 'closed';

export type MatchStatus = 'suggested' | 'verifying' | 'verified' | 'rejected' | 'handed_over';

export type HoldingLocation = 'with_finder' | 'security_desk' | 'other';

export type AgentName =
  | 'Orchestrator'
  | 'Intake'
  | 'Matching'
  | 'Verification'
  | 'Notification'
  | 'Handover';

export type AgentStepStatus = 'success' | 'failure' | 'skipped';

export type NotificationType =
  | 'match_found'
  | 'verification_required'
  | 'verification_passed'
  | 'verification_failed'
  | 'handover_ready'
  | 'case_closed';

export interface GeoLocation {
  lat: number;
  lng: number;
  label: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  role: UserRole;
  createdAt: string;
}

export interface ExtractedPublicAttributes {
  category: ItemCategory;
  brand: string | null;
  color: string | null;
  visible_text: string | null;
  condition: string | null;
  distinctive_marks: string | null;
  public_attributes: string;
  confidence: number;
}

export interface IntakeExtraction extends ExtractedPublicAttributes {
  hidden_attributes: string[];
  usedFallback?: boolean;
}

export interface LostReport {
  id: string;
  ownerUid: string;
  ownerDisplayName?: string;
  title: string;
  description: string;
  category: ItemCategory;
  lostAt: string;
  location: GeoLocation;
  imageThumb?: string;
  imageHash?: string;
  attributes: ExtractedPublicAttributes;
  embedding: number[];
  status: ItemStatus;
  createdAt: string;
}

export interface FoundItem {
  id: string;
  finderUid: string;
  finderDisplayName?: string;
  title: string;
  description: string;
  category: ItemCategory;
  foundAt: string;
  location: GeoLocation;
  imageThumb?: string;
  imageHash?: string;
  publicAttributes: ExtractedPublicAttributes;
  /** Server-only! Stripped from all claimant/non-admin responses. */
  hiddenAttributes: string[];
  embedding: number[];
  currentHolding: HoldingLocation;
  status: ItemStatus;
  createdAt: string;
}

export type PublicFoundItem = Omit<FoundItem, 'hiddenAttributes' | 'embedding'>;
export type PublicLostReport = Omit<LostReport, 'embedding'>;

export interface MatchBreakdown {
  semantic: number;
  attributes: number;
  time: number;
  location: number;
}

export interface MatchRecord {
  id: string;
  lostId: string;
  foundId: string;
  claimantUid: string;
  finderUid: string;
  score: number;
  breakdown: MatchBreakdown;
  reason: string;
  status: MatchStatus;
  attempts: number;
  createdAt: string;
}

export interface EnrichedMatch extends MatchRecord {
  lostReport?: PublicLostReport;
  foundItem?: PublicFoundItem;
}

export interface VerificationQuestion {
  id: string;
  prompt: string;
}

export interface VerificationGradingResult {
  passed: boolean;
  correctCount: number;
  confidence: number;
  feedback: string;
  perQuestionCorrect: boolean[];
}

export interface VerificationSession {
  id: string;
  matchId: string;
  claimantUid: string;
  questions: VerificationQuestion[];
  /** Server-only! Never sent to claimant. */
  expectedAnswers: string[];
  answers: string[];
  result?: VerificationGradingResult;
  attemptsUsed: number;
  locked: boolean;
  createdAt: string;
  updatedAt: string;
}

export type PublicVerificationSession = Omit<VerificationSession, 'expectedAnswers'>;

export interface NotificationRecord {
  id: string;
  toUid: string;
  type: NotificationType;
  message: string;
  read: boolean;
  createdAt: string;
  relatedId: string;
}

export interface HandoverRecord {
  id: string;
  matchId: string;
  pickupPoint: string;
  pickupPointId: string;
  /** Hashed at rest using HMAC-SHA256 */
  pickupCodeHash: string;
  /** Plaintext code returned ONLY when generated for verified claimant/finder */
  pickupCodeDisplay?: string;
  windowStart: string;
  windowEnd: string;
  claimantConfirmed: boolean;
  finderConfirmed: boolean;
  status: 'scheduled' | 'completed' | 'expired';
  createdAt: string;
}

export type PublicHandover = Omit<HandoverRecord, 'pickupCodeHash'>;

export interface AgentLogEntry {
  id: string;
  timestamp: string;
  agent: AgentName;
  action: string;
  summary: string;
  status: AgentStepStatus;
  relatedIds: string[];
  durationMs: number;
  fallbackMode?: boolean;
}
