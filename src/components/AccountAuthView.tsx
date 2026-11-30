import {
  Download,
  FolderOpen,
  Keyboard,
  KeyRound,
  LogOut,
  Monitor,
  MousePointer,
  RefreshCw,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  UserCheck,
  Wifi,
} from 'lucide-react';
import React, { useState } from 'react';
import type {
  AuthenticatedUser,
  DesktopCapabilitiesInfo,
  DesktopPreferences,
  ThemePreference,
} from '../types';
import { PageHeaderBanner, PageStatusBanner } from './PageBannerFooter';

interface AccountAuthViewProps {
  currentUser: AuthenticatedUser | null;
  preferences: DesktopPreferences;
  capabilities?: DesktopCapabilitiesInfo | null;
  authBusy: boolean;
  authError: string | null;
  authNotice: string | null;
  isConnected?: boolean;
  isLanReady?: boolean;
  onSetTheme: (theme: ThemePreference) => void;
  onUpdatePreferences: (patch: Partial<DesktopPreferences>) => void;
  onRefreshCapabilities?: () => void;
  onClearFeedback: () => void;
  onLoginNormal: (username: string, password: string) => void;
  onRegisterNormal: (username: string, password: string) => void;
  onValidateActivationCode: (code: string) => Promise<boolean>;
  onRegisterAdvanced: (code: string, username: string, password: string) => void;
  onLoginAdvanced: (username: string, password: string) => void;
  onLogout: () => void;
  onOpenDownloadModal?: () => void;
}

export function AccountAuthView({
  currentUser,
  preferences,
  capabilities = null,
  authBusy,
  authError,
  authNotice,
  isConnected = false,
  isLanReady = true,
  onSetTheme,
  onUpdatePreferences,
  onRefreshCapabilities,
  onClearFeedback,
  onLoginNormal,
  onRegisterNormal,
  onValidateActivationCode,
  onRegisterAdvanced,
  onLoginAdvanced,
  onLogout,
  onOpenDownloadModal,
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
    <div className="slide-enter flex-1 h-full min-h-0 flex flex-col gap-3 overflow-hidden">
      <PageHeaderBanner
        icon={Settings}
        title="Settings & Account"
        subtitle="Manage account tier, theme appearance, Wi-Fi auto-connect policies, and offline desktop bundles"
        rightSlot={
          onOpenDownloadModal ? (
            <button
              type="button"
              onClick={onOpenDownloadModal}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl wl-btn-primary whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Download Desktop App
            </button>
          ) : undefined
        }
      />

      {/* Top Action Toolbar */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {(['SYSTEM', 'DARK', 'LIGHT'] as ThemePreference[]).map((pref) => (
            <button
              key={pref}
              type="button"
              onClick={() => onSetTheme(pref)}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-xl capitalize whitespace-nowrap shrink-0 ${
                preferences.themePreference === pref ? 'wl-btn-contrast' : 'wl-btn-secondary'
              }`}
            >
              {pref.toLowerCase()} Theme
            </button>
          ))}
        </div>

        <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
          {currentUser ? `${currentUser.username} · ${currentUser.role}` : 'Guest Session'}
        </span>
      </div>

      {authError && (
        <div className="shrink-0 p-3 rounded-xl border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-xs font-medium text-red-700 dark:text-red-300">
          {authError}
        </div>
      )}

      {authNotice && (
        <div className="shrink-0 p-3 rounded-xl border border-emerald-300 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-xs font-medium text-emerald-700 dark:text-emerald-300">
          {authNotice}
        </div>
      )}

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch overflow-hidden">
        {/* Left Pane: Account Identity & Capabilities */}
        <div className="lg:col-span-7 h-full min-h-0 flex flex-col gap-3 overflow-y-auto">
          {currentUser ? (
            <section className="wl-pane">
              <div className="wl-pane-header">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-[#132647] text-blue-600 dark:text-[#38BDF8] flex items-center justify-center shrink-0">
                    {currentUser.role === 'ADVANCED' ? (
                      <ShieldCheck className="w-4 h-4" />
                    ) : (
                      <UserCheck className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {currentUser.username}
                    </h2>
                    <p className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                      {currentUser.role === 'ADVANCED' ? 'Advanced Account' : 'Normal Account'} · PBKDF2-HMAC-SHA256
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onLogout}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg wl-btn-secondary whitespace-nowrap shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-[#1A2D4C] text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/60 dark:bg-[#0A1426]/70">
                      <th className="py-2.5 pl-4 pr-2">Module</th>
                      <th className="py-2.5 px-2">Capability</th>
                      <th className="py-2.5 pr-4 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#162742] text-xs">
                    <tr className="hover:bg-slate-50 dark:hover:bg-[#122240]/60">
                      <td className="py-3 pl-4 pr-2 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                        Speed &amp; LAN Radar
                      </td>
                      <td className="py-3 px-2 text-slate-500 dark:text-slate-400">
                        Throughput probes, persistent ledger &amp; UDP 47899 discovery
                      </td>
                      <td className="py-3 pr-4 text-right font-mono text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                        Active
                      </td>
                    </tr>
                    <tr className="hover:bg-slate-50 dark:hover:bg-[#122240]/60">
                      <td className="py-3 pl-4 pr-2 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                        Same-LAN Auto Bridge
                      </td>
                      <td className="py-3 px-2 text-slate-500 dark:text-slate-400">
                        Automatic peer discovery &amp; zero-PIN subnet handshake
                      </td>
                      <td className="py-3 pr-4 text-right font-mono text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                        Active
                      </td>
                    </tr>
                    <tr className="hover:bg-slate-50 dark:hover:bg-[#122240]/60">
                      <td className="py-3 pl-4 pr-2 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                        Remote &amp; File Manager
                      </td>
                      <td className="py-3 px-2 text-slate-500 dark:text-slate-400">
                        Dual-pane file manager, screen viewer, touch/trackpad &amp; WAV audio
                      </td>
                      <td
                        className={`py-3 pr-4 text-right font-mono whitespace-nowrap ${
                          currentUser.role === 'ADVANCED'
                            ? 'text-blue-600 dark:text-[#60A5FA]'
                            : 'text-slate-400'
                        }`}
                      >
                        {currentUser.role === 'ADVANCED' ? 'Unlocked' : 'Locked'}
                      </td>
                    </tr>
                    <tr className="hover:bg-slate-50 dark:hover:bg-[#122240]/60">
                      <td className="py-3 pl-4 pr-2 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                        TLS 49152 Host Mode
                      </td>
                      <td className="py-3 px-2 text-slate-500 dark:text-slate-400">
                        Auto-host beacon, QR URI pairing &amp; screen broadcast
                      </td>
                      <td
                        className={`py-3 pr-4 text-right font-mono whitespace-nowrap ${
                          currentUser.role === 'ADVANCED'
                            ? 'text-blue-600 dark:text-[#60A5FA]'
                            : 'text-slate-400'
                        }`}
                      >
                        {currentUser.role === 'ADVANCED' ? 'Unlocked' : 'Locked'}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="wl-pane-footer">
                <span>Role: {currentUser.role}</span>
                <span>Local Auth Store</span>
              </div>
            </section>
          ) : (
            <section className="wl-pane">
              <div className="wl-pane-header flex-wrap">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setPortalMode('NORMAL');
                      setActivationVerified(false);
                      onClearFeedback();
                    }}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 ${
                      portalMode === 'NORMAL' ? 'wl-btn-contrast' : 'wl-btn-secondary'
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
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 ${
                      portalMode === 'ADVANCED' ? 'wl-btn-contrast' : 'wl-btn-secondary'
                    }`}
                  >
                    Advanced Account
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setActionMode('LOGIN');
                      onClearFeedback();
                    }}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 ${
                      actionMode === 'LOGIN' ? 'wl-btn-primary' : 'wl-btn-secondary'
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
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 ${
                      actionMode === 'REGISTER' ? 'wl-btn-primary' : 'wl-btn-secondary'
                    }`}
                  >
                    Create Account
                  </button>
                </div>
              </div>

              <form onSubmit={handleSubmit} className="p-5 space-y-4">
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
                      className="w-full px-3.5 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-[#1D3254] bg-slate-50 dark:bg-[#081224] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2B82FF]"
                    />
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Validated locally via PBKDF2-HMAC-SHA256 before Advanced Remote &amp; Host capabilities unlock.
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
                        className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#1D3254] bg-slate-50 dark:bg-[#081224] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2B82FF]"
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
                        className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#1D3254] bg-slate-50 dark:bg-[#081224] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2B82FF]"
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full py-2.5 px-4 text-sm font-semibold rounded-xl wl-btn-primary disabled:opacity-50 transition-all whitespace-nowrap shrink-0"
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

              <div className="wl-pane-footer">
                <span>Mode: {portalMode}</span>
                <span>PBKDF2-HMAC-SHA256</span>
              </div>
            </section>
          )}

          {/* PC Access Scope & OS Control Readiness */}
          <section className="wl-pane shrink-0">
            <div className="wl-pane-header">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                  PC Full Access Permissions &amp; OS Drivers
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Control PC files, display capture, OS pointer &amp; keyboard bridges
                </p>
              </div>
              {onRefreshCapabilities && (
                <button
                  type="button"
                  onClick={onRefreshCapabilities}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-lg wl-btn-secondary shrink-0"
                >
                  <RefreshCw className="w-3 h-3" />
                  Probe
                </button>
              )}
            </div>

            <div className="divide-y divide-slate-100 dark:divide-[#162742] text-xs">
              <div className="px-4 py-2.5 space-y-2">
                <div>
                  <span className="block font-medium text-slate-900 dark:text-white">
                    PC File Access Scope
                  </span>
                  <span className="text-slate-500 dark:text-slate-400 block truncate">
                    Choose Full System (/ &amp; drives), PC Home (~), or ~/.wifilink/shared
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ['FULL_SYSTEM', 'Full System (/)'],
                      ['HOME_DIRECTORY', 'Home (~)'],
                      ['SHARED_ONLY', 'Shared Only'],
                    ] as const
                  ).map(([scopeKey, label]) => {
                    const active = (preferences.pcFileAccessScope ?? 'HOME_DIRECTORY') === scopeKey;
                    return (
                      <button
                        key={scopeKey}
                        type="button"
                        onClick={() => onUpdatePreferences({ pcFileAccessScope: scopeKey })}
                        className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap ${
                          active ? 'wl-btn-primary' : 'wl-btn-secondary'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="flex items-center justify-between gap-3 px-4 py-2.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-[#122240]/50">
                <span className="min-w-0">
                  <span className="block font-medium text-slate-900 dark:text-white">
                    OS-Wide Pointer, Click, Scroll &amp; Keyboard Control
                  </span>
                  <span className="text-slate-500 dark:text-slate-400 block truncate">
                    Dispatch authenticated mobile inputs to real OS windows when X11/macOS/Wayland backend is present
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={preferences.osControlEnabled !== false}
                  onChange={(e) => onUpdatePreferences({ osControlEnabled: e.target.checked })}
                  className="w-4 h-4 accent-[#2B82FF] shrink-0"
                />
              </label>
            </div>

            <div className="p-3 grid grid-cols-2 sm:grid-cols-4 gap-2 border-t border-slate-100 dark:border-[#162742] bg-slate-50/50 dark:bg-[#091224]">
              <div className="p-2 rounded-lg border border-slate-200 dark:border-[#1A2D4C] bg-white dark:bg-[#0D182E]">
                <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  <FolderOpen className="w-3.5 h-3.5 text-blue-500" />
                  <span>PC Files</span>
                </div>
                <p className="mt-1 text-xs font-mono font-semibold text-emerald-600 dark:text-emerald-400 truncate">
                  {preferences.pcFileAccessScope === 'FULL_SYSTEM'
                    ? 'Full System (/)'
                    : preferences.pcFileAccessScope === 'SHARED_ONLY'
                    ? 'Shared Only'
                    : 'Home (~)'}
                </p>
              </div>

              <div className="p-2 rounded-lg border border-slate-200 dark:border-[#1A2D4C] bg-white dark:bg-[#0D182E]">
                <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  <Monitor className="w-3.5 h-3.5 text-blue-500" />
                  <span>PC Screen</span>
                </div>
                <p className="mt-1 text-xs font-mono font-semibold text-slate-900 dark:text-white truncate">
                  {capabilities?.screenBackend || 'Browser + Workspace'}
                </p>
              </div>

              <div className="p-2 rounded-lg border border-slate-200 dark:border-[#1A2D4C] bg-white dark:bg-[#0D182E]">
                <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  <MousePointer className="w-3.5 h-3.5 text-blue-500" />
                  <span>PC Pointer</span>
                </div>
                <p
                  className={`mt-1 text-xs font-mono font-semibold truncate ${
                    capabilities?.osPointerAvailable && preferences.osControlEnabled !== false
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {capabilities?.osPointerAvailable && preferences.osControlEnabled !== false
                    ? capabilities.inputBackend || 'OS Cursor Ready'
                    : 'Workspace UI Only'}
                </p>
              </div>

              <div className="p-2 rounded-lg border border-slate-200 dark:border-[#1A2D4C] bg-white dark:bg-[#0D182E]">
                <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  <Keyboard className="w-3.5 h-3.5 text-blue-500" />
                  <span>PC Keyboard</span>
                </div>
                <p
                  className={`mt-1 text-xs font-mono font-semibold truncate ${
                    capabilities?.osKeyboardAvailable && preferences.osControlEnabled !== false
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {capabilities?.osKeyboardAvailable && preferences.osControlEnabled !== false
                    ? capabilities.inputBackend || 'OS Keys Ready'
                    : 'Workspace UI Only'}
                </p>
              </div>
            </div>

            {(capabilities?.pointerError ||
              capabilities?.keyboardError ||
              capabilities?.screenError ||
              (capabilities?.setupHints && capabilities.setupHints.length > 0)) && (
              <div className="px-3 pb-3 pt-1 bg-slate-50/50 dark:bg-[#091224] space-y-1 text-[11px] text-amber-700 dark:text-amber-300">
                {capabilities.pointerError && <p>Pointer: {capabilities.pointerError}</p>}
                {capabilities.keyboardError && capabilities.keyboardError !== capabilities.pointerError && (
                  <p>Keyboard: {capabilities.keyboardError}</p>
                )}
                {capabilities.screenError && <p>Screen: {capabilities.screenError}</p>}
                {capabilities.setupHints?.map((hint) => (
                  <p key={hint} className="font-mono text-[10px] text-slate-600 dark:text-slate-300">
                    Hint: {hint}
                  </p>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right Pane Column: Theme, LAN Auto-Connect, Desktop Bundle & Tier Matrix */}
        <div className="lg:col-span-5 h-full min-h-0 flex flex-col gap-3 overflow-y-auto">
          <section className="wl-pane shrink-0">
            <div className="wl-pane-header">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                  Interface Theme
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Appearance mode across all panes
                </p>
              </div>
              <SlidersHorizontal className="w-4 h-4 text-blue-600 dark:text-[#38BDF8] shrink-0" />
            </div>

            <div className="p-3 grid grid-cols-3 gap-2">
              {(['SYSTEM', 'DARK', 'LIGHT'] as ThemePreference[]).map((pref) => (
                <button
                  key={pref}
                  type="button"
                  onClick={() => onSetTheme(pref)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-xl capitalize whitespace-nowrap shrink-0 ${
                    preferences.themePreference === pref ? 'wl-btn-primary' : 'wl-btn-secondary'
                  }`}
                >
                  {pref.toLowerCase()}
                </button>
              ))}
            </div>
          </section>

          <section className="wl-pane shrink-0">
            <div className="wl-pane-header">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                  Wi-Fi, Hotspot &amp; LAN Auto-Connect
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Zero-friction pairing on shared local networks
                </p>
              </div>
              <Wifi className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            </div>

            <div className="divide-y divide-slate-100 dark:divide-[#162742] text-xs">
              <label className="flex items-center justify-between gap-3 px-4 py-2.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-[#122240]/50">
                <span>
                  <span className="block font-medium text-slate-900 dark:text-white">
                    Auto-Host TLS &amp; UDP 47899 Beacon
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    Keep this desktop discoverable on boot
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={preferences.autoHostOnLan}
                  onChange={(e) => onUpdatePreferences({ autoHostOnLan: e.target.checked })}
                  className="w-4 h-4 accent-[#2B82FF] shrink-0"
                />
              </label>

              <label className="flex items-center justify-between gap-3 px-4 py-2.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-[#122240]/50">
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
                  className="w-4 h-4 accent-[#2B82FF] shrink-0"
                />
              </label>

              <label className="flex items-center justify-between gap-3 px-4 py-2.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-[#122240]/50">
                <span>
                  <span className="block font-medium text-slate-900 dark:text-white">
                    Zero-PIN Same-Subnet Pairing
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    Instant link on shared Wi-Fi, Hotspot, or LAN
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={preferences.autoApproveSameLan}
                  onChange={(e) => onUpdatePreferences({ autoApproveSameLan: e.target.checked })}
                  className="w-4 h-4 accent-[#2B82FF] shrink-0"
                />
              </label>
            </div>
          </section>

          {onOpenDownloadModal && (
            <section className="wl-pane shrink-0">
              <div className="wl-pane-header">
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    Desktop App Installer
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Standalone bundles for Linux, Windows &amp; macOS
                  </p>
                </div>
                <Download className="w-4 h-4 text-blue-600 dark:text-[#38BDF8] shrink-0" />
              </div>
              <div className="p-4 flex items-center justify-between gap-3">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Install or launch offline on your computer.
                </span>
                <button
                  type="button"
                  onClick={onOpenDownloadModal}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl wl-btn-secondary whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  Open Downloads
                </button>
              </div>
            </section>
          )}

          <section className="wl-pane">
            <div className="wl-pane-header">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Access Tier Matrix
              </h3>
            </div>
            <table className="w-full text-left border-collapse text-xs">
              <tbody className="divide-y divide-slate-100 dark:divide-[#162742]">
                <tr>
                  <td className="py-2.5 pl-4 pr-2 font-semibold text-blue-600 dark:text-[#60A5FA]">
                    Desktop Workspace
                  </td>
                  <td className="py-2.5 pr-4 text-right text-slate-500 dark:text-slate-400">
                    Full Remote Hub, Display Share &amp; TLS Host
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 pl-4 pr-2 font-medium text-slate-900 dark:text-white">Normal</td>
                  <td className="py-2.5 pr-4 text-right text-slate-500 dark:text-slate-400">
                    Speed Monitor &amp; LAN Radar Only
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 pl-4 pr-2 font-semibold text-blue-600 dark:text-[#60A5FA]">
                    Advanced
                  </td>
                  <td className="py-2.5 pr-4 text-right text-slate-500 dark:text-slate-400">
                    Full Remote Hub + Authenticated Cloud Profile
                  </td>
                </tr>
              </tbody>
            </table>
          </section>
        </div>
      </div>

      <PageStatusBanner
        headline="Settings & authentication synchronized."
        description="Preferences are persisted locally in ~/.wifilink and apply immediately across all devices."
        isConnected={isConnected}
        isLanReady={isLanReady}
      />
    </div>
  );
}
