import { Search, Trash2, TrendingUp } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { SpeedTestRecord } from '../types';
import { formatClockTime } from '../utils/format';

interface SpeedHistoryViewProps {
  records: SpeedTestRecord[];
  onDeleteRecord: (id: string) => void;
  onClearAll: () => void;
}

export function SpeedHistoryView({
  records,
  onDeleteRecord,
  onClearAll,
}: SpeedHistoryViewProps) {
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return records;
    return records.filter(
      (r) =>
        r.endpointLabel.toLowerCase().includes(q) ||
        r.transportLabel.toLowerCase().includes(q)
    );
  }, [records, search]);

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

  // Reverse chronological for left-to-right timeline chart (last 12 tests)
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
    <div className="slide-enter space-y-6">
      {/* 4-Up KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Saved Benchmarks</p>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {records.length}
          </p>
        </div>
        <div className="bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Peak Download</p>
          <p className="mt-2 font-mono text-2xl font-bold text-blue-700 dark:text-[#60A5FA] tabular-nums">
            {stats.peakDown.toFixed(1)} Mbps
          </p>
        </div>
        <div className="bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Mean Upload</p>
          <p className="mt-2 font-mono text-2xl font-bold text-sky-700 dark:text-[#38BDF8] tabular-nums">
            {records.length ? `${stats.avgUp.toFixed(1)} Mbps` : '—'}
          </p>
        </div>
        <div className="bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Mean Ping RTT</p>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {records.length ? `${stats.avgPing.toFixed(1)} ms` : '—'}
          </p>
        </div>
      </div>

      {/* Throughput Trajectory Chart */}
      {chartPoints && (
        <section className="bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
              <TrendingUp className="w-4 h-4 text-blue-600 dark:text-[#38BDF8]" />
              <span>Throughput Trend (Recent Sessions)</span>
            </div>
            <div className="flex items-center gap-4 text-slate-500 dark:text-slate-400 font-mono">
              <span className="text-blue-600 dark:text-[#38BDF8]">Download</span>
              <span aria-hidden="true">·</span>
              <span className="text-sky-600 dark:text-[#38BDF8]">Upload</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">Max {chartPoints.maxVal.toFixed(0)} Mbps</span>
            </div>
          </div>
          <svg
            viewBox={`0 0 ${chartPoints.w} ${chartPoints.h}`}
            className="w-full h-36 overflow-visible"
            aria-label="Speed history trend chart"
          >
            <line
              x1="12"
              y1={chartPoints.h - 14}
              x2={chartPoints.w - 12}
              y2={chartPoints.h - 14}
              stroke="currentColor"
              className="text-slate-200 dark:text-[#22304A]"
              strokeWidth="1"
            />
            <line
              x1="12"
              y1={chartPoints.h / 2}
              x2={chartPoints.w - 12}
              y2={chartPoints.h / 2}
              stroke="currentColor"
              strokeDasharray="4 4"
              className="text-slate-200 dark:text-[#22304A]"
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
              stroke="#2B7FFF"
              className="dark:stroke-[#2B7FFF]"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={chartPoints.downPolyline}
            />
          </svg>
        </section>
      )}

      {/* Detailed Tabular Ledger */}
      <section className="bg-white dark:bg-[#141D2F] border border-slate-200 dark:border-[#22304A] rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-[#22304A] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by endpoint or interface..."
              className="w-full pl-9 pr-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-[#22304A] bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2B7FFF]"
            />
          </div>
          {records.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#22304A] text-slate-600 dark:text-slate-300 hover:text-red-500 whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear History
            </button>
          )}
        </div>

        {filtered.length === 0 ? (
          <div className="py-14 px-6 text-center">
            <p className="text-sm font-medium text-slate-900 dark:text-white">
              No saved speed benchmarks yet
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Completed measurements from the Speed Monitor are stored locally here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#22304A] text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-[#0B1120]/60">
                  <th className="py-2.5 px-4">Endpoint & Interface</th>
                  <th className="py-2.5 px-4 text-right">Download</th>
                  <th className="py-2.5 px-4 text-right">Upload</th>
                  <th className="py-2.5 px-4 text-right">Ping</th>
                  <th className="py-2.5 px-4 text-right">Jitter</th>
                  <th className="py-2.5 px-4 text-right">Time</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#22304A] text-xs font-mono tabular-nums">
                {filtered.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50 dark:hover:bg-[#1B2735]/40">
                    <td className="py-2.5 px-4 font-sans">
                      <p className="font-medium text-slate-900 dark:text-white">
                        {rec.endpointLabel}
                      </p>
                      <p className="text-slate-500 dark:text-slate-400">{rec.transportLabel}</p>
                    </td>
                    <td className="py-2.5 px-4 text-right text-blue-700 dark:text-[#60A5FA] font-semibold">
                      {rec.downloadMbps.toFixed(1)} Mbps
                    </td>
                    <td className="py-2.5 px-4 text-right text-sky-700 dark:text-[#38BDF8]">
                      {rec.uploadMbps.toFixed(1)} Mbps
                    </td>
                    <td className="py-2.5 px-4 text-right text-slate-700 dark:text-slate-300">
                      {rec.pingMs.toFixed(1)} ms
                    </td>
                    <td className="py-2.5 px-4 text-right text-slate-500 dark:text-slate-400">
                      {rec.jitterMs.toFixed(2)} ms
                    </td>
                    <td className="py-2.5 px-4 text-right text-slate-500 dark:text-slate-400">
                      {formatClockTime(rec.measuredAtMs)}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onDeleteRecord(rec.id)}
                        className="p-1.5 rounded text-slate-400 hover:text-red-500"
                        aria-label="Delete speed record"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
