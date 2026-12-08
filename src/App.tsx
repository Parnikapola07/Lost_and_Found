/**
 * Lost & Found Detective — Root Application Shell
 * Coordinates Firebase Auth / Incognito Demo Session, workspace navigation,
 * Google Maps quota banner, live Agent Activity Log, and Notifications panel.
 */

import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { Bell, Database, LogOut, Moon, Sun, ToggleLeft, ToggleRight } from 'lucide-react';
import { apiClient, type SessionInfo } from './client/apiClient.ts';
import { AgentActivityLog } from './client/components/AgentActivityLog.tsx';
import { DashboardView } from './client/components/DashboardView.tsx';
import { LandingView } from './client/components/LandingView.tsx';
import { MatchesView } from './client/components/MatchesView.tsx';
import { NotificationsPanel } from './client/components/NotificationsPanel.tsx';
import {
  auth,
  signInWithGoogle,
  signOutFirebase,
  syncFoundItemToFirestore,
  syncLostReportToFirestore,
  syncUserProfileToFirestore,
} from './client/firebase.ts';
import type {
  AgentLogEntry,
  EnrichedMatch,
  NotificationRecord,
  PublicFoundItem,
  PublicHandover,
  PublicLostReport,
  PublicVerificationSession,
} from './models/types.js';

// Code-split heavier interactive screens for lean initial bundle
const ReportForm = lazy(() =>
  import('./client/components/ReportForm.tsx').then((m) => ({ default: m.ReportForm })),
);
const VerificationView = lazy(() =>
  import('./client/components/VerificationView.tsx').then((m) => ({
    default: m.VerificationView,
  })),
);
const HandoverView = lazy(() =>
  import('./client/components/HandoverView.tsx').then((m) => ({ default: m.HandoverView })),
);
const AdminView = lazy(() =>
  import('./client/components/AdminView.tsx').then((m) => ({ default: m.AdminView })),
);
const HistoryView = lazy(() =>
  import('./client/components/HistoryView.tsx').then((m) => ({ default: m.HistoryView })),
);

type ActiveScreen =
  | 'dashboard'
  | 'report-lost'
  | 'report-found'
  | 'matches'
  | 'history'
  | 'verification'
  | 'handover'
  | 'admin';

export default function App() {
  const [dark, setDark] = useState<boolean>(() =>
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-color-scheme: dark)').matches,
  );
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  const [session, setSession] = useState<SessionInfo | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [screen, setScreen] = useState<ActiveScreen>('dashboard');
  const [serverDemoMode, setServerDemoMode] = useState(false);
  const [geminiQuotaMessage, setGeminiQuotaMessage] = useState<string | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  const [lostReports, setLostReports] = useState<PublicLostReport[]>([]);
  const [foundItems, setFoundItems] = useState<PublicFoundItem[]>([]);
  const [matches, setMatches] = useState<EnrichedMatch[]>([]);
  const [logs, setLogs] = useState<AgentLogEntry[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const [activeVerification, setActiveVerification] =
    useState<PublicVerificationSession | null>(null);
  const [activeHandover, setActiveHandover] = useState<PublicHandover | null>(null);
  const [adminData, setAdminData] = useState<{
    lostReports: PublicLostReport[];
    foundItems: PublicFoundItem[];
    matches: EnrichedMatch[];
    handovers: PublicHandover[];
  } | null>(null);

  // Sync dark mode class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);

  // Listen for Google Maps Platform quota events (Tier 1 & Tier 2)
  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  // Support ?autostart=1 to enter Demo Mode directly for fast evaluation
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1' && !session) {
      void handleEnterDemoMode('student');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Subscribe to Firebase Auth changes
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser: FirebaseUser | null) => {
      if (fbUser) {
        try {
          const idToken = await fbUser.getIdToken();
          void syncUserProfileToFirestore(fbUser).catch(() => undefined);
          setSession({
            token: idToken,
            user: {
              uid: fbUser.uid,
              email: fbUser.email ?? '',
              displayName: fbUser.displayName ?? fbUser.email ?? 'Campus User',
              role:
                fbUser.email?.toLowerCase() === 'parnikapola@gmail.com'
                  ? 'admin'
                  : 'student',
              isDemo: false,
            },
          });
        } catch {
          setAuthError('Failed to obtain Firebase ID token.');
        }
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const refreshWorkspace = useCallback(async (activeSession: SessionInfo) => {
    setLoadingData(true);
    try {
      const [reportsRes, foundRes, matchesRes, logsRes, notifsRes, modeRes] =
        await Promise.all([
          apiClient.listLostReports(activeSession.token),
          apiClient.listFoundItems(activeSession.token),
          apiClient.listMatches(activeSession.token),
          apiClient.listLogs(activeSession.token),
          apiClient.listNotifications(activeSession.token),
          apiClient.getDemoMode(activeSession.token),
        ]);

      setLostReports(reportsRes.reports);
      setFoundItems(foundRes.items);
      setMatches(matchesRes.matches);
      setLogs(logsRes.logs);
      setNotifications(notifsRes.notifications);
      setUnreadCount(notifsRes.unreadCount);
      setServerDemoMode(modeRes.demoMode);
      setGeminiQuotaMessage(modeRes.geminiQuotaExceeded ? (modeRes.geminiQuotaMessage ?? 'Gemini API free-tier daily quota reached. Using deterministic fallback; select a billing-enabled API key in Settings > Secrets to restore live AI.') : null);

      if (activeSession.user.role === 'admin') {
        const adminRes = await apiClient.getAdminOverview(activeSession.token);
        setAdminData(adminRes);
      }
    } catch (err) {
      setBannerMessage(err instanceof Error ? err.message : 'Unable to refresh workspace.');
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    if (session) {
      void refreshWorkspace(session);
    }
  }, [session, refreshWorkspace]);

  async function handleGoogleSignIn() {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const user = await signInWithGoogle();
      const token = await user.getIdToken();
      await syncUserProfileToFirestore(user).catch(() => undefined);
      setSession({
        token,
        user: {
          uid: user.uid,
          email: user.email ?? '',
          displayName: user.displayName ?? user.email ?? 'Campus User',
          role: user.email?.toLowerCase() === 'parnikapola@gmail.com' ? 'admin' : 'student',
          isDemo: false,
        },
      });
      setScreen('dashboard');
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Google Sign-In failed. You can use Demo Mode instead.',
      );
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleEnterDemoMode(role: 'student' | 'admin' = 'student') {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const demo = await apiClient.createDemoSession(role);
      setSession(demo);
      setActiveVerification(null);
      setActiveHandover(null);
      setServerDemoMode(Boolean(demo.serverDemoMode));
      setScreen(role === 'admin' ? 'admin' : 'dashboard');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Failed to start Demo Mode.');
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleSignOut() {
    if (session && !session.user.isDemo) {
      await signOutFirebase().catch(() => undefined);
    }
    setSession(null);
    setLostReports([]);
    setFoundItems([]);
    setMatches([]);
    setLogs([]);
    setNotifications([]);
    setUnreadCount(0);
    setAdminData(null);
    setScreen('dashboard');
  }

  async function handleToggleDemoMode() {
    if (!session) return;
    try {
      const res = await apiClient.setDemoMode(session.token, !serverDemoMode);
      setServerDemoMode(res.demoMode);
      setGeminiQuotaMessage(res.geminiQuotaExceeded ? (res.geminiQuotaMessage ?? null) : null);
      setBannerMessage(
        res.demoMode
          ? 'Demo / Fallback mode enabled (uses deterministic cached AI responses).'
          : 'Live Gemini API mode enabled.',
      );
    } catch (err) {
      setBannerMessage(err instanceof Error ? err.message : 'Could not toggle mode.');
    }
  }

  async function handleLoadDemoData() {
    if (!session) return;
    setLoadingData(true);
    try {
      const res = await apiClient.seedDemoData(session.token, true);
      await refreshWorkspace(session);
      setBannerMessage(
        `Seeded ${res.lostCount} lost reports and ${res.foundCount} found items — ${res.matchesCreated} match(es) identified by the Matching Agent.`,
      );
      setScreen('matches');
    } catch (err) {
      setBannerMessage(err instanceof Error ? err.message : 'Failed to seed demo data.');
    } finally {
      setLoadingData(false);
    }
  }

  async function handleStartVerification(matchId: string) {
    if (!session) return;
    try {
      const res = await apiClient.startVerification(session.token, matchId);
      setActiveVerification(res.session);
      await refreshWorkspace(session);
      setScreen('verification');
    } catch (err) {
      setBannerMessage(err instanceof Error ? err.message : 'Could not start verification.');
    }
  }

  async function handleSubmitVerification(matchId: string, answers: string[]) {
    if (!session) return null;
    const res = await apiClient.submitVerification(session.token, matchId, answers);
    setActiveVerification(res.session);
    if (res.handover) {
      setActiveHandover(res.handover);
    }
    await refreshWorkspace(session);
    return res.handover;
  }

  async function handleOpenHandover(matchId: string) {
    if (!session) return;
    try {
      const res = await apiClient.getHandover(session.token, matchId);
      setActiveHandover(res.handover);
      setScreen('handover');
    } catch (err) {
      setBannerMessage(err instanceof Error ? err.message : 'Could not load handover details.');
    }
  }

  async function handleConfirmHandover(handoverId: string, pickupCode: string) {
    if (!session) return;
    const res = await apiClient.confirmHandover(session.token, handoverId, pickupCode);
    setActiveHandover(res.handover);
    await refreshWorkspace(session);
  }

  async function handleMarkNotificationRead(id: string) {
    if (!session) return;
    try {
      await apiClient.markNotificationRead(session.token, id);
      await refreshWorkspace(session);
    } catch (err) {
      setBannerMessage(
        err instanceof Error ? err.message : 'Could not update notification status.',
      );
    }
  }

  async function handleAdminResolve(
    matchId: string,
    decision: 'approve' | 'reject' | 'close',
  ) {
    if (!session) return;
    try {
      await apiClient.adminResolve(session.token, matchId, decision);
      await refreshWorkspace(session);
      setBannerMessage(`Security Desk decision "${decision}" applied to ${matchId}.`);
    } catch (err) {
      setBannerMessage(
        err instanceof Error ? err.message : 'Failed to apply Security Desk decision.',
      );
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Skip to main content link */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2 focus:bg-blue-700 focus:text-white focus:rounded-lg"
      >
        Skip to main content
      </a>

      {/* Mandatory Case A Google Maps Quota Banner */}
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Three-Zone Top Bar Contract */}
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3 sm:gap-6">
          {/* Zone 1: Brand Title */}
          <a
            href="#main-content"
            onClick={(e) => {
              e.preventDefault();
              setScreen('dashboard');
            }}
            className="text-base sm:text-lg font-display font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
          >
            Lost &amp; Found Detective
          </a>

          {/* Zone 2: Single-line nav links */}
          {session && (
            <nav
              aria-label="Primary navigation"
              className="hidden lg:flex items-center gap-6 text-sm font-medium"
            >
              {(
                [
                  ['dashboard', 'Dashboard'],
                  ['report-lost', 'Report Lost'],
                  ['report-found', 'Report Found'],
                  ['matches', 'Matches'],
                  ['history', 'History'],
                  ['admin', 'Security Desk'],
                ] as const
              ).map(([key, label]) => {
                const active = screen === key;
                return (
                  <button
                    key={key}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => setScreen(key)}
                    className={`py-2 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                      active
                        ? 'border-blue-700 text-blue-700 dark:border-blue-400 dark:text-blue-400 font-semibold'
                        : 'border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </nav>
          )}

          {/* Zone 3: Primary action */}
          <div className="flex items-center gap-2 shrink-0">
            {session ? (
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sign out</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={authLoading}
                onClick={() => void handleEnterDemoMode('student')}
                className="px-4 py-2 min-h-[40px] text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
              >
                Try Demo Mode
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Secondary Workspace Controls Bar (below header) */}
      {session && (
        <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900/60">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700 dark:text-slate-300">
              <span className="font-medium">{session.user.displayName}</span>
              <span aria-hidden="true" className="text-slate-400">
                ·
              </span>
              <span>Role: {session.user.role}</span>
              {session.user.isDemo && (
                <>
                  <span aria-hidden="true" className="text-slate-400">
                    ·
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void handleEnterDemoMode(
                        session.user.role === 'admin' ? 'student' : 'admin',
                      )
                    }
                    className="underline font-medium text-blue-700 dark:text-blue-400 hover:text-blue-900"
                  >
                    Switch to {session.user.role === 'admin' ? 'Student' : 'Security Desk'} role
                  </button>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleLoadDemoData()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[40px] text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
              >
                <Database className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Load Demo Data</span>
              </button>

              <button
                type="button"
                aria-pressed={serverDemoMode}
                onClick={() => void handleToggleDemoMode()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[40px] text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {serverDemoMode ? (
                  <ToggleRight className="w-4 h-4 text-blue-600" aria-hidden="true" />
                ) : (
                  <ToggleLeft className="w-4 h-4 text-slate-500" aria-hidden="true" />
                )}
                <span>Demo Fallback: {serverDemoMode ? 'On' : 'Off'}</span>
              </button>

              <button
                type="button"
                aria-expanded={notifOpen}
                onClick={() => setNotifOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[40px] text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Notifications ({unreadCount})</span>
              </button>

              <button
                type="button"
                onClick={() => setDark((d) => !d)}
                aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
                className="p-2 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {dark ? (
                  <Sun className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Moon className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {/* Mobile navigation row */}
          <nav
            aria-label="Mobile navigation"
            className="lg:hidden max-w-7xl mx-auto px-4 pb-2 flex flex-wrap items-center gap-1.5"
          >
            {(
              [
                ['dashboard', 'Dashboard'],
                ['report-lost', 'Report Lost'],
                ['report-found', 'Report Found'],
                ['matches', 'Matches'],
                ['history', 'History'],
                ['admin', 'Security Desk'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-current={screen === key ? 'page' : undefined}
                onClick={() => setScreen(key)}
                className={`px-3 py-2 min-h-[40px] text-xs font-medium rounded-lg whitespace-nowrap shrink-0 ${
                  screen === key
                    ? 'bg-blue-700 text-white'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>
        </div>
      )}

      <main id="main-content" className="flex-1">
        {!authReady && !session ? (
          <div className="max-w-3xl mx-auto p-8 text-center text-sm text-slate-500">
            Initializing session...
          </div>
        ) : !session ? (
          <LandingView
            onGoogleSignIn={() => void handleGoogleSignIn()}
            onEnterDemoMode={() => void handleEnterDemoMode('student')}
            authLoading={authLoading}
            authError={authError}
          />
        ) : (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
            {geminiQuotaMessage && (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-xs sm:text-sm text-amber-900 dark:text-amber-100"
              >
                <span>{geminiQuotaMessage}</span>
                <button
                  type="button"
                  onClick={() => setGeminiQuotaMessage(null)}
                  className="text-xs underline shrink-0"
                >
                  Dismiss
                </button>
              </div>
            )}

            {bannerMessage && (
              <div
                role="status"
                className="flex items-center justify-between gap-3 p-3.5 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-sm text-blue-900 dark:text-blue-100"
              >
                <span>{bannerMessage}</span>
                <button
                  type="button"
                  onClick={() => setBannerMessage(null)}
                  className="text-xs underline shrink-0"
                >
                  Dismiss
                </button>
              </div>
            )}

            <NotificationsPanel
              isOpen={notifOpen}
              notifications={notifications}
              unreadCount={unreadCount}
              onClose={() => setNotifOpen(false)}
              onMarkRead={(id) => void handleMarkNotificationRead(id)}
            />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-8 min-w-0">
                <Suspense
                  fallback={
                    <div className="p-6 text-sm text-slate-500">Loading view...</div>
                  }
                >
                  {screen === 'dashboard' && (
                    <DashboardView
                      lostReports={lostReports}
                      foundItems={foundItems}
                      matchCount={
                        matches.filter(
                          (m) => m.status !== 'handed_over' && m.status !== 'rejected',
                        ).length
                      }
                      completedCount={
                        lostReports.filter((r) => r.status === 'returned' || r.status === 'closed')
                          .length +
                        foundItems.filter((f) => f.status === 'returned' || f.status === 'closed')
                          .length
                      }
                      loading={loadingData}
                      onReportLost={() => setScreen('report-lost')}
                      onReportFound={() => setScreen('report-found')}
                      onViewMatches={() => setScreen('matches')}
                      onViewHistory={() => setScreen('history')}
                      onLoadDemo={() => void handleLoadDemoData()}
                    />
                  )}

                  {screen === 'report-lost' && (
                    <ReportForm
                      mode="lost"
                      onCancel={() => setScreen('dashboard')}
                      onSubmit={async (payload) => {
                        const res = await apiClient.createLostReport(session.token, {
                          title: payload.title,
                          description: payload.description,
                          category: payload.category,
                          lostAt: payload.timestampIso,
                          location: payload.location,
                          imageThumb: payload.imageThumb,
                        });
                        if (!session.user.isDemo) {
                          void syncLostReportToFirestore(res.report).catch(() => undefined);
                        }
                        await refreshWorkspace(session);
                        setBannerMessage(
                          res.matches.length > 0
                            ? `Lost report saved and matched ${res.matches.length} found item(s)!`
                            : 'Lost report saved. Our Matching Agent will notify you if a matching item is submitted.',
                        );
                        setScreen(res.matches.length > 0 ? 'matches' : 'dashboard');
                      }}
                    />
                  )}

                  {screen === 'report-found' && (
                    <ReportForm
                      mode="found"
                      onCancel={() => setScreen('dashboard')}
                      onSubmit={async (payload) => {
                        const res = await apiClient.createFoundItem(session.token, {
                          title: payload.title,
                          description: payload.description,
                          category: payload.category,
                          foundAt: payload.timestampIso,
                          location: payload.location,
                          imageThumb: payload.imageThumb,
                          currentHolding: payload.currentHolding ?? 'security_desk',
                        });
                        if (!session.user.isDemo) {
                          void syncFoundItemToFirestore(res.item).catch(() => undefined);
                        }
                        await refreshWorkspace(session);
                        setBannerMessage(
                          res.matches.length > 0
                            ? `Found item logged and matched ${res.matches.length} lost report(s)!`
                            : 'Found item logged safely. Hidden verification attributes are sealed server-side.',
                        );
                        setScreen(res.matches.length > 0 ? 'matches' : 'dashboard');
                      }}
                    />
                  )}

                  {screen === 'matches' && (
                    <MatchesView
                      matches={matches}
                      currentUid={session.user.uid}
                      currentRole={session.user.role}
                      onStartVerification={(id) => void handleStartVerification(id)}
                      onOpenHandover={(id) => void handleOpenHandover(id)}
                    />
                  )}

                  {screen === 'history' && (
                    <HistoryView
                      lostReports={lostReports}
                      foundItems={foundItems}
                      matches={matches}
                      onBackToDashboard={() => setScreen('dashboard')}
                    />
                  )}

                  {screen === 'verification' && activeVerification && (
                    <VerificationView
                      session={activeVerification}
                      onSubmitAnswers={handleSubmitVerification}
                      onProceedToHandover={(id) => void handleOpenHandover(id)}
                      onBack={() => setScreen('matches')}
                    />
                  )}

                  {screen === 'handover' && activeHandover && (
                    <HandoverView
                      handover={activeHandover}
                      canVerifyCode={
                        session.user.role === 'admin' ||
                        matches.find((m) => m.id === activeHandover.matchId)?.finderUid ===
                          session.user.uid
                      }
                      onConfirm={handleConfirmHandover}
                      onBack={() => setScreen('matches')}
                    />
                  )}

                  {screen === 'admin' && (
                    <AdminView
                      isAdmin={session.user.role === 'admin'}
                      lostReports={adminData?.lostReports ?? lostReports}
                      foundItems={adminData?.foundItems ?? foundItems}
                      matches={adminData?.matches ?? matches}
                      handovers={adminData?.handovers ?? []}
                      onResolve={handleAdminResolve}
                      onSwitchToDemoAdmin={
                        session.user.isDemo
                          ? () => void handleEnterDemoMode('admin')
                          : undefined
                      }
                    />
                  )}
                </Suspense>
              </div>

              <div className="lg:col-span-4 min-w-0">
                <AgentActivityLog logs={logs} />
              </div>
            </div>
          </div>
        )}
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-4 px-4 sm:px-6 text-xs text-slate-500 dark:text-slate-400">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <span>Lost &amp; Found Detective · Campus Item Recovery</span>
          <span>Powered by Gemini, Firebase, and Google Maps Platform</span>
        </div>
      </footer>
    </div>
  );
}
