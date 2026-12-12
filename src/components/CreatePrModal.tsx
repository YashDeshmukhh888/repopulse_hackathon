import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  GitPullRequest,
  KeyRound,
  Loader2,
  X,
} from 'lucide-react';
import { ScanResult } from '../types/audit';
import { createGitHubPullRequest } from '../services/githubScanner';
import { calculateProjectedScore } from '../services/healthScorer';

interface CreatePrModalProps {
  isOpen: boolean;
  onClose: () => void;
  scan: ScanResult;
  defaultPat: string;
}

export const CreatePrModal: React.FC<CreatePrModalProps> = ({
  isOpen,
  onClose,
  scan,
  defaultPat,
}) => {
  const [owner, setOwner] = useState(scan.source === 'github' ? scan.owner : '');
  const [repo, setRepo] = useState(scan.source === 'github' ? scan.repoName : '');
  const [branch, setBranch] = useState(scan.defaultBranch || 'main');
  const [pat, setPat] = useState(defaultPat);

  useEffect(() => {
    if (isOpen && defaultPat && !pat) {
      setPat(defaultPat);
    }
  }, [isOpen, defaultPat, pat]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    prUrl: string;
    branchName: string;
    prNumber: number;
  } | null>(null);

  if (!isOpen) return null;

  const approved = scan.issues.filter((i) => i.approved && !i.skipped);
  const { pointsAdded } = calculateProjectedScore(scan);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!owner.trim() || !repo.trim() || !pat.trim()) return;
    setSubmitting(true);
    setError(null);

    try {
      const pr = await createGitHubPullRequest({
        owner: owner.trim(),
        repo: repo.trim(),
        defaultBranch: branch.trim() || 'main',
        pat: pat.trim(),
        scan,
      });
      setResult(pr);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create Pull Request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg bg-[#111114] border border-[#27272A] rounded-2xl p-6 shadow-2xl space-y-5">
        <div className="flex items-start justify-between border-b border-[#27272A] pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/20 border border-indigo-500/40 flex items-center justify-center">
              <GitPullRequest className="w-5 h-5 text-indigo-300" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Create GitHub Pull Request</h3>
              <p className="text-xs text-[#A1A1AA]">
                Commits {approved.length} approved fix(es) (+{pointsAdded} pts) to{' '}
                <code className="text-cyan-300">fix/repopulse-health-audit</code>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-zinc-800 text-zinc-400"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {result ? (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs">
                <p className="font-bold text-emerald-300 text-sm">
                  Pull Request #{result.prNumber} Opened!
                </p>
                <p className="text-zinc-300">
                  Branch <code className="font-mono text-cyan-300">{result.branchName}</code> created
                  with all approved fixes.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-[#09090B] border border-[#27272A] text-xs font-medium text-zinc-300"
              >
                Close
              </button>
              <a
                href={result.prUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white"
              >
                <span>Open PR on GitHub</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {scan.source !== 'github' && (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
                This audit started from a {scan.source.toUpperCase()} source. Specify the target
                GitHub owner/repo you have write access to below.
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-mono text-zinc-400 mb-1">
                  GitHub Owner / Org
                </label>
                <input
                  type="text"
                  required
                  value={owner}
                  onChange={(e) => setOwner(e.target.value)}
                  placeholder="your-username"
                  className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-[#27272A] focus:border-indigo-500 focus:outline-none text-xs font-mono text-zinc-100"
                />
              </div>
              <div>
                <label className="block text-[11px] font-mono text-zinc-400 mb-1">
                  Repository Name
                </label>
                <input
                  type="text"
                  required
                  value={repo}
                  onChange={(e) => setRepo(e.target.value)}
                  placeholder="your-repo"
                  className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-[#27272A] focus:border-indigo-500 focus:outline-none text-xs font-mono text-zinc-100"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-mono text-zinc-400 mb-1">
                Base Branch
              </label>
              <input
                type="text"
                required
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                placeholder="main"
                className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-[#27272A] focus:border-indigo-500 focus:outline-none text-xs font-mono text-zinc-100"
              />
            </div>

            <div>
              <label className="block text-[11px] font-mono text-zinc-400 mb-1 flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-cyan-400" />
                GitHub Personal Access Token (repo scope)
              </label>
              <input
                type="password"
                required
                value={pat}
                onChange={(e) => setPat(e.target.value)}
                placeholder="ghp_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-[#27272A] focus:border-indigo-500 focus:outline-none text-xs font-mono text-zinc-100"
              />
              <p className="text-[11px] text-zinc-500 mt-1">
                Token is sent directly to api.github.com from your browser and never stored.
              </p>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-start gap-2 text-xs text-rose-200">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-[#09090B] border border-[#27272A] text-xs font-medium text-zinc-300 hover:bg-zinc-900"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || approved.length === 0}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-semibold text-white"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Opening PR...</span>
                  </>
                ) : (
                  <>
                    <GitPullRequest className="w-4 h-4" />
                    <span>Commit & Open Pull Request</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
