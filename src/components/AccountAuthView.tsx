import { KeyRound, LogOut, ShieldCheck, SlidersHorizontal, UserCheck, Wifi } from 'lucide-react';
import React, { useState } from 'react';
import type { AuthenticatedUser, DesktopPreferences, ThemePreference } from '../types';

interface AccountAuthViewProps {
  currentUser: AuthenticatedUser | null;
  preferences: DesktopPreferences;
  authBusy: boolean;
  authError: string | null;
  authNotice: string | null;
  onSetTheme: (theme: ThemePreference) => void;
  onUpdatePreferences: (patch: Partial<DesktopPreferences>) => void;
  onClearFeedback: () => void;
  onLoginNormal: (username: string, password: string) => void;
  onRegisterNormal: (username: string, password: string) => void;
  onValidateActivationCode: (code: string) => Promise<boolean>;
  onRegisterAdvanced: (code: string, username: string, password: string) => void;
  onLoginAdvanced: (username: string, password: string) => void;
  onLogout: () => void;
}

export function AccountAuthView({
  currentUser,
  preferences,
  authBusy,
  authError,
  authNotice,
  onSetTheme,
  onUpdatePreferences,
  onClearFeedback,
  onLoginNormal,
  onRegisterNormal,
  onValidateActivationCode,
  onRegisterAdvanced,
  onLoginAdvanced,
  onLogout,
}: AccountAuthViewProps) {
  const [portalMode, setPortalMode] = useState<'NORMAL' | 'ADVANCED'>('NORMAL');
  const [actionMode, setActionMode] = useState<'LOGIN' | 'REGISTER'>('LOGIN');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [activationCode, setActivationCode] = useState('');
  const [activationVerified, setActivationVerified] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (portalMode === 'NORMAL') {
      if (actionMode === 'LOGIN') {
        onLoginNormal(username, password);
      } else {
        onRegisterNormal(username, password);
      }
      return;
    }

    if (actionMode === 'LOGIN') {
      onLoginAdvanced(username, password);
      return;
    }

    if (!activationVerified) {
      const ok = await onValidateActivationCode(activationCode);
      if (ok) setActivationVerified(true);
      return;
    }
    onRegisterAdvanced(activationCode, username, password);
  };

  return (
    <div className="slide-enter grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Primary Column: Identity & Portal */}
      <div className="lg:col-span-7 space-y-5">
        {authError && (
          <div className="p-3.5 rounded-xl border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-xs font-medium text-red-700 dark:text-red-300">
            {authError}
          </div>
        )}

        {authNotice && (
          <div className="p-3.5 rounded-xl border border-emerald-300 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-xs font-medium text-emerald-700 dark:text-emerald-300">
            {authNotice}
          </div>
        )}

        {currentUser ? (
          <section className="bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-[#1B2A4A] text-blue-600 dark:text-[#38BDF8] flex items-center justify-center shrink-0">
                  {currentUser.role === 'ADVANCED' ? (
                    <ShieldCheck className="w-6 h-6" />
                  ) : (
                    <UserCheck className="w-6 h-6" />
                  )}
                </div>
                <div className="min-w-0">
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-white truncate">
                    {currentUser.username}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {currentUser.role === 'ADVANCED' ? 'Advanced Account' : 'Normal Account'} · Local PBKDF2-HMAC-SHA256 Identity
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#22304A] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1B2735] whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>

            <div className="pt-5 border-t border-slate-100 dark:border-[#22304A] space-y-3">
              <h3 className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Active Capabilities
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#0B1120] border border-slate-100 dark:border-[#22304A]">
                  <p className="font-semibold text-slate-900 dark:text-white">Speed & LAN Radar</p>
                  <p className="text-slate-500 dark:text-slate-400 mt-1">
                    Throughput probes, persistent history, and UDP 47899 Wi-Fi / Hotspot discovery.
                  </p>
                </div>
                <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#0B1120] border border-slate-100 dark:border-[#22304A]">
                  <p className="font-semibold text-slate-900 dark:text-white">Mobile Anytime Bridge</p>
                  <p className="text-slate-500 dark:text-slate-400 mt-1">
                    Phone trackpad, keyboard push, tab switching, and zero-PIN same-subnet pairing.
                  </p>
                </div>
                <div
                  className={`p-3.5 rounded-lg border ${
                    currentUser.role === 'ADVANCED'
                      ? 'bg-blue-50/70 dark:bg-[#1B2A4A]/50 border-blue-200 dark:border-[#2B7FFF]/40'
                      : 'bg-slate-50 dark:bg-[#0B1120] border-slate-100 dark:border-[#22304A] opacity-70'
                  }`}
                >
                  <p className="font-semibold text-slate-900 dark:text-white">
                    Remote Hub & Audio Studio
                  </p>
                  <p className="text-slate-500 dark:text-slate-400 mt-1">
                    {currentUser.role === 'ADVANCED'
                      ? 'Unlocked: Screen viewer, touch/trackpad, bidirectional files, apps & WAV recorder.'
                      : 'Requires an Advanced Account with verified activation code.'}
                  </p>
                </div>
                <div
                  className={`p-3.5 rounded-lg border ${
                    currentUser.role === 'ADVANCED'
                      ? 'bg-blue-50/70 dark:bg-[#1B2A4A]/50 border-blue-200 dark:border-[#2B7FFF]/40'
                      : 'bg-slate-50 dark:bg-[#0B1120] border-slate-100 dark:border-[#22304A] opacity-70'
                  }`}
                >
                  <p className="font-semibold text-slate-900 dark:text-white">TLS 49152 Host Mode</p>
                  <p className="text-slate-500 dark:text-slate-400 mt-1">
                    {currentUser.role === 'ADVANCED'
                      ? 'Unlocked: Auto-host LAN beacon, QR URI pairing, and desktop screen broadcast.'
                      : 'Requires an Advanced Account with verified activation code.'}
                  </p>
                </div>
              </div>
            </div>
          </section>
        ) : (
          <section className="bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-[#22304A]">
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#0B1120] rounded-lg">
                <button
                  type="button"
                  onClick={() => {
                    setPortalMode('NORMAL');
                    setActivationVerified(false);
                    onClearFeedback();
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                    portalMode === 'NORMAL'
                      ? 'bg-white dark:bg-[#1B253B] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500'
                  }`}
                >
                  Normal Account
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPortalMode('ADVANCED');
                    setActivationVerified(false);
                    onClearFeedback();
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                    portalMode === 'ADVANCED'
                      ? 'bg-white dark:bg-[#1B253B] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500'
                  }`}
                >
                  Advanced Account
                </button>
              </div>

              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#0B1120] rounded-lg">
                <button
                  type="button"
                  onClick={() => {
                    setActionMode('LOGIN');
                    onClearFeedback();
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                    actionMode === 'LOGIN'
                      ? 'bg-white dark:bg-[#1B253B] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActionMode('REGISTER');
                    setActivationVerified(false);
                    onClearFeedback();
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                    actionMode === 'REGISTER'
                      ? 'bg-white dark:bg-[#1B253B] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500'
                  }`}
                >
                  Create Account
                </button>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {portalMode === 'ADVANCED' && actionMode === 'REGISTER' && (
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-blue-600 dark:text-[#38BDF8]" />
                    Advanced Activation Code
                  </label>
                  <input
                    type="password"
                    value={activationCode}
                    onChange={(e) => {
                      setActivationCode(e.target.value);
                      setActivationVerified(false);
                    }}
                    placeholder="Enter activation code"
                    required
                    className="w-full px-3.5 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2B7FFF]"
                  />
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Validated locally via PBKDF2-HMAC-SHA256 before Advanced Remote & Host capabilities unlock.
                  </p>
                </div>
              )}

              {(portalMode === 'NORMAL' ||
                actionMode === 'LOGIN' ||
                (portalMode === 'ADVANCED' && activationVerified)) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Username
                    </label>
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Minimum 3 characters"
                      required
                      minLength={3}
                      className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2B7FFF]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Password
                    </label>
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      required
                      minLength={6}
                      className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2B7FFF]"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={authBusy}
                className="w-full py-2.5 px-4 text-sm font-semibold rounded-lg wl-btn-primary disabled:opacity-50 transition-all whitespace-nowrap shrink-0"
              >
                {authBusy
                  ? 'Working...'
                  : portalMode === 'ADVANCED' && actionMode === 'REGISTER' && !activationVerified
                  ? 'Verify Activation Code'
                  : actionMode === 'LOGIN'
                  ? `Sign In to ${portalMode === 'ADVANCED' ? 'Advanced' : 'Normal'} Account`
                  : `Create ${portalMode === 'ADVANCED' ? 'Advanced' : 'Normal'} Account`}
              </button>
            </form>
          </section>
        )}
      </div>

      {/* Secondary Column: Appearance, Seamless Auto-Connect & Access Tiers */}
      <div className="lg:col-span-5 space-y-5">
        <section className="bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Interface Theme
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Synchronized across Desktop & Mobile views
              </p>
            </div>
            <SlidersHorizontal className="w-4 h-4 text-blue-600 dark:text-[#38BDF8] shrink-0" />
          </div>

          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-[#0B1120] rounded-lg">
            {(['SYSTEM', 'DARK', 'LIGHT'] as ThemePreference[]).map((pref) => (
              <button
                key={pref}
                type="button"
                onClick={() => onSetTheme(pref)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize whitespace-nowrap shrink-0 ${
                  themePreferenceStatus(preferences.themePreference, pref)
                }`}
              >
                {pref.toLowerCase()}
              </button>
            ))}
          </div>
        </section>

        <section className="bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Wi-Fi, Hotspot & LAN Auto-Connect
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Zero-friction pairing when both devices share the same network
              </p>
            </div>
            <Wifi className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          </div>

          <div className="space-y-2.5 text-xs">
            <label className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 dark:border-[#22304A] cursor-pointer">
              <span>
                <span className="block font-medium text-slate-900 dark:text-white">
                  Auto-Host TLS & UDP 47899 Beacon
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                  Keep this desktop discoverable on boot
                </span>
              </span>
              <input
                type="checkbox"
                checked={preferences.autoHostOnLan}
                onChange={(e) => onUpdatePreferences({ autoHostOnLan: e.target.checked })}
                className="w-4 h-4 accent-blue-600 shrink-0"
              />
            </label>

            <label className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 dark:border-[#22304A] cursor-pointer">
              <span>
                <span className="block font-medium text-slate-900 dark:text-white">
                  Auto-Reconnect Trusted LAN Peers
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                  Resume WireProtocol links automatically
                </span>
              </span>
              <input
                type="checkbox"
                checked={preferences.autoReconnectTrusted}
                onChange={(e) => onUpdatePreferences({ autoReconnectTrusted: e.target.checked })}
                className="w-4 h-4 accent-blue-600 shrink-0"
              />
            </label>

            <label className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 dark:border-[#22304A] cursor-pointer">
              <span>
                <span className="block font-medium text-slate-900 dark:text-white">
                  Zero-PIN Same-Subnet Mobile Pairing
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                  Instant link on shared Wi-Fi, Hotspot, or LAN
                </span>
              </span>
              <input
                type="checkbox"
                checked={preferences.autoApproveSameLan}
                onChange={(e) => onUpdatePreferences({ autoApproveSameLan: e.target.checked })}
                className="w-4 h-4 accent-blue-600 shrink-0"
              />
            </label>
          </div>
        </section>

        <section className="bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl p-5 space-y-3">
          <h3 className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Access Tier Matrix
          </h3>
          <div className="divide-y divide-slate-100 dark:divide-[#22304A] text-xs">
            <div className="py-2 flex items-center justify-between gap-2">
              <span className="font-medium text-slate-900 dark:text-white">Guest</span>
              <span className="text-slate-500 dark:text-slate-400">Speed Monitor · LAN Radar · Mobile Control</span>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <span className="font-medium text-slate-900 dark:text-white">Normal</span>
              <span className="text-slate-500 dark:text-slate-400">Guest + Persistent Speed History</span>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <span className="font-medium text-blue-600 dark:text-[#60A5FA]">Advanced</span>
              <span className="text-slate-500 dark:text-slate-400">Normal + Full Remote Hub, Audio & TLS Host</span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

function themePreferenceStatus(active: ThemePreference, candidate: ThemePreference): string {
  return active === candidate
    ? 'bg-white dark:bg-[#1B2735] text-slate-900 dark:text-white shadow-sm'
    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200';
}
