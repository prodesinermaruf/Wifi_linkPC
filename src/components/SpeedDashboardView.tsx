import {
  Activity,
  ArrowDown,
  ArrowUp,
  Gauge,
  Globe,
  Play,
  RefreshCw,
  Server,
  Square,
  Waves,
  Wifi,
} from 'lucide-react';
import type {
  AuthenticatedUser,
  LiveSpeedState,
  NetworkDiagnosticsInfo,
} from '../types';
import { PageHeaderBanner, PageStatusBanner } from './PageBannerFooter';

interface SpeedDashboardViewProps {
  currentUser: AuthenticatedUser | null;
  diagnostics: NetworkDiagnosticsInfo | null;
  speedState: LiveSpeedState;
  endpointMode: 'cloudflare' | 'local';
  hostDiscoverable?: boolean;
  hasActivePeer?: boolean;
  onSelectEndpoint: (mode: 'cloudflare' | 'local') => void;
  onRunSpeedTest: () => void;
  onRetryLocalSpeed?: () => void;
  onCancelSpeedTest: () => void;
}

export function SpeedDashboardView({
  currentUser,
  diagnostics,
  speedState,
  endpointMode,
  hostDiscoverable = false,
  hasActivePeer = false,
  onSelectEndpoint,
  onRunSpeedTest,
  onRetryLocalSpeed,
  onCancelSpeedTest,
}: SpeedDashboardViewProps) {
  const isRunning =
    speedState.phase === 'MEASURING_PING' ||
    speedState.phase === 'MEASURING_DOWNLOAD' ||
    speedState.phase === 'MEASURING_UPLOAD';

  const activeMbps =
    speedState.phase === 'MEASURING_UPLOAD'
      ? speedState.uploadMbps ?? 0
      : speedState.downloadMbps ?? 0;

  const maxGauge = 250;
  const clamped = Math.min(maxGauge, Math.max(0, activeMbps));
  const fraction = Math.pow(clamped / maxGauge, 0.72);
  const radius = 94;
  const circumference = 2 * Math.PI * radius;
  const sweepLength = circumference * (240 / 360);
  const activeLength = sweepLength * fraction;

  const tickMarks = [0, 0.25, 0.5, 0.75, 1].map((t) => {
    const angleDeg = 150 + t * 240;
    const rad = (angleDeg * Math.PI) / 180;
    const x1 = 140 + Math.cos(rad) * 74;
    const y1 = 128 + Math.sin(rad) * 74;
    const x2 = 140 + Math.cos(rad) * 82;
    const y2 = 128 + Math.sin(rad) * 82;
    return { x1, y1, x2, y2 };
  });

  const phaseText: Record<LiveSpeedState['phase'], string> = {
    IDLE: 'Ready for measurement',
    MEASURING_PING: 'Probing Ping & Jitter',
    MEASURING_DOWNLOAD: 'Streaming HTTP Download',
    MEASURING_UPLOAD: 'Streaming HTTP Upload',
    COMPLETED: 'Benchmark completed',
    FAILED: 'Measurement failed',
  };

  const progressPct = Math.round(speedState.progress * 100);

  return (
    <div className="slide-enter flex-1 h-full min-h-0 flex flex-col gap-3 overflow-hidden">
      <PageHeaderBanner
        icon={Gauge}
        title="Speed Monitor"
        subtitle="Measure real-time WAN throughput or local Wi-Fi and LAN WireProtocol relay performance"
        connectedPeerName={hasActivePeer ? 'Active Peer Session' : null}
        connectedPeerPlatform={diagnostics?.transportLabel || 'LAN'}
        hostDiscoverable={hostDiscoverable}
        onDeviceCardClick={() => onSelectEndpoint(endpointMode === 'cloudflare' ? 'local' : 'cloudflare')}
      />

      {/* Action & Endpoint Toolbar */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          {isRunning ? (
            <button
              type="button"
              onClick={onCancelSpeedTest}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl bg-red-600 text-white hover:bg-red-700 whitespace-nowrap shrink-0"
            >
              <Square className="w-3.5 h-3.5" />
              Stop Test
            </button>
          ) : (
            <button
              type="button"
              onClick={onRunSpeedTest}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl wl-btn-primary whitespace-nowrap shrink-0"
            >
              {speedState.phase === 'COMPLETED' ? (
                <RefreshCw className="w-3.5 h-3.5" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
              {speedState.phase === 'COMPLETED' ? 'Measure Again' : 'Start Speed Test'}
            </button>
          )}

          <div className="inline-flex items-center p-1 rounded-xl border border-slate-200 dark:border-[#22304A] bg-white dark:bg-[#0D1628]">
            <button
              type="button"
              disabled={isRunning}
              onClick={() => onSelectEndpoint('cloudflare')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 ${
                endpointMode === 'cloudflare'
                  ? 'wl-btn-contrast'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              Cloudflare Global
            </button>
            <button
              type="button"
              disabled={isRunning}
              onClick={() => onSelectEndpoint('local')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 ${
                endpointMode === 'local'
                  ? 'wl-btn-contrast'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Server className="w-3.5 h-3.5" />
              Local LAN Relay
            </button>
          </div>
        </div>

        <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
          {diagnostics?.transportLabel || 'LAN'} · {diagnostics?.localIpv4 || '127.0.0.1'}
        </span>
      </div>

      {/* 4-Up Telemetry Metrics */}
      <div className="shrink-0 grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="wl-pane px-4 py-3 flex-row items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-[#132647] border border-blue-200/70 dark:border-[#1F3A68] text-blue-600 dark:text-[#60A5FA] flex items-center justify-center shrink-0">
            <ArrowDown className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Download
            </span>
            <p className="font-mono text-base font-bold text-slate-900 dark:text-white tabular-nums">
              {speedState.downloadMbps !== null ? `${speedState.downloadMbps.toFixed(1)} Mbps` : '—'}
            </p>
          </div>
        </div>

        <div className="wl-pane px-4 py-3 flex-row items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-[#132647] border border-sky-200/70 dark:border-[#1F3A68] text-sky-600 dark:text-[#38BDF8] flex items-center justify-center shrink-0">
            <ArrowUp className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Upload
            </span>
            <p className="font-mono text-base font-bold text-slate-900 dark:text-white tabular-nums">
              {speedState.uploadMbps !== null ? `${speedState.uploadMbps.toFixed(1)} Mbps` : '—'}
            </p>
          </div>
        </div>

        <div className="wl-pane px-4 py-3 flex-row items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-[#10292D] border border-emerald-200/70 dark:border-emerald-700/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Waves className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Ping Latency
            </span>
            <p className="font-mono text-base font-bold text-slate-900 dark:text-white tabular-nums">
              {speedState.pingMs !== null ? `${speedState.pingMs.toFixed(1)} ms` : '—'}
            </p>
          </div>
        </div>

        <div className="wl-pane px-4 py-3 flex-row items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-[#271F14] border border-amber-200/70 dark:border-amber-700/40 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <Activity className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Packet Jitter
            </span>
            <p className="font-mono text-base font-bold text-slate-900 dark:text-white tabular-nums">
              {speedState.jitterMs !== null ? `${speedState.jitterMs.toFixed(2)} ms` : '—'}
            </p>
          </div>
        </div>
      </div>

      {/* Main Viewport: Primary Speedometer Instrument & Live Link Telemetry */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch overflow-hidden">
        <section className="lg:col-span-7 wl-pane h-full min-h-0">
          <div className="wl-pane-header">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-[#132647] text-blue-600 dark:text-[#38BDF8] flex items-center justify-center shrink-0">
                <Gauge className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                  {phaseText[speedState.phase]}
                </h2>
                <p className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                  {speedState.endpointLabel}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 text-xs font-mono text-slate-500 dark:text-slate-400 shrink-0">
              <Wifi className="w-3.5 h-3.5 text-emerald-500" />
              <span>{diagnostics?.isInternetAvailable ? 'WAN + LAN' : 'LAN Only'}</span>
            </div>
          </div>

          <div className="p-5 flex-1 min-h-0 flex flex-col items-center justify-center gap-4">
            <div className="relative flex-1 min-h-0 flex items-center justify-center w-full max-w-sm">
              <svg
                viewBox="0 0 280 220"
                className="w-full h-full max-h-[210px] object-contain"
                aria-label="Speedometer gauge"
              >
                {tickMarks.map((tick, idx) => (
                  <line
                    key={idx}
                    x1={tick.x1}
                    y1={tick.y1}
                    x2={tick.x2}
                    y2={tick.y2}
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    className="text-slate-300 dark:text-[#1C3152]"
                  />
                ))}
                <g transform="translate(140, 128) rotate(150)">
                  <circle
                    r={radius}
                    cx="0"
                    cy="0"
                    fill="none"
                    stroke="currentColor"
                    className="text-slate-200 dark:text-[#142544]"
                    strokeWidth="13"
                    strokeLinecap="round"
                    strokeDasharray={`${sweepLength} ${circumference}`}
                  />
                  <circle
                    r={radius}
                    cx="0"
                    cy="0"
                    fill="none"
                    stroke={speedState.phase === 'MEASURING_UPLOAD' ? '#38BDF8' : '#2B82FF'}
                    className="transition-all duration-200"
                    strokeWidth="13"
                    strokeLinecap="round"
                    strokeDasharray={`${activeLength} ${circumference}`}
                  />
                </g>
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center pt-4 pointer-events-none">
                <span className="font-mono text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-white tabular-nums">
                  {activeMbps > 0 ? activeMbps.toFixed(1) : '0.0'}
                </span>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-1">
                  Mbps {speedState.phase === 'MEASURING_UPLOAD' ? 'Upload' : 'Download'}
                </span>
              </div>
            </div>

            <div className="w-full max-w-md space-y-2 shrink-0">
              <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                <span>{phaseText[speedState.phase]}</span>
                <span>{progressPct}%</span>
              </div>
              <div className="h-2 w-full bg-slate-100 dark:bg-[#081224] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#2B82FF] transition-all duration-200"
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              {speedState.errorMessage && (
                <p className="text-xs text-red-600 dark:text-red-400 text-center pt-1">
                  {speedState.errorMessage}
                </p>
              )}

              {speedState.phase === 'FAILED' && endpointMode === 'cloudflare' && onRetryLocalSpeed && (
                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    onClick={onRetryLocalSpeed}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl wl-btn-secondary whitespace-nowrap shrink-0"
                  >
                    Retry on Local LAN Relay
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="wl-pane-footer">
            <span>{progressPct}% progress</span>
            <span>{currentUser ? `${currentUser.username} · ${currentUser.role}` : 'Guest Session'}</span>
          </div>
        </section>

        <section className="lg:col-span-5 wl-pane h-full min-h-0">
          <div className="wl-pane-header">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-[#132647] text-blue-600 dark:text-[#38BDF8] flex items-center justify-center shrink-0">
                <Server className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                  Link &amp; Endpoint Diagnostics
                </h2>
                <p className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                  Active Socket Stream Telemetry
                </p>
              </div>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-hidden flex flex-col justify-between">
            <table className="w-full text-left border-collapse text-xs">
              <tbody className="divide-y divide-slate-100 dark:divide-[#162742]">
                <tr>
                  <td className="py-3 pl-4 pr-2 text-slate-500 dark:text-slate-400">Active Probe</td>
                  <td className="py-3 pr-4 text-right font-medium text-slate-900 dark:text-white">
                    {endpointMode === 'cloudflare' ? 'Cloudflare Global WAN' : 'Local LAN Relay'}
                  </td>
                </tr>
                <tr>
                  <td className="py-3 pl-4 pr-2 text-slate-500 dark:text-slate-400">Target Label</td>
                  <td className="py-3 pr-4 text-right font-mono text-slate-700 dark:text-slate-200 truncate max-w-[200px]">
                    {speedState.endpointLabel}
                  </td>
                </tr>
                <tr>
                  <td className="py-3 pl-4 pr-2 text-slate-500 dark:text-slate-400">Interface</td>
                  <td className="py-3 pr-4 text-right font-mono text-slate-900 dark:text-white">
                    {diagnostics?.transportLabel || 'LAN'}
                  </td>
                </tr>
                <tr>
                  <td className="py-3 pl-4 pr-2 text-slate-500 dark:text-slate-400">Local LAN IP</td>
                  <td className="py-3 pr-4 text-right font-mono text-slate-900 dark:text-white tabular-nums">
                    {diagnostics?.localIpv4 || '127.0.0.1'}
                  </td>
                </tr>
                <tr>
                  <td className="py-3 pl-4 pr-2 text-slate-500 dark:text-slate-400">Download Rate</td>
                  <td className="py-3 pr-4 text-right font-mono font-semibold text-blue-600 dark:text-[#60A5FA] tabular-nums">
                    {speedState.downloadMbps !== null ? `${speedState.downloadMbps.toFixed(1)} Mbps` : 'Pending'}
                  </td>
                </tr>
                <tr>
                  <td className="py-3 pl-4 pr-2 text-slate-500 dark:text-slate-400">Upload Rate</td>
                  <td className="py-3 pr-4 text-right font-mono font-semibold text-sky-600 dark:text-[#38BDF8] tabular-nums">
                    {speedState.uploadMbps !== null ? `${speedState.uploadMbps.toFixed(1)} Mbps` : 'Pending'}
                  </td>
                </tr>
                <tr>
                  <td className="py-3 pl-4 pr-2 text-slate-500 dark:text-slate-400">Latency / Jitter</td>
                  <td className="py-3 pr-4 text-right font-mono text-slate-700 dark:text-slate-200 tabular-nums">
                    {speedState.pingMs !== null ? `${speedState.pingMs.toFixed(1)} ms` : '—'} ·{' '}
                    {speedState.jitterMs !== null ? `${speedState.jitterMs.toFixed(2)} ms` : '—'}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="wl-pane-footer">
            <span>{isRunning ? 'Stream Active' : 'Stream Idle'}</span>
            <span>HTTP / WireProtocol</span>
          </div>
        </section>
      </div>

      <PageStatusBanner
        headline="Ready to benchmark network throughput and latency."
        description="Switch between Cloudflare Global WAN probes and zero-overhead Local LAN Relay streams anytime."
        isConnected={hasActivePeer}
        isLanReady={hostDiscoverable || Boolean(diagnostics?.localIpv4)}
      />
    </div>
  );
}
