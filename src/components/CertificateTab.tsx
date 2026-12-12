import React, { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileText,
  FolderTree,
  GitBranch,
  Loader2,
  Lock,
  Printer,
  ShieldCheck,
  Trophy,
  Zap,
} from 'lucide-react';
import { AchievementBadge, ScanResult } from '../types/audit';
import { calculateProjectedScore, computeAchievements } from '../services/healthScorer';
import {
  computeVerificationId,
  getCertificateAccent,
  renderCertificatePng,
} from '../utils/certificateCanvas';

interface CertificateTabProps {
  scan: ScanResult;
}

const READINESS_LABELS: Record<string, string> = {
  'chk-readme': 'README.md Setup Guide',
  'chk-license': 'Project License (LICENSE)',
  'chk-lockfile': 'Dependency Lockfile',
  'chk-tests': 'Automated Test Suite',
  'chk-ci': 'CI/CD Pipeline (.github/workflows)',
};

function renderBadgeIcon(icon: AchievementBadge['icon'], unlocked: boolean) {
  const cls = `w-5 h-5 ${unlocked ? 'text-cyan-300' : 'text-zinc-600'}`;
  switch (icon) {
    case 'shield':
      return <ShieldCheck className={cls} />;
    case 'tree':
      return <FolderTree className={cls} />;
    case 'docs':
      return <FileText className={cls} />;
    case 'git':
      return <GitBranch className={cls} />;
    case 'zap':
      return <Zap className={cls} />;
    case 'trophy':
      return <Trophy className={cls} />;
  }
}

export const CertificateTab: React.FC<CertificateTabProps> = ({ scan }) => {
  const [copiedMarkdown, setCopiedMarkdown] = useState(false);
  const [copiedText, setCopiedText] = useState(false);
  const [downloadingPng, setDownloadingPng] = useState(false);

  const { projectedScore, projectedGrade, pointsAdded } = calculateProjectedScore(scan);
  const displayScore = pointsAdded > 0 ? projectedScore : scan.totalScore;
  const displayGrade = pointsAdded > 0 ? projectedGrade : scan.grade;
  const achievements = computeAchievements(scan, projectedScore);

  const verificationId = computeVerificationId(
    scan.owner,
    scan.repoName,
    displayScore,
    displayGrade
  );
  const issuedDate = new Date(scan.scannedAt).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const accent = getCertificateAccent(displayScore);

  const badgeHex =
    displayScore >= 85 ? '10b981' : displayScore >= 65 ? 'f59e0b' : 'f43f5e';
  const markdownBadge = `![RepoPulse Score](https://img.shields.io/badge/RepoPulse-${displayScore}%2F100-${badgeHex})`;

  const handleCopyMarkdown = async () => {
    await navigator.clipboard.writeText(markdownBadge);
    setCopiedMarkdown(true);
    setTimeout(() => setCopiedMarkdown(false), 2000);
  };

  const buildShareableSummary = () => {
    return [
      `REPOPULSE VERIFIED AUDIT CERTIFICATE`,
      `Repository: ${scan.owner}/${scan.repoName}`,
      `Standard: Production Standard`,
      `Health Score: ${displayScore}/100 (Grade ${displayGrade})`,
      `Issued: ${issuedDate} | Verification ID: ${verificationId}`,
      ``,
      `Category Breakdown:`,
      ...scan.categories.map((c) => `- ${c.label}: ${c.score}/${c.maxScore}`),
      ``,
      `Launch Readiness Summary:`,
      ...scan.readinessChecks.map(
        (r) => `- [${r.status === 'pass' ? 'PASS' : 'FAIL'}] ${READINESS_LABELS[r.id] || r.label}`
      ),
      ``,
      `Privacy Verified: .env secret values were never read or stored.`,
    ].join('\n');
  };

  const handleCopyShareableText = async () => {
    await navigator.clipboard.writeText(buildShareableSummary());
    setCopiedText(true);
    setTimeout(() => setCopiedText(false), 2000);
  };

  const handleDownloadPng = async () => {
    setDownloadingPng(true);
    try {
      const blob = await renderCertificatePng({
        scan,
        displayScore,
        displayGrade,
        verificationId,
        issuedDate,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${scan.owner}-${scan.repoName}-Certificate.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } finally {
      setDownloadingPng(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Live Visual Certificate Preview & Export Bar */}
      <div className="bg-[#111114] border border-[#27272A] rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
          <div>
            <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
              Handcrafted Verification Document
            </span>
            <h2 className="text-lg font-bold text-zinc-100">
              Audit Report &amp; Handoff Certificate
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={downloadingPng}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-xs font-semibold text-white shadow-[0_0_20px_rgba(99,102,241,0.35)] transition-colors"
            >
              {downloadingPng ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>Download Certificate (PNG)</span>
            </button>

            <button
              type="button"
              onClick={handleCopyShareableText}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#09090B] hover:bg-zinc-900 border border-[#27272A] text-xs font-medium text-zinc-200 transition-colors"
            >
              {copiedText ? (
                <Check className="w-4 h-4 text-emerald-400" />
              ) : (
                <Copy className="w-4 h-4 text-zinc-400" />
              )}
              <span>{copiedText ? 'Copied Text!' : 'Copy Shareable Text'}</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#09090B] hover:bg-zinc-900 border border-[#27272A] text-xs font-medium text-zinc-300 transition-colors"
            >
              <Printer className="w-4 h-4 text-zinc-400" />
              <span>Print</span>
            </button>
          </div>
        </div>

        {/* Crisp Landscape Paper Certificate Card (880px x 520px) */}
        <div className="overflow-x-auto pb-2">
          <div
            className="mx-auto bg-white text-[#1F2328] border border-[#D0D7DE] shadow-xl relative select-none"
            style={{ width: '880px', minHeight: '520px', padding: '14px' }}
          >
            {/* Inner Double-Line Architectural Frame */}
            <div className="border border-[#E4E4E7] p-[4px] h-full">
              <div className="border border-[#E4E4E7] px-6 py-5 h-full flex flex-col justify-between gap-4">
                {/* Header Row */}
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    {/* RepoPulse Fox Logo Mark */}
                    <div className="w-11 h-11 rounded-md bg-white border border-[#D0D7DE] flex items-center justify-center overflow-hidden shrink-0">
                      <img
                        src="/repopulse-logo.jpg"
                        alt="RepoPulse Logo"
                        className="w-full h-full object-contain scale-125"
                      />
                    </div>
                    <div>
                      <p className="font-mono text-[11px] font-semibold tracking-[0.12em] uppercase text-[#57606A]">
                        REPOPULSE VERIFIED AUDIT
                      </p>
                      <h3 className="text-[22px] font-bold text-[#1F2328] leading-tight">
                        Repository Health Certificate
                      </h3>
                    </div>
                  </div>

                  {/* Score Stamp */}
                  <div
                    className="px-4 py-2 rounded-lg border text-center shrink-0 min-w-[146px]"
                    style={{
                      backgroundColor: accent.bg,
                      borderColor: accent.border,
                      color: accent.text,
                    }}
                  >
                    <div className="font-mono text-[22px] font-bold leading-tight">
                      {displayScore} / 100
                    </div>
                    <div className="text-xs font-semibold mt-0.5">Grade {displayGrade}</div>
                  </div>
                </div>

                {/* Repository Metadata Strip */}
                <div className="grid grid-cols-12 gap-3 px-3.5 py-2.5 rounded-md bg-[#F6F8FA] border border-[#D0D7DE]">
                  <div className="col-span-5 min-w-0">
                    <span className="block font-mono text-[9px] font-semibold uppercase tracking-wider text-[#57606A]">
                      Repository
                    </span>
                    <span className="block font-mono text-xs font-semibold text-[#1F2328] truncate mt-0.5">
                      {scan.owner}/{scan.repoName}
                    </span>
                  </div>
                  <div className="col-span-3">
                    <span className="block font-mono text-[9px] font-semibold uppercase tracking-wider text-[#57606A]">
                      Standard
                    </span>
                    <span className="block font-mono text-xs font-semibold text-[#1F2328] mt-0.5">
                      Production Standard
                    </span>
                  </div>
                  <div className="col-span-2">
                    <span className="block font-mono text-[9px] font-semibold uppercase tracking-wider text-[#57606A]">
                      Issued
                    </span>
                    <span className="block font-mono text-xs font-semibold text-[#1F2328] mt-0.5">
                      {issuedDate}
                    </span>
                  </div>
                  <div className="col-span-2">
                    <span className="block font-mono text-[9px] font-semibold uppercase tracking-wider text-[#57606A]">
                      Verification ID
                    </span>
                    <span className="block font-mono text-xs font-semibold text-[#1F2328] mt-0.5">
                      {verificationId}
                    </span>
                  </div>
                </div>

                {/* Middle Section: 2-Column Grid */}
                <div className="grid grid-cols-2 gap-8 py-1">
                  {/* Left Column: Category Breakdown */}
                  <div className="space-y-3.5">
                    <div className="pb-1.5 border-b border-[#E4E4E7] font-mono text-[11px] font-bold uppercase tracking-wider text-[#57606A]">
                      Category Breakdown
                    </div>
                    <div className="space-y-3.5">
                      {scan.categories.map((cat) => {
                        const pct = Math.max(0, Math.min(100, Math.round((cat.score / cat.maxScore) * 100)));
                        const barColor =
                          pct >= 80 ? '#1A7F37' : pct >= 55 ? '#9A6700' : '#CF222E';
                        return (
                          <div key={cat.id} className="space-y-1.5">
                            <div className="flex items-center justify-between text-[13px]">
                              <span className="font-semibold text-[#1F2328]">{cat.label}</span>
                              <span className="font-mono font-bold text-[#1F2328]">
                                {cat.score}/{cat.maxScore}
                              </span>
                            </div>
                            <div className="h-2 rounded-full bg-[#EAECEF] overflow-hidden">
                              <div
                                className="h-full rounded-full"
                                style={{ width: `${pct}%`, backgroundColor: barColor }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Right Column: Launch Readiness Summary */}
                  <div className="space-y-2.5">
                    <div className="pb-1.5 border-b border-[#E4E4E7] font-mono text-[11px] font-bold uppercase tracking-wider text-[#57606A]">
                      Launch Readiness Summary
                    </div>
                    <div className="space-y-2">
                      {scan.readinessChecks.map((chk) => {
                        const isPass = chk.status === 'pass';
                        return (
                          <div
                            key={chk.id}
                            className="flex items-center justify-between px-3 py-1.5 rounded-md bg-[#F6F8FA] border border-[#E4E4E7]"
                          >
                            <span className="text-xs font-medium text-[#1F2328]">
                              {READINESS_LABELS[chk.id] || chk.label}
                            </span>
                            <span
                              className="px-2 py-0.5 rounded border font-mono text-[10px] font-bold"
                              style={{
                                backgroundColor: isPass ? '#DAFBE1' : '#FFEBE9',
                                borderColor: isPass ? '#ACEEBB' : '#FF8182',
                                color: isPass ? '#1A7F37' : '#CF222E',
                              }}
                            >
                              {isPass ? 'PASS' : 'FAIL'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Footer Seal */}
                <div className="pt-3 border-t border-[#D0D7DE] flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2 text-xs text-[#57606A]">
                    <Lock className="w-3.5 h-3.5 text-[#1A7F37] shrink-0" />
                    <span>
                      Privacy Verified: <code>.env</code> secret values were never read or stored.
                    </span>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono text-xs font-bold text-[#1F2328]">
                      Verified by RepoPulse Engine
                    </div>
                    <div className="font-mono text-[10px] text-[#57606A]">
                      Signature: {verificationId}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Embeddable Markdown Health Badge */}
      <div className="bg-[#111114] border border-[#27272A] rounded-2xl p-6 space-y-4 no-print">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
              README Integration
            </span>
            <h3 className="text-base font-bold text-zinc-100">Embeddable Markdown Health Badge</h3>
          </div>

          <div className="inline-flex items-center rounded-md overflow-hidden border border-[#27272A] font-mono text-[11px]">
            <span className="px-2.5 py-1 bg-zinc-900 text-zinc-200">RepoPulse</span>
            <span
              className="px-2.5 py-1 font-bold text-zinc-950"
              style={{ backgroundColor: `#${badgeHex}` }}
            >
              {displayScore}/100
            </span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <code className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#09090B] border border-[#27272A] font-mono text-xs text-cyan-300 overflow-x-auto">
            {markdownBadge}
          </code>
          <button
            type="button"
            onClick={handleCopyMarkdown}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white shrink-0"
          >
            {copiedMarkdown ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            <span>{copiedMarkdown ? 'Copied Snippet!' : 'Copy Markdown'}</span>
          </button>
        </div>
      </div>

      {/* Developer Hygiene Achievements */}
      <div className="bg-[#111114] border border-[#27272A] rounded-2xl p-6 space-y-4 no-print">
        <div className="flex items-center justify-between">
          <div>
            <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
              Developer Gamification
            </span>
            <h3 className="text-base font-bold text-zinc-100">Engineering Hygiene Achievements</h3>
          </div>
          <span className="font-mono text-xs text-cyan-400">
            {achievements.filter((a) => a.unlocked).length} / {achievements.length} Unlocked
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {achievements.map((badge) => (
            <div
              key={badge.id}
              className={`p-4 rounded-xl border transition-all space-y-2.5 ${
                badge.unlocked
                  ? 'bg-gradient-to-br from-indigo-500/10 to-cyan-500/10 border-cyan-500/40'
                  : 'bg-[#09090B] border-[#27272A] opacity-65'
              }`}
            >
              <div className="flex items-center justify-between">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center border ${
                    badge.unlocked
                      ? 'bg-cyan-500/15 border-cyan-400/40'
                      : 'bg-zinc-900 border-[#27272A]'
                  }`}
                >
                  {renderBadgeIcon(badge.icon, badge.unlocked)}
                </div>
                <span
                  className={`px-2 py-0.5 rounded font-mono text-[10px] uppercase border ${
                    badge.unlocked
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      : 'bg-zinc-900 text-zinc-500 border-[#27272A]'
                  }`}
                >
                  {badge.unlocked ? 'Unlocked' : 'Locked'}
                </span>
              </div>

              <div>
                <h4 className="text-sm font-bold text-zinc-100">{badge.name}</h4>
                <p className="text-xs text-[#A1A1AA] mt-1 leading-relaxed">
                  {badge.description}
                </p>
              </div>

              <div className="pt-2 border-t border-[#27272A]/80 text-[11px] font-mono text-zinc-400">
                Criteria: {badge.criteria}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
