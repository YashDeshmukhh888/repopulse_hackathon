import React from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertOctagon,
  AlertTriangle,
  FileWarning,
  GitCommit,
  HardDrive,
  Info,
  Radar,
  TrendingUp,
} from 'lucide-react';
import { ScanResult } from '../types/audit';
import { formatBytes } from '../utils/format';

interface GitHistoryTabProps {
  scan: ScanResult;
}

export const GitHistoryTab: React.FC<GitHistoryTabProps> = ({ scan }) => {
  const chartData = scan.commitHistory.map((c) => ({
    sha: c.sha,
    date: c.date,
    sizeMB: Number((c.totalSizeBytes / (1024 * 1024)).toFixed(2)),
    sizeKB: Math.round(c.totalSizeBytes / 1024),
    quality: c.qualityScore,
    message: c.message,
    suspicious: c.suspiciousSpike,
  }));

  const avgQuality =
    scan.commitHistory.length > 0
      ? Math.round(
          scan.commitHistory.reduce((s, c) => s + c.qualityScore, 0) /
            scan.commitHistory.length
        )
      : 0;

  const totalSpikes = scan.commitHistory.filter((c) => c.suspiciousSpike).length;
  const maxBytes = Math.max(...scan.commitHistory.map((c) => c.totalSizeBytes), 0);
  const useMB = maxBytes >= 1024 * 1024;

  return (
    <div className="space-y-6">
      {/* Top KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#111114] border border-[#27272A] rounded-2xl p-5 flex items-center justify-between">
          <div>
            <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
              Commit Message Quality
            </span>
            <p
              className={`text-2xl font-extrabold font-mono mt-1 ${
                avgQuality >= 75
                  ? 'text-emerald-400'
                  : avgQuality >= 50
                    ? 'text-amber-400'
                    : 'text-rose-400'
              }`}
            >
              {avgQuality}/100
            </p>
          </div>
          <GitCommit className="w-7 h-7 text-indigo-400/70" />
        </div>

        <div className="bg-[#111114] border border-[#27272A] rounded-2xl p-5 flex items-center justify-between">
          <div>
            <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
              Suspicious Size Spikes
            </span>
            <p
              className={`text-2xl font-extrabold font-mono mt-1 ${
                totalSpikes === 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {totalSpikes}
            </p>
          </div>
          <TrendingUp className="w-7 h-7 text-cyan-400/70" />
        </div>

        <div className="bg-[#111114] border border-[#27272A] rounded-2xl p-5 flex items-center justify-between">
          <div>
            <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
              Technical Debt Signals
            </span>
            <p
              className={`text-2xl font-extrabold font-mono mt-1 ${
                scan.technicalDebt.length === 0 ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {scan.technicalDebt.length}
            </p>
          </div>
          <Radar className="w-7 h-7 text-amber-400/70" />
        </div>
      </div>

      {/* Git History Detective Chart + Commit Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-[#111114] border border-[#27272A] rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
                Git History Detective
              </span>
              <h3 className="text-base font-bold text-zinc-100">
                Repository Footprint Growth Across Recent Commits
              </h3>
            </div>
            <span className="font-mono text-xs text-zinc-400">
              Unit: {useMB ? 'MB' : 'KB'}
            </span>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="sizeGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#06B6D4" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#06B6D4" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272A" />
                <XAxis
                  dataKey="sha"
                  stroke="#71717A"
                  tick={{ fill: '#A1A1AA', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                />
                <YAxis
                  stroke="#71717A"
                  tick={{ fill: '#A1A1AA', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#09090B',
                    borderColor: '#27272A',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: '#F4F4F5',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey={useMB ? 'sizeMB' : 'sizeKB'}
                  name={useMB ? 'Repo Size (MB)' : 'Repo Size (KB)'}
                  stroke="#06B6D4"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#sizeGradient)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {/* Commit Log Feed */}
          <div className="space-y-2 pt-2">
            {scan.commitHistory.map((commit) => (
              <div
                key={commit.sha}
                className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                  commit.suspiciousSpike
                    ? 'bg-rose-500/10 border-rose-500/30'
                    : 'bg-[#09090B] border-[#27272A]'
                }`}
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="px-1.5 py-0.5 rounded bg-zinc-900 border border-[#27272A] font-mono text-[11px] text-cyan-400">
                      {commit.sha}
                    </span>
                    <span className="text-xs font-medium text-zinc-100 truncate">
                      {commit.message}
                    </span>
                    {commit.suspiciousSpike && (
                      <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 font-mono text-[10px] font-semibold">
                        SIZE SPIKE
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-zinc-500">
                    <span>{commit.author}</span>
                    <span>{commit.date}</span>
                    <span>+{formatBytes(commit.sizeDeltaBytes)}</span>
                    {commit.largeBlobs.length > 0 && (
                      <span className="text-rose-300">
                        Blob: {commit.largeBlobs[0].path} ({formatBytes(commit.largeBlobs[0].sizeBytes)})
                      </span>
                    )}
                  </div>
                </div>

                <div className="shrink-0">
                  <span
                    className={`px-2 py-0.5 rounded font-mono text-[11px] border ${
                      commit.qualityScore >= 75
                        ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                        : commit.qualityScore >= 50
                          ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                          : 'bg-rose-500/10 text-rose-300 border-rose-500/30'
                    }`}
                  >
                    Msg {commit.qualityScore}/100
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Technical Debt Radar */}
        <div className="lg:col-span-5 bg-[#111114] border border-[#27272A] rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
                Codebase Health Signals
              </span>
              <h3 className="text-base font-bold text-zinc-100">Technical Debt Radar</h3>
            </div>
            <HardDrive className="w-5 h-5 text-amber-400" />
          </div>

          {scan.technicalDebt.length === 0 ? (
            <div className="p-6 rounded-xl bg-emerald-500/5 border border-emerald-500/25 text-center space-y-1.5">
              <p className="text-sm font-semibold text-emerald-300">Zero Technical Debt Flags</p>
              <p className="text-xs text-[#A1A1AA]">
                No monolithic files (&gt;500 lines), binary blobs (&gt;5MB), or stale artifacts detected.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {scan.technicalDebt.map((debt) => {
                const style =
                  debt.severity === 'critical'
                    ? {
                        bg: 'bg-rose-500/10 border-rose-500/30',
                        icon: <AlertOctagon className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />,
                        badge: 'text-rose-300 bg-rose-500/15 border-rose-500/30',
                      }
                    : debt.severity === 'warning'
                      ? {
                          bg: 'bg-amber-500/10 border-amber-500/30',
                          icon: <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />,
                          badge: 'text-amber-300 bg-amber-500/15 border-amber-500/30',
                        }
                      : {
                          bg: 'bg-[#09090B] border-[#27272A]',
                          icon: <Info className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />,
                          badge: 'text-cyan-300 bg-cyan-500/15 border-cyan-500/30',
                        };

                return (
                  <div key={debt.id} className={`p-3.5 rounded-xl border space-y-1.5 ${style.bg}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0">
                        {style.icon}
                        <span className="font-mono text-xs font-semibold text-zinc-100 break-all">
                          {debt.path}
                        </span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded border font-mono text-[10px] shrink-0 ${style.badge}`}
                      >
                        {debt.metric}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-300/90 pl-6">{debt.detail}</p>
                  </div>
                );
              })}
            </div>
          )}

          <div className="p-3.5 rounded-xl bg-[#09090B] border border-[#27272A] flex items-start gap-2.5 text-[11px] text-[#A1A1AA]">
            <FileWarning className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
            <span>
              Detects files exceeding 500 lines, binary objects over 5MB, missing unit tests, unpinned lockfiles, and backup artifacts.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
