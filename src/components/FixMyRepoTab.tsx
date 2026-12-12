import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Check,
  CheckCheck,
  CheckCircle2,
  Copy,
  Download,
  FileDiff,
  GitPullRequest,
  Loader2,
  SkipForward,
  Sparkles,
  Terminal,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  AuditIssue,
  IssueCategory,
  IssueSeverity,
  ResolutionMode,
  ScanResult,
} from '../types/audit';
import { calculateProjectedScore } from '../services/healthScorer';
import { enhanceIssueWithAI } from '../services/fixGenerator';
import { exportPatchZip } from '../services/githubScanner';

interface FixMyRepoTabProps {
  scan: ScanResult;
  onToggleApprove: (issueId: string) => void;
  onToggleManualSolved: (issueId: string) => void;
  onToggleSkip: (issueId: string) => void;
  onApproveAll: () => void;
  onOpenPrModal: () => void;
  geminiApiKey: string;
  onOpenApiKeys: () => void;
  focusedIssueId?: string | null;
  focusedIssueMode?: ResolutionMode | null;
  onClearFocusedIssue?: () => void;
}

export const FixMyRepoTab: React.FC<FixMyRepoTabProps> = ({
  scan,
  onToggleApprove,
  onToggleManualSolved,
  onToggleSkip,
  onApproveAll,
  onOpenPrModal,
  geminiApiKey,
  onOpenApiKeys,
  focusedIssueId,
  focusedIssueMode,
  onClearFocusedIssue,
}) => {
  const [severityFilter, setSeverityFilter] = useState<'all' | IssueSeverity>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | IssueCategory>('all');
  const [selectedId, setSelectedId] = useState<string>(focusedIssueId || scan.issues[0]?.id || '');
  const [issueModes, setIssueModes] = useState<Record<string, ResolutionMode>>({});
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [aiInsights, setAiInsights] = useState<Record<string, string>>({});
  const [loadingAi, setLoadingAi] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const issueRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const diffPaneRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!focusedIssueId) return;
    if (scan.issues.some((i) => i.id === focusedIssueId)) {
      setSeverityFilter('all');
      setCategoryFilter('all');
      setSelectedId(focusedIssueId);
      if (focusedIssueMode) {
        setIssueModes((prev) => ({ ...prev, [focusedIssueId]: focusedIssueMode }));
      }
      setHighlightedId(focusedIssueId);
      setTimeout(() => {
        issueRefs.current[focusedIssueId]?.scrollIntoView({
          behavior: 'smooth',
          block: 'nearest',
        });
        diffPaneRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 60);
      const timer = setTimeout(() => {
        setHighlightedId(null);
        onClearFocusedIssue?.();
      }, 1800);
      return () => clearTimeout(timer);
    }
  }, [focusedIssueId, focusedIssueMode, scan.issues, onClearFocusedIssue]);

  const filteredIssues = useMemo(() => {
    return scan.issues.filter((issue) => {
      if (severityFilter !== 'all' && issue.severity !== severityFilter) return false;
      if (categoryFilter !== 'all' && issue.category !== categoryFilter) return false;
      return true;
    });
  }, [scan.issues, severityFilter, categoryFilter]);

  useEffect(() => {
    if (!filteredIssues.some((i) => i.id === selectedId)) {
      setSelectedId(filteredIssues[0]?.id || '');
    }
  }, [filteredIssues, selectedId]);

  const activeIssue: AuditIssue | undefined =
    filteredIssues.find((i) => i.id === selectedId) || filteredIssues[0];

  const getMode = (issueId: string): ResolutionMode => issueModes[issueId] || 'ai';
  const setMode = (issueId: string, mode: ResolutionMode) => {
    setIssueModes((prev) => ({ ...prev, [issueId]: mode }));
  };

  const { projectedScore, approvedCount, aiApprovedCount, totalIssues, pointsAdded } =
    calculateProjectedScore(scan);

  const handleAskAi = async (issue: AuditIssue) => {
    setLoadingAi(true);
    const insight = await enhanceIssueWithAI(
      issue,
      `${scan.owner}/${scan.repoName}`,
      geminiApiKey || undefined
    );
    if (insight) {
      setAiInsights((prev) => ({ ...prev, [issue.id]: insight }));
    }
    setLoadingAi(false);
  };

  const handleCopyCommand = async (key: string, cmd: string) => {
    await navigator.clipboard.writeText(cmd);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleAcceptAllAi = () => {
    const nextModes: Record<string, ResolutionMode> = {};
    for (const issue of scan.issues) {
      nextModes[issue.id] = 'ai';
    }
    setIssueModes(nextModes);
    onApproveAll();
  };

  const handleDownloadPatch = async () => {
    try {
      const res = await exportPatchZip(scan);
      setExportStatus(`Downloaded ${res.fileName} (${res.fileCount} files)`);
      setTimeout(() => setExportStatus(null), 4000);
    } catch (err) {
      setExportStatus(err instanceof Error ? err.message : 'Export failed');
    }
  };

  const beforeLines = activeIssue ? activeIssue.diff.beforeContent.split(/\r?\n/) : [];
  const afterLines = activeIssue ? activeIssue.diff.afterContent.split(/\r?\n/) : [];
  const activeMode: ResolutionMode = activeIssue ? getMode(activeIssue.id) : 'ai';

  return (
    <div className="space-y-5 pb-24">
      {/* Filter & Batch Action Header */}
      <div className="bg-[#111114] border border-[#27272A] rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-mono text-zinc-400 mr-1">Severity:</span>
          {(['all', 'critical', 'warning', 'optimization'] as const).map((sev) => (
            <button
              key={sev}
              type="button"
              onClick={() => setSeverityFilter(sev)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium capitalize border transition-colors ${
                severityFilter === sev
                  ? 'bg-indigo-500/20 text-indigo-200 border-indigo-500/40'
                  : 'bg-[#09090B] text-zinc-400 border-[#27272A] hover:text-zinc-200'
              }`}
            >
              {sev}
            </button>
          ))}

          <span className="text-xs font-mono text-zinc-400 ml-2 mr-1">Category:</span>
          {(
            ['all', 'Security', 'Smart Cleanup', 'Gitignore', 'Docs', 'Maintainability'] as const
          ).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                categoryFilter === cat
                  ? 'bg-cyan-500/20 text-cyan-200 border-cyan-500/40'
                  : 'bg-[#09090B] text-zinc-400 border-[#27272A] hover:text-zinc-200'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handleAcceptAllAi}
          disabled={scan.issues.length === 0}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-xs font-semibold text-emerald-300 transition-colors shrink-0"
        >
          <CheckCheck className="w-4 h-4" />
          <span>Accept All AI Fixes</span>
        </button>
      </div>

      {/* Split-Pane Workbench */}
      {scan.issues.length === 0 ? (
        <div className="bg-[#111114] border border-emerald-500/30 rounded-2xl p-10 text-center space-y-2">
          <Sparkles className="w-8 h-8 text-emerald-400 mx-auto" />
          <h3 className="text-lg font-bold text-zinc-100">Zero Issues Detected</h3>
          <p className="text-sm text-[#A1A1AA]">
            This repository already satisfies all rules for the selected scoring lens.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left Pane: Prioritized Issue Queue */}
          <div className="lg:col-span-4 space-y-3 max-h-[720px] overflow-y-auto pr-1">
            {filteredIssues.length === 0 ? (
              <div className="p-6 rounded-2xl bg-[#111114] border border-[#27272A] text-center text-xs text-zinc-400">
                No issues match the selected filters.
              </div>
            ) : (
              filteredIssues.map((issue) => {
                const isSelected = activeIssue?.id === issue.id;
                const cardMode = getMode(issue.id);
                const sevStyles =
                  issue.severity === 'critical'
                    ? 'text-rose-400 bg-rose-500/10 border-rose-500/30'
                    : issue.severity === 'warning'
                      ? 'text-amber-400 bg-amber-500/10 border-amber-500/30'
                      : 'text-cyan-400 bg-cyan-500/10 border-cyan-500/30';

                return (
                  <div
                    key={issue.id}
                    ref={(el) => {
                      issueRefs.current[issue.id] = el;
                    }}
                    onClick={() => setSelectedId(issue.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedId(issue.id);
                      }
                    }}
                    className={`cursor-pointer text-left p-4 rounded-xl border transition-all space-y-3 ${
                      highlightedId === issue.id
                        ? 'bg-[#18181D] border-cyan-400 ring-2 ring-cyan-400/40 shadow-[0_0_24px_rgba(6,182,212,0.28)]'
                        : isSelected
                          ? 'bg-[#18181D] border-indigo-500/60 shadow-[0_0_20px_rgba(99,102,241,0.16)]'
                          : 'bg-[#111114] border-[#27272A] hover:border-zinc-600'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-mono uppercase font-semibold ${sevStyles}`}
                      >
                        {issue.severity === 'critical' ? (
                          <AlertOctagon className="w-3 h-3" />
                        ) : issue.severity === 'warning' ? (
                          <AlertTriangle className="w-3 h-3" />
                        ) : (
                          <Zap className="w-3 h-3" />
                        )}
                        {issue.severity}
                      </span>

                      <span className="px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30 font-mono text-[11px] font-bold text-emerald-400">
                        +{issue.pointGain} pts
                      </span>
                    </div>

                    <div>
                      <h4 className="text-sm font-semibold text-zinc-100 leading-snug">
                        {issue.title}
                      </h4>
                      <p className="font-mono text-[11px] text-zinc-400 truncate mt-1">
                        {issue.affectedFiles.join(', ')}
                      </p>
                    </div>

                    {/* Dual-Mode Segmented Switcher inside Issue Card */}
                    <div
                      className="grid grid-cols-2 p-0.5 rounded-lg bg-[#09090B] border border-[#27272A]"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedId(issue.id);
                          setMode(issue.id, 'manual');
                        }}
                        className={`py-1 px-2 rounded-md text-[11px] font-medium transition-colors ${
                          cardMode === 'manual'
                            ? 'bg-zinc-800 text-zinc-100'
                            : 'text-zinc-500 hover:text-zinc-300'
                        }`}
                      >
                        Solve Myself
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedId(issue.id);
                          setMode(issue.id, 'ai');
                        }}
                        className={`py-1 px-2 rounded-md text-[11px] font-semibold transition-colors ${
                          cardMode === 'ai'
                            ? 'bg-indigo-500/25 text-indigo-200 border border-indigo-500/40'
                            : 'text-zinc-500 hover:text-zinc-300 border border-transparent'
                        }`}
                      >
                        Let AI Fix It ✨
                      </button>
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-[#27272A]/80 text-[11px]">
                      <span className="text-zinc-500">{issue.category}</span>
                      {issue.approved ? (
                        <span className="text-emerald-400 font-semibold flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" /> Accepted ✓
                        </span>
                      ) : issue.solvedManually ? (
                        <span className="text-cyan-400 font-semibold flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Solved Manually ✓
                        </span>
                      ) : issue.skipped ? (
                        <span className="text-zinc-500 flex items-center gap-1">
                          <SkipForward className="w-3.5 h-3.5" /> Skipped
                        </span>
                      ) : (
                        <span className="text-indigo-400">Pending Review</span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Right Pane: Dual-Mode Resolution Workbench */}
          <div ref={diffPaneRef} className="lg:col-span-8">
            {activeIssue ? (
              <div
                className={`bg-[#111114] border rounded-2xl p-5 space-y-5 transition-all ${
                  highlightedId === activeIssue.id
                    ? 'border-cyan-400/70 ring-1 ring-cyan-400/30'
                    : 'border-[#27272A]'
                }`}
              >
                {/* Issue Title & Explanation */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-[#27272A] pb-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-indigo-500/15 border border-indigo-500/30 font-mono text-[11px] text-indigo-300">
                        {activeIssue.category}
                      </span>
                      <span className="font-mono text-xs text-emerald-400 font-semibold">
                        +{activeIssue.pointGain} Health Points
                      </span>
                    </div>
                    <h3 className="text-lg font-bold text-white">{activeIssue.title}</h3>
                    <p className="text-xs text-[#A1A1AA] leading-relaxed">
                      {activeIssue.explanation}
                    </p>
                  </div>

                  {/* Resolution Actions based on Active Mode */}
                  <div className="flex items-center gap-2 shrink-0">
                    {activeMode === 'ai' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => onToggleApprove(activeIssue.id)}
                          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold border transition-all ${
                            activeIssue.approved
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50 shadow-[0_0_20px_rgba(16,185,129,0.2)]'
                              : 'bg-indigo-600 hover:bg-indigo-500 text-white border-indigo-500 shadow-[0_0_20px_rgba(99,102,241,0.3)]'
                          }`}
                        >
                          <Check className="w-4 h-4" />
                          <span>{activeIssue.approved ? 'Accepted ✓' : '✓ Accept AI Fix'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onToggleSkip(activeIssue.id)}
                          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border transition-colors ${
                            activeIssue.skipped
                              ? 'bg-zinc-800 text-zinc-200 border-zinc-600'
                              : 'bg-[#09090B] hover:bg-zinc-900 text-zinc-400 border-[#27272A]'
                          }`}
                        >
                          <SkipForward className="w-3.5 h-3.5" />
                          <span>{activeIssue.skipped ? 'Skipped' : 'Skip'}</span>
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onToggleManualSolved(activeIssue.id)}
                        className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold border transition-all ${
                          activeIssue.solvedManually
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                            : 'bg-cyan-600 hover:bg-cyan-500 text-white border-cyan-500'
                        }`}
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>
                          {activeIssue.solvedManually ? 'Solved Manually ✓' : 'Mark as Solved'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Detail Pane Dual-Mode Segmented Tabs */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="inline-flex p-1 rounded-xl bg-[#09090B] border border-[#27272A]">
                    <button
                      type="button"
                      onClick={() => setMode(activeIssue.id, 'manual')}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                        activeMode === 'manual'
                          ? 'bg-zinc-800 text-white border border-zinc-600'
                          : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
                      }`}
                    >
                      <Wrench className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Solve Myself (Manual Guide)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode(activeIssue.id, 'ai')}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                        activeMode === 'ai'
                          ? 'bg-indigo-600/25 text-indigo-200 border border-indigo-500/45'
                          : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5 text-cyan-300" />
                      <span>Let AI Fix It (Recommended)</span>
                    </button>
                  </div>

                  <span className="text-[11px] font-mono text-zinc-500">
                    {activeMode === 'ai'
                      ? '1-click diff included in Patch ZIP & PR'
                      : 'Self-service checklist — updates score when marked solved'}
                  </span>
                </div>

                {activeMode === 'manual' ? (
                  /* TAB 1: SOLVE MYSELF (MANUAL GUIDE) */
                  <div className="space-y-4">
                    <div className="p-4 rounded-xl bg-[#09090B] border border-[#27272A] space-y-3">
                      <h4 className="text-xs font-mono uppercase tracking-wider text-cyan-400 font-semibold">
                        Step-by-Step Manual Checklist
                      </h4>
                      <ol className="space-y-3">
                        {activeIssue.manualGuide.steps.map((step, idx) => (
                          <li key={idx} className="flex items-start gap-3 text-xs text-zinc-200 leading-relaxed">
                            <span className="w-5 h-5 rounded-full bg-indigo-500/20 border border-indigo-500/40 font-mono text-[11px] font-bold text-indigo-300 flex items-center justify-center shrink-0 mt-0.5">
                              {idx + 1}
                            </span>
                            <span>{step}</span>
                          </li>
                        ))}
                      </ol>
                    </div>

                    {activeIssue.manualGuide.commands && activeIssue.manualGuide.commands.length > 0 && (
                      <div className="p-4 rounded-xl bg-[#09090B] border border-[#27272A] space-y-3">
                        <div className="flex items-center gap-1.5 text-xs font-mono text-zinc-300">
                          <Terminal className="w-4 h-4 text-cyan-400" />
                          <span>Terminal Commands</span>
                        </div>
                        <div className="space-y-2">
                          {activeIssue.manualGuide.commands.map((cmd, idx) => {
                            const key = `${activeIssue.id}-cmd-${idx}`;
                            return (
                              <div
                                key={key}
                                className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-[#111114] border border-[#27272A]"
                              >
                                <pre className="text-xs font-mono text-emerald-300 overflow-x-auto whitespace-pre-wrap break-all">
                                  {cmd}
                                </pre>
                                <button
                                  type="button"
                                  onClick={() => handleCopyCommand(key, cmd)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-zinc-900 hover:bg-zinc-800 border border-[#27272A] text-[11px] font-mono text-cyan-300 shrink-0"
                                >
                                  <Copy className="w-3 h-3" />
                                  <span>{copiedKey === key ? 'Copied!' : 'Copy'}</span>
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="flex items-center justify-between p-4 rounded-xl bg-cyan-500/5 border border-cyan-500/25">
                      <span className="text-xs text-zinc-300">
                        Finished applying these steps locally? Check it off to update your Health Score.
                      </span>
                      <button
                        type="button"
                        onClick={() => onToggleManualSolved(activeIssue.id)}
                        className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold border transition-colors shrink-0 ${
                          activeIssue.solvedManually
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                            : 'bg-cyan-600 hover:bg-cyan-500 text-white border-cyan-500'
                        }`}
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>
                          {activeIssue.solvedManually ? 'Solved Manually ✓' : 'Mark as Solved'}
                        </span>
                      </button>
                    </div>
                  </div>
                ) : (
                  /* TAB 2: LET AI FIX IT (CODE / DIFF PREVIEW) */
                  <div className="space-y-4">
                    {/* Optional AI Deep-Dive Banner */}
                    <div className="p-3.5 rounded-xl bg-indigo-500/5 border border-indigo-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-2.5 text-xs text-indigo-200/90">
                        <Sparkles className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                        <div>
                          <span className="font-semibold text-indigo-200">AI Fix Plan: </span>
                          <span>{aiInsights[activeIssue.id] || activeIssue.fixSummary}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {!geminiApiKey && (
                          <button
                            type="button"
                            onClick={onOpenApiKeys}
                            className="px-2.5 py-1.5 rounded-lg bg-[#09090B] hover:bg-zinc-900 border border-[#27272A] text-[11px] font-medium text-zinc-400 hover:text-zinc-200"
                          >
                            Add Gemini Key
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleAskAi(activeIssue)}
                          disabled={loadingAi}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#09090B] hover:bg-zinc-900 border border-indigo-500/30 text-[11px] font-medium text-cyan-300"
                        >
                          {loadingAi ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="w-3.5 h-3.5" />
                          )}
                          <span>{geminiApiKey ? 'Gemini AI Insight' : 'AI Context Insight'}</span>
                        </button>
                      </div>
                    </div>

                    {/* Safe Git Cleanup Command Bar if applicable */}
                    {activeIssue.diff.gitCommand && (
                      <div className="p-3.5 rounded-xl bg-[#09090B] border border-[#27272A] space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono text-zinc-400 flex items-center gap-1.5">
                            <Terminal className="w-3.5 h-3.5 text-cyan-400" />
                            Safe Non-Destructive Git Command
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyCommand(`${activeIssue.id}-git`, activeIssue.diff.gitCommand!)
                            }
                            className="inline-flex items-center gap-1 text-[11px] font-mono text-cyan-400 hover:text-cyan-300"
                          >
                            <Copy className="w-3 h-3" />
                            <span>
                              {copiedKey === `${activeIssue.id}-git` ? 'Copied!' : 'Copy'}
                            </span>
                          </button>
                        </div>
                        <pre className="text-xs font-mono text-emerald-300 overflow-x-auto whitespace-pre-wrap break-all">
                          {activeIssue.diff.gitCommand}
                        </pre>
                      </div>
                    )}

                    {/* Side-by-Side Before / After Diff Viewer */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono text-zinc-300 flex items-center gap-1.5">
                          <FileDiff className="w-4 h-4 text-indigo-400" />
                          Target: <strong className="text-cyan-300">{activeIssue.diff.filePath}</strong>
                        </span>
                        <span className="font-mono text-[11px] uppercase px-2 py-0.5 rounded bg-zinc-900 border border-[#27272A] text-zinc-400">
                          {activeIssue.diff.actionType.replace('_', ' ')}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 rounded-xl overflow-hidden border border-[#27272A] bg-[#09090B]">
                        {/* Before Pane */}
                        <div className="border-b md:border-b-0 md:border-r border-[#27272A]">
                          <div className="px-3 py-1.5 bg-rose-500/10 border-b border-[#27272A] text-[11px] font-mono font-semibold text-rose-300">
                            BEFORE (Current State)
                          </div>
                          <div className="max-h-80 overflow-auto p-2 font-mono text-[11px] leading-5">
                            {beforeLines.map((line, idx) => (
                              <div key={idx} className="flex gap-2 px-1.5 rounded hover:bg-rose-500/5">
                                <span className="w-7 text-right text-zinc-600 select-none shrink-0">
                                  {idx + 1}
                                </span>
                                <span className="text-rose-400/80 select-none">-</span>
                                <span className="text-rose-200/90 whitespace-pre-wrap break-all">
                                  {line || ' '}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* After Pane */}
                        <div>
                          <div className="px-3 py-1.5 bg-emerald-500/10 border-b border-[#27272A] text-[11px] font-mono font-semibold text-emerald-300">
                            AFTER (AI Generated Fix)
                          </div>
                          <div className="max-h-80 overflow-auto p-2 font-mono text-[11px] leading-5">
                            {afterLines.map((line, idx) => (
                              <div key={idx} className="flex gap-2 px-1.5 rounded hover:bg-emerald-500/5">
                                <span className="w-7 text-right text-zinc-600 select-none shrink-0">
                                  {idx + 1}
                                </span>
                                <span className="text-emerald-400 select-none">+</span>
                                <span className="text-emerald-200/95 whitespace-pre-wrap break-all">
                                  {line || ' '}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* Sticky Bottom Action Bar */}
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 w-[calc(100%-2rem)] max-w-5xl bg-[#111114]/95 backdrop-blur-md border border-[#3F3F46] rounded-2xl px-4 sm:px-6 py-3.5 shadow-[0_12px_40px_rgba(0,0,0,0.75)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="text-xs sm:text-sm font-semibold text-zinc-100">
            <span className="font-mono text-cyan-400">{approvedCount}</span> of{' '}
            <span className="font-mono">{totalIssues}</span> Resolved{' '}
            <span className="font-mono text-emerald-400">(+{pointsAdded} Health Points)</span>
          </div>
          <span className="px-2.5 py-0.5 rounded-full bg-[#09090B] border border-[#27272A] font-mono text-xs text-zinc-300">
            {scan.totalScore} → <strong className="text-emerald-400">{projectedScore}/100</strong>
          </span>
          {aiApprovedCount > 0 && (
            <span className="text-[11px] font-mono text-indigo-300">
              {aiApprovedCount} AI fix{aiApprovedCount > 1 ? 'es' : ''} in export bundle
            </span>
          )}
          {exportStatus && (
            <span className="text-xs text-emerald-400 font-medium">{exportStatus}</span>
          )}
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={aiApprovedCount === 0}
            onClick={handleDownloadPatch}
            title={aiApprovedCount === 0 ? 'Accept at least one AI fix to download a patch ZIP' : undefined}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#09090B] hover:bg-zinc-900 disabled:opacity-40 disabled:cursor-not-allowed border border-[#27272A] text-xs font-semibold text-zinc-100 transition-colors"
          >
            <Download className="w-4 h-4 text-cyan-400" />
            <span>Download Patch ZIP</span>
          </button>

          <button
            type="button"
            disabled={aiApprovedCount === 0}
            onClick={onOpenPrModal}
            title={aiApprovedCount === 0 ? 'Accept at least one AI fix to open a Pull Request' : undefined}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold text-white shadow-[0_0_20px_rgba(99,102,241,0.35)] transition-all"
          >
            <GitPullRequest className="w-4 h-4" />
            <span>Create GitHub Pull Request</span>
          </button>
        </div>
      </div>
    </div>
  );
};
