import {
  Cast,
  Check,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Copy,
  Crown,
  Download,
  Folder,
  Gauge,
  Globe,
  History,
  Home,
  LayoutGrid,
  Menu,
  Mic,
  MonitorSmartphone,
  QrCode,
  Settings,
  Shield,
  UserCircle2,
  Wifi,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { AccountAuthView } from './components/AccountAuthView';
import { DesktopDownloadModal } from './components/DesktopDownloadModal';
import { HostView } from './components/HostView';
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
  | 'host'
  | 'account';

interface NavTab {
  id: AppRoute;
  label: string;
  icon: typeof Gauge;
}

export default function App() {
  const app = useWiFiLinkApp();
  const [activeRoute, setActiveRoute] = useState<AppRoute>('remote');
  const [remoteSubTab, setRemoteSubTab] = useState<RemoteSubTab>('devices');
  const [requestedRemoteModal, setRequestedRemoteModal] = useState<'qr' | null>(null);
  const [downloadModalOpen, setDownloadModalOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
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

  useEffect(() => {
    const cmd = app.incomingMobileCommand;
    if (!cmd) return;

    const from = cmd.fromDevice || 'Remote Controller';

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
  }, [app.incomingMobileCommand, app.runSpeedTest, role]);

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

  const navTabs: NavTab[] =
    role === 'LOGGED_OUT'
      ? [
          { id: 'speed', label: 'Speed', icon: Gauge },
          { id: 'network', label: 'Network', icon: Globe },
          { id: 'account', label: 'Account', icon: UserCircle2 },
        ]
      : role === 'NORMAL'
      ? [
          { id: 'speed', label: 'Speed', icon: Gauge },
          { id: 'history', label: 'History', icon: History },
          { id: 'network', label: 'Network', icon: Globe },
          { id: 'account', label: 'Account', icon: UserCircle2 },
        ]
      : [
          { id: 'remote', label: 'Remote', icon: MonitorSmartphone },
          { id: 'speed', label: 'Speed', icon: Gauge },
          { id: 'history', label: 'History', icon: History },
          { id: 'network', label: 'Network', icon: Globe },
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
    activeRoute === 'remote'
      ? remoteSubTabLabels[remoteSubTab]
      : activeRoute === 'account'
      ? 'Settings'
      : currentTab.label;

  const userSpeedHistory = app.currentUser
    ? app.speedHistory.filter((s) => s.username === app.currentUser?.username)
    : [];

  const hasActivePeerSession =
    app.remoteSlots.some((s) => s.status === 'CONNECTED') ||
    app.remoteState.status === 'CONNECTED' ||
    Boolean(app.hostState.activeClient);
  const isLiveConnected = hasActivePeerSession || app.hostState.discoverable;
  const connectionBadgeLabel = hasActivePeerSession
    ? 'Connected'
    : app.hostState.discoverable
    ? 'LAN Ready'
    : 'Standby';

  const remoteSidebarItems: { id: RemoteSubTab; label: string; icon: typeof Folder }[] = [
    { id: 'devices', label: 'Remote', icon: MonitorSmartphone },
    { id: 'files', label: 'File Manager', icon: Folder },
    { id: 'audio', label: 'Audio & Recorder', icon: Mic },
    { id: 'controls', label: 'Apps, Screen Time & Settings', icon: LayoutGrid },
    { id: 'trusted', label: 'Trusted & History', icon: Shield },
  ];

  const renderSidebarContent = (isDrawer: boolean) => {
    const collapsed = !isDrawer && sidebarCollapsed;
    return (
      <div className="flex flex-col h-full justify-between p-3.5 select-none overflow-hidden">
        {/* Brand Lockup + Sidebar Collapse Toggle */}
        <div className="shrink-0">
          <div className={`px-1 pt-1 pb-4 flex items-center ${collapsed ? 'justify-center' : 'justify-between'} gap-2`}>
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#2B82FF] to-[#1660E6] text-white flex items-center justify-center shadow-lg shadow-blue-500/25 shrink-0">
                <Wifi className="w-5 h-5" />
              </div>
              {!collapsed && (
                <div className="min-w-0">
                  <span className="block text-base font-bold tracking-tight text-slate-900 dark:text-white leading-tight whitespace-nowrap shrink-0">
                    WiFiLink
                  </span>
                  <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 leading-tight">
                    Remote Access
                  </span>
                </div>
              )}
            </div>
            {isDrawer ? (
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="p-1.5 rounded-lg wl-btn-icon"
                aria-label="Close navigation"
              >
                <X className="w-4 h-4" />
              </button>
            ) : !collapsed ? (
              <button
                type="button"
                onClick={() => setSidebarCollapsed(true)}
                className="hidden lg:inline-flex p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#142544]"
                aria-label="Collapse sidebar"
                title="Collapse sidebar"
              >
                <ChevronsLeft className="w-4 h-4" />
              </button>
            ) : null}
          </div>

          {collapsed && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(false)}
              className="w-full mb-3 p-1.5 rounded-lg wl-btn-icon flex items-center justify-center"
              aria-label="Expand sidebar"
              title="Expand sidebar"
            >
              <ChevronsRight className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Scrollable Middle Navigation + Telemetry */}
        <div className="flex-1 overflow-y-auto pr-0.5 space-y-3 min-h-0">
          {role === 'ADVANCED' ? (
            <nav className="space-y-1" aria-label="Primary navigation">
              {remoteSidebarItems.map((item) => {
                const Icon = item.icon;
                const active = activeRoute === 'remote' && remoteSubTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    title={collapsed ? item.label : undefined}
                    onClick={() => {
                      setActiveRoute('remote');
                      setRemoteSubTab(item.id);
                      setSidebarOpen(false);
                    }}
                    className={`w-full flex items-center ${collapsed ? 'justify-center px-2' : 'gap-2.5 px-3'} py-2 rounded-xl text-[13px] font-medium transition-all text-left ${
                      active
                        ? 'wl-btn-primary'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#122240] hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {!collapsed && <span className="leading-snug truncate">{item.label}</span>}
                  </button>
                );
              })}

              <div className="my-2.5 border-t border-slate-200/70 dark:border-[#1A2D4C]" />

              <button
                type="button"
                title={collapsed ? 'Pair QR URI' : undefined}
                onClick={() => {
                  setActiveRoute('remote');
                  setRemoteSubTab('devices');
                  setRequestedRemoteModal('qr');
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center ${collapsed ? 'justify-center px-2' : 'gap-2.5 px-3'} py-1.5 rounded-xl text-[13px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#122240] whitespace-nowrap shrink-0`}
              >
                <QrCode className="w-4 h-4 text-slate-400 shrink-0" />
                {!collapsed && <span>Pair QR URI</span>}
              </button>

              {navTabs
                .filter((t) => t.id !== 'remote' && t.id !== 'account')
                .map((tab) => {
                  const Icon = tab.icon;
                  const active = activeRoute === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      title={collapsed ? tab.label : undefined}
                      onClick={() => {
                        setActiveRoute(tab.id);
                        setSidebarOpen(false);
                      }}
                      className={`w-full flex items-center ${collapsed ? 'justify-center px-2' : 'justify-between gap-2 px-3'} py-1.5 rounded-xl text-[13px] font-medium transition-all whitespace-nowrap shrink-0 ${
                        active
                          ? 'wl-btn-primary'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#122240] hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon className="w-4 h-4 shrink-0" />
                        {!collapsed && <span>{tab.label}</span>}
                      </span>
                      {!collapsed && tab.id === 'network' && app.discoveredPeers.length > 0 && (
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
            </nav>
          ) : (
            <nav className="space-y-1" aria-label="Primary navigation">
              {navTabs.map((tab) => {
                const Icon = tab.icon;
                const active = activeRoute === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    title={collapsed ? tab.label : undefined}
                    onClick={() => {
                      setActiveRoute(tab.id);
                      setSidebarOpen(false);
                    }}
                    className={`w-full flex items-center ${collapsed ? 'justify-center px-2' : 'justify-between gap-3 px-3.5'} py-2.5 rounded-xl text-sm font-medium transition-all whitespace-nowrap shrink-0 ${
                      active
                        ? 'wl-btn-primary'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#122240] hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" />
                      {!collapsed && <span>{tab.label}</span>}
                    </span>
                  </button>
                );
              })}
            </nav>
          )}

          {/* Sidebar Telemetry Pane */}
          {!collapsed && (
            <div className="wl-pane text-xs">
              <div className="px-3 py-2 border-b border-slate-200 dark:border-[#1A2D4C] bg-slate-50/80 dark:bg-[#0A1426] flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      isLiveConnected ? 'bg-emerald-500' : 'bg-amber-500'
                    }`}
                  />
                  <span className={isLiveConnected ? 'text-emerald-700 dark:text-emerald-400' : ''}>
                    {connectionBadgeLabel}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 dark:text-[#60A5FA]">
                  <Crown className="w-3 h-3 text-amber-400 shrink-0" />
                  {role === 'ADVANCED'
                    ? 'Advanced'
                    : role === 'NORMAL'
                    ? 'Normal'
                    : 'Guest'}
                </span>
              </div>

              <div className="p-3 space-y-2.5">
                <div className="space-y-0.5">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                    Local LAN IP
                  </span>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-bold text-slate-900 dark:text-white tabular-nums truncate">
                      {app.localIpv4}
                    </span>
                    <button
                      type="button"
                      onClick={() => copySidebarValue(app.localIpv4, 'ip')}
                      className="p-1.5 rounded-lg wl-btn-icon"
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

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-[#1A2D4C]">
                  <span className="text-slate-500 dark:text-slate-400">TLS Port</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {app.hostState.discoverable ? app.hostState.port || 49152 : 'Offline'}
                    </span>
                    {app.hostState.discoverable && (
                      <button
                        type="button"
                        onClick={() => copySidebarValue(String(app.hostState.port || 49152), 'port')}
                        className="p-1.5 rounded-lg wl-btn-icon"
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
          )}
        </div>

        {/* Bottom Footer Container: Only Settings */}
        <div className="shrink-0 pt-3 mt-2 border-t border-slate-200 dark:border-[#1A2D4C]">
          <button
            type="button"
            title={collapsed ? 'Settings' : undefined}
            onClick={() => {
              setActiveRoute('account');
              setSidebarOpen(false);
            }}
            className={`w-full flex items-center ${collapsed ? 'justify-center px-2' : 'gap-2.5 px-3.5'} py-2.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
              activeRoute === 'account' ? 'wl-btn-primary' : 'wl-btn-secondary'
            }`}
          >
            <Settings
              className={`w-4 h-4 shrink-0 ${activeRoute === 'account' ? 'text-white' : 'text-slate-400'}`}
            />
            {!collapsed && <span>Settings</span>}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="h-screen w-screen overflow-hidden bg-[#F3F6FB] dark:bg-[#071021] wl-ambient-bg text-[#0F172A] dark:text-[#F1F5F9] flex">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block h-full overflow-hidden ${
          sidebarCollapsed ? 'w-[74px]' : 'w-[244px]'
        } shrink-0 bg-white dark:bg-[#0B1528] border-r border-slate-200 dark:border-[#182B49] transition-[width] duration-200`}
      >
        <div className="h-full overflow-hidden">{renderSidebarContent(false)}</div>
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 lg:hidden bg-slate-950/70"
          onClick={() => setSidebarOpen(false)}
        >
          <aside
            className="w-[244px] h-full bg-white dark:bg-[#0B1528] border-r border-slate-200 dark:border-[#182B49]"
            onClick={(e) => e.stopPropagation()}
          >
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 h-full min-h-0 flex flex-col overflow-hidden">
        <header className="shrink-0 z-20 bg-white/90 dark:bg-[#091326]/90 backdrop-blur-md border-b border-slate-200 dark:border-[#182B49] px-4 sm:px-5 py-2.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#142544]"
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
              className="p-2 rounded-xl bg-blue-50 dark:bg-[#132647] border border-blue-200/70 dark:border-[#1F3A68] text-blue-600 dark:text-[#38BDF8] hover:opacity-90 shrink-0"
              aria-label="Home"
            >
              <Home className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 dark:text-slate-400 font-medium whitespace-nowrap shrink-0">
                WiFiLink
              </span>
              <ChevronRight className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0" />
              <h1 className="font-semibold text-slate-900 dark:text-white truncate">
                {headerBreadcrumbLabel}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setActiveRoute('network')}
              className={`hidden md:inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 ${
                isLiveConnected ? 'wl-status-pill' : 'wl-btn-secondary'
              }`}
            >
              <Wifi className="w-3.5 h-3.5" />
              <span>{connectionBadgeLabel}</span>
            </button>

            <button
              type="button"
              onClick={() => setDownloadModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl wl-btn-secondary whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-blue-500 dark:text-[#38BDF8]" />
              <span>Linux App</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveRoute('speed');
                app.runSpeedTest();
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl wl-btn-primary whitespace-nowrap shrink-0"
            >
              <Gauge className="w-3.5 h-3.5" />
              Run Speed Test
            </button>
          </div>
        </header>

        <main className="flex-1 min-h-0 overflow-hidden p-3 sm:p-4 max-w-[1600px] w-full mx-auto flex flex-col">
          {app.loading ? (
            <div className="space-y-4">
              <div className="h-20 rounded-xl bg-slate-200/70 dark:bg-[#0C172B] animate-pulse" />
              <div className="h-64 rounded-xl bg-slate-200/70 dark:bg-[#0C172B] animate-pulse" />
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
                  hostDiscoverable={app.hostState.discoverable}
                  hasActivePeer={hasActivePeerSession}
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
                  isConnected={hasActivePeerSession}
                  isLanReady={app.hostState.discoverable}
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
                  hostDiscoverable={app.hostState.discoverable}
                  hasActivePeer={hasActivePeerSession}
                  onRefresh={app.refreshNetwork}
                  onRescanLan={app.rescanLan}
                  onQuickConnectPeer={handleQuickConnectPeer}
                  onProbePeer={app.probeNetworkPeer}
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
                  remoteSlots={app.remoteSlots}
                  activeRemoteSlot={app.activeRemoteSlot}
                  slotScreenFrames={app.slotScreenFrames}
                  latestScreenFrame={app.latestScreenFrame}
                  hostDiscoverable={app.hostState.discoverable}
                  hostPort={app.hostState.port}
                  hostPin={app.hostState.pin}
                  hostPairingQrUri={app.hostState.pairingQrUri}
                  localIpv4={app.localIpv4}
                  onToggleHostDiscoverable={app.toggleHostDiscoverable}
                  onRotateHostPin={app.rotateHostPin}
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
                  onSelectRemoteSlot={app.selectRemoteSlot}
                  onConnectManual={app.connectManualPeer}
                  onConnectQrUri={app.connectQrUri}
                  onSubmitPin={app.submitPairingPin}
                  onDisconnect={app.disconnectRemote}
                  onDisconnectAll={app.disconnectAllRemote}
                  onOpenViewer={(viewOnly) => setViewerOpen({ open: true, viewOnly })}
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
                  isConnected={hasActivePeerSession}
                  isLanReady={app.hostState.discoverable}
                  onSetTheme={(theme) => app.updatePreferences({ themePreference: theme })}
                  onUpdatePreferences={app.updatePreferences}
                  onClearFeedback={app.clearAuthFeedback}
                  onLoginNormal={app.loginNormal}
                  onRegisterNormal={app.registerNormal}
                  onValidateActivationCode={app.validateActivationCode}
                  onRegisterAdvanced={app.registerAdvanced}
                  onLoginAdvanced={app.loginAdvanced}
                  onLogout={app.logout}
                  onOpenDownloadModal={() => setDownloadModalOpen(true)}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Live Remote Pointer Cursor Overlay */}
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
                remoteCursor.clicking ? 'bg-emerald-400 scale-125' : 'bg-[#2B7FFF]'
              } transition-transform`}
            />
            <span className="px-2 py-0.5 rounded bg-slate-900/90 text-white text-[11px] font-medium shadow whitespace-nowrap">
              {remoteCursor.label}
            </span>
          </div>
        </div>
      )}

      {/* Bottom-Right Notification Stack */}
      {(app.appToast || incomingToast) && (
        <div className="fixed bottom-5 right-5 z-40 max-w-sm w-full space-y-2.5">
          {app.appToast && (
            <div
              role="status"
              className={`wl-pane shadow-lg p-3.5 flex-row items-start justify-between gap-3 ${
                app.appToast.kind === 'error'
                  ? 'border-red-300 dark:border-red-700'
                  : app.appToast.kind === 'success'
                  ? 'border-emerald-300 dark:border-emerald-700'
                  : ''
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
            <div className="wl-pane shadow-lg p-4 space-y-2">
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
              <p className="text-xs text-slate-800 dark:text-slate-200 font-mono break-all bg-slate-50 dark:bg-[#071021] p-2.5 rounded-lg border border-slate-100 dark:border-[#1A2D4C]">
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
          onSendInput={(payload) => app.sendRemoteControl(payload, app.activeRemoteSlot)}
          onSendSystemAction={(action) => app.sendSystemAction(action, app.activeRemoteSlot)}
          onDisconnect={() => app.disconnectRemote(app.activeRemoteSlot)}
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
