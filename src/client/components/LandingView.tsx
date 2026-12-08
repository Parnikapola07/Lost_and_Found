import { Bot, Lock, MapPin, SearchCheck, ShieldCheck } from 'lucide-react';

export function LandingView({
  onGoogleSignIn,
  onEnterDemoMode,
  authLoading,
  authError,
}: {
  onGoogleSignIn: () => void;
  onEnterDemoMode: () => void;
  authLoading: boolean;
  authError: string | null;
}) {
  return (
    <section
      aria-labelledby="landing-heading"
      className="max-w-5xl mx-auto py-10 px-4 sm:px-6 space-y-12"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-10 space-y-6">
        <div className="space-y-3 max-w-2xl">
          <p className="text-xs font-semibold tracking-wide text-blue-700 dark:text-blue-400">
            NIAT Campus Recovery Platform
          </p>
          <h1
            id="landing-heading"
            className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-slate-100 [text-wrap:balance]"
          >
            Lost &amp; Found Detective
          </h1>
          <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
            An AI-powered multi-agent platform that connects lost-item reports with found-item submissions by analysing photos, descriptions, timestamps, and campus locations—then verifies ownership and coordinates secure pickup.
          </p>
        </div>

        {authError && (
          <div
            role="alert"
            className="p-3.5 rounded-lg border border-red-300 bg-red-50 text-red-800 dark:bg-red-950/60 dark:border-red-800 dark:text-red-200 text-sm"
          >
            {authError}
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3">
          <button
            type="button"
            disabled={authLoading}
            onClick={onGoogleSignIn}
            className="w-full sm:w-auto px-5 py-3 min-h-[44px] text-sm font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-60 transition-colors"
          >
            {authLoading ? 'Signing in...' : 'Sign in with Google'}
          </button>
          <button
            type="button"
            disabled={authLoading}
            onClick={onEnterDemoMode}
            className="w-full sm:w-auto px-5 py-3 min-h-[44px] text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            Enter Demo Mode (No Sign-In)
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
          <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
            <SearchCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <h2>01. Intake &amp; Matching Agents</h2>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Gemini vision and embeddings extract structured attributes, redact sensitive IDs, and score candidates on semantic similarity, time, and Haversine distance.
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
          <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
            <Lock className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <h2>02. Ownership Verification</h2>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Generates 3 open-ended challenge questions from server-only hidden attributes and grades answers semantically with a 3-attempt escalation guard.
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
          <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
            <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <h2>03. Handover &amp; Activity Log</h2>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Assigns a campus pickup point with an expiring, hashed one-time code while logging every agent step transparently in real time.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-6 text-xs text-slate-500 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <Bot className="w-3.5 h-3.5" aria-hidden="true" />
          <span>5-Agent Orchestrator</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Google Maps &amp; Places Picker</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Firebase Auth &amp; Firestore</span>
        </span>
      </div>
    </section>
  );
}
