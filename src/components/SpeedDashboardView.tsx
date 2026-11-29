import {
  ArrowDown,
  ArrowUp,
  Gauge,
  Globe,
  History,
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
  SpeedTestRecord,
} from '../types';
import { formatClockTime } from '../utils/format';
import { PageHeaderBanner, PageStatusBanner } from './PageBannerFooter';

interface SpeedDashboardViewProps {
  currentUser: AuthenticatedUser | null;
  diagnostics: NetworkDiagnosticsInfo | null;
  speedState: LiveSpeedState;
  endpointMode: 'cloudflare' | 'local';
  recentHistory: SpeedTestRecord[];
  hostDiscoverable?: boolean;
  hasActivePeer?: boolean;
  onSelectEndpoint: (mode: 'cloudflare' | 'local') => void;
  onRunSpeedTest: () => void;
  onRetryLocalSpeed?: () => void;
  onCancelSpeedTest: () => void;
  onOpenAccount: () => void;
  onOpenHistory: () => void;
}

export function SpeedDashboardView({
  currentUser,
  diagnostics,
  speedState,
  endpointMode,
  recentHistory,
  hostDiscoverable = false,
  hasActivePeer = false,
  onSelectEndpoint,
  onRunSpeedTest,
  onRetryLocalSpeed,
  onCancelSpeedTest,
  onOpenAccount,
  onOpenHistory,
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
  const radius = 92;
  const circumference = 2 * Math.PI * radius;
  const sweepLength = circumference * (240 / 360);
  const activeLength = sweepLength * fraction;

  const tickMarks = [0, 0.25, 0.5, 0.75, 1].map((t) => {
    const angleDeg = 150 + t * 240;
    const rad = (angleDeg * Math.PI) / 180;
    const x1 = 130 + Math.cos(rad) * 74;
    const y1 = 122 + Math.sin(rad) * 74;
    const x2 = 130 + Math.cos(rad) * 81;
    const y2 = 122 + Math.sin(rad) * 81;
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

  const avgRecentDown =
    recentHistory.length > 0
      ? recentHistory.reduce((a, b) => a + b.downloadMbps, 0) / recentHistory.length
      : null;

  return (
    <div className="slide-enter flex-1 h-full min-h-0 flex flex-col gap-3 overflow-hidden">
      <PageHeaderBanner
        icon={Gauge}
        title="Speed Monitor"
        subtitle="Measure real-time WAN throughput or local Wi-Fi / LAN WireProtocol relay latency"
        connectedPeerName={hasActivePeer ? 'Active Peer Session' : null}
        connectedPeerPlatform={diagnostics?.transportLabel || 'LAN'}
        hostDiscoverable={hostDiscoverable}
        onDeviceCardClick={() => onSelectEndpoint(endpointMode === 'cloudflare' ? 'local' : 'cloudflare')}
      />

      {/* Top Action Toolbar */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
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

          <button
            type="button"
            disabled={isRunning}
            onClick={() => onSelectEndpoint('cloudflare')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl disabled:opacity-50 whitespace-nowrap shrink-0 ${
              endpointMode === 'cloudflare' ? 'wl-btn-contrast' : 'wl-btn-secondary'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            Cloudflare Global
          </button>

          <button
            type="button"
            disabled={isRunning}
            onClick={() => onSelectEndpoint('local')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl disabled:opacity-50 whitespace-nowrap shrink-0 ${
              endpointMode === 'local' ? 'wl-btn-contrast' : 'wl-btn-secondary'
            }`}
          >
            <Server className="w-3.5 h-3.5" />
            Local LAN Relay
          </button>

          {currentUser && currentUser.role !== 'LOGGED_OUT' ? (
            <button
              type="button"
              onClick={onOpenHistory}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl wl-btn-secondary whitespace-nowrap shrink-0"
            >
              <History className="w-3.5 h-3.5 text-slate-400" />
              Full History
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAccount}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl wl-btn-secondary whitespace-nowrap shrink-0"
            >
              Sign In / Settings
            </button>
          )}
        </div>

        <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
          {diagnostics?.transportLabel || 'LAN'} · {diagnostics?.localIpv4 || '127.0.0.1'}
        </span>
      </div>

      {/* 4-Up Icon-Badge Telemetry KPIs */}
      <div className="shrink-0 grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="wl-pane px-3.5 py-2.5 flex-row items-center gap-3">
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
            <span className="block text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
              {avgRecentDown !== null ? `Avg ${avgRecentDown.toFixed(1)} Mbps` : 'HTTP GET Stream'}
            </span>
          </div>
        </div>

        <div className="wl-pane px-3.5 py-2.5 flex-row items-center gap-3">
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
            <span className="block text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
              HTTP POST Stream
            </span>
          </div>
        </div>

        <div className="wl-pane px-3.5 py-2.5 flex-row items-center gap-3">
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
            <span className="block text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
              Mean Socket RTT
            </span>
          </div>
        </div>

        <div className="wl-pane px-3.5 py-2.5 flex-row items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-[#271F14] border border-amber-200/70 dark:border-amber-700/40 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <ActivityIconFallback />
          </div>
          <div className="min-w-0">
            <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Packet Jitter
            </span>
            <p className="font-mono text-base font-bold text-slate-900 dark:text-white tabular-nums">
              {speedState.jitterMs !== null ? `${speedState.jitterMs.toFixed(2)} ms` : '—'}
            </p>
            <span className="block text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
              Delta Variance
            </span>
          </div>
        </div>
      </div>

      {/* Main Split: Speedometer & Recent Ledger */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch overflow-hidden">
        <section className="lg:col-span-5 wl-pane h-full min-h-0">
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
              <span>{diagnostics?.isInternetAvailable ? 'WAN+LAN' : 'LAN'}</span>
            </div>
          </div>

          <div className="p-4 flex-1 min-h-0 flex flex-col items-center justify-center gap-3">
            <div className="relative flex items-center justify-center min-h-0">
              <svg width="240" height="196" viewBox="0 0 260 214" className="max-h-[185px] w-auto" aria-label="Speedometer gauge">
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
                <g transform="translate(130, 122) rotate(150)">
                  <circle
                    r={radius}
                    cx="0"
                    cy="0"
                    fill="none"
                    stroke="currentColor"
                    className="text-slate-200 dark:text-[#142544]"
                    strokeWidth="12"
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
                    strokeWidth="12"
                    strokeLinecap="round"
                    strokeDasharray={`${activeLength} ${circumference}`}
                  />
                </g>
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center pt-5">
                <span className="font-mono text-4xl font-bold tracking-tight text-slate-900 dark:text-white tabular-nums">
                  {activeMbps > 0 ? activeMbps.toFixed(1) : '0.0'}
                </span>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-1">
                  Mbps {speedState.phase === 'MEASURING_UPLOAD' ? 'Upload' : 'Download'}
                </span>
              </div>
            </div>

            <div className="w-full space-y-3">
              <div className="h-1.5 w-full bg-slate-100 dark:bg-[#081224] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#2B82FF] transition-all duration-200"
                  style={{ width: `${Math.round(speedState.progress * 100)}%` }}
                />
              </div>

              {speedState.errorMessage && (
                <p className="text-xs text-red-600 dark:text-red-400 text-center">
                  {speedState.errorMessage}
                </p>
              )}

              {speedState.phase === 'FAILED' && endpointMode === 'cloudflare' && onRetryLocalSpeed && (
                <div className="flex justify-center">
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
            <span>{Math.round(speedState.progress * 100)}% progress</span>
            <span>{currentUser ? `${currentUser.username} · ${currentUser.role}` : 'Guest Session'}</span>
          </div>
        </section>

        <section className="lg:col-span-7 wl-pane h-full min-h-0">
          <div className="wl-pane-header">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-[#132647] text-blue-600 dark:text-[#38BDF8] flex items-center justify-center shrink-0">
                <History className="w-4 h-4" />
              </div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                Recent Speed Benchmarks ({recentHistory.length})
              </h2>
            </div>

            {currentUser && currentUser.role !== 'LOGGED_OUT' ? (
              <button
                type="button"
                onClick={onOpenHistory}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg wl-btn-contrast shrink-0"
              >
                View Full History
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAccount}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg wl-btn-contrast shrink-0"
              >
                Sign In to Save
              </button>
            )}
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto overflow-x-auto">
            {!currentUser || currentUser.role === 'LOGGED_OUT' ? (
              <div className="py-16 px-6 text-center space-y-3">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  Save Speed Benchmarks &amp; Unlock Full LAN Suite
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Sign in with a Normal Account for local history, or activate an Advanced Account for encrypted Remote Control, File Relay &amp; Host Mode.
                </p>
                <button
                  type="button"
                  onClick={onOpenAccount}
                  className="px-4 py-2 text-xs font-semibold rounded-xl wl-btn-primary"
                >
                  Open Settings &amp; Account
                </button>
              </div>
            ) : recentHistory.length === 0 ? (
              <p className="py-16 px-6 text-center text-xs text-slate-500 dark:text-slate-400">
                Run a speed measurement on the left to store your first benchmark locally.
              </p>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-[#1A2D4C] text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/60 dark:bg-[#0A1426]/70">
                    <th className="py-2.5 pl-4 pr-2">Endpoint</th>
                    <th className="py-2.5 px-2">Transport</th>
                    <th className="py-2.5 px-2 text-right">Download</th>
                    <th className="py-2.5 px-2 text-right">Upload</th>
                    <th className="py-2.5 px-2 text-right">Ping</th>
                    <th className="py-2.5 pr-4 text-right">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#162742] text-xs font-mono tabular-nums">
                  {recentHistory.slice(0, 7).map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-[#122240]/60">
                      <td className="py-2.5 pl-4 pr-2 font-sans font-medium text-slate-900 dark:text-white truncate max-w-[180px]">
                        {item.endpointLabel}
                      </td>
                      <td className="py-2.5 px-2 font-sans text-slate-500 dark:text-slate-400">
                        {item.transportLabel}
                      </td>
                      <td className="py-2.5 px-2 text-right text-blue-600 dark:text-[#60A5FA] font-semibold">
                        ↓ {item.downloadMbps.toFixed(1)} Mbps
                      </td>
                      <td className="py-2.5 px-2 text-right text-sky-600 dark:text-[#38BDF8]">
                        ↑ {item.uploadMbps.toFixed(1)} Mbps
                      </td>
                      <td className="py-2.5 px-2 text-right text-slate-600 dark:text-slate-300">
                        {item.pingMs.toFixed(0)} ms
                      </td>
                      <td className="py-2.5 pr-4 text-right text-slate-400">
                        {formatClockTime(item.measuredAtMs)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="wl-pane-footer">
            <span>{Math.min(7, recentHistory.length)} recent record(s)</span>
            <span>Local Benchmark Store</span>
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

function ActivityIconFallback() {
  return <Waves className="w-5 h-5" />;
}
