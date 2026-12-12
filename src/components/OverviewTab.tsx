import React from 'react';
import {
  AlertCircle,
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import { ResolutionMode, ScanResult } from '../types/audit';
import { calculateProjectedScore } from '../services/healthScorer';
import { formatBytes, getScoreColor, getScoreTextClass } from '../utils/format';

interface OverviewTabProps {
  scan: ScanResult;
  onGoToFix: (issueId?: string, mode?: ResolutionMode) => void;
}

export const OverviewTab: React.FC<OverviewTabProps> = ({ scan, onGoToFix }) => {
  const { projectedScore, projectedGrade, approvedCount, totalIssues, pointsAdded } =
    calculateProjectedScore(scan);

  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (scan.totalScore / 100) * circumference;
  const scoreColor = getScoreColor(scan.totalScore);
  const projectedColor = getScoreColor(projectedScore);

  const readyCount = scan.readinessChecks.filter((c) => c.status === 'pass').length;

  const securityBadge = scan.hasTrackedEnv
    ? {
        label: 'Action Needed: Exposed Secrets',
        cls: 'bg-rose-500/10 text-rose-300 border-rose-500/30',
      }
    : scan.securityAlerts.length > 0
      ? {
          label:
            scan.securityAlerts.length === 1
              ? '1 Setup Tip'
              : `${scan.securityAlerts.length} Setup Tips`,
          cls: 'bg-amber-500/10 text-amber-300 border-amber-500/30',
        }
      : {
          label: 'All Clear',
          cls: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
        };

  return (
    <div className="space-y-6">
      {/* Top Row: Health Score Gauge + Score Breakdown Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Radial SVG Health Gauge Card */}
        <div className="lg:col-span-5 bg-[#111114] border border-[#27272A] rounded-2xl p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
                Repository Health Score
              </span>
              <h2 className="text-lg font-bold text-zinc-100 mt-0.5">
                Production Standard
              </h2>
            </div>
            <span className="px-2.5 py-1 rounded-md bg-zinc-900 border border-[#27272A] font-mono text-xs text-zinc-300">
              {scan.totalFiles} files · {formatBytes(scan.totalBytes)}
            </span>
          </div>

          <div className="my-6 flex items-center gap-6">
            <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
              <svg className="w-36 h-36 -rotate-90" viewBox="0 0 140 140">
                <circle
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke="#27272A"
                  strokeWidth="10"
                />
                <circle
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke={scoreColor}
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  className="transition-all duration-700 ease-out"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className={`text-3xl font-extrabold font-mono ${getScoreTextClass(scan.totalScore)}`}>
                  {scan.totalScore}
                </span>
                <span className="text-[11px] font-mono text-zinc-400">/ 100 · Grade {scan.grade}</span>
              </div>
            </div>

            <div className="space-y-2.5 min-w-0">
              <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
                {scan.executiveSummary}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {scan.stack.frameworks.slice(0, 4).map((fw) => (
                  <span
                    key={fw}
                    className="px-2 py-0.5 rounded bg-[#09090B] border border-[#27272A] text-[11px] font-mono text-zinc-300"
                  >
                    {fw}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Before vs After Score Simulator */}
          <div className="p-4 rounded-xl bg-[#09090B] border border-[#27272A] space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-zinc-200 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                Before vs. After Score Simulator
              </span>
              <span className="font-mono text-zinc-400">
                {approvedCount}/{totalIssues} resolved
              </span>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-3 text-xs font-mono">
                <span className="w-16 text-zinc-400">Current</span>
                <div className="flex-1 h-2.5 rounded-full bg-zinc-900 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${scan.totalScore}%`, backgroundColor: scoreColor }}
                  />
                </div>
                <span className="w-12 text-right text-zinc-200">{scan.totalScore}</span>
              </div>

              <div className="flex items-center gap-3 text-xs font-mono">
                <span className="w-16 text-cyan-300">Projected</span>
                <div className="flex-1 h-2.5 rounded-full bg-zinc-900 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${projectedScore}%`, backgroundColor: projectedColor }}
                  />
                </div>
                <span className="w-12 text-right font-bold text-emerald-400">
                  {projectedScore}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] text-[#A1A1AA]">
                {pointsAdded > 0
                  ? `Projected Grade ${projectedGrade} (+${pointsAdded} pts staged)`
                  : 'Resolve issues in Fix My Repo Mode to boost your score'}
              </span>
              <button
                type="button"
                onClick={() => onGoToFix(undefined, 'ai')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-400 hover:text-indigo-300"
              >
                <Wrench className="w-3.5 h-3.5" />
                <span>Open Fix Workbench</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Score Breakdown Grid */}
        <div className="lg:col-span-7 bg-[#111114] border border-[#27272A] rounded-2xl p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <div>
              <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
                HOW YOUR SCORE IS CALCULATED
              </span>
              <h3 className="text-base font-bold text-zinc-100">Score Breakdown</h3>
            </div>
            <span className="text-xs font-mono text-zinc-400">Max 100 pts</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1">
            {scan.categories.map((cat) => {
              const pct = Math.round((cat.score / cat.maxScore) * 100);
              const barColor =
                pct >= 80 ? 'bg-emerald-500' : pct >= 55 ? 'bg-amber-500' : 'bg-rose-500';
              const textColor =
                pct >= 80 ? 'text-emerald-400' : pct >= 55 ? 'text-amber-400' : 'text-rose-400';

              return (
                <div
                  key={cat.id}
                  className="p-4 rounded-xl bg-[#09090B] border border-[#27272A] flex flex-col justify-between space-y-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-zinc-100">{cat.label}</span>
                      <span className={`font-mono text-sm font-bold ${textColor}`}>
                        {cat.score}/{cat.maxScore}
                      </span>
                    </div>
                    <div className="mt-2.5 h-2 rounded-full bg-zinc-900 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <ul className="space-y-2.5">
                    {cat.items.map((item, idx) => (
                      <li key={idx} className="text-[11px] leading-snug space-y-1.5">
                        <div className="flex items-start gap-1.5 min-w-0">
                          {item.status === 'pass' ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                          ) : item.status === 'warn' ? (
                            <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                          ) : (
                            <X className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                          )}
                          <div className="text-[#A1A1AA]">
                            {typeof item.pointsDelta === 'number' && item.pointsDelta < 0 && (
                              <span
                                className={`font-mono font-bold mr-1.5 ${
                                  item.status === 'fail' ? 'text-rose-400' : 'text-amber-400'
                                }`}
                              >
                                {item.pointsDelta} pts
                              </span>
                            )}
                            <span className={item.status === 'pass' ? 'text-zinc-300' : 'text-zinc-200'}>
                              {item.text}
                            </span>
                          </div>
                        </div>

                        {item.issueId && (
                          <div className="pl-5 flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onGoToFix(item.issueId, 'manual')}
                              className="px-2 py-0.5 rounded-md bg-zinc-900 hover:bg-zinc-800 border border-[#27272A] text-[10px] font-medium text-zinc-300 transition-colors"
                            >
                              Manual Steps
                            </button>
                            <button
                              type="button"
                              onClick={() => onGoToFix(item.issueId, 'ai')}
                              className="px-2 py-0.5 rounded-md bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/35 text-[10px] font-semibold text-indigo-300 transition-colors"
                            >
                              AI Auto-Fix ✨
                            </button>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Row: Secrets & Privacy Check + Launch Readiness Checklist */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Secrets & Privacy Check */}
        <div className="lg:col-span-5 bg-[#111114] border border-[#27272A] rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldAlert
                className={`w-5 h-5 ${
                  scan.hasTrackedEnv
                    ? 'text-rose-400'
                    : scan.securityAlerts.length > 0
                      ? 'text-amber-400'
                      : 'text-emerald-400'
                }`}
              />
              <h3 className="text-base font-bold text-zinc-100">Secrets & Privacy Check</h3>
            </div>
            <span
              className={`px-2.5 py-0.5 rounded-full font-mono text-[11px] font-semibold border shrink-0 ${securityBadge.cls}`}
            >
              {securityBadge.label}
            </span>
          </div>

          {/* Short Reassuring Privacy Banner */}
          <div className="p-3.5 rounded-xl bg-emerald-500/5 border border-emerald-500/25 flex items-start gap-2.5">
            <Lock className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <p className="text-xs text-emerald-200/90 leading-relaxed">
              <span className="font-semibold text-emerald-300">Privacy First:</span> We only check
              file names—we never read or store your secret keys.
            </p>
          </div>

          <div className="space-y-3">
            {scan.securityAlerts.length === 0 ? (
              <div className="p-4 rounded-xl bg-[#09090B] border border-[#27272A] flex items-center gap-3">
                <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-zinc-200">
                    No Secret Files Exposed
                  </p>
                  <p className="text-[11px] text-[#A1A1AA] mt-0.5">
                    Your repository has zero tracked <code>.env</code> or key files and includes a{' '}
                    <code>.env.example</code> template.
                  </p>
                </div>
              </div>
            ) : (
              scan.securityAlerts.map((alert) => (
                <div
                  key={alert.id}
                  className={`p-4 rounded-xl border space-y-2.5 ${
                    alert.severity === 'critical'
                      ? 'bg-rose-500/10 border-rose-500/30'
                      : 'bg-amber-500/10 border-amber-500/30'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    {alert.severity === 'critical' ? (
                      <AlertOctagon className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0 space-y-1">
                      <p className="text-xs font-semibold text-zinc-100">{alert.title}</p>
                      <p className="text-xs text-zinc-300/90 leading-relaxed">{alert.risk}</p>
                    </div>
                  </div>

                  {alert.issueId && (
                    <div className="pl-6 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onGoToFix(alert.issueId, 'manual')}
                        className="px-2.5 py-1 rounded-lg bg-[#09090B]/80 hover:bg-[#09090B] border border-[#27272A] text-[11px] font-medium text-zinc-200 transition-colors"
                      >
                        Manual Steps
                      </button>
                      <button
                        type="button"
                        onClick={() => onGoToFix(alert.issueId, 'ai')}
                        className="px-2.5 py-1 rounded-lg bg-indigo-600/90 hover:bg-indigo-500 text-[11px] font-semibold text-white transition-colors"
                      >
                        AI Auto-Fix ✨
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* Launch Readiness Checklist */}
        <div className="lg:col-span-7 bg-[#111114] border border-[#27272A] rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
                PRE-LAUNCH CHECKS
              </span>
              <h3 className="text-base font-bold text-zinc-100">Launch Readiness Checklist</h3>
            </div>
            <span className="font-mono text-xs text-zinc-300 font-semibold">
              {readyCount}/{scan.readinessChecks.length} Ready
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {scan.readinessChecks.map((check) => {
              const statusMeta =
                check.status === 'pass'
                  ? {
                      icon: <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />,
                      badge: 'READY',
                      cls: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
                    }
                  : check.status === 'warn'
                    ? {
                        icon: <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />,
                        badge: 'TIP',
                        cls: 'bg-amber-500/10 text-amber-300 border-amber-500/30',
                      }
                    : {
                        icon: <XCircle className="w-4 h-4 text-rose-400 shrink-0" />,
                        badge: 'MISSING',
                        cls: 'bg-rose-500/10 text-rose-300 border-rose-500/30',
                      };

              const hasFix = Boolean(check.issueId && check.status !== 'pass');

              return (
                <div
                  key={check.id}
                  className="p-3.5 rounded-xl bg-[#09090B] border border-[#27272A] flex flex-col justify-between space-y-2.5"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {statusMeta.icon}
                        <span className="text-xs font-semibold text-zinc-100 truncate">
                          {check.label}
                        </span>
                      </div>
                      <span
                        className={`px-1.5 py-0.5 rounded border font-mono text-[10px] font-semibold shrink-0 ${statusMeta.cls}`}
                      >
                        {statusMeta.badge}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#A1A1AA] leading-relaxed">{check.detail}</p>
                  </div>

                  {hasFix && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => onGoToFix(check.issueId, 'manual')}
                        className="px-2 py-0.5 rounded-md bg-zinc-900 hover:bg-zinc-800 border border-[#27272A] text-[10px] font-medium text-zinc-300 transition-colors"
                      >
                        Manual Steps
                      </button>
                      <button
                        type="button"
                        onClick={() => onGoToFix(check.issueId, 'ai')}
                        className="px-2 py-0.5 rounded-md bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/35 text-[10px] font-semibold text-indigo-300 transition-colors"
                      >
                        AI Auto-Fix ✨
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
