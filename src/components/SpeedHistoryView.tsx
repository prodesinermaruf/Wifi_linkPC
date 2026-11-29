import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Clock,
  History,
  Search,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { SpeedTestRecord } from '../types';
import { formatClockTime } from '../utils/format';
import { PageHeaderBanner, PageStatusBanner } from './PageBannerFooter';

interface SpeedHistoryViewProps {
  records: SpeedTestRecord[];
  isConnected?: boolean;
  isLanReady?: boolean;
  onDeleteRecord: (id: string) => void;
  onClearAll: () => void;
}

const HISTORY_PAGE_SIZE = 8;

export function SpeedHistoryView({
  records,
  isConnected = false,
  isLanReady = true,
  onDeleteRecord,
  onClearAll,
}: SpeedHistoryViewProps) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return records;
    return records.filter(
      (r) =>
        r.endpointLabel.toLowerCase().includes(q) ||
        r.transportLabel.toLowerCase().includes(q)
    );
  }, [records, search]);

  useEffect(() => {
    setPage(1);
  }, [search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / HISTORY_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedRecords = useMemo(() => {
    const start = (safePage - 1) * HISTORY_PAGE_SIZE;
    return filtered.slice(start, start + HISTORY_PAGE_SIZE);
  }, [filtered, safePage]);

  const stats = useMemo(() => {
    if (records.length === 0) {
      return { peakDown: 0, avgDown: 0, avgUp: 0, avgPing: 0 };
    }
    const peakDown = Math.max(...records.map((r) => r.downloadMbps));
    const avgDown = records.reduce((a, b) => a + b.downloadMbps, 0) / records.length;
    const avgUp = records.reduce((a, b) => a + b.uploadMbps, 0) / records.length;
    const avgPing = records.reduce((a, b) => a + b.pingMs, 0) / records.length;
    return { peakDown, avgDown, avgUp, avgPing };
  }, [records]);

  const chartPoints = useMemo(() => {
    const recent = records.slice(0, 12).reverse();
    if (recent.length < 2) return null;
    const maxVal = Math.max(
      10,
      ...recent.map((r) => Math.max(r.downloadMbps, r.uploadMbps))
    );
    const w = 720;
    const h = 140;
    const padX = 12;
    const padY = 14;
    const toCoords = (vals: number[]) =>
      vals
        .map((v, i) => {
          const x = padX + (i / (vals.length - 1)) * (w - padX * 2);
          const y = h - padY - (v / maxVal) * (h - padY * 2);
          return `${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(' ');
    return {
      w,
      h,
      maxVal,
      downPolyline: toCoords(recent.map((r) => r.downloadMbps)),
      upPolyline: toCoords(recent.map((r) => r.uploadMbps)),
    };
  }, [records]);

  return (
    <div className="slide-enter flex-1 h-full min-h-0 flex flex-col gap-3 overflow-hidden">
      <PageHeaderBanner
        icon={History}
        title="Speed History"
        subtitle="Review historical download, upload, and latency measurements across Wi-Fi & WAN endpoints"
        rightSlot={
          records.length > 0 ? (
            <button
              type="button"
              onClick={onClearAll}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl wl-btn-secondary text-red-600 dark:text-red-400 whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear History
            </button>
          ) : undefined
        }
      />

      {/* 4-Up Icon-Badge KPI Cards */}
      <div className="shrink-0 grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="wl-pane px-3.5 py-2.5 flex-row items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-[#132647] border border-blue-200/70 dark:border-[#1F3A68] text-blue-600 dark:text-[#38BDF8] flex items-center justify-center shrink-0">
            <History className="w-4 h-4" />
          </div>
          <div>
            <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Saved Benchmarks
            </span>
            <p className="font-mono text-lg font-bold text-slate-900 dark:text-white tabular-nums">
              {records.length}
            </p>
          </div>
        </div>

        <div className="wl-pane px-3.5 py-2.5 flex-row items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-[#132647] border border-blue-200/70 dark:border-[#1F3A68] text-blue-600 dark:text-[#60A5FA] flex items-center justify-center shrink-0">
            <ArrowDown className="w-4 h-4" />
          </div>
          <div>
            <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Peak Download
            </span>
            <p className="font-mono text-lg font-bold text-blue-600 dark:text-[#60A5FA] tabular-nums">
              {stats.peakDown.toFixed(1)} Mbps
            </p>
          </div>
        </div>

        <div className="wl-pane px-3.5 py-2.5 flex-row items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-[#132647] border border-sky-200/70 dark:border-[#1F3A68] text-sky-600 dark:text-[#38BDF8] flex items-center justify-center shrink-0">
            <ArrowUp className="w-4 h-4" />
          </div>
          <div>
            <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Mean Upload
            </span>
            <p className="font-mono text-lg font-bold text-sky-600 dark:text-[#38BDF8] tabular-nums">
              {records.length ? `${stats.avgUp.toFixed(1)} Mbps` : '—'}
            </p>
          </div>
        </div>

        <div className="wl-pane px-3.5 py-2.5 flex-row items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-[#10292D] border border-emerald-200/70 dark:border-emerald-700/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Clock className="w-4 h-4" />
          </div>
          <div>
            <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Mean Ping RTT
            </span>
            <p className="font-mono text-lg font-bold text-slate-900 dark:text-white tabular-nums">
              {records.length ? `${stats.avgPing.toFixed(1)} ms` : '—'}
            </p>
          </div>
        </div>
      </div>

      {/* Throughput Trajectory Chart Pane */}
      {chartPoints && (
        <section className="wl-pane shrink-0">
          <div className="wl-pane-header">
            <div className="flex items-center gap-2 font-semibold text-sm text-slate-900 dark:text-white">
              <TrendingUp className="w-4 h-4 text-blue-600 dark:text-[#38BDF8]" />
              <span>Throughput Trend (Recent 12 Sessions)</span>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 font-mono">
              <span className="text-blue-600 dark:text-[#60A5FA]">Download</span>
              <span aria-hidden="true">·</span>
              <span className="text-sky-600 dark:text-[#38BDF8]">Upload</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">Max {chartPoints.maxVal.toFixed(0)} Mbps</span>
            </div>
          </div>
          <div className="p-3">
            <svg
              viewBox={`0 0 ${chartPoints.w} ${chartPoints.h}`}
              className="w-full h-24 overflow-visible"
              aria-label="Speed history trend chart"
            >
              <line
                x1="12"
                y1={chartPoints.h - 14}
                x2={chartPoints.w - 12}
                y2={chartPoints.h - 14}
                stroke="currentColor"
                className="text-slate-200 dark:text-[#1C3152]"
                strokeWidth="1"
              />
              <line
                x1="12"
                y1={chartPoints.h / 2}
                x2={chartPoints.w - 12}
                y2={chartPoints.h / 2}
                stroke="currentColor"
                strokeDasharray="4 4"
                className="text-slate-200 dark:text-[#1C3152]"
                strokeWidth="1"
              />
              <polyline
                fill="none"
                stroke="#38BDF8"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={chartPoints.upPolyline}
              />
              <polyline
                fill="none"
                stroke="#2B82FF"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={chartPoints.downPolyline}
              />
            </svg>
          </div>
        </section>
      )}

      {/* Detailed Tabular Ledger Pane */}
      <section className="wl-pane flex-1 min-h-0">
        <div className="wl-pane-header">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-blue-600 dark:text-[#38BDF8]" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Recorded Benchmark Ledger ({filtered.length})
            </h2>
          </div>
          {records.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg wl-btn-secondary text-red-600 dark:text-red-400 whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear All
            </button>
          )}
        </div>

        <div className="wl-pane-toolbar">
          <div className="relative flex-1 min-w-0 max-w-sm">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by endpoint or interface..."
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-[#1D3254] bg-slate-50 dark:bg-[#081224] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2B82FF]"
            />
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-auto">
          {pagedRecords.length === 0 ? (
            <div className="py-14 px-6 text-center">
              <p className="text-sm font-medium text-slate-900 dark:text-white">
                No saved speed benchmarks yet
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Completed measurements from the Speed Monitor are stored locally here.
              </p>
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#1A2D4C] text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/60 dark:bg-[#0A1426]/70">
                  <th className="py-2.5 pl-4 pr-2">Endpoint &amp; Interface</th>
                  <th className="py-2.5 px-2 text-right">Download</th>
                  <th className="py-2.5 px-2 text-right">Upload</th>
                  <th className="py-2.5 px-2 text-right">Ping</th>
                  <th className="py-2.5 px-2 text-right">Jitter</th>
                  <th className="py-2.5 px-2 text-right">Time</th>
                  <th className="py-2.5 pr-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#162742] text-xs font-mono tabular-nums">
                {pagedRecords.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50 dark:hover:bg-[#122240]/60">
                    <td className="py-2.5 pl-4 pr-2 font-sans">
                      <p className="font-medium text-slate-900 dark:text-white">
                        {rec.endpointLabel}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {rec.transportLabel}
                      </p>
                    </td>
                    <td className="py-2.5 px-2 text-right text-blue-600 dark:text-[#60A5FA] font-semibold">
                      {rec.downloadMbps.toFixed(1)} Mbps
                    </td>
                    <td className="py-2.5 px-2 text-right text-sky-600 dark:text-[#38BDF8]">
                      {rec.uploadMbps.toFixed(1)} Mbps
                    </td>
                    <td className="py-2.5 px-2 text-right text-slate-700 dark:text-slate-300">
                      {rec.pingMs.toFixed(1)} ms
                    </td>
                    <td className="py-2.5 px-2 text-right text-slate-500 dark:text-slate-400">
                      {rec.jitterMs.toFixed(2)} ms
                    </td>
                    <td className="py-2.5 px-2 text-right text-slate-500 dark:text-slate-400">
                      {formatClockTime(rec.measuredAtMs)}
                    </td>
                    <td className="py-2.5 pr-4 text-right">
                      <button
                        type="button"
                        onClick={() => onDeleteRecord(rec.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-500"
                        aria-label="Delete speed record"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="wl-pane-footer">
          <span>{filtered.length} visible row(s)</span>
          <div className="inline-flex items-center gap-1.5 font-sans">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="p-1 rounded-lg wl-btn-icon disabled:opacity-40"
              aria-label="Previous history page"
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
              aria-label="Next history page"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>

      <PageStatusBanner
        headline="Historical benchmarks stored locally."
        description="Run new speed checks from any screen via the header button to track WAN and LAN stability."
        isConnected={isConnected}
        isLanReady={isLanReady}
      />
    </div>
  );
}
