# System Architecture — Lost & Found Detective

## Multi-Agent Pipeline

```mermaid
flowchart LR
  User["Claimant / Finder / Admin<br/>React + Google Maps + Firebase Auth"]
  API["Express API Server<br/>Helmet · CORS · Rate Limit · Zod · Auth"]
  Orch["Orchestrator<br/>Sequential Coordination & Activity Log"]

  Intake["1. Intake Agent<br/>Gemini 4 Hydrogen Vision/JSON<br/>Gemini Embedding 2<br/>PII Redaction"]
  Match["2. Matching Agent<br/>Category/Time/Haversine Filter<br/>Weighted Score (0.35/0.30/0.15/0.20)<br/>Top-N Gemini Explanation"]
  Verify["3. Verification Agent<br/>3 Hidden-Attribute Questions<br/>Semantic Grading · 3-Attempt Lock"]
  Notif["4. Notification Agent<br/>In-App Alerts<br/>Zero PII Leak"]
  Handover["5. Handover Agent<br/>Campus Pickup Desk<br/>HMAC-SHA256 One-Time Code<br/>Close Both Reports"]

  Store["Data Repository & Firestore<br/>Public Items · Server-Only Secrets"]

  User -->|HTTPS + Bearer ID/Demo Token| API
  API --> Orch
  Orch --> Intake
  Intake --> Match
  Match --> Notif
  Orch --> Verify
  Verify --> Handover
  Handover --> Notif
  Intake --> Store
  Match --> Store
  Verify --> Store
  Handover --> Store
```

## Trust Boundaries

1. **Client (`src/client/`)**: Holds only Firebase Auth user session, compressed thumbnails (`< 300 KB`), public attributes, and `VITE_GOOGLE_MAPS_API_KEY`. Never receives `GEMINI_API_KEY`, `hiddenAttributes`, `expectedAnswers`, or `pickupCodeHash`.
2. **Backend API (`src/app.ts`, `src/routes/`, `src/middleware/`)**: Verifies Firebase ID tokens via `firebase-admin/auth` or HMAC-signed demo tokens, validates every body with Zod, strips control characters, enforces rate limits (`generalLimiter` + `strictAiLimiter`), and delegates to `Orchestrator`.
3. **Agent & AI Layer (`src/agents/`, `src/services/geminiClient.ts`)**: Wraps all untrusted user text in `<untrusted_*>` delimiters, executes structured Gemini calls with exponential backoff, and transparently falls back to deterministic logic when `DEMO_MODE=true` or quota is exceeded.
