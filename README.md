# Lost & Found Detective

![CI](https://img.shields.io/badge/CI-GitHub_Actions_Lint_Test_Build-blue)
![Tests](https://img.shields.io/badge/Tests-15%20Passing%20(76.25%25%20Stmts)-emerald)
![Runtime](https://img.shields.io/badge/Node-22%20%7C%20TypeScript-3178C6)

An AI-assisted multi-agent **Lost & Found Detective** platform built for campus recovery (configured around NIAT Kapil Kavuri Hub, Hyderabad). Instead of manual keyword scrolling, five cooperating agents automatically extract public and private attributes from photos/descriptions, filter & score candidate matches, challenge claimants with ownership verification questions derived strictly from hidden details, and coordinate secure pickup codes and handover closure.

- **Live Preview**: Hosted via Google Cloud Run / AI Studio runtime (`APP_URL` environment variable)
- **Architecture Deep Dive**: [`docs/architecture.md`](./docs/architecture.md)

---

## 1. Problem Statement & Multi-Agent Approach

Traditional lost-and-found boards suffer from three failures: noisy keyword mismatches, privacy/PII leaks on public boards, and fraudulent item claims. **Lost & Found Detective** solves this with a sequential **Orchestrator** (`src/orchestrator/orchestrator.ts`) driving five specialized agents:

| Agent | File | Responsibility |
| :--- | :--- | :--- |
| **Intake Agent** | `src/agents/intakeAgent.ts` | Concurrently invokes `gemini-4-hydrogen` (vision + structured JSON) and `gemini-embedding-2` to extract public attributes, redact PII (`[REDACTED_ID]`, `[REDACTED_EMAIL]`), and isolate server-only `hidden_attributes`. |
| **Matching Agent** | `src/agents/matchingAgent.ts` | Applies cheap pre-filters first (category compatibility, 14-day time window, 2 km Haversine campus radius), computes weighted scores (`0.35 semantic + 0.30 attributes + 0.15 time + 0.20 location`), and generates concise match explanations for top candidates. |
| **Verification Agent** | `src/agents/verificationAgent.ts` | Generates 3 open-ended ownership questions derived strictly from `hiddenAttributes`, grades claimant answers semantically, and enforces a 3-attempt lock/Security Desk escalation without ever sending expected answers to the client. |
| **Notification Agent** | `src/agents/notificationAgent.ts` | Emits privacy-preserving in-app notifications (`match_found`, `verification_required`, `handover_ready`, `case_closed`) without leaking private contact info. |
| **Handover Agent** | `src/agents/handoverAgent.ts` | Assigns campus pickup points, hashes 6-character one-time pickup codes with HMAC-SHA256 (`crypto.timingSafeEqual`), enforces expiry windows, and marks both lost and found reports `returned` / `closed` on confirmation. |

```mermaid
flowchart LR
  User["Student / Finder / Admin"] --> API["Express + Auth + Zod + Rate Limits"]
  API --> Orch["Orchestrator"]
  Orch --> Intake["1. Intake Agent (Gemini Vision + Embeddings)"]
  Intake --> Match["2. Matching Agent (Pre-Filter + Weighted Score)"]
  Match --> Notif["4. Notification Agent"]
  Orch --> Verify["3. Verification Agent (3 Hidden Questions)"]
  Verify --> Handover["5. Handover Agent (HMAC Pickup Code)"]
  Handover --> Notif
```

---

## 2. Requirement-to-Feature Mapping

| Spec Requirement | Implementation | Verification |
| :--- | :--- | :--- |
| Multimodal Intake & PII Redaction | `IntakeAgent`, `GeminiClient.extractItemAttributes`, `redactSensitiveIdentifiers` | `tests/unit/validationAndCrypto.test.ts` |
| Weighted Matching + Pre-Filters | `MatchingAgent.findMatchesForLost/Found`, `passesPreFilters`, `computeWeightedScore` | `tests/unit/scoring.test.ts` |
| Hidden-Detail Ownership Challenge | `VerificationAgent`, `toPublicVerificationSession`, 3-attempt lock | `tests/unit/verificationAgent.test.ts` |
| One-Time Hashed Handover Closure | `HandoverAgent`, `generatePickupCode`, `hashPickupCode`, `verifyPickupCode` | `tests/integration/api.test.ts` |
| Security Desk Admin Escalation | `src/routes/admin.ts` (`requireAdmin`), `AdminView.tsx` | `tests/integration/api.test.ts` |
| Live Multi-Agent Observability | `AgentActivityLog.tsx`, `/api/activity/logs`, `Orchestrator.logStep` | Live UI & integration tests |
| Resilience & Incognito Demo Mode | `DEMO_MODE` toggle, HMAC `demo.*` session tokens, deterministic fallbacks, 10+ NIAT KKH seed items | `tests/integration/api.test.ts` |

---

## 3. Google Services Used & Where

| Google Service | Purpose in Application | Exact Files |
| :--- | :--- | :--- |
| **Gemini API** (`@google/genai`) | Multimodal vision/JSON attribute extraction (`gemini-4-hydrogen`), semantic vector embeddings (`gemini-embedding-2`), match explanations, verification question generation, and semantic grading | `src/services/geminiClient.ts`, `src/config/index.ts`, `src/agents/intakeAgent.ts`, `src/agents/matchingAgent.ts`, `src/agents/verificationAgent.ts` |
| **Firebase Authentication** | Google Sign-In (`signInWithPopup`) on client + server-side ID token verification (`firebase-admin/auth`) | `src/client/firebase.ts`, `src/middleware/auth.ts`, `src/App.tsx` |
| **Cloud Firestore** | Persistent schema, composite indexes, and RBAC security rules isolating `hiddenAttributes` and `pickupCodeHash` | `firebase-blueprint.json`, `firestore.indexes.json`, `firestore.rules`, `src/client/firebase.ts` |
| **Google Maps Platform** | Interactive campus map (`AdvancedMarker` + `DEMO_MAP_ID`) & Places API (New) `AutocompleteSuggestion` location picker with keyboard/preset fallback | `src/client/components/MapsLocationPicker.tsx`, `src/main.tsx` |
| **Google Cloud Run** | Containerized Express + Vite SPA deployment with non-root user and dynamic `PORT` | `Dockerfile`, `server.ts` |
| **Google Fonts** | `Plus Jakarta Sans`, `DM Sans`, and `JetBrains Mono` typography | `index.html`, `src/index.css` |

---

## 4. Setup & Running Locally

### Prerequisites
- Node.js 22+
- Optional: `GEMINI_API_KEY` (if unset or quota-exhausted, the app automatically falls back to deterministic extraction/embeddings/grading so every flow stays runnable)
- Optional: `VITE_GOOGLE_MAPS_API_KEY` (campus quick-select presets and lat/lng coordinate inputs remain fully functional even without Maps JS API)

### Environment Variables (`.env.example`)
```bash
GEMINI_API_KEY="MY_GEMINI_API_KEY"
APP_URL="http://localhost:3000"
DEMO_MODE="false"
ADMIN_EMAILS="security@niat.edu.in"
PICKUP_CODE_PEPPER="change-me-for-production-handover-hmac"
VITE_GOOGLE_MAPS_API_KEY="MY_GOOGLE_MAPS_API_KEY"
```

### Commands
```bash
# Install dependencies
npm install

# Run full development server (Express API + Vite SPA on port 3000)
npm run dev

# Seed demo data once authenticated (or click "Load Demo Data" in the UI)
# Available in Demo Mode directly from the header bar

# Typecheck & Lint (tsc --noEmit + ESLint Firebase security rules)
npm run lint

# Run unit & integration tests with coverage
npm test

# Build production bundle
npm run build
```

---

## 5. Security Measures

- **Zero Client Secrets**: `GEMINI_API_KEY` and `PICKUP_CODE_PEPPER` stay strictly server-side (`src/services/geminiClient.ts`, `src/utils/crypto.ts`).
- **Hidden Detail Isolation**: `hiddenAttributes`, `expectedAnswers`, and `pickupCodeHash` are stripped before serialization via `toPublicFoundItem`, `toPublicVerificationSession`, and `toPublicHandover` and restricted in `firestore.rules`.
- **Prompt Injection Defense**: Untrusted user inputs are wrapped in `<untrusted_*>` delimiters with control characters stripped (`wrapUntrustedText`, `sanitizeText`) and strict JSON schema parsing (`intakeExtractionSchema`).
- **API Hardening**: `helmet` security headers (`src/middleware/security.ts`), strict CORS allowlist, `express-rate-limit` on `/api` and AI endpoints (`src/middleware/rateLimit.ts`), Zod schema validation (`src/middleware/validation.ts`), and 300 KB client-side image compression (`src/client/imageCompress.ts`).
- **Constant-Time Verification**: One-time pickup codes are stored as HMAC-SHA256 digests and verified via `crypto.timingSafeEqual` with bounded expiry windows.

---

## 6. Accessibility (WCAG 2.1 AA)

- Semantic HTML5 landmarks (`<header>`, `<nav>`, `<main>`, `<aside>`), skip-to-main-content link, and live status announcements (`aria-live="polite"`, `role="alert"`).
- Visible `:focus-visible` outlines, 44x44px minimum touch targets on controls, keyboard-accessible Campus Location Presets + manual coordinate inputs alongside Google Maps Places Search, and `prefers-reduced-motion` support.
- High-contrast Light & Dark theme toggle in the top bar without color-only status indicators.

---

## 7. Testing & Coverage

Tested with **Vitest + Supertest + v8 Coverage** (`npm test`):
- **4 test files, 15 passing tests** (`tests/unit/scoring.test.ts`, `tests/unit/validationAndCrypto.test.ts`, `tests/unit/verificationAgent.test.ts`, `tests/integration/api.test.ts`)
- **Coverage across tested backend modules**: **76.25% Statements**, **78.50% Lines**, **82.64% Functions** (`src/agents`: 86.66%, `src/orchestrator`: 90.00%, `src/utils`: 92.06%, `src/config` & `src/models`: 100%).
- **CI Gate**: `.github/workflows/ci.yml` runs `npm run lint`, `npm test`, and `npm run build` on every push and pull request.

---

## 8. Efficiency Decisions

- **Pre-Filtering Before AI Calls**: Category compatibility, 14-day temporal bounds, and 2 km Haversine campus distance eliminate non-candidates before computing cosine similarity or calling Gemini for match explanations.
- **Cached Embeddings & Concurrent Intake**: Item embeddings are generated once at intake concurrently with structured extraction (`Promise.all`) and reused across future matches.
- **Top-N Rerank Explanation Cap**: Only top-3 matches above threshold (`minMatchScore = 60`) trigger natural-language Gemini match explanations.
- **Client Image Resize**: `src/client/imageCompress.ts` compresses uploads to <= 800px / < 300 KB JPEG before transmission.

---

## 9. Known Limitations & Future Work

- Server-side `InMemoryRepository` resets on container restart when `firebase-admin` Firestore IAM is unavailable on Starter Tier; configuring a full GCP service account or enabling Firestore Admin persistence extends server durability across cold restarts.
- Push email/SMS alerts are currently modeled as privacy-preserving in-app notifications (`NotificationAgent`); integrating FCM or campus email relays is a direct drop-in extension.

---

## 10. Cloud Run Deployment

```bash
gcloud run deploy lost-and-found-detective \
  --source . \
  --region asia-south1 \
  --allow-unauthenticated \
  --set-env-vars "NODE_ENV=production,DEMO_MODE=false"
```
