import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Github,
  KeyRound,
  Lock,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';

interface ApiKeysModalProps {
  isOpen: boolean;
  onClose: () => void;
  githubPat: string;
  geminiApiKey: string;
  onSaveKeys: (keys: { githubPat: string; geminiApiKey: string }) => void;
}

export const ApiKeysModal: React.FC<ApiKeysModalProps> = ({
  isOpen,
  onClose,
  githubPat,
  geminiApiKey,
  onSaveKeys,
}) => {
  const [patInput, setPatInput] = useState(githubPat);
  const [geminiInput, setGeminiInput] = useState(geminiApiKey);
  const [showPat, setShowPat] = useState(false);
  const [showGemini, setShowGemini] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setPatInput(githubPat);
      setGeminiInput(geminiApiKey);
    }
  }, [isOpen, githubPat, geminiApiKey]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveKeys({
      githubPat: patInput.trim(),
      geminiApiKey: geminiInput.trim(),
    });
    onClose();
  };

  const handleClearAll = () => {
    setPatInput('');
    setGeminiInput('');
    onSaveKeys({ githubPat: '', geminiApiKey: '' });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg bg-[#111114] border border-[#27272A] rounded-2xl p-6 shadow-2xl space-y-5">
        <div className="flex items-start justify-between border-b border-[#27272A] pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-500/40 flex items-center justify-center">
              <KeyRound className="w-5 h-5 text-cyan-300" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">API Keys & Integrations</h3>
              <p className="text-xs text-[#A1A1AA]">
                Configure optional credentials for AI remediation and GitHub PR automation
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

        <div className="p-3 rounded-xl bg-emerald-500/5 border border-emerald-500/25 flex items-start gap-2.5 text-xs text-emerald-200/90">
          <Lock className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          <span>
            Keys are stored only in your browser session (<code>sessionStorage</code>) and never saved to server disk.
          </span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Gemini API Key */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-zinc-200 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
                Google Gemini API Key
              </label>
              {geminiInput.trim() && (
                <span className="inline-flex items-center gap-1 text-[10px] font-mono text-emerald-400">
                  <CheckCircle2 className="w-3 h-3" /> Configured
                </span>
              )}
            </div>
            <div className="relative">
              <input
                type={showGemini ? 'text' : 'password'}
                value={geminiInput}
                onChange={(e) => setGeminiInput(e.target.value)}
                placeholder="AIzaSy..."
                className="w-full pl-3 pr-10 py-2.5 rounded-xl bg-[#09090B] border border-[#27272A] focus:border-indigo-500 focus:outline-none text-xs font-mono text-zinc-100 placeholder:text-zinc-600"
              />
              <button
                type="button"
                onClick={() => setShowGemini((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300"
                aria-label="Toggle Gemini key visibility"
              >
                {showGemini ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <p className="text-[11px] text-zinc-500">
              Powers live contextual AI explanations inside <strong>Fix My Repo</strong> mode.
            </p>
          </div>

          {/* GitHub PAT */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-zinc-200 flex items-center gap-1.5">
                <Github className="w-3.5 h-3.5 text-cyan-400" />
                GitHub Personal Access Token (PAT)
              </label>
              {patInput.trim() && (
                <span className="inline-flex items-center gap-1 text-[10px] font-mono text-emerald-400">
                  <CheckCircle2 className="w-3 h-3" /> Configured
                </span>
              )}
            </div>
            <div className="relative">
              <input
                type={showPat ? 'text' : 'password'}
                value={patInput}
                onChange={(e) => setPatInput(e.target.value)}
                placeholder="ghp_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                className="w-full pl-3 pr-10 py-2.5 rounded-xl bg-[#09090B] border border-[#27272A] focus:border-cyan-500 focus:outline-none text-xs font-mono text-zinc-100 placeholder:text-zinc-600"
              />
              <button
                type="button"
                onClick={() => setShowPat((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300"
                aria-label="Toggle GitHub PAT visibility"
              >
                {showPat ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <p className="text-[11px] text-zinc-500">
              Increases GitHub scan quota (5,000 req/hr), unlocks private repos, and pre-fills PR creation.
            </p>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-[#27272A]">
            <button
              type="button"
              onClick={handleClearAll}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-rose-400 hover:bg-rose-500/10"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Keys</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-[#09090B] border border-[#27272A] text-xs font-medium text-zinc-300 hover:bg-zinc-900"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white"
              >
                Save Keys
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
