import { useState } from 'react';
import { ResolutionMode, ScanResult } from './types/audit';
import { TopBar, WorkspaceTab } from './components/TopBar';
import { LandingScanner } from './components/LandingScanner';
import { OverviewTab } from './components/OverviewTab';
import { RepositoryDnaTab } from './components/RepositoryDnaTab';
import { FixMyRepoTab } from './components/FixMyRepoTab';
import { GitHistoryTab } from './components/GitHistoryTab';
import { CertificateTab } from './components/CertificateTab';
import { CreatePrModal } from './components/CreatePrModal';
import { ApiKeysModal } from './components/ApiKeysModal';
import { ScannerError, scanGitHubRepo, scanZipArchive } from './services/githubScanner';

const SESSION_PAT_KEY = 'repopulse_github_pat';
const SESSION_GEMINI_KEY = 'repopulse_gemini_key';

function readSessionValue(key: string): string {
  try {
    return sessionStorage.getItem(key) || '';
  } catch {
    return '';
  }
}

function writeSessionValue(key: string, value: string) {
  try {
    if (value) sessionStorage.setItem(key, value);
    else sessionStorage.removeItem(key);
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

export function App() {
  const [scan, setScan] = useState<ScanResult | null>(null);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [isScanning, setIsScanning] = useState(false);
  const [error, setError] = useState<{ message: string; code?: string } | null>(null);
  const [isPrModalOpen, setIsPrModalOpen] = useState(false);
  const [isKeysModalOpen, setIsKeysModalOpen] = useState(false);
  const [focusedIssueId, setFocusedIssueId] = useState<string | null>(null);
  const [focusedIssueMode, setFocusedIssueMode] = useState<ResolutionMode | null>(null);
  const [githubPat, setGithubPat] = useState<string>(() => readSessionValue(SESSION_PAT_KEY));
  const [geminiApiKey, setGeminiApiKey] = useState<string>(() =>
    readSessionValue(SESSION_GEMINI_KEY)
  );

  const handleSaveKeys = (keys: { githubPat: string; geminiApiKey: string }) => {
    setGithubPat(keys.githubPat);
    setGeminiApiKey(keys.geminiApiKey);
    writeSessionValue(SESSION_PAT_KEY, keys.githubPat);
    writeSessionValue(SESSION_GEMINI_KEY, keys.geminiApiKey);
  };

  const handleScanGitHub = async (url: string, pat?: string) => {
    setIsScanning(true);
    setError(null);
    const effectivePat = pat?.trim() || githubPat.trim() || undefined;
    try {
      const res = await scanGitHubRepo(url, effectivePat, 'production');
      setScan(res);
      setActiveTab('overview');
    } catch (err) {
      if (err instanceof ScannerError) {
        setError({ message: err.message, code: err.code });
      } else {
        setError({ message: 'Unexpected error while scanning GitHub repository.' });
      }
    } finally {
      setIsScanning(false);
    }
  };

  const handleScanZip = async (file: File) => {
    setIsScanning(true);
    setError(null);
    try {
      const res = await scanZipArchive(file, 'production');
      setScan(res);
      setActiveTab('overview');
    } catch (err) {
      if (err instanceof ScannerError) {
        setError({ message: err.message, code: err.code });
      } else {
        setError({ message: 'Failed to parse local ZIP archive.' });
      }
    } finally {
      setIsScanning(false);
    }
  };

  const handleToggleApprove = (issueId: string) => {
    if (!scan) return;
    setScan({
      ...scan,
      issues: scan.issues.map((issue) =>
        issue.id === issueId
          ? {
              ...issue,
              approved: !issue.approved,
              solvedManually: !issue.approved ? false : issue.solvedManually,
              skipped: false,
            }
          : issue
      ),
    });
  };

  const handleToggleManualSolved = (issueId: string) => {
    if (!scan) return;
    setScan({
      ...scan,
      issues: scan.issues.map((issue) =>
        issue.id === issueId
          ? {
              ...issue,
              solvedManually: !issue.solvedManually,
              approved: !issue.solvedManually ? false : issue.approved,
              skipped: false,
            }
          : issue
      ),
    });
  };

  const handleToggleSkip = (issueId: string) => {
    if (!scan) return;
    setScan({
      ...scan,
      issues: scan.issues.map((issue) =>
        issue.id === issueId
          ? {
              ...issue,
              skipped: !issue.skipped,
              approved: false,
              solvedManually: false,
            }
          : issue
      ),
    });
  };

  const handleApproveAll = () => {
    if (!scan) return;
    setScan({
      ...scan,
      issues: scan.issues.map((issue) => ({
        ...issue,
        approved: true,
        solvedManually: false,
        skipped: false,
      })),
    });
  };

  const handleNewScan = () => {
    setScan(null);
    setError(null);
    setFocusedIssueId(null);
    setFocusedIssueMode(null);
    setActiveTab('overview');
  };

  const handleGoToFix = (issueId?: string, mode?: ResolutionMode) => {
    setFocusedIssueId(issueId || null);
    setFocusedIssueMode(mode || null);
    setActiveTab('fix');
  };

  const hasApiKeys = Boolean(githubPat.trim() || geminiApiKey.trim());

  return (
    <div className="min-h-screen bg-[#09090B] text-zinc-100 flex flex-col">
      <TopBar
        scan={scan}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onNewScan={handleNewScan}
        hasApiKeys={hasApiKeys}
        onOpenApiKeys={() => setIsKeysModalOpen(true)}
      />

      {!scan ? (
        <main className="flex-1">
          <LandingScanner
            onScanGitHub={handleScanGitHub}
            onScanZip={handleScanZip}
            isScanning={isScanning}
            error={error}
            savedPat={githubPat}
          />
        </main>
      ) : (
        <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6">
          {activeTab === 'overview' && (
            <OverviewTab
              scan={scan}
              onGoToFix={handleGoToFix}
            />
          )}
          {activeTab === 'dna' && <RepositoryDnaTab scan={scan} />}
          {activeTab === 'fix' && (
            <FixMyRepoTab
              scan={scan}
              onToggleApprove={handleToggleApprove}
              onToggleManualSolved={handleToggleManualSolved}
              onToggleSkip={handleToggleSkip}
              onApproveAll={handleApproveAll}
              onOpenPrModal={() => setIsPrModalOpen(true)}
              geminiApiKey={geminiApiKey}
              onOpenApiKeys={() => setIsKeysModalOpen(true)}
              focusedIssueId={focusedIssueId}
              focusedIssueMode={focusedIssueMode}
              onClearFocusedIssue={() => {
                setFocusedIssueId(null);
                setFocusedIssueMode(null);
              }}
            />
          )}
          {activeTab === 'history' && <GitHistoryTab scan={scan} />}
          {activeTab === 'certificate' && <CertificateTab scan={scan} />}

          <CreatePrModal
            isOpen={isPrModalOpen}
            onClose={() => setIsPrModalOpen(false)}
            scan={scan}
            defaultPat={githubPat}
          />
        </main>
      )}

      <ApiKeysModal
        isOpen={isKeysModalOpen}
        onClose={() => setIsKeysModalOpen(false)}
        githubPat={githubPat}
        geminiApiKey={geminiApiKey}
        onSaveKeys={handleSaveKeys}
      />
    </div>
  );
}

export default App;
