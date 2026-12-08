import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApiApp } from '../../src/app.js';
import { verifyDemoToken, type AuthenticatedUser } from '../../src/middleware/auth.js';
import {
  deterministicEmbed,
  deterministicExtractAttributes,
  deterministicGradeAnswers,
  type GeminiClientInterface,
} from '../../src/services/geminiClient.js';

function createTestUsers() {
  const users: Record<string, AuthenticatedUser> = {
    'token-claimant': {
      uid: 'uid_claimant',
      email: 'claimant@niat.edu.in',
      displayName: 'Aarav',
      role: 'student',
      isDemo: false,
    },
    'token-finder': {
      uid: 'uid_finder',
      email: 'finder@niat.edu.in',
      displayName: 'Priya',
      role: 'student',
      isDemo: false,
    },
    'token-admin': {
      uid: 'uid_admin',
      email: 'security@niat.edu.in',
      displayName: 'Security Admin',
      role: 'admin',
      isDemo: false,
    },
  };
  return async (token: string): Promise<AuthenticatedUser> => {
    const demoUser = verifyDemoToken(token);
    if (demoUser) return demoUser;
    const user = users[token];
    if (!user) throw new Error('Invalid test token');
    return user;
  };
}

function createMockGemini(options?: { shouldFail?: boolean }): GeminiClientInterface {
  return {
    async extractItemAttributes(input) {
      if (options?.shouldFail) throw new Error('Simulated Gemini quota error');
      const base = deterministicExtractAttributes(input);
      return {
        ...base,
        hidden_attributes: [
          'Green Hyderabad Metro card in front slot',
          'Initials A.S. embossed inside',
          'Library receipt folded inside',
        ],
        usedFallback: false,
      };
    },
    async embedText(text) {
      if (options?.shouldFail) throw new Error('Simulated Gemini quota error');
      return { embedding: deterministicEmbed(text), usedFallback: false };
    },
    async explainMatch({ score }) {
      if (options?.shouldFail) throw new Error('Simulated Gemini quota error');
      return { reason: `Verified mock explanation (${score}/100).`, usedFallback: false };
    },
    async generateVerificationQuestions({ hiddenAttributes }) {
      if (options?.shouldFail) throw new Error('Simulated Gemini quota error');
      return {
        questions: [
          { id: 'q1', prompt: 'What transit card is inside the wallet?' },
          { id: 'q2', prompt: 'What initials are embossed inside the flap?' },
          { id: 'q3', prompt: 'What paper item is folded inside?' },
        ],
        expectedAnswers: hiddenAttributes.slice(0, 3),
        usedFallback: false,
      };
    },
    async gradeVerificationAnswers({ expectedAnswers, claimantAnswers }) {
      if (options?.shouldFail) throw new Error('Simulated Gemini quota error');
      return {
        result: deterministicGradeAnswers(expectedAnswers, claimantAnswers),
        usedFallback: false,
      };
    },
  };
}

describe('Lost & Found Detective Express API Integration', () => {
  it('returns 200 on /health and rejects protected endpoints without valid Bearer tokens', async () => {
    const { app } = createApiApp({
      gemini: createMockGemini(),
      tokenVerifier: createTestUsers(),
    });

    const health = await request(app).get('/health');
    expect(health.status).toBe(200);
    expect(health.body.status).toBe('ok');

    expect((await request(app).get('/api/reports')).status).toBe(401);
    expect((await request(app).get('/api/found')).status).toBe(401);
    expect((await request(app).get('/api/matches')).status).toBe(401);
    expect((await request(app).get('/api/admin/overview')).status).toBe(401);

    // Non-admin blocked from admin routes with 403
    const nonAdmin = await request(app)
      .get('/api/admin/overview')
      .set('Authorization', 'Bearer token-claimant');
    expect(nonAdmin.status).toBe(403);
  });

  it('executes full Lost -> Found -> Match -> Verify -> Handover -> Close flow without leaking secrets', async () => {
    const { app } = createApiApp({
      gemini: createMockGemini(),
      tokenVerifier: createTestUsers(),
      rateLimits: { generalMax: 200, strictMax: 50 },
    });

    const timestamp = new Date(Date.now() - 2 * 3_600_000).toISOString();

    // 1. Claimant submits Lost Report
    const lostRes = await request(app)
      .post('/api/reports')
      .set('Authorization', 'Bearer token-claimant')
      .send({
        title: 'Black Fossil Leather Wallet',
        description: 'Lost my black Fossil leather bi-fold wallet near Student Canteen',
        category: 'wallet',
        lostAt: timestamp,
        location: { lat: 17.4483, lng: 78.3905, label: 'Student Canteen' },
      });
    expect(lostRes.status).toBe(201);
    expect(lostRes.body.report.id).toBeTruthy();

    // 2. Finder submits Found Item (contains hidden details + email that should be redacted)
    const foundRes = await request(app)
      .post('/api/found')
      .set('Authorization', 'Bearer token-finder')
      .send({
        title: 'Black Fossil Leather Wallet',
        description:
          'Found black Fossil leather wallet near Student Canteen with Green Hyderabad Metro card inside.',
        category: 'wallet',
        foundAt: new Date(Date.now() - 3_600_000).toISOString(),
        location: { lat: 17.4484, lng: 78.3906, label: 'Student Canteen Courtyard' },
        currentHolding: 'security_desk',
      });
    expect(foundRes.status).toBe(201);
    expect(foundRes.body.item.hiddenAttributes).toBeUndefined();
    expect(foundRes.body.item.embedding).toBeUndefined();
    expect(foundRes.body.matches.length).toBeGreaterThanOrEqual(1);

    const matchId = foundRes.body.matches[0].id as string;

    // 3. GET /api/found and GET /api/matches never leak hiddenAttributes
    const foundListRes = await request(app)
      .get('/api/found')
      .set('Authorization', 'Bearer token-claimant');
    expect(foundListRes.status).toBe(200);
    expect(JSON.stringify(foundListRes.body)).not.toContain('hiddenAttributes');

    const matchesRes = await request(app)
      .get('/api/matches')
      .set('Authorization', 'Bearer token-claimant');
    expect(matchesRes.status).toBe(200);
    expect(matchesRes.body.matches[0].foundItem.hiddenAttributes).toBeUndefined();

    // 4. Start Verification & ensure expectedAnswers are stripped
    const verStart = await request(app)
      .get(`/api/verification/${matchId}`)
      .set('Authorization', 'Bearer token-claimant');
    expect(verStart.status).toBe(200);
    expect(verStart.body.session.questions).toHaveLength(3);
    expect(verStart.body.session.expectedAnswers).toBeUndefined();

    // 5. Submit ownership answers -> passes -> generates handover & pickup code
    const verSubmit = await request(app)
      .post(`/api/verification/${matchId}/submit`)
      .set('Authorization', 'Bearer token-claimant')
      .send({
        answers: [
          'Green Hyderabad Metro card',
          'Initials A.S.',
          'Library receipt',
        ],
      });
    expect(verSubmit.status).toBe(200);
    expect(verSubmit.body.session.result.passed).toBe(true);
    expect(verSubmit.body.session.expectedAnswers).toBeUndefined();
    expect(verSubmit.body.handover).toBeTruthy();
    expect(verSubmit.body.handover.pickupCodeHash).toBeUndefined();

    const handoverId = verSubmit.body.handover.id as string;
    const pickupCode = verSubmit.body.handover.pickupCodeDisplay as string;
    expect(pickupCode).toHaveLength(6);

    // 6. Wrong pickup code rejected, valid code by admin closes both items
    const badConfirm = await request(app)
      .post(`/api/handover/confirm/${handoverId}`)
      .set('Authorization', 'Bearer token-claimant')
      .send({ pickupCode: 'ZZZZZZ' });
    expect(badConfirm.status).toBe(400);

    const goodConfirm = await request(app)
      .post(`/api/handover/confirm/${handoverId}`)
      .set('Authorization', 'Bearer token-admin')
      .send({ pickupCode });
    expect(goodConfirm.status).toBe(200);
    expect(goodConfirm.body.closed).toBe(true);
    expect(goodConfirm.body.handover.status).toBe('completed');

    // 7. Verify lost report & found item status closed, and Agent Activity Log captured pipeline
    const adminOverview = await request(app)
      .get('/api/admin/overview')
      .set('Authorization', 'Bearer token-admin');
    expect(adminOverview.status).toBe(200);
    expect(adminOverview.body.lostReports[0].status).toBe('returned');
    expect(adminOverview.body.foundItems[0].status).toBe('closed');

    const activityRes = await request(app)
      .get('/api/activity/logs')
      .set('Authorization', 'Bearer token-claimant');
    expect(activityRes.status).toBe(200);
    const agentsSeen = new Set(activityRes.body.logs.map((l: { agent: string }) => l.agent));
    expect(agentsSeen.has('Intake')).toBe(true);
    expect(agentsSeen.has('Matching')).toBe(true);
    expect(agentsSeen.has('Verification')).toBe(true);
    expect(agentsSeen.has('Notification')).toBe(true);
    expect(agentsSeen.has('Handover')).toBe(true);
  });

  it('falls back cleanly on demo/quota fallback, seeds dataset, and enforces strict rate limiting (429)', async () => {
    const { app: fallbackApp } = createApiApp({
      initialDemoMode: true,
      tokenVerifier: createTestUsers(),
      rateLimits: { generalMax: 100, strictMax: 2, windowMs: 60_000 },
    });

    // Issue demo session and verify
    const demoSession = await request(fallbackApp)
      .post('/api/auth/demo-session')
      .send({ role: 'student' });
    expect(demoSession.status).toBe(200);
    expect(demoSession.body.token).toMatch(/^demo\./);

    const demoToken = demoSession.body.token as string;

    // Seed dataset works cleanly in demo fallback mode
    const seedRes = await request(fallbackApp)
      .post('/api/demo/seed')
      .set('Authorization', `Bearer ${demoToken}`);
    expect(seedRes.status).toBe(201);
    expect(seedRes.body.lostCount).toBe(8);
    expect(seedRes.body.foundCount).toBe(10);
    expect(seedRes.body.matchesCreated).toBeGreaterThanOrEqual(6);

    // Rate limit check on POST /api/reports (max 2 in test window)
    const payload = {
      title: 'Black Keys with Tag',
      description: 'Keys dropped at Main Gate Parking',
      lostAt: new Date(Date.now() - 3_600_000).toISOString(),
      location: { lat: 17.4478, lng: 78.3896, label: 'Main Gate' },
    };

    const r1 = await request(fallbackApp)
      .post('/api/reports')
      .set('Authorization', `Bearer ${demoToken}`)
      .send(payload);
    expect(r1.status).toBe(201);

    const r2 = await request(fallbackApp)
      .post('/api/reports')
      .set('Authorization', `Bearer ${demoToken}`)
      .send(payload);
    expect(r2.status).toBe(201);

    const r3 = await request(fallbackApp)
      .post('/api/reports')
      .set('Authorization', `Bearer ${demoToken}`)
      .send(payload);
    expect(r3.status).toBe(429);
  });

  it('releases found item for matching a second lost report after first claimant fails verification 3 times', async () => {
    const { app } = createApiApp({
      initialDemoMode: true,
      tokenVerifier: createTestUsers(),
      rateLimits: { generalMax: 100, strictMax: 50 },
    });

    const ts = new Date(Date.now() - 3_600_000).toISOString();

    // 1. Claimant submits first lost report
    const lost1 = await request(app)
      .post('/api/reports')
      .set('Authorization', 'Bearer token-claimant')
      .send({
        title: 'Black Leather Wallet',
        description: 'Lost my black leather wallet at Student Canteen',
        category: 'wallet',
        lostAt: ts,
        location: { lat: 17.4483, lng: 78.3905, label: 'Student Canteen' },
      });
    expect(lost1.status).toBe(201);

    // 2. Finder logs matching found wallet
    const foundRes = await request(app)
      .post('/api/found')
      .set('Authorization', 'Bearer token-finder')
      .send({
        title: 'Black Leather Wallet',
        description:
          'Found black leather wallet near Student Canteen with Green Hyderabad Metro card inside.',
        category: 'wallet',
        foundAt: ts,
        location: { lat: 17.4484, lng: 78.3906, label: 'Student Canteen' },
        currentHolding: 'security_desk',
      });
    expect(foundRes.status).toBe(201);
    expect(foundRes.body.matches).toHaveLength(1);
    const match1Id = foundRes.body.matches[0].id as string;

    // 3. Claimant fails 3 verification attempts -> match rejected & found item released to open
    for (let i = 0; i < 3; i += 1) {
      const failRes = await request(app)
        .post(`/api/verification/${match1Id}/submit`)
        .set('Authorization', 'Bearer token-claimant')
        .send({ answers: ['wrong one', 'wrong two', 'wrong three'] });
      expect(failRes.status).toBe(200);
      expect(failRes.body.session.result.passed).toBe(false);
    }

    // Found item should be released back to 'open' (not stuck in 'verifying')
    const foundAfterReject = await request(app)
      .get('/api/found')
      .set('Authorization', 'Bearer token-finder');
    expect(foundAfterReject.status).toBe(200);
    expect(foundAfterReject.body.items[0].status).toBe('open');

    // 4. Another lost report for the same item DOES match that found item
    const lost2 = await request(app)
      .post('/api/reports')
      .set('Authorization', 'Bearer token-admin')
      .send({
        title: 'Black Leather Wallet',
        description: 'Lost my black leather wallet near Student Canteen',
        category: 'wallet',
        lostAt: ts,
        location: { lat: 17.4483, lng: 78.3905, label: 'Student Canteen' },
      });
    expect(lost2.status).toBe(201);
    expect(lost2.body.matches).toHaveLength(1);
    expect(lost2.body.matches[0].foundId).toBe(foundRes.body.item.id);
    expect(lost2.body.matches[0].id).not.toBe(match1Id);
  });

  it('scores 100% match when identical photo is uploaded on Lost and Found, and passes synonym + cross-checked verification', async () => {
    const { app } = createApiApp({
      initialDemoMode: true,
      tokenVerifier: createTestUsers(),
      rateLimits: { generalMax: 100, strictMax: 50 },
    });

    const ts = new Date(Date.now() - 1_800_000).toISOString();
    const sameImage =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

    // 1. Claimant reports lost item with photo + navy/cat wording (and no explicit category override)
    const lostRes = await request(app)
      .post('/api/reports')
      .set('Authorization', 'Bearer token-claimant')
      .send({
        title: 'Navy Insulated Flask',
        description: 'Left my navy flask with kitty sticker and dented base at Library',
        lostAt: ts,
        location: { lat: 17.4492, lng: 78.3914, label: 'Central Library' },
        imageThumb: sameImage,
      });
    expect(lostRes.status).toBe(201);
    expect(lostRes.body.report.imageHash).toBeTruthy();

    // 2. Finder logs found item with EXACT SAME photo but different wording ("blue bottle", "cat decal")
    const foundRes = await request(app)
      .post('/api/found')
      .set('Authorization', 'Bearer token-finder')
      .send({
        title: 'Blue Water Bottle',
        description: 'Found blue bottle with white cat decal, small dent on bottom, initials AS on cap',
        foundAt: ts,
        location: { lat: 17.4493, lng: 78.3915, label: 'Library Entrance' },
        imageThumb: sameImage,
        currentHolding: 'security_desk',
      });
    expect(foundRes.status).toBe(201);
    expect(foundRes.body.matches).toHaveLength(1);
    expect(foundRes.body.matches[0].score).toBe(100);

    const matchId = foundRes.body.matches[0].id as string;

    // 3. Verification answers use synonyms/paraphrases and reversed order -> passes via cross-check!
    const verifyRes = await request(app)
      .post(`/api/verification/${matchId}/submit`)
      .set('Authorization', 'Bearer token-claimant')
      .send({
        answers: [
          'kitty sticker on side',
          'monogram A.S. on lid',
          'dent at bottom base',
        ],
      });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.session.result.passed).toBe(true);
    expect(verifyRes.body.handover).toBeTruthy();

    const handoverId = verifyRes.body.handover.id as string;
    const claimantCode = verifyRes.body.handover.pickupCodeDisplay as string;
    expect(claimantCode).toHaveLength(6);

    // 4. Both claimant and finder see the exact same one-time pickup code
    const finderHandover = await request(app)
      .get(`/api/handover/${matchId}`)
      .set('Authorization', 'Bearer token-finder');
    expect(finderHandover.status).toBe(200);
    expect(finderHandover.body.handover.pickupCodeDisplay).toBe(claimantCode);

    // 5. Claimant cannot self-close the handover; wrong code gives 400
    const claimantSelfClose = await request(app)
      .post(`/api/handover/confirm/${handoverId}`)
      .set('Authorization', 'Bearer token-claimant')
      .send({ pickupCode: claimantCode });
    expect(claimantSelfClose.status).toBe(403);

    const finderWrongCode = await request(app)
      .post(`/api/handover/confirm/${handoverId}`)
      .set('Authorization', 'Bearer token-finder')
      .send({ pickupCode: 'ZZZZZZ' });
    expect(finderWrongCode.status).toBe(400);

    // 6. Finder enters claimant's matching code -> item returned & case closed
    const finderConfirm = await request(app)
      .post(`/api/handover/confirm/${handoverId}`)
      .set('Authorization', 'Bearer token-finder')
      .send({ pickupCode: claimantCode });
    expect(finderConfirm.status).toBe(200);
    expect(finderConfirm.body.closed).toBe(true);
    expect(finderConfirm.body.handover.status).toBe('completed');
    expect(finderConfirm.body.handover.finderConfirmed).toBe(true);

    const adminCheck = await request(app)
      .get('/api/admin/overview')
      .set('Authorization', 'Bearer token-admin');
    expect(adminCheck.status).toBe(200);
    expect(adminCheck.body.lostReports[0].status).toBe('returned');
    expect(adminCheck.body.foundItems[0].status).toBe('closed');
  });
});
