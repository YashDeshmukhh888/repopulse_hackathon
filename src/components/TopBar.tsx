import React from 'react';
import {
  Award,
  FolderTree,
  GitBranch,
  History,
  KeyRound,
  LayoutDashboard,
  Plus,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { ScanResult } from '../types/audit';
import { calculateProjectedScore, computeAchievements } from '../services/healthScorer';
import { getScoreBadgeClasses } from '../utils/format';

export type WorkspaceTab = 'overview' | 'dna' | 'fix' | 'history' | 'certificate';

interface TopBarProps {
  scan: ScanResult | null;
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  onNewScan: () => void;
  hasApiKeys: boolean;
  onOpenApiKeys: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  scan,
  activeTab,
  onSelectTab,
  onNewScan,
  hasApiKeys,
  onOpenApiKeys,
}) => {
  const projected = scan ? calculateProjectedScore(scan) : null;
  const achievements = scan && projected ? computeAchievements(scan, projected.projectedScore) : [];
  const unlockedCount = achievements.filter((a) => a.unlocked).length;
  const passedChecks = scan
    ? scan.readinessChecks.filter((c) => c.status === 'pass').length
    : 0;
  const openIssuesCount = scan
    ? scan.issues.filter((i) => !i.approved && !i.solvedManually && !i.skipped).length
    : 0;

  const tabs: {
    id: WorkspaceTab;
    label: string;
    icon: React.ReactNode;
    badge: string;
    hero?: boolean;
  }[] = scan
    ? [
        {
          id: 'overview',
          label: 'Overview & Readiness',
          icon: <LayoutDashboard className="w-4 h-4" />,
          badge: `${passedChecks}/${scan.readinessChecks.length}`,
        },
        {
          id: 'dna',
          label: 'Repository DNA',
          icon: <FolderTree className="w-4 h-4" />,
          badge: `${scan.totalFiles}`,
        },
        {
          id: 'fix',
          label: 'Fix My Repo (Interactive)',
          icon: <Wrench className="w-4 h-4" />,
          badge: openIssuesCount > 0 ? `${openIssuesCount} open` : 'All Set',
          hero: true,
        },
        {
          id: 'history',
          label: 'Git History & Debt',
          icon: <History className="w-4 h-4" />,
          badge: `${scan.technicalDebt.length}`,
        },
        {
          id: 'certificate',
          label: 'Handoff Certificate & Badges',
          icon: <Award className="w-4 h-4" />,
          badge: `${unlockedCount}/${achievements.length}`,
        },
      ]
    : [];

  return (
    <header className="sticky top-0 z-40 bg-[#09090B]/90 backdrop-blur-md border-b border-[#27272A] no-print">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6">
        <div className="h-16 flex items-center justify-between gap-3">
          {/* Left: Brand + Active Breadcrumb */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onNewScan}
              className="flex items-center gap-2.5 group focus:outline-none"
            >
              <div className="w-9 h-9 rounded-lg bg-white border border-zinc-300/80 flex items-center justify-center overflow-hidden shadow-[0_0_16px_rgba(249,115,22,0.2)] group-hover:border-orange-400 transition-colors">
                <img
                  src="/repopulse-logo.jpg"
                  alt="RepoPulse Logo"
                  className="w-full h-full object-contain scale-125"
                />
              </div>
              <div className="text-left">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold tracking-tight text-zinc-100 text-base">
                    RepoPulse
                  </span>
                  <span className="hidden sm:inline-block text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded bg-zinc-900 border border-[#27272A] text-zinc-400">
                    Telemetry
                  </span>
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={onOpenApiKeys}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#111114] hover:bg-zinc-800/80 border border-[#27272A] text-xs font-medium text-zinc-200 transition-colors"
              title="Configure Gemini API Key & GitHub PAT"
            >
              <KeyRound className="w-3.5 h-3.5 text-cyan-400" />
              <span className="hidden sm:inline">API Keys</span>
              {hasApiKeys && <span className="w-2 h-2 rounded-full bg-emerald-400" />}
            </button>

            {scan && (
              <div className="hidden md:flex items-center gap-2 pl-3 ml-1 border-l border-[#27272A] min-w-0">
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#111114] border border-[#27272A] text-xs font-mono truncate max-w-[340px]">
                  <GitBranch className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  <span className="text-zinc-400 truncate">{scan.owner}/</span>
                  <span className="text-zinc-100 font-semibold truncate">{scan.repoName}</span>
                  <span className="px-1.5 py-0.5 rounded bg-zinc-800/80 text-[10px] uppercase text-zinc-400 shrink-0">
                    {scan.source}
                  </span>
                </div>
                {projected && (
                  <span
                    className={`px-2.5 py-1 rounded-full border text-xs font-mono font-semibold ${getScoreBadgeClasses(
                      projected.projectedScore
                    )}`}
                  >
                    {projected.projectedScore}/100
                    {projected.pointsAdded > 0 && (
                      <span className="ml-1 text-[10px] opacity-80">
                        (+{projected.pointsAdded})
                      </span>
                    )}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Right: API Keys + New Scan */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onOpenApiKeys}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#111114] hover:bg-zinc-800/80 border border-[#27272A] text-xs font-medium text-zinc-200 transition-colors"
              title="Configure Gemini API Key & GitHub PAT"
            >
              <KeyRound className="w-3.5 h-3.5 text-cyan-400" />
              <span className="hidden sm:inline">API Keys</span>
              {hasApiKeys && <span className="w-2 h-2 rounded-full bg-emerald-400" />}
            </button>

            {scan && (
              <button
                type="button"
                onClick={onNewScan}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#111114] hover:bg-zinc-800/80 border border-[#27272A] text-xs font-medium text-zinc-200 transition-colors"
              >
                <Plus className="w-3.5 h-3.5 text-cyan-400" />
                <span>New Scan</span>
              </button>
            )}
          </div>
        </div>

        {/* 5-Tab Workspace Navigation */}
        {scan && (
          <nav className="flex items-center gap-1.5 overflow-x-auto pb-2.5 pt-0.5 no-scrollbar">
            {tabs.map((tab) => {
              const isActive = activeTab === tab.id;
              if (tab.hero) {
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => onSelectTab(tab.id)}
                    className={`relative inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-all border ${
                      isActive
                        ? 'bg-gradient-to-r from-indigo-600/30 to-cyan-600/25 text-white border-indigo-400/60 shadow-[0_0_20px_rgba(99,102,241,0.28)]'
                        : 'bg-indigo-500/10 text-indigo-300 border-indigo-500/30 hover:bg-indigo-500/20 hover:border-indigo-400/50'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5 text-cyan-300" />
                    <span>{tab.label}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded font-mono text-[10px] ${
                        openIssuesCount > 0
                          ? 'bg-indigo-500/30 text-indigo-100'
                          : 'bg-emerald-500/20 text-emerald-300'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  </button>
                );
              }

              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onSelectTab(tab.id)}
                  className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors border ${
                    isActive
                      ? 'bg-[#18181B] text-zinc-100 border-[#3F3F46]'
                      : 'text-zinc-400 hover:text-zinc-200 hover:bg-[#111114] border-transparent'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                  <span className="px-1.5 py-0.5 rounded bg-zinc-900 border border-[#27272A] font-mono text-[10px] text-zinc-400">
                    {tab.badge}
                  </span>
                </button>
              );
            })}
          </nav>
        )}
      </div>
    </header>
  );
};
