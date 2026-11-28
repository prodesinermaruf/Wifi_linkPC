import {
  Cast,
  Check,
  Copy,
  Crown,
  Download,
  Folder,
  Gauge,
  Globe,
  History,
  Home,
  LayoutGrid,
  Link2,
  Menu,
  Mic,
  MonitorSmartphone,
  Moon,
  QrCode,
  Settings,
  Shield,
  Smartphone,
  Sun,
  UserCircle2,
  Wifi,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { AccountAuthView } from './components/AccountAuthView';
import { DesktopDownloadModal } from './components/DesktopDownloadModal';
import { HostView } from './components/HostView';
import { MobileAnytimeControlView } from './components/MobileAnytimeControlView';
import { MobileRemoteControllerView } from './components/MobileRemoteControllerView';
import { NetworkInfoView } from './components/NetworkInfoView';
import { RemoteDashboardView, type RemoteSubTab } from './components/RemoteDashboardView';
import { RemoteViewerModal } from './components/RemoteViewerModal';
import { SpeedDashboardView } from './components/SpeedDashboardView';
import { SpeedHistoryView } from './components/SpeedHistoryView';
import { useWiFiLinkApp } from './hooks/useWiFiLinkApp';
import type { AccountRole, DiscoveredPeer, TrustDurationKey } from './types';

type AppRoute =
  | 'remote'
  | 'speed'
  | 'history'
  | 'network'
  | 'mobile-control'
  | 'host'
  | 'account';

interface NavTab {
  id: AppRoute;
  label: string;
  icon: typeof Gauge;
}

export default function App() {
  const app = useWiFiLinkApp();
  const [mobileMode, setMobileMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('mobile') === '1';
  });
  const [activeRoute, setActiveRoute] = useState<AppRoute>('remote');
  const [remoteSubTab, setRemoteSubTab] = useState<RemoteSubTab>('devices');
  const [requestedRemoteModal, setRequestedRemoteModal] = useState<'qr' | 'manual' | null>(null);
  const [downloadModalOpen, setDownloadModalOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [viewerOpen, setViewerOpen] = useState<{ open: boolean; viewOnly: boolean }>({
    open: false,
    viewOnly: false,
  });
  const [copiedField, setCopiedField] = useState<'ip' | 'port' | null>(null);

  const [remoteCursor, setRemoteCursor] = useState<{
    xNorm: number;
    yNorm: number;
    label: string;
    clicking: boolean;
    visible: boolean;
  }>({ xNorm: 0.5, yNorm: 0.5, label: 'Mobile', clicking: false, visible: false });

  const [incomingToast, setIncomingToast] = useState<{
    title: string;
    body: string;
  } | null>(null);
  const [copiedToast, setCopiedToast] = useState(false);

  const role: AccountRole = app.currentUser?.role || 'LOGGED_OUT';

  // Route guard matching MainActivity.kt (falls back to Speed for non-Advanced accounts)
  useEffect(() => {
    if (app.loading) return;
    if (
      (activeRoute === 'remote' || activeRoute === 'host') &&
      role !== 'ADVANCED'
    ) {
      setActiveRoute('speed');
      setViewerOpen({ open: false, viewOnly: false });
    } else if (activeRoute === 'history' && role === 'LOGGED_OUT') {
      setActiveRoute('speed');
    }
  }, [activeRoute, app.loading, role]);

  // Execute incoming commands from paired Anytime Mobile controllers
  useEffect(() => {
    const cmd = app.incomingMobileCommand;
    if (!cmd || mobileMode) return;

    const from = cmd.fromDevice || 'Mobile';

    if (cmd.kind === 'cursor_move') {
      setRemoteCursor((prev) => ({
        ...prev,
        xNorm: cmd.xNorm,
        yNorm: cmd.yNorm,
        label: from,
        visible: true,
      }));
      const t = window.setTimeout(() => {
        setRemoteCursor((prev) => ({ ...prev, visible: false }));
      }, 3500);
      return () => window.clearTimeout(t);
    }

    if (cmd.kind === 'cursor_click') {
      setRemoteCursor({
        xNorm: cmd.xNorm,
        yNorm: cmd.yNorm,
        label: from,
        clicking: true,
        visible: true,
      });
      if (cmd.button === 'left') {
        const px = Math.round(cmd.xNorm * window.innerWidth);
        const py = Math.round(cmd.yNorm * window.innerHeight);
        const el = document.elementFromPoint(px, py);
        if (el instanceof HTMLElement) {
          el.click();
        }
      }
      const t = window.setTimeout(() => {
        setRemoteCursor((prev) => ({ ...prev, clicking: false }));
      }, 280);
      return () => window.clearTimeout(t);
    }

    if (cmd.kind === 'scroll') {
      window.scrollBy({ top: cmd.deltaY, behavior: 'smooth' });
      return;
    }

    if (cmd.kind === 'switch_tab') {
      if ((cmd.tab === 'remote' || cmd.tab === 'host') && role !== 'ADVANCED') {
        setActiveRoute('account');
        setIncomingToast({
          title: `${from} requested ${cmd.tab.toUpperCase()}`,
          body: 'Sign in with an Advanced Account to unlock Remote & Host modes.',
        });
      } else if (cmd.tab === 'history' && role === 'LOGGED_OUT') {
        setActiveRoute('account');
      } else {
        setActiveRoute(cmd.tab);
      }
      return;
    }

    if (cmd.kind === 'run_speed_test') {
      setActiveRoute('speed');
      app.runSpeedTest();
      return;
    }

    if (cmd.kind === 'clipboard_push' || cmd.kind === 'key_text') {
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(cmd.text).catch(() => {});
      }
      const activeEl = document.activeElement;
      if (
        cmd.kind === 'key_text' &&
        (activeEl instanceof HTMLInputElement || activeEl instanceof HTMLTextAreaElement)
      ) {
        const nextVal = `${activeEl.value}${cmd.text}`;
        const proto =
          activeEl instanceof HTMLTextAreaElement
            ? HTMLTextAreaElement.prototype
            : HTMLInputElement.prototype;
        const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
        setter?.call(activeEl, nextVal);
        activeEl.dispatchEvent(new Event('input', { bubbles: true }));
      }
      setIncomingToast({
        title: cmd.kind === 'clipboard_push' ? `Clipboard from ${from}` : `Typed by ${from}`,
        body: cmd.text,
      });
      return;
    }

    if (cmd.kind === 'special_key') {
      const activeEl = document.activeElement;
      if (cmd.key === 'ESCAPE') {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        return;
      }
      if (activeEl instanceof HTMLInputElement || activeEl instanceof HTMLTextAreaElement) {
        const proto =
          activeEl instanceof HTMLTextAreaElement
            ? HTMLTextAreaElement.prototype
            : HTMLInputElement.prototype;
        const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
        if (cmd.key === 'BACKSPACE') {
          setter?.call(activeEl, activeEl.value.slice(0, -1));
          activeEl.dispatchEvent(new Event('input', { bubbles: true }));
        } else if (cmd.key === 'SPACE') {
          setter?.call(activeEl, `${activeEl.value} `);
          activeEl.dispatchEvent(new Event('input', { bubbles: true }));
        } else if (cmd.key === 'ENTER') {
          if (activeEl instanceof HTMLTextAreaElement) {
            setter?.call(activeEl, `${activeEl.value}\n`);
            activeEl.dispatchEvent(new Event('input', { bubbles: true }));
          } else {
            activeEl.form?.requestSubmit();
          }
        }
      }
      if (cmd.key === 'TAB') {
        const focusables = Array.from(
          document.querySelectorAll<HTMLElement>(
            'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href]'
          )
        );
        const idx = activeEl instanceof HTMLElement ? focusables.indexOf(activeEl) : -1;
        focusables[(idx + 1) % Math.max(1, focusables.length)]?.focus();
      }
    }
  }, [app.incomingMobileCommand, app.runSpeedTest, mobileMode, role]);

  // Sync live desktop tab & speed status to attached mobile controllers
  useEffect(() => {
    if (mobileMode || app.anytimeMobile.connectedMobiles.length === 0) return;
    app.syncDesktopStateToMobiles({
      activeRoute,
      liveSpeedState: app.liveSpeedState,
    });
  }, [
    activeRoute,
    app.anytimeMobile.connectedMobiles.length,
    app.liveSpeedState,
    app.syncDesktopStateToMobiles,
    mobileMode,
  ]);

  const handleQuickConnectPeer = (peer: DiscoveredPeer, duration: TrustDurationKey) => {
    if (role !== 'ADVANCED') {
      setActiveRoute('account');
      setIncomingToast({
        title: `Connect to ${peer.deviceName}`,
        body: 'Sign in with an Advanced Account to initiate encrypted TLS remote sessions.',
      });
      return;
    }
    app.connectManualPeer({
      peerId: peer.peerId,
      deviceName: peer.deviceName,
      platform: peer.platform,
      host: peer.host,
      port: peer.port,
      durationKey: duration,
    });
    setActiveRoute('remote');
  };

  const copySidebarValue = async (text: string, field: 'ip' | 'port') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      window.setTimeout(() => setCopiedField(null), 1400);
    } catch {
      // ignore
    }
  };

  if (mobileMode) {
    return (
      <MobileRemoteControllerView
        onExitMobileMode={() => {
          setMobileMode(false);
          const url = new URL(window.location.href);
          url.searchParams.delete('mobile');
          url.searchParams.delete('pin');
          window.history.replaceState({}, '', url.pathname + url.search);
        }}
      />
    );
  }

  const navTabs: NavTab[] =
    role === 'LOGGED_OUT'
      ? [
          { id: 'speed', label: 'Speed', icon: Gauge },
          { id: 'network', label: 'Network', icon: Globe },
          { id: 'mobile-control', label: 'Mobile Control', icon: Smartphone },
          { id: 'account', label: 'Account', icon: UserCircle2 },
        ]
      : role === 'NORMAL'
      ? [
          { id: 'speed', label: 'Speed', icon: Gauge },
          { id: 'history', label: 'History', icon: History },
          { id: 'network', label: 'Network', icon: Globe },
          { id: 'mobile-control', label: 'Mobile Control', icon: Smartphone },
          { id: 'account', label: 'Account', icon: UserCircle2 },
        ]
      : [
          { id: 'remote', label: 'Remote', icon: MonitorSmartphone },
          { id: 'speed', label: 'Speed', icon: Gauge },
          { id: 'history', label: 'History', icon: History },
          { id: 'network', label: 'Network', icon: Globe },
          { id: 'mobile-control', label: 'Mobile Control', icon: Smartphone },
          { id: 'host', label: 'Host', icon: Cast },
          { id: 'account', label: 'Account', icon: UserCircle2 },
        ];

  const currentTab = navTabs.find((t) => t.id === activeRoute) || navTabs[0];
  const remoteSubTabLabels: Record<RemoteSubTab, string> = {
    devices: 'Remote',
    files: 'File Manager',
    audio: 'Audio & Recorder',
    controls: 'Apps, Screen Time & Settings',
    trusted: 'Trusted & History',
  };
  const headerBreadcrumbLabel =
    activeRoute === 'remote' ? remoteSubTabLabels[remoteSubTab] : currentTab.label;

  const isDarkTheme =
    app.preferences.themePreference === 'DARK' ||
    (app.preferences.themePreference === 'SYSTEM' &&
      window.matchMedia?.('(prefers-color-scheme: dark)').matches);

  const userSpeedHistory = app.currentUser
    ? app.speedHistory.filter((s) => s.username === app.currentUser?.username)
    : [];

  const isLiveConnected =
    app.remoteState.status === 'CONNECTED' ||
    app.hostState.discoverable ||
    app.anytimeMobile.connectedMobiles.length > 0;

  const remoteSidebarItems: { id: RemoteSubTab; label: string; icon: typeof Folder }[] = [
    { id: 'devices', label: 'Remote', icon: MonitorSmartphone },
    { id: 'files', label: 'File Manager', icon: Folder },
    { id: 'audio', label: 'Audio & Recorder', icon: Mic },
    { id: 'controls', label: 'Apps, Screen Time & Settings', icon: LayoutGrid },
    { id: 'trusted', label: 'Trusted & History', icon: Shield },
  ];

  const sidebarContent = (
    <div className="flex flex-col h-full justify-between p-4 select-none overflow-hidden">
      {/* Brand Lockup */}
      <div className="shrink-0">
        <div className="px-2 pt-1 pb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#2B7FFF]/20 to-[#1A63E8]/10 border border-blue-500/25 text-blue-600 dark:text-[#38BDF8] flex items-center justify-center shrink-0">
              <Wifi className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <span className="block text-base font-bold tracking-tight text-slate-900 dark:text-white leading-tight whitespace-nowrap shrink-0">
                WiFiLink
              </span>
              <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 leading-tight">
                Remote Access
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-[#1B253B]"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Scrollable Middle Navigation + Quick Connect + Telemetry */}
      <div className="flex-1 overflow-y-auto pr-0.5 space-y-3.5 min-h-0">
        {role === 'ADVANCED' ? (
          <>
            {/* Primary Remote Access Navigation matching visual reference */}
            <nav className="space-y-1" aria-label="Remote workspace navigation">
              {remoteSidebarItems.map((item) => {
                const Icon = item.icon;
                const active = activeRoute === 'remote' && remoteSubTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveRoute('remote');
                      setRemoteSubTab(item.id);
                      setSidebarOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-medium transition-all text-left ${
                      active
                        ? 'wl-btn-primary'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#182238] hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="leading-snug truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>

            {/* Quick Pair & Manual IP triggers */}
            <div className="pt-2 border-t border-slate-200/70 dark:border-[#1E293B] space-y-1">
              <button
                type="button"
                onClick={() => {
                  setActiveRoute('remote');
                  setRequestedRemoteModal('qr');
                  setSidebarOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#182238] whitespace-nowrap shrink-0"
              >
                <QrCode className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                Pair QR URI
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveRoute('remote');
                  setRequestedRemoteModal('manual');
                  setSidebarOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#182238] whitespace-nowrap shrink-0"
              >
                <Link2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                Manual IP Connect
              </button>
            </div>

            {/* Utility Routes (Speed, History, Network, Mobile Control, Host) */}
            <div className="pt-2 border-t border-slate-200/70 dark:border-[#1E293B] space-y-0.5">
              {navTabs
                .filter((t) => t.id !== 'remote' && t.id !== 'account')
                .map((tab) => {
                  const Icon = tab.icon;
                  const active = activeRoute === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setActiveRoute(tab.id);
                        setSidebarOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap shrink-0 ${
                        active
                          ? 'wl-btn-primary'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#182238] hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span>{tab.label}</span>
                      </span>
                      {tab.id === 'mobile-control' &&
                        app.anytimeMobile.connectedMobiles.length > 0 && (
                          <span
                            className={`text-[11px] font-mono tabular-nums ${
                              active ? 'text-white/90' : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            {app.anytimeMobile.connectedMobiles.length}
                          </span>
                        )}
                      {tab.id === 'network' && app.discoveredPeers.length > 0 && (
                        <span
                          className={`text-[11px] font-mono tabular-nums ${
                            active ? 'text-white/90' : 'text-blue-600 dark:text-[#60A5FA]'
                          }`}
                        >
                          {app.discoveredPeers.length}
                        </span>
                      )}
                    </button>
                  );
                })}
            </div>
          </>
        ) : (
          <nav className="space-y-1" aria-label="Primary navigation">
            {navTabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeRoute === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveRoute(tab.id);
                    setSidebarOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all whitespace-nowrap shrink-0 ${
                    active
                      ? 'wl-btn-primary'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#182238] hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{tab.label}</span>
                  </span>
                </button>
              );
            })}
          </nav>
        )}

        {/* Sidebar Telemetry Panel */}
        <div className="rounded-xl p-3 bg-slate-50 dark:bg-[#141D2F] border border-slate-200/80 dark:border-[#22304A] space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200/70 dark:border-[#22304A]">
            <span className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
              <span
                className={`w-2 h-2 rounded-full ${
                  isLiveConnected ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
              <span className={isLiveConnected ? 'text-emerald-700 dark:text-emerald-400' : ''}>
                {isLiveConnected ? 'Connected' : 'Standby'}
              </span>
            </span>
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-blue-600/15 text-blue-700 dark:bg-[#2563EB]/25 dark:text-[#60A5FA]">
              <Crown className="w-2.5 h-2.5 text-amber-500 shrink-0" />
              {role === 'ADVANCED'
                ? 'Advanced'
                : role === 'NORMAL'
                ? 'Normal'
                : 'Guest'}
            </span>
          </div>

          <div className="space-y-0.5">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
              Local LAN IP
            </span>
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums truncate">
                {app.localIpv4}
              </span>
              <button
                type="button"
                onClick={() => copySidebarValue(app.localIpv4, 'ip')}
                className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white"
                aria-label="Copy Local LAN IP"
              >
                {copiedField === 'ip' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200/70 dark:border-[#22304A]">
            <span className="text-slate-500 dark:text-slate-400">TLS Port</span>
            <div className="flex items-center gap-1.5">
              <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {app.hostState.discoverable ? app.hostState.port || 49152 : 'Offline'}
              </span>
              {app.hostState.discoverable && (
                <button
                  type="button"
                  onClick={() => copySidebarValue(String(app.hostState.port || 49152), 'port')}
                  className="p-0.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white"
                  aria-label="Copy Host TLS Port"
                >
                  {copiedField === 'port' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Download, Settings & Dark Mode Toggle */}
      <div className="shrink-0 pt-3 mt-2 border-t border-slate-200 dark:border-[#1E293B] space-y-1">
        <button
          type="button"
          onClick={() => {
            setDownloadModalOpen(true);
            setSidebarOpen(false);
          }}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-blue-600 dark:text-[#38BDF8] hover:bg-blue-50 dark:hover:bg-[#182238] whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4 shrink-0" />
          Download Desktop App
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveRoute('account');
            setSidebarOpen(false);
          }}
          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 ${
            activeRoute === 'account'
              ? 'wl-btn-primary'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#182238]'
          }`}
        >
          <Settings className={`w-4 h-4 ${activeRoute === 'account' ? 'text-white' : 'text-slate-400'}`} />
          Settings & Account
        </button>

        <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300">
          <span className="flex items-center gap-2.5">
            {isDarkTheme ? (
              <Moon className="w-4 h-4 text-slate-400" />
            ) : (
              <Sun className="w-4 h-4 text-amber-500" />
            )}
            Dark Mode
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={isDarkTheme}
            aria-label="Toggle Dark Mode"
            onClick={() =>
              app.updatePreferences({ themePreference: isDarkTheme ? 'LIGHT' : 'DARK' })
            }
            className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
              isDarkTheme ? 'bg-[#2B7FFF]' : 'bg-slate-300'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition duration-200 ${
                isDarkTheme ? 'translate-x-4' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F3F6FB] dark:bg-[#0B1120] wl-ambient-bg text-[#0F172A] dark:text-[#F1F5F9] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[250px] shrink-0 bg-white dark:bg-[#0F1624] border-r border-slate-200 dark:border-[#1E293B]">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 lg:hidden bg-slate-950/60"
          onClick={() => setSidebarOpen(false)}
        >
          <aside
            className="w-[250px] h-full bg-white dark:bg-[#0F1624] border-r border-slate-200 dark:border-[#1E293B]"
            onClick={(e) => e.stopPropagation()}
          >
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 bg-white/90 dark:bg-[#0F1624]/90 backdrop-blur-md border-b border-slate-200 dark:border-[#1E293B] px-6 py-3.5 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#182238]"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveRoute(role === 'ADVANCED' ? 'remote' : 'speed');
                setRemoteSubTab('devices');
              }}
              className="p-1.5 rounded-lg text-blue-600 dark:text-[#38BDF8] hover:bg-slate-100 dark:hover:bg-[#182238] shrink-0"
              aria-label="Home"
            >
              <Home className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 whitespace-nowrap shrink-0">WiFiLink</span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                /
              </span>
              <h1 className="font-semibold text-slate-900 dark:text-white truncate">
                {headerBreadcrumbLabel}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setActiveRoute('network')}
              className="hidden md:inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-100 dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-[#1B263B] whitespace-nowrap shrink-0"
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  isLiveConnected ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
              <span className={isLiveConnected ? 'text-emerald-700 dark:text-emerald-400' : ''}>
                {isLiveConnected ? 'Connected' : 'Standby'}
              </span>
              <Wifi className="w-3.5 h-3.5 text-blue-600 dark:text-[#38BDF8]" />
            </button>

            <button
              type="button"
              onClick={() => setActiveRoute('mobile-control')}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1B263B] whitespace-nowrap shrink-0"
            >
              <Smartphone className="w-3.5 h-3.5 text-blue-600 dark:text-[#60A5FA]" />
              {app.anytimeMobile.connectedMobiles.length > 0
                ? `${app.anytimeMobile.connectedMobiles.length} Phone Linked`
                : 'Pair Phone'}
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveRoute('speed');
                app.runSpeedTest();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg wl-btn-primary transition-all whitespace-nowrap shrink-0"
            >
              <Gauge className="w-3.5 h-3.5" />
              Run Speed Test
            </button>
          </div>
        </header>

        <main className="flex-1 p-6 max-w-6xl w-full mx-auto">
          {app.loading ? (
            <div className="space-y-4">
              <div className="h-24 rounded-xl bg-slate-200/70 dark:bg-[#141D2F] animate-pulse" />
              <div className="h-64 rounded-xl bg-slate-200/70 dark:bg-[#141D2F] animate-pulse" />
            </div>
          ) : (
            <>
              {activeRoute === 'speed' && (
                <SpeedDashboardView
                  currentUser={app.currentUser}
                  diagnostics={app.networkDiagnostics}
                  speedState={app.liveSpeedState}
                  endpointMode={app.speedEndpointMode}
                  recentHistory={userSpeedHistory}
                  onSelectEndpoint={app.setSpeedEndpointMode}
                  onRunSpeedTest={() => app.runSpeedTest()}
                  onRetryLocalSpeed={() => app.runSpeedTest('local')}
                  onCancelSpeedTest={app.cancelSpeedTest}
                  onOpenAccount={() => setActiveRoute('account')}
                  onOpenHistory={() => setActiveRoute('history')}
                />
              )}

              {activeRoute === 'history' && role !== 'LOGGED_OUT' && (
                <SpeedHistoryView
                  records={userSpeedHistory}
                  onDeleteRecord={app.deleteSpeedRecord}
                  onClearAll={app.clearSpeedHistory}
                />
              )}

              {activeRoute === 'network' && (
                <NetworkInfoView
                  diagnostics={app.networkDiagnostics}
                  loading={app.networkLoading}
                  discoveredPeers={app.discoveredPeers}
                  lanScanning={app.lanScanning}
                  defaultTrustDuration={app.preferences.defaultTrustDuration}
                  onRefresh={app.refreshNetwork}
                  onRescanLan={app.rescanLan}
                  onQuickConnectPeer={handleQuickConnectPeer}
                  onProbePeer={app.probeNetworkPeer}
                />
              )}

              {activeRoute === 'mobile-control' && (
                <MobileAnytimeControlView
                  deviceName={app.preferences.deviceName}
                  localIpv4={app.localIpv4}
                  anytimeMobile={app.anytimeMobile}
                  mobileCommandHistory={app.mobileCommandHistory}
                  onToggleAnytime={app.toggleAnytimeMobile}
                  onRotatePin={app.rotateAnytimePin}
                  onRevokeToken={app.revokeMobileToken}
                  onSendScreenFrame={app.sendHostScreenFrame}
                  onOpenMobilePreview={() => setMobileMode(true)}
                />
              )}

              {activeRoute === 'remote' && role === 'ADVANCED' && (
                <RemoteDashboardView
                  activeSubTab={remoteSubTab}
                  onChangeSubTab={setRemoteSubTab}
                  requestedModal={requestedRemoteModal}
                  onClearRequestedModal={() => setRequestedRemoteModal(null)}
                  preferences={app.preferences}
                  discoveredPeers={app.discoveredPeers}
                  lanScanning={app.lanScanning}
                  trustedPeers={app.trustedPeers}
                  connectionHistory={app.connectionHistory}
                  remoteState={app.remoteState}
                  hostDiscoverable={app.hostState.discoverable}
                  hostPort={app.hostState.port}
                  localFiles={app.localFiles}
                  localPath={app.localPath}
                  remoteFiles={app.remoteFiles}
                  remotePath={app.remotePath}
                  filePreview={app.filePreview}
                  remoteFilePreview={app.remoteFilePreview}
                  installedApps={app.installedApps}
                  screenTimePolicy={app.screenTimePolicy}
                  recordings={app.recordings}
                  audioState={app.audioState}
                  protocolLogs={app.protocolLogs}
                  onRescanLan={app.rescanLan}
                  onAutoConnectLan={app.triggerAutoConnectLan}
                  onConnectManual={app.connectManualPeer}
                  onConnectQrUri={app.connectQrUri}
                  onSubmitPin={app.submitPairingPin}
                  onDisconnect={app.disconnectRemote}
                  onOpenViewer={(viewOnly) => setViewerOpen({ open: true, viewOnly })}
                  onOpenMobileBridge={() => setActiveRoute('mobile-control')}
                  onOpenHostMode={() => setActiveRoute('host')}
                  onUpdatePeerDuration={app.updatePeerTrustDuration}
                  onRevokePeer={app.revokePeer}
                  onDeleteTrustedPeer={app.deleteTrustedPeer}
                  onClearConnectionHistory={app.clearConnectionHistory}
                  onUpdatePreferences={app.updatePreferences}
                  onRefreshFiles={app.refreshLocalFiles}
                  onCreateFolder={app.createLocalFolder}
                  onCreateNote={app.createLocalNote}
                  onUploadFiles={app.uploadLocalFiles}
                  onRenameFile={app.renameLocalFile}
                  onBatchDeleteFiles={app.batchDeleteLocalFiles}
                  onDeleteFile={app.deleteLocalFile}
                  onPreviewFile={app.previewLocalFile}
                  onDismissPreview={() => app.setFilePreview(null)}
                  onRefreshRemoteFiles={app.refreshRemoteFiles}
                  onCreateRemoteFolder={app.createRemoteFolder}
                  onRenameRemoteFile={app.renameRemoteFile}
                  onPreviewRemoteFile={app.previewRemoteFile}
                  onDismissRemotePreview={() => app.setRemoteFilePreview(null)}
                  onDeleteRemoteFile={app.deleteRemoteFile}
                  onDownloadRemoteFile={app.downloadRemoteFile}
                  onPushLocalFileToRemote={app.pushLocalFileToRemote}
                  onToggleRemoteAudio={app.toggleRemoteAudio}
                  onSetAudioMuted={app.setAudioMuted}
                  onRefreshRecordings={app.refreshRecordings}
                  onUploadRecording={app.uploadRecordingBlob}
                  onDeleteRecording={app.deleteRecording}
                  onSaveScreenTime={app.saveScreenTimePolicy}
                  onSendControl={app.sendRemoteControl}
                  onSendSystemAction={app.sendSystemAction}
                  onProbePeer={app.probeNetworkPeer}
                  onClearProtocolLogs={app.clearProtocolLogs}
                />
              )}

              {activeRoute === 'host' && role === 'ADVANCED' && (
                <HostView
                  identity={app.identity}
                  localIpv4={app.localIpv4}
                  deviceName={app.preferences.deviceName}
                  defaultTrustDuration={app.preferences.defaultTrustDuration}
                  autoHostOnLan={app.preferences.autoHostOnLan}
                  hostState={app.hostState}
                  onToggleDiscoverable={app.toggleHostDiscoverable}
                  onToggleAutoHost={(autoHostOnLan) =>
                    app.updatePreferences({ autoHostOnLan })
                  }
                  onRotatePin={app.rotateHostPin}
                  onApprovePairing={app.approveHostPairing}
                  onDenyPairing={app.denyHostPairing}
                  onSetScreenSharing={app.setHostScreenSharing}
                  onEmergencyStop={app.emergencyStopHost}
                  onSendScreenFrame={app.sendHostScreenFrame}
                />
              )}

              {activeRoute === 'account' && (
                <AccountAuthView
                  currentUser={app.currentUser}
                  preferences={app.preferences}
                  authBusy={app.authBusy}
                  authError={app.authError}
                  authNotice={app.authNotice}
                  onSetTheme={(theme) => app.updatePreferences({ themePreference: theme })}
                  onUpdatePreferences={app.updatePreferences}
                  onClearFeedback={app.clearAuthFeedback}
                  onLoginNormal={app.loginNormal}
                  onRegisterNormal={app.registerNormal}
                  onValidateActivationCode={app.validateActivationCode}
                  onRegisterAdvanced={app.registerAdvanced}
                  onLoginAdvanced={app.loginAdvanced}
                  onLogout={app.logout}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Live Remote Mobile Pointer Cursor Overlay */}
      {remoteCursor.visible && (
        <div
          className="fixed pointer-events-none z-50 transition-transform duration-75"
          style={{
            left: `${remoteCursor.xNorm * 100}%`,
            top: `${remoteCursor.yNorm * 100}%`,
            transform: 'translate(-4px, -4px)',
          }}
        >
          <div className="relative flex items-start gap-1.5">
            <span
              className={`block w-4 h-4 rounded-full border-2 border-white shadow-md ${
                remoteCursor.clicking
                  ? 'bg-emerald-400 scale-125'
                  : 'bg-[#2B7FFF]'
              } transition-transform`}
            />
            <span className="px-2 py-0.5 rounded bg-slate-900/90 text-white text-[11px] font-medium shadow whitespace-nowrap">
              {remoteCursor.label}
            </span>
          </div>
        </div>
      )}

      {/* Bottom-Right Notification Stack (App Toasts & Mobile Clipboard Push) */}
      {(app.appToast || incomingToast) && (
        <div className="fixed bottom-5 right-5 z-40 max-w-sm w-full space-y-2.5">
          {app.appToast && (
            <div
              role="status"
              className={`bg-white dark:bg-[#141D2F] border rounded-xl shadow-lg p-3.5 flex items-start justify-between gap-3 ${
                app.appToast.kind === 'error'
                  ? 'border-red-300 dark:border-red-700'
                  : app.appToast.kind === 'success'
                  ? 'border-emerald-300 dark:border-emerald-700'
                  : 'border-slate-200 dark:border-[#22304A]'
              }`}
            >
              <div className="min-w-0">
                <p
                  className={`text-xs font-semibold ${
                    app.appToast.kind === 'error'
                      ? 'text-red-600 dark:text-red-400'
                      : app.appToast.kind === 'success'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-blue-600 dark:text-[#60A5FA]'
                  }`}
                >
                  {app.appToast.title}
                </p>
                {app.appToast.detail && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 truncate">
                    {app.appToast.detail}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={app.dismissToast}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 shrink-0"
                aria-label="Dismiss status notification"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {incomingToast && (
            <div className="bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl shadow-lg p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-blue-600 dark:text-[#60A5FA]">
                  {incomingToast.title}
                </p>
                <button
                  type="button"
                  onClick={() => setIncomingToast(null)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  aria-label="Dismiss notification"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-slate-800 dark:text-slate-200 font-mono break-all bg-slate-50 dark:bg-[#0C1322] p-2.5 rounded-lg border border-slate-100 dark:border-[#1E293B]">
                {incomingToast.body}
              </p>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(incomingToast.body);
                      setCopiedToast(true);
                      window.setTimeout(() => setCopiedToast(false), 1500);
                    } catch {
                      // ignore
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg wl-btn-primary"
                >
                  {copiedToast ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedToast ? 'Copied' : 'Copy Text'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {viewerOpen.open && app.remoteState.status === 'CONNECTED' && (
        <RemoteViewerModal
          metrics={app.remoteState.metrics}
          viewOnly={viewerOpen.viewOnly}
          touchMode={app.preferences.defaultTouchMode}
          latestScreenFrame={app.latestScreenFrame}
          audioState={app.audioState}
          onToggleTouchMode={(mode) => app.updatePreferences({ defaultTouchMode: mode })}
          onToggleAudio={app.toggleRemoteAudio}
          onSetAudioMuted={app.setAudioMuted}
          onSendInput={app.sendRemoteControl}
          onSendSystemAction={app.sendSystemAction}
          onDisconnect={app.disconnectRemote}
          onClose={() => setViewerOpen({ open: false, viewOnly: false })}
        />
      )}

      <DesktopDownloadModal
        open={downloadModalOpen}
        localIpv4={app.localIpv4}
        onClose={() => setDownloadModalOpen(false)}
      />
    </div>
  );
}
