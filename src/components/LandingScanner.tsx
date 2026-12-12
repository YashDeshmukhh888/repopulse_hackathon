import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  FileArchive,
  GitPullRequest,
  Github,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
  Sparkles,
  UploadCloud,
} from 'lucide-react';

interface LandingScannerProps {
  onScanGitHub: (url: string, pat?: string) => Promise<void>;
  onScanZip: (file: File) => Promise<void>;
  isScanning: boolean;
  error: { message: string; code?: string } | null;
  savedPat: string;
}

export const LandingScanner: React.FC<LandingScannerProps> = ({
  onScanGitHub,
  onScanZip,
  isScanning,
  error,
  savedPat,
}) => {
  const [repoUrl, setRepoUrl] = useState('');
  const [pat, setPat] = useState(savedPat);
  const [showPat, setShowPat] = useState(false);
  const [isDragActive, setIsDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!repoUrl.trim() || isScanning) return;
    await onScanGitHub(repoUrl.trim(), (pat.trim() || savedPat.trim()) || undefined);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      await onScanZip(file);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      await onScanZip(file);
    }
    e.target.value = '';
  };

  return (
    <div className="relative overflow-hidden telemetry-grid-bg min-h-[calc(100vh-4rem)]">
      {/* Subtle radial glow */}
      <div className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[780px] h-[420px] rounded-full bg-indigo-500/10 blur-[120px]" />

      <div className="relative max-w-5xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
        {/* Hero Header */}
        <div className="text-center max-w-3xl mx-auto space-y-5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#111114] border border-[#27272A] text-xs font-medium text-zinc-300">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>Zero-Secret Privacy Mode: .env file contents are never read or stored</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white leading-[1.12]">
            Audit Repository Health.{' '}
            <span className="bg-gradient-to-r from-indigo-400 via-cyan-300 to-emerald-400 bg-clip-text text-transparent">
              Ship Clean Code.
            </span>
          </h1>

          <p className="text-sm sm:text-base text-[#A1A1AA] max-w-2xl mx-auto leading-relaxed">
            Automated repository telemetry, visual architecture mapping, and interactive
            diff-remediation for GitHub repositories and local <code className="text-zinc-200">.zip</code> archives.
          </p>
        </div>

        {/* Main Scanner Card */}
        <div className="mt-10 bg-[#111114] border border-[#27272A] rounded-2xl p-5 sm:p-7 shadow-2xl space-y-6">
          {/* GitHub URL Input Bar */}
          <form onSubmit={handleSubmit} className="space-y-3">
            <label
              htmlFor="github-url-input"
              className="block text-xs font-mono uppercase tracking-wider text-zinc-400"
            >
              Scan Public or Private GitHub Repository
            </label>
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Github className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="github-url-input"
                  type="text"
                  value={repoUrl}
                  onChange={(e) => setRepoUrl(e.target.value)}
                  placeholder="https://github.com/vercel/next.js  or  owner/repo"
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#09090B] border border-[#27272A] focus:border-indigo-500 focus:outline-none text-sm font-mono text-zinc-100 placeholder:text-zinc-600"
                />
              </div>
              <button
                type="submit"
                disabled={isScanning || !repoUrl.trim()}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-semibold text-white transition-colors shadow-[0_0_24px_rgba(99,102,241,0.35)]"
              >
                {isScanning ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Scanning Tree...</span>
                  </>
                ) : (
                  <>
                    <span>Run Health Audit</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>

            {/* Expandable PAT field */}
            <div>
              <button
                type="button"
                onClick={() => setShowPat((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-200 transition-colors"
              >
                <KeyRound className="w-3.5 h-3.5 text-indigo-400" />
                <span>Optional: Add GitHub Personal Access Token (PAT)</span>
                {showPat ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>

              {showPat && (
                <div className="mt-2.5 p-3.5 rounded-xl bg-[#09090B] border border-[#27272A] space-y-2">
                  <div className="flex items-center justify-between text-xs text-zinc-400">
                    <span>Used only in-memory for higher GitHub API rate limits (5,000 req/hr) & private repos.</span>
                    <Lock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  </div>
                  <input
                    type="password"
                    value={pat}
                    onChange={(e) => setPat(e.target.value)}
                    placeholder="ghp_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                    className="w-full px-3 py-2 rounded-lg bg-[#111114] border border-[#27272A] focus:border-cyan-500 focus:outline-none text-xs font-mono text-zinc-100 placeholder:text-zinc-600"
                  />
                </div>
              )}
            </div>
          </form>

          {/* Error Banner */}
          {error && (
            <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                <div className="text-xs sm:text-sm text-rose-200">
                  <p className="font-semibold">Scan Interrupted</p>
                  <p className="text-rose-300/90 mt-0.5">{error.message}</p>
                </div>
              </div>
              {(error.code === 'RATE_LIMIT' || error.code === 'NOT_FOUND') && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowPat(true)}
                    className="px-3 py-1.5 rounded-lg bg-zinc-900 border border-[#27272A] text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                  >
                    Enter PAT
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Divider */}
          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-[#27272A]" />
            <span className="px-3 text-[11px] font-mono uppercase tracking-widest text-zinc-500">
              Or Analyze Local Archive
            </span>
            <div className="flex-grow border-t border-[#27272A]" />
          </div>

          {/* Drag-and-Drop ZIP Zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragActive(true);
            }}
            onDragLeave={() => setIsDragActive(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
            }}
            className={`cursor-pointer rounded-xl border-2 border-dashed p-6 sm:p-8 text-center transition-all ${
              isDragActive
                ? 'border-cyan-400 bg-cyan-500/10'
                : 'border-[#27272A] bg-[#09090B]/70 hover:border-zinc-600 hover:bg-[#09090B]'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".zip"
              onChange={handleFileChange}
              className="hidden"
            />
            <div className="mx-auto w-11 h-11 rounded-xl bg-[#111114] border border-[#27272A] flex items-center justify-center mb-3">
              <UploadCloud className={`w-5 h-5 ${isDragActive ? 'text-cyan-400' : 'text-zinc-400'}`} />
            </div>
            <p className="text-sm font-medium text-zinc-200">
              Drop a local <span className="font-mono text-cyan-400">.zip</span> project archive here, or{' '}
              <span className="text-indigo-400 underline underline-offset-4">browse files</span>
            </p>
            <p className="text-xs text-[#A1A1AA] mt-1.5">
              Parsed 100% in-browser via JSZip with zero server storage. Secret <code className="text-zinc-300">.env</code> contents are skipped automatically.
            </p>
          </div>
        </div>

        {/* Bottom Capability Highlights */}
        <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl bg-[#111114]/70 border border-[#27272A]">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
              <FileArchive className="w-4 h-4 text-cyan-400" />
              <span>Interactive DNA Treemap</span>
            </div>
            <p className="text-xs text-[#A1A1AA] mt-1.5">
              Inspect byte-proportional folders, oversized binaries, and stack composition in one visual map.
            </p>
          </div>
          <div className="p-4 rounded-xl bg-[#111114]/70 border border-[#27272A]">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
              <Sparkles className="w-4 h-4 text-indigo-400" />
              <span>Side-by-Side Fix Workbench</span>
            </div>
            <p className="text-xs text-[#A1A1AA] mt-1.5">
              Approve smart <code className="text-zinc-300">.gitignore</code>, <code className="text-zinc-300">cleanup.sh</code>, and README upgrades with live score simulation.
            </p>
          </div>
          <div className="p-4 rounded-xl bg-[#111114]/70 border border-[#27272A]">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
              <GitPullRequest className="w-4 h-4 text-emerald-400" />
              <span>1-Click PR or Patch ZIP</span>
            </div>
            <p className="text-xs text-[#A1A1AA] mt-1.5">
              Download a ready-to-apply patch ZIP or open a formatted GitHub Pull Request directly.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
