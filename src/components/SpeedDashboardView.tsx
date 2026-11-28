import { ArrowDown, ArrowUp, Play, RefreshCw, Square, Waves, Wifi } from 'lucide-react';
import type {
  AuthenticatedUser,
  LiveSpeedState,
  NetworkDiagnosticsInfo,
  SpeedTestRecord,
} from '../types';
import { formatClockTime } from '../utils/format';

interface SpeedDashboardViewProps {
  currentUser: AuthenticatedUser | null;
  diagnostics: NetworkDiagnosticsInfo | null;
  speedState: LiveSpeedState;
  endpointMode: 'cloudflare' | 'local';
  recentHistory: SpeedTestRecord[];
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

  // Precision 240-degree speedometer arc + calibrated tick geometry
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
    <div className="slide-enter space-y-6">
      {/* Contextual Network Readiness Bar */}
      <section className="bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-10 h-10 rounded-lg bg-blue-50 dark:bg-[#1B2A4A] text-blue-600 dark:text-[#38BDF8] flex items-center justify-center shrink-0">
            <Wifi className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <span className="truncate">{diagnostics?.transportLabel || 'Inspecting Adapter'}</span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {diagnostics?.localIpv4 || '127.0.0.1'}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              {diagnostics?.hotspotDetected
                ? 'Mobile Hotspot bridge detected'
                : diagnostics?.isInternetAvailable
                ? 'Validated WAN & LAN ready'
                : 'Local Wi-Fi / LAN adapter ready'}
              {' · '}
              {currentUser ? `${currentUser.username} · ${currentUser.role}` : 'Guest Session'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#0B1120] border border-slate-200 dark:border-[#22304A] rounded-lg">
            <button
              type="button"
              onClick={() => onSelectEndpoint('cloudflare')}
              disabled={isRunning}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                endpointMode === 'cloudflare'
                  ? 'bg-white dark:bg-[#1B253B] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Cloudflare Global
            </button>
            <button
              type="button"
              onClick={() => onSelectEndpoint('local')}
              disabled={isRunning}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                endpointMode === 'local'
                  ? 'bg-white dark:bg-[#1B253B] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Local LAN Relay
            </button>
          </div>

          {!currentUser && (
            <button
              type="button"
              onClick={onOpenAccount}
              className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#22304A] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1B2735] whitespace-nowrap shrink-0"
            >
              Sign In
            </button>
          )}
        </div>
      </section>

      {/* Primary Hero Split: Precision Speedometer & 4-Up Telemetry */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-6 bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl p-6 flex flex-col items-center justify-between">
          <div className="w-full flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium">{phaseText[speedState.phase]}</span>
            <span className="font-mono">{speedState.endpointLabel}</span>
          </div>

          {/* Calibrated SVG Arc Gauge */}
          <div className="relative my-3 flex items-center justify-center">
            <svg width="260" height="214" viewBox="0 0 260 214" aria-label="Speedometer gauge">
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
                  className="text-slate-300 dark:text-[#22304A]"
                />
              ))}
              <g transform="translate(130, 122) rotate(150)">
                <circle
                  r={radius}
                  cx="0"
                  cy="0"
                  fill="none"
                  stroke="currentColor"
                  className="text-slate-200 dark:text-[#1B2735]"
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeDasharray={`${sweepLength} ${circumference}`}
                />
                <circle
                  r={radius}
                  cx="0"
                  cy="0"
                  fill="none"
                  stroke={speedState.phase === 'MEASURING_UPLOAD' ? '#38BDF8' : '#2B7FFF'}
                  className="dark:stroke-[#2B7FFF] transition-all duration-200"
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

          <div className="w-full space-y-3.5">
            <div className="h-1.5 w-full bg-slate-100 dark:bg-[#0B1120] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#2B7FFF] transition-all duration-200"
                style={{ width: `${Math.round(speedState.progress * 100)}%` }}
              />
            </div>

            {speedState.errorMessage && (
              <p className="text-xs text-red-600 dark:text-red-400 text-center">
                {speedState.errorMessage}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {isRunning ? (
                <button
                  type="button"
                  onClick={onCancelSpeedTest}
                  className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold rounded-lg bg-red-600 text-white hover:bg-red-700 transition-colors whitespace-nowrap shrink-0"
                >
                  <Square className="w-4 h-4" />
                  Stop Measurement
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={onRunSpeedTest}
                    className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold rounded-lg wl-btn-primary transition-all whitespace-nowrap shrink-0"
                  >
                    {speedState.phase === 'COMPLETED' ? (
                      <RefreshCw className="w-4 h-4" />
                    ) : (
                      <Play className="w-4 h-4" />
                    )}
                    {speedState.phase === 'COMPLETED' ? 'Measure Again' : 'Start Speed Test'}
                  </button>
                  {speedState.phase === 'FAILED' && endpointMode === 'cloudflare' && onRetryLocalSpeed && (
                    <button
                      type="button"
                      onClick={onRetryLocalSpeed}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#1B263B] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#23314D] whitespace-nowrap shrink-0"
                    >
                      Retry on Local LAN Relay
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </section>

        {/* 2x2 Calibrated Metric Grid */}
        <section className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>Download Throughput</span>
              <ArrowDown className="w-4 h-4 text-blue-600 dark:text-[#60A5FA]" />
            </div>
            <div className="mt-4">
              <p className="font-mono text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
                {speedState.downloadMbps !== null ? speedState.downloadMbps.toFixed(1) : '—'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                Mbps{avgRecentDown !== null ? ` · Avg ${avgRecentDown.toFixed(1)}` : ' · HTTP payload'}
              </p>
            </div>
          </div>

          <div className="bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>Upload Throughput</span>
              <ArrowUp className="w-4 h-4 text-sky-600 dark:text-[#38BDF8]" />
            </div>
            <div className="mt-4">
              <p className="font-mono text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
                {speedState.uploadMbps !== null ? speedState.uploadMbps.toFixed(1) : '—'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Mbps upstream stream
              </p>
            </div>
          </div>

          <div className="bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>Ping Latency</span>
              <Waves className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div className="mt-4">
              <p className="font-mono text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
                {speedState.pingMs !== null ? speedState.pingMs.toFixed(1) : '—'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">ms mean RTT</p>
            </div>
          </div>

          <div className="bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>Packet Jitter</span>
              <Waves className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            </div>
            <div className="mt-4">
              <p className="font-mono text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
                {speedState.jitterMs !== null ? speedState.jitterMs.toFixed(2) : '—'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                ms RTT deviation
              </p>
            </div>
          </div>
        </section>
      </div>

      {/* Role-Gated Recent Speed History or Account Unlock Bar */}
      {currentUser && currentUser.role !== 'LOGGED_OUT' ? (
        <section className="bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-[#22304A] flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Recent Speed Benchmarks · {recentHistory.length}
            </h2>
            <button
              type="button"
              onClick={onOpenHistory}
              className="text-xs font-medium text-blue-600 dark:text-[#60A5FA] hover:underline whitespace-nowrap shrink-0"
            >
              View Full History
            </button>
          </div>
          {recentHistory.length === 0 ? (
            <p className="p-6 text-xs text-slate-500 dark:text-slate-400">
              Run a speed measurement above to store your first benchmark locally.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-[#22304A]">
              {recentHistory.slice(0, 4).map((item) => (
                <div
                  key={item.id}
                  className="px-5 py-3 flex items-center justify-between gap-4 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                      {item.endpointLabel}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {item.transportLabel} · {formatClockTime(item.measuredAtMs)}
                    </p>
                  </div>
                  <div className="flex items-center gap-5 font-mono text-xs tabular-nums shrink-0">
                    <span className="text-blue-700 dark:text-[#60A5FA] font-semibold">
                      ↓ {item.downloadMbps.toFixed(1)} Mbps
                    </span>
                    <span className="text-sky-700 dark:text-[#38BDF8]">
                      ↑ {item.uploadMbps.toFixed(1)} Mbps
                    </span>
                    <span className="text-slate-600 dark:text-slate-300">
                      {item.pingMs.toFixed(0)} ms
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : (
        <section className="bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Save Speed Benchmarks & Unlock Full LAN Suite
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Sign in with a Normal Account for local history, or activate an Advanced Account for encrypted Remote Control, File Relay & Host Mode.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenAccount}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white whitespace-nowrap shrink-0"
          >
            Open Account Portal
          </button>
        </section>
      )}
    </div>
  );
}
