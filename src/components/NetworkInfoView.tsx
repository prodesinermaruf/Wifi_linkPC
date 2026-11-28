import { Activity, Globe, Laptop, Network, Radar, RefreshCw, Smartphone, Wifi } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import type {
  DiscoveredPeer,
  NetworkConnectionKind,
  NetworkDiagnosticsInfo,
  PeerProbeResult,
  TrustDurationKey,
} from '../types';
import { formatUptime } from '../utils/format';

interface NetworkInfoViewProps {
  diagnostics: NetworkDiagnosticsInfo | null;
  loading: boolean;
  discoveredPeers: DiscoveredPeer[];
  lanScanning: boolean;
  defaultTrustDuration: TrustDurationKey;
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

export function NetworkInfoView({
  diagnostics,
  loading,
  discoveredPeers,
  lanScanning,
  defaultTrustDuration,
  onRefresh,
  onRescanLan,
  onQuickConnectPeer,
  onProbePeer,
}: NetworkInfoViewProps) {
  const [filter, setFilter] = useState<'all' | 'lan'>('all');
  const [probeHost, setProbeHost] = useState('127.0.0.1');
  const [probePort, setProbePort] = useState('49152');
  const [probing, setProbing] = useState(false);
  const [probeResult, setProbeResult] = useState<PeerProbeResult | null>(null);

  const handleRunProbe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!probeHost.trim()) return;
    setProbing(true);
    try {
      const res = await onProbePeer(probeHost.trim(), Number(probePort) || 49152);
      setProbeResult(res);
    } finally {
      setProbing(false);
    }
  };

  const interfaces = useMemo(() => {
    if (!diagnostics) return [];
    if (filter === 'lan') {
      return diagnostics.interfaces.filter((i) => i.family === 'IPv4' && !i.internal);
    }
    return diagnostics.interfaces;
  }, [diagnostics, filter]);

  return (
    <div className="slide-enter space-y-6">
      {/* 4-Up Diagnostics Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Network Mode</span>
            {diagnostics?.hotspotDetected ? (
              <Wifi className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Globe className="w-4 h-4 text-blue-600 dark:text-[#38BDF8]" />
            )}
          </div>
          <p className="mt-2 text-base font-semibold text-slate-900 dark:text-white">
            {diagnostics ? KIND_LABELS[diagnostics.connectionKind] : 'Inspecting'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {diagnostics?.isInternetAvailable ? 'WAN Validated Online' : 'Local Wi-Fi / LAN'}
          </p>
        </div>

        <div className="bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Primary LAN IP & Broadcast</p>
          <p className="mt-2 font-mono text-base font-semibold text-slate-900 dark:text-white tabular-nums">
            {diagnostics?.localIpv4 || '127.0.0.1'}
          </p>
          <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            Bcast {diagnostics?.subnetBroadcast || '255.255.255.255'}
          </p>
        </div>

        <div className="bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">DNS Resolvers</p>
          <p className="mt-2 font-mono text-sm font-semibold text-slate-900 dark:text-white truncate">
            {diagnostics?.dnsServers.length ? diagnostics.dnsServers.join(', ') : 'System Default'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            UDP Beacon Port 47899
          </p>
        </div>

        <div className="bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Host & Uptime</p>
          <p className="mt-2 font-mono text-sm font-semibold text-slate-900 dark:text-white truncate tabular-nums">
            {diagnostics ? diagnostics.hostname : '—'}
          </p>
          <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            Up {diagnostics ? formatUptime(diagnostics.uptimeSeconds) : '0m'}
          </p>
        </div>
      </div>

      {/* Same Wi-Fi / Mobile Hotspot / LAN Auto-Discovered Devices */}
      <section className="bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-[#22304A] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Radar className="w-4 h-4 text-blue-600 dark:text-[#38BDF8]" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Same Wi-Fi, Hotspot & LAN Devices ({discoveredPeers.length})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                UDP 47899, mDNS 5353 & TLS 49152 subnet scanner automatically detects Wifi_link Android APKs & desktops on Wi-Fi, Hotspot, and LAN.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onRescanLan}
            disabled={lanScanning}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg wl-btn-primary whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${lanScanning ? 'animate-spin' : ''}`} />
            {lanScanning ? 'Scanning…' : 'Rescan Wi-Fi / Hotspot'}
          </button>
        </div>

        {discoveredPeers.length === 0 ? (
          <p className="p-6 text-xs text-slate-500 dark:text-slate-400 text-center">
            Listening on UDP 47899 & TLS 49152. Open WiFiLink on a phone connected to the same Wi-Fi, Mobile Hotspot, or LAN to auto-link.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-[#22304A]">
            {discoveredPeers.map((peer) => (
              <div
                key={peer.peerId}
                className="px-5 py-3.5 flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-[#1B253B] flex items-center justify-center shrink-0">
                    {peer.platform === 'DESKTOP' ? (
                      <Laptop className="w-4 h-4 text-blue-600 dark:text-[#38BDF8]" />
                    ) : (
                      <Smartphone className="w-4 h-4 text-blue-600 dark:text-[#38BDF8]" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      {peer.deviceName}
                    </p>
                    <p className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      {peer.host}:{peer.port} · {peer.discoverySource} · {peer.trustStatus}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onQuickConnectPeer(peer, defaultTrustDuration)}
                  className="px-3.5 py-1.5 text-xs font-semibold rounded-lg wl-btn-primary whitespace-nowrap shrink-0"
                >
                  Auto-Connect
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* TCP Peer Port Reachability & RTT Probe */}
      <section className="bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Activity className="w-4 h-4 text-blue-600 dark:text-[#38BDF8]" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                LAN / Hotspot TCP Port Probe
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Verify WireProtocol TLS port reachability and socket round-trip latency before connecting.
              </p>
            </div>
          </div>
          {probeResult && (
            <span
              className={`font-mono text-xs tabular-nums ${
                probeResult.reachable
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-red-600 dark:text-red-400'
              }`}
            >
              {probeResult.reachable
                ? `Open · ${probeResult.rttMs ?? 0} ms RTT`
                : `Unreachable (${probeResult.error || 'Timeout'})`}
            </span>
          )}
        </div>

        <form onSubmit={handleRunProbe} className="flex flex-wrap items-center gap-2.5">
          <input
            type="text"
            value={probeHost}
            onChange={(e) => setProbeHost(e.target.value)}
            placeholder="Peer IPv4 or hostname (e.g. 192.168.1.42)"
            required
            className="flex-1 min-w-[200px] px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2B7FFF]"
          />
          <input
            type="number"
            min={1}
            max={65535}
            value={probePort}
            onChange={(e) => setProbePort(e.target.value)}
            required
            className="w-28 px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2B7FFF]"
          />
          <button
            type="submit"
            disabled={probing}
            className="px-4 py-1.5 text-xs font-semibold rounded-lg wl-btn-primary disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {probing ? 'Probing…' : 'Probe Port'}
          </button>
        </form>
      </section>

      {/* Network Interfaces Inventory */}
      <section className="bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-[#22304A] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Network className="w-4 h-4 text-slate-500" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Adapter Interfaces ({interfaces.length})
            </h2>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#0B1120] border border-slate-200 dark:border-[#22304A] rounded-lg">
              <button
                type="button"
                onClick={() => setFilter('all')}
                className={`px-3 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                  filter === 'all'
                    ? 'bg-white dark:bg-[#1B253B] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500'
                }`}
              >
                All Interfaces
              </button>
              <button
                type="button"
                onClick={() => setFilter('lan')}
                className={`px-3 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                  filter === 'lan'
                    ? 'bg-white dark:bg-[#1B253B] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500'
                }`}
              >
                LAN / Wi-Fi IPv4
              </button>
            </div>

            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#22304A] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1B2735] whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-[#22304A] text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-[#0B1120]/60">
                <th className="py-2.5 px-4">Interface</th>
                <th className="py-2.5 px-4">Link Type</th>
                <th className="py-2.5 px-4">IP Address</th>
                <th className="py-2.5 px-4">Broadcast</th>
                <th className="py-2.5 px-4">MAC</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#22304A] text-xs font-mono tabular-nums">
              {interfaces.map((iface, idx) => (
                <tr key={`${iface.name}-${iface.address}-${idx}`} className="hover:bg-slate-50 dark:hover:bg-[#1B2735]/40">
                  <td className="py-2.5 px-4 font-semibold text-slate-900 dark:text-white">
                    {iface.name} · {iface.family}
                  </td>
                  <td className="py-2.5 px-4 font-sans text-slate-600 dark:text-slate-300">
                    {KIND_LABELS[iface.connectionKind]}
                  </td>
                  <td className="py-2.5 px-4 text-slate-900 dark:text-slate-100">{iface.address}</td>
                  <td className="py-2.5 px-4 text-slate-500 dark:text-slate-400">
                    {iface.broadcastAddress || '—'}
                  </td>
                  <td className="py-2.5 px-4 text-slate-500 dark:text-slate-400">{iface.mac}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
