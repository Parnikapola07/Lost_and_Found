import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApiApp } from '../../src/app.js';
import { verifyDemoToken, type AuthenticatedUser } from '../../src/middleware/auth.js';

function createTestVerifier() {
  const users: Record<string, AuthenticatedUser> = {
    'tok-claimant': {
      uid: 'uid_claimant',
      email: 'claimant@niat.edu.in',
      displayName: 'Claimant User',
      role: 'student',
      isDemo: false,
    },
    'tok-finder': {
      uid: 'uid_finder',
      email: 'finder@niat.edu.in',
      displayName: 'Finder User',
      role: 'student',
      isDemo: false,
    },
    'tok-bystander': {
      uid: 'uid_bystander',
      email: 'bystander@niat.edu.in',
      displayName: 'Bystander User',
      role: 'student',
      isDemo: false,
    },
    'tok-admin': {
      uid: 'uid_admin',
      email: 'security@niat.edu.in',
      displayName: 'Security Desk',
      role: 'admin',
      isDemo: false,
    },
  };
  return async (token: string): Promise<AuthenticatedUser> => {
    const demo = verifyDemoToken(token);
    if (demo) return demo;
    const u = users[token];
    if (!u) throw new Error('Invalid token');
    return u;
  };
}

describe('Admin, Handover, Activity, Demo Mode & Validation API Routes', () => {
  it('covers demo mode toggle, pickup points, found?mine=true scoping, notifications mark-read, and validation 400/403/404s', async () => {
    const { app } = createApiApp({
      initialDemoMode: true,
      tokenVerifier: createTestVerifier(),
      rateLimits: { generalMax: 200, strictMax: 50 },
    });

    // Demo mode GET & POST toggle
    const modeInit = await request(app)
      .get('/api/demo/mode')
      .set('Authorization', 'Bearer tok-claimant');
    expect(modeInit.status).toBe(200);
    expect(modeInit.body.demoMode).toBe(true);

    const modeUpdate = await request(app)
      .post('/api/demo/mode')
      .set('Authorization', 'Bearer tok-claimant')
      .send({ demoMode: true });
    expect(modeUpdate.status).toBe(200);
    expect(modeUpdate.body.demoMode).toBe(true);

    // Pickup points listing
    const pointsRes = await request(app)
      .get('/api/handover/pickup-points')
      .set('Authorization', 'Bearer tok-claimant');
    expect(pointsRes.status).toBe(200);
    expect(pointsRes.body.pickupPoints.length).toBeGreaterThanOrEqual(3);

    // Malformed report payload -> 400
    const badReport = await request(app)
      .post('/api/reports')
      .set('Authorization', 'Bearer tok-claimant')
      .send({ title: 'x', description: 'y' });
    expect(badReport.status).toBe(400);
    expect(badReport.body.error).toBeTruthy();

    const ts = new Date(Date.now() - 1_800_000).toISOString();

    // Create lost & found reports to produce a match + notifications
    await request(app)
      .post('/api/reports')
      .set('Authorization', 'Bearer tok-claimant')
      .send({
        title: 'Silver Keyring with Dorm Tag',
        description: 'Dropped silver keyring near Central Library steps',
        category: 'keys',
        lostAt: ts,
        location: { lat: 17.4492, lng: 78.3914, label: 'Central Library' },
      });

    const foundRes = await request(app)
      .post('/api/found')
      .set('Authorization', 'Bearer tok-finder')
      .send({
        title: 'Silver Keyring with Dorm Tag',
        description: 'Found silver keyring with green dorm tag near Library',
        category: 'keys',
        foundAt: ts,
        location: { lat: 17.4492, lng: 78.3914, label: 'Central Library' },
        currentHolding: 'with_finder',
      });
    expect(foundRes.status).toBe(201);
    const matchId = foundRes.body.matches[0].id as string;

    // GET /api/found?mine=true scoping
    const claimantMine = await request(app)
      .get('/api/found?mine=true')
      .set('Authorization', 'Bearer tok-claimant');
    expect(claimantMine.status).toBe(200);
    expect(claimantMine.body.items).toHaveLength(0);

    const finderMine = await request(app)
      .get('/api/found?mine=true')
      .set('Authorization', 'Bearer tok-finder');
    expect(finderMine.status).toBe(200);
    expect(finderMine.body.items).toHaveLength(1);

    // Notifications list + mark read + 404
    const notifsRes = await request(app)
      .get('/api/activity/notifications')
      .set('Authorization', 'Bearer tok-claimant');
    expect(notifsRes.status).toBe(200);
    expect(notifsRes.body.unreadCount).toBeGreaterThanOrEqual(1);

    const firstNotifId = notifsRes.body.notifications[0].id as string;
    const markReadRes = await request(app)
      .post(`/api/activity/notifications/${firstNotifId}/read`)
      .set('Authorization', 'Bearer tok-claimant');
    expect(markReadRes.status).toBe(200);
    expect(markReadRes.body.notification.read).toBe(true);

    const markMissing = await request(app)
      .post('/api/activity/notifications/notif_does_not_exist/read')
      .set('Authorization', 'Bearer tok-claimant');
    expect(markMissing.status).toBe(404);

    // Bystander blocked from verification & handover (403), missing match -> 404
    const verBystander = await request(app)
      .get(`/api/verification/${matchId}`)
      .set('Authorization', 'Bearer tok-bystander');
    expect(verBystander.status).toBe(403);

    const verMissing = await request(app)
      .get('/api/verification/match_missing')
      .set('Authorization', 'Bearer tok-claimant');
    expect(verMissing.status).toBe(404);

    // Handover cannot be scheduled before verification passes -> 400
    const earlyHandover = await request(app)
      .post('/api/handover')
      .set('Authorization', 'Bearer tok-claimant')
      .send({ matchId, pickupPointId: 'library-help' });
    expect(earlyHandover.status).toBe(400);
  });

  it('covers Admin Security Desk approve, reject, close decisions and explicit handover scheduling', async () => {
    const { app } = createApiApp({
      initialDemoMode: true,
      tokenVerifier: createTestVerifier(),
      rateLimits: { generalMax: 200, strictMax: 50 },
    });

    const ts = new Date(Date.now() - 1_800_000).toISOString();

    await request(app)
      .post('/api/reports')
      .set('Authorization', 'Bearer tok-claimant')
      .send({
        title: 'Blue Casio Scientific Calculator',
        description: 'Lost Casio fx-991EX calculator in Block A',
        category: 'accessory',
        lostAt: ts,
        location: { lat: 17.4488, lng: 78.3921, label: 'Block A' },
      });

    const foundRes = await request(app)
      .post('/api/found')
      .set('Authorization', 'Bearer tok-finder')
      .send({
        title: 'Blue Casio Scientific Calculator',
        description: 'Found Casio fx-991EX calculator with name tag inside cover in Block A',
        category: 'accessory',
        foundAt: ts,
        location: { lat: 17.4488, lng: 78.3921, label: 'Block A' },
        currentHolding: 'with_finder',
      });

    const matchId = foundRes.body.matches[0].id as string;

    // Unknown match on admin resolve -> 404
    const missingAdmin = await request(app)
      .post('/api/admin/resolve')
      .set('Authorization', 'Bearer tok-admin')
      .send({ matchId: 'match_none', decision: 'approve' });
    expect(missingAdmin.status).toBe(404);

    // Admin approves disputed match -> status becomes verified & handover scheduled
    const approveRes = await request(app)
      .post('/api/admin/resolve')
      .set('Authorization', 'Bearer tok-admin')
      .send({ matchId, decision: 'approve' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.status).toBe('approved');
    expect(approveRes.body.handover.id).toBeTruthy();

    // Schedule handover explicitly with custom pickupPointId via POST /api/handover
    const customSchedule = await request(app)
      .post('/api/handover')
      .set('Authorization', 'Bearer tok-finder')
      .send({ matchId, pickupPointId: 'admin-block' });
    expect(customSchedule.status).toBe(201);
    expect(customSchedule.body.handover.pickupPointId).toBe('admin-block');

    // Bystander blocked from handover confirm -> 403
    const bystanderConfirm = await request(app)
      .post(`/api/handover/confirm/${customSchedule.body.handover.id}`)
      .set('Authorization', 'Bearer tok-bystander')
      .send({ pickupCode: customSchedule.body.handover.pickupCodeDisplay });
    expect(bystanderConfirm.status).toBe(403);

    // Admin closes match directly -> marks lost & found closed
    const closeRes = await request(app)
      .post('/api/admin/resolve')
      .set('Authorization', 'Bearer tok-admin')
      .send({ matchId, decision: 'close' });
    expect(closeRes.status).toBe(200);
    expect(closeRes.body.status).toBe('closed');

    // Admin reject releases another match back to open
    await request(app)
      .post('/api/reports')
      .set('Authorization', 'Bearer tok-claimant')
      .send({
        title: 'Black Leather Pouch',
        description: 'Lost small black zipper pouch near Sports Ground',
        category: 'bag',
        lostAt: ts,
        location: { lat: 17.4499, lng: 78.3928, label: 'Sports Ground' },
      });

    const foundPouch = await request(app)
      .post('/api/found')
      .set('Authorization', 'Bearer tok-finder')
      .send({
        title: 'Black Leather Pouch',
        description: 'Found black zipper pouch near Sports Ground with USB cable inside',
        category: 'bag',
        foundAt: ts,
        location: { lat: 17.4499, lng: 78.3928, label: 'Sports Ground' },
        currentHolding: 'security_desk',
      });
    const pouchMatchId = foundPouch.body.matches[0].id as string;

    const rejectRes = await request(app)
      .post('/api/admin/resolve')
      .set('Authorization', 'Bearer tok-admin')
      .send({ matchId: pouchMatchId, decision: 'reject' });
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.status).toBe('rejected');

    const overview = await request(app)
      .get('/api/admin/overview')
      .set('Authorization', 'Bearer tok-admin');
    expect(overview.status).toBe(200);
    expect(overview.body.matches.length).toBe(2);
    expect(overview.body.handovers.length).toBeGreaterThanOrEqual(1);
  });
});
