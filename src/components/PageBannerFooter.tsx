import { CheckCircle2, ChevronRight, Smartphone, Wifi, Zap } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

interface PageHeaderBannerProps {
  icon: LucideIcon;
  title: string;
  subtitle: string;
  connectedPeerName?: string | null;
  connectedPeerPlatform?: string | null;
  hostDiscoverable?: boolean;
  onDeviceCardClick?: () => void;
  rightSlot?: React.ReactNode;
}

export function PageHeaderBanner({
  icon: Icon,
  title,
  subtitle,
  connectedPeerName,
  connectedPeerPlatform,
  hostDiscoverable,
  onDeviceCardClick,
  rightSlot,
}: PageHeaderBannerProps) {
  return (
    <div className="shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#2B82FF] to-[#1660E6] text-white flex items-center justify-center shadow-lg shadow-blue-500/25 shrink-0">
          <Icon className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white truncate leading-tight">
            {title}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
            {subtitle}
          </p>
        </div>
      </div>

      {rightSlot ? (
        <div className="shrink-0">{rightSlot}</div>
      ) : onDeviceCardClick ? (
        <button
          type="button"
          onClick={onDeviceCardClick}
          className="wl-pane px-3.5 py-2 flex-row items-center gap-3 text-left hover:border-blue-500/50 transition-colors shrink-0"
        >
          <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-[#142544] text-blue-600 dark:text-[#38BDF8] flex items-center justify-center shrink-0">
            <Smartphone className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <span className="block text-xs font-semibold text-slate-900 dark:text-white whitespace-nowrap">
              {connectedPeerName ? 'Connected Device' : 'Auto-Connect Device'}
            </span>
            <span className="flex items-center gap-1.5 text-[11px] font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  connectedPeerName
                    ? 'bg-emerald-500'
                    : hostDiscoverable
                    ? 'bg-blue-500'
                    : 'bg-amber-500'
                }`}
              />
              {connectedPeerName
                ? `${connectedPeerName}${connectedPeerPlatform ? ` · ${connectedPeerPlatform}` : ''}`
                : hostDiscoverable
                ? 'LAN Ready · Tap to Connect'
                : 'Standby · Tap to Scan'}
            </span>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 ml-1" />
        </button>
      ) : null}
    </div>
  );
}

interface PageStatusBannerProps {
  headline: string;
  description: string;
  isConnected: boolean;
  isLanReady?: boolean;
  statusLabel?: string;
}

export function PageStatusBanner({
  headline,
  description,
  isConnected,
  isLanReady = true,
  statusLabel,
}: PageStatusBannerProps) {
  const active = isConnected || isLanReady;
  const label =
    statusLabel ||
    (isConnected ? 'Connection Stable' : isLanReady ? 'LAN Ready' : 'Standby');

  return (
    <section className="shrink-0 wl-pane px-4 py-2.5 flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-[#132647] border border-blue-200 dark:border-[#1F3A68] text-blue-600 dark:text-[#38BDF8] flex items-center justify-center shrink-0">
          <Zap className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
            {headline}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {description}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
        <div
          className={`inline-flex items-center gap-2 px-3 py-1 rounded-xl border text-xs font-semibold whitespace-nowrap ${
            active
              ? 'wl-status-pill'
              : 'bg-slate-100 dark:bg-[#0E192E] border-slate-200 dark:border-[#1D3254] text-slate-500 dark:text-slate-400'
          }`}
        >
          {active ? (
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <Wifi className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>{label}</span>
          <svg width="16" height="14" viewBox="0 0 16 14" fill="none" aria-hidden="true">
            <rect
              x="1"
              y="9"
              width="2.5"
              height="4"
              rx="0.8"
              className={active ? 'fill-emerald-500' : 'fill-slate-400'}
            />
            <rect
              x="5"
              y="6.5"
              width="2.5"
              height="6.5"
              rx="0.8"
              className={active ? 'fill-emerald-500' : 'fill-slate-400/60'}
            />
            <rect
              x="9"
              y="4"
              width="2.5"
              height="9"
              rx="0.8"
              className={active ? 'fill-emerald-500' : 'fill-slate-400/40'}
            />
            <rect
              x="13"
              y="1.5"
              width="2.5"
              height="11.5"
              rx="0.8"
              className={isConnected ? 'fill-emerald-500' : active ? 'fill-emerald-500/45' : 'fill-slate-400/30'}
            />
          </svg>
        </div>
      </div>
    </section>
  );
}
