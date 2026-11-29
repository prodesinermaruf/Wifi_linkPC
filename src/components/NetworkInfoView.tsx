import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Laptop,
  MapPin,
  Network,
  RefreshCw,
  Search,
  Server,
  Share2,
  Smartphone,
  Wifi,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type {
  DiscoveredPeer,
  NetworkConnectionKind,
  NetworkDiagnosticsInfo,
  PeerProbeResult,
  TrustDurationKey,
} from '../types';
import { formatUptime } from '../utils/format';
import { PageHeaderBanner, PageStatusBanner } from './PageBannerFooter';

interface NetworkInfoViewProps {
  diagnostics: NetworkDiagnosticsInfo | null;
  loading: boolean;
  discoveredPeers: DiscoveredPeer[];
  lanScanning: boolean;
  defaultTrustDuration: TrustDurationKey;
  hostDiscoverable?: boolean;
  hasActivePeer?: boolean;
  onRefresh: () => void;
  onRescanLan: () => void;
  onQuickConnectPeer: (peer: DiscoveredPeer, duration: TrustDurationKey) => void;
  onProbePeer: (host: string, port: number) => Promise<PeerProbeResult>;
}

const KIND_LABELS: Record<NetworkConnectionKind, string> = {
  WIFI: 'Wi-Fi',
  MOBILE_HOTSPOT: 'Mobile Hotspot',
  ETHERNET_LAN: 'Ethernet LAN',
  USB_TETHER: 'USB Tether',
  LOOPBACK: 'Loopback',
};

const DISABLED_IFACES_KEY = 'wifilink.disabledMonitorInterfaces.v1';
const PAGE_SIZE = 6;

export function NetworkInfoView({
  diagnostics,
  loading,
  discoveredPeers,
  lanScanning,
  defaultTrustDuration,
  hostDiscoverable = false,
  hasActivePeer = false,
  onRefresh,
  onRescanLan,
  onQuickConnectPeer,
  onProbePeer,
}: NetworkInfoViewProps) {
  const [filter, setFilter] = useState<'all' | 'lan'>('all');
  const [ifaceSearch, setIfaceSearch] = useState('');
  const [probeResult, setProbeResult] = useState<PeerProbeResult | null>(null);
  const [page, setPage] = useState(1);
  const [copiedIp, setCopiedIp] = useState<string | null>(null);
  const [disabledIfaces, setDisabledIfaces] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(DISABLED_IFACES_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(DISABLED_IFACES_KEY, JSON.stringify(disabledIfaces));
    } catch {
      // ignore storage quota errors
    }
  }, [disabledIfaces]);

  useEffect(() => {
    if (diagnostics?.localIpv4 && probeResult === null) {
      onProbePeer('127.0.0.1', 49152)
        .then(setProbeResult)
        .catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [diagnostics?.localIpv4]);

  const toggleIfaceWatch = (key: string) => {
    setDisabledIfaces((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  };

  const handleCopyAddress = async (addr: string) => {
    try {
      await navigator.clipboard.writeText(addr);
      setCopiedIp(addr);
      window.setTimeout(() => setCopiedIp(null), 1400);
    } catch {
      // ignore clipboard errors
    }
  };

  const interfaces = useMemo(() => {
    if (!diagnostics) return [];
    const base =
      filter === 'lan'
        ? diagnostics.interfaces.filter((i) => i.family === 'IPv4' && !i.internal)
        : diagnostics.interfaces;
    const q = ifaceSearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (i) =>
        i.name.toLowerCase().includes(q) ||
        i.address.toLowerCase().includes(q) ||
        KIND_LABELS[i.connectionKind].toLowerCase().includes(q)
    );
  }, [diagnostics, filter, ifaceSearch]);

  const totalPages = Math.max(1, Math.ceil(interfaces.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedInterfaces = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return interfaces.slice(start, start + PAGE_SIZE);
  }, [interfaces, safePage]);

  useEffect(() => {
    setPage(1);
  }, [filter, ifaceSearch]);

  const activeWatchCount = interfaces.filter(
    (i) => !disabledIfaces.includes(`${i.name}-${i.address}`)
  ).length;

  return (
    <div className="slide-enter flex-1 h-full min-h-0 flex flex-col gap-3 overflow-hidden">
      {/* Unified Page Header */}
      <PageHeaderBanner
        icon={Network}
        title="Network"
        subtitle="Inspect Wi-Fi & LAN adapters and connect discovered devices automatically on your local network"
        connectedPeerName={hasActivePeer ? 'Active LAN Peer' : null}
        connectedPeerPlatform={diagnostics ? KIND_LABELS[diagnostics.connectionKind] : 'LAN'}
        hostDiscoverable={hostDiscoverable}
        onDeviceCardClick={onRescanLan}
      />

      {/* Top 4-Up KPI Icon Cards */}
      <div className="shrink-0 grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="wl-pane px-3.5 py-2.5 flex-row items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-[#132647] border border-blue-200/70 dark:border-[#1F3A68] text-blue-600 dark:text-[#38BDF8] flex items-center justify-center shrink-0">
            <Wifi className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Network Mode
            </span>
            <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
              {diagnostics ? KIND_LABELS[diagnostics.connectionKind] : 'Inspecting'}
            </p>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              {diagnostics?.isInternetAvailable ? 'Connected' : 'Local Wi-Fi / LAN'}
            </span>
          </div>
        </div>

        <div className="wl-pane px-3.5 py-2.5 flex-row items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-[#132647] border border-blue-200/70 dark:border-[#1F3A68] text-blue-600 dark:text-[#38BDF8] flex items-center justify-center shrink-0">
            <MapPin className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Primary LAN IP
            </span>
            <p className="font-mono text-sm sm:text-base font-bold text-slate-900 dark:text-white tabular-nums truncate">
              {diagnostics?.localIpv4 || '127.0.0.1'}
            </p>
            <span className="block text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums truncate">
              Bcast : {diagnostics?.subnetBroadcast || '255.255.255.255'}
            </span>
          </div>
        </div>

        <div className="wl-pane px-3.5 py-2.5 flex-row items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-[#132647] border border-blue-200/70 dark:border-[#1F3A68] text-blue-600 dark:text-[#38BDF8] flex items-center justify-center shrink-0">
            <Server className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              DNS Resolvers
            </span>
            <p className="font-mono text-sm sm:text-base font-bold text-slate-900 dark:text-white tabular-nums truncate">
              {diagnostics?.dnsServers.length ? diagnostics.dnsServers[0] : 'System Default'}
            </p>
            <span className="block text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
              UDP Beacon : 47899
            </span>
          </div>
        </div>

        <div className="wl-pane px-3.5 py-2.5 flex-row items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-[#132647] border border-blue-200/70 dark:border-[#1F3A68] text-blue-600 dark:text-[#38BDF8] flex items-center justify-center shrink-0">
            <Clock className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Host &amp; Uptime
            </span>
            <p className="font-mono text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
              {diagnostics ? diagnostics.hostname : 'localhost'}
            </p>
            <span className="block text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              Up {diagnostics ? formatUptime(diagnostics.uptimeSeconds) : '0m'}
            </span>
          </div>
        </div>
      </div>

      {/* Side-by-Side Split: Auto-Discovered LAN Devices + Adapter Interfaces Table */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch overflow-hidden">
        {/* Left Pane: Wi-Fi & LAN Devices */}
        <section className="lg:col-span-5 wl-pane h-full min-h-0">
          <div className="wl-pane-header">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-[#132647] text-blue-600 dark:text-[#38BDF8] flex items-center justify-center shrink-0">
                <Wifi className="w-4 h-4" />
              </div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                Wi-Fi &amp; LAN Devices ({discoveredPeers.length})
              </h2>
            </div>

            <button
              type="button"
              onClick={onRescanLan}
              disabled={lanScanning}
              className="p-2 rounded-lg wl-btn-icon shrink-0"
              aria-label="Rescan Wi-Fi and LAN devices"
            >
              <RefreshCw className={`w-4 h-4 ${lanScanning ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="flex-1 min-h-0 flex flex-col justify-center overflow-y-auto overflow-x-auto">
            {discoveredPeers.length === 0 ? (
              <div className="py-6 px-5 flex flex-col items-center justify-center text-center space-y-3">
                <svg
                  width="88"
                  height="62"
                  viewBox="0 0 96 68"
                  fill="none"
                  aria-hidden="true"
                  className="select-none"
                >
                  <path
                    d="M34 17C42 10 54 10 62 17"
                    stroke="#60A5FA"
                    strokeWidth="3"
                    strokeLinecap="round"
                  />
                  <path
                    d="M40 23C44.5 19 51.5 19 56 23"
                    stroke="#38BDF8"
                    strokeWidth="3"
                    strokeLinecap="round"
                  />
                  <rect x="26" y="25" width="4" height="19" rx="2" fill="#476085" />
                  <rect x="66" y="25" width="4" height="19" rx="2" fill="#476085" />
                  <rect
                    x="18"
                    y="42"
                    width="60"
                    height="18"
                    rx="5"
                    fill="#3B557E"
                    stroke="#60A5FA"
                    strokeOpacity="0.35"
                  />
                  <circle cx="30" cy="51" r="2.2" fill="#0B1528" />
                  <circle cx="39" cy="51" r="2.2" fill="#0B1528" />
                  <circle cx="48" cy="51" r="2.2" fill="#0B1528" />
                  <rect x="58" y="49.5" width="12" height="3" rx="1.5" fill="#10B981" />
                </svg>

                <div className="space-y-1 max-w-xs">
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    No devices found
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    Listening on UDP 47899 &amp; TLS 49152. Open WiFiLink on a phone or device connected to the same network.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={onRescanLan}
                  disabled={lanScanning}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-blue-500/35 bg-blue-50/80 dark:bg-[#10203B] text-xs font-semibold text-blue-700 dark:text-slate-100 hover:border-blue-500 transition-colors"
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      lanScanning ? 'bg-blue-400 animate-pulse' : 'bg-emerald-500'
                    }`}
                  />
                  <span>{lanScanning ? 'Scanning Same Subnet…' : 'Auto-Discovery Active'}</span>
                </button>
              </div>
            ) : (
              <table className="w-full text-left border-collapse self-start">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-[#1A2D4C] text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/60 dark:bg-[#0A1426]/70">
                    <th className="py-2.5 pl-4 pr-2">Device</th>
                    <th className="py-2.5 px-2">Endpoint</th>
                    <th className="py-2.5 pr-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#162742] text-xs">
                  {discoveredPeers.map((peer) => (
                    <tr key={peer.peerId} className="hover:bg-slate-50 dark:hover:bg-[#122240]/60">
                      <td className="py-2.5 pl-4 pr-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {peer.platform === 'DESKTOP' ? (
                            <Laptop className="w-4 h-4 text-blue-600 dark:text-[#38BDF8] shrink-0" />
                          ) : (
                            <Smartphone className="w-4 h-4 text-blue-600 dark:text-[#38BDF8] shrink-0" />
                          )}
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900 dark:text-white truncate">
                              {peer.deviceName}
                            </p>
                            <p className="text-[11px] font-mono text-slate-500 truncate">
                              {peer.discoverySource} · {peer.trustStatus}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-2 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {peer.host}:{peer.port}
                      </td>
                      <td className="py-2.5 pr-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onQuickConnectPeer(peer, defaultTrustDuration)}
                          className="px-3 py-1.5 text-xs font-semibold rounded-lg wl-btn-primary whitespace-nowrap shrink-0"
                        >
                          Connect
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="wl-pane-footer">
            <span>TLS 49152 · UDP 47899</span>
            <span className="inline-flex items-center gap-1.5">
              <span>{probeResult?.reachable ? `Socket Open (${probeResult.rttMs ?? 0}ms)` : 'Auto Radar Ready'}</span>
              {probeResult?.reachable && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />}
            </span>
          </div>
        </section>

        {/* Right Pane: Adapter Interfaces Table */}
        <section className="lg:col-span-7 wl-pane h-full min-h-0">
          <div className="wl-pane-header flex-wrap">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-purple-50 dark:bg-[#1B1F42] text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                <Share2 className="w-4 h-4" />
              </div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                Adapter Interfaces ({interfaces.length})
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onRefresh}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl wl-btn-secondary whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                Refresh
              </button>

              <button
                type="button"
                onClick={() => setFilter((f) => (f === 'all' ? 'lan' : 'all'))}
                className="px-3 py-1.5 text-xs font-semibold rounded-xl wl-btn-secondary whitespace-nowrap shrink-0"
              >
                {filter === 'all' ? 'All Families' : 'LAN IPv4 Only'}
              </button>
            </div>
          </div>

          <div className="wl-pane-toolbar justify-between">
            <div className="relative flex-1 min-w-[180px] max-w-md">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={ifaceSearch}
                onChange={(e) => setIfaceSearch(e.target.value)}
                placeholder="Search interfaces..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-[#1D3254] bg-slate-50 dark:bg-[#081224] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2B82FF]"
              />
            </div>
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              {activeWatchCount} of {interfaces.length} monitored
            </span>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#1A2D4C] text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/60 dark:bg-[#0A1426]/70">
                  <th className="py-2 pl-4 pr-2">Interface</th>
                  <th className="py-2 px-2">Link Type</th>
                  <th className="py-2 px-2">IP Address</th>
                  <th className="py-2 px-2">Broadcast</th>
                  <th className="py-2 px-2">Status</th>
                  <th className="py-2 pr-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#162742] text-xs font-mono tabular-nums">
                {pagedInterfaces.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center font-sans text-slate-500">
                      No matching network interfaces found.
                    </td>
                  </tr>
                ) : (
                  pagedInterfaces.map((iface, idx) => {
                    const rowKey = `${iface.name}-${iface.address}`;
                    const isMonitored = !disabledIfaces.includes(rowKey);
                    return (
                      <tr
                        key={`${rowKey}-${idx}`}
                        className="hover:bg-slate-50 dark:hover:bg-[#122240]/60 transition-colors"
                      >
                        <td className="py-2 pl-4 pr-2 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                          {iface.name} - {iface.family}
                        </td>
                        <td className="py-2 px-2 font-sans text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {KIND_LABELS[iface.connectionKind]}
                        </td>
                        <td className="py-2 px-2 text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {iface.address}
                        </td>
                        <td className="py-2 px-2 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {iface.broadcastAddress || '—'}
                        </td>
                        <td className="py-2 px-2 font-sans whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 font-medium ${
                              isMonitored
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-slate-400'
                            }`}
                          >
                            <span
                              className={`w-2 h-2 rounded-full ${
                                isMonitored ? 'bg-emerald-500' : 'bg-slate-400'
                              }`}
                            />
                            {isMonitored ? 'Active' : 'Paused'}
                          </span>
                        </td>
                        <td className="py-2 pr-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              role="switch"
                              aria-checked={isMonitored}
                              aria-label={`Toggle monitoring for ${iface.name}`}
                              onClick={() => toggleIfaceWatch(rowKey)}
                              className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                                isMonitored
                                  ? 'bg-[#2B82FF]'
                                  : 'bg-slate-300 dark:bg-[#1A2D4C]'
                              }`}
                            >
                              <span
                                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                                  isMonitored ? 'translate-x-4' : 'translate-x-1'
                                }`}
                              />
                            </button>

                            <button
                              type="button"
                              onClick={() => handleCopyAddress(iface.address)}
                              className="p-1.5 rounded-lg wl-btn-icon"
                              title="Copy IP address"
                              aria-label={`Copy ${iface.address}`}
                            >
                              {copiedIp === iface.address ? (
                                <Check className="w-3.5 h-3.5 text-emerald-500" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="wl-pane-footer">
            <span>
              {interfaces.length} items · Page {safePage}/{totalPages}
            </span>
            <div className="inline-flex items-center gap-1.5 font-sans">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="p-1 rounded-lg wl-btn-icon disabled:opacity-40"
                aria-label="Previous page"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="w-6 h-6 rounded-md bg-[#2B82FF] text-white text-xs font-semibold flex items-center justify-center tabular-nums">
                {safePage}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="p-1 rounded-lg wl-btn-icon disabled:opacity-40"
                aria-label="Next page"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Bottom Readiness Bar */}
      <PageStatusBanner
        headline="Ready to manage your files, network and devices."
        description="Wi-Fi, Mobile Hotspot, and LAN UDP beacons are actively monitoring your local subnet."
        isConnected={hasActivePeer}
        isLanReady={hostDiscoverable || Boolean(diagnostics?.localIpv4)}
      />
    </div>
  );
}
