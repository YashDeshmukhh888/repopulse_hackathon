export type ScoringLens = 'production';

export type SourceType = 'github' | 'zip';

export type HealthStatus = 'healthy' | 'warning' | 'critical';

export type IssueSeverity = 'critical' | 'warning' | 'optimization';

export type IssueCategory =
  | 'Smart Cleanup'
  | 'Security'
  | 'Gitignore'
  | 'Docs'
  | 'Maintainability';

export type ReadinessStatus = 'pass' | 'warn' | 'fail';

export interface FileNode {
  path: string;
  name: string;
  size: number;
  type: 'file' | 'dir';
  extension: string;
  language: string;
  healthStatus: HealthStatus;
  role: string;
  lineCount?: number;
  diagnostics: string[];
  children?: FileNode[];
}

export interface LanguageBreakdown {
  name: string;
  bytes: number;
  percentage: number;
  color: string;
}

export interface DetectedStack {
  primaryLanguage: string;
  languages: LanguageBreakdown[];
  frameworks: string[];
  packageManager?: string;
  ecosystems: string[];
}

export interface CategoryDetailItem {
  text: string;
  status: 'pass' | 'warn' | 'fail';
  pointsDelta?: number;
  issueId?: string;
  ctaLabel?: string;
}

export interface CategoryScore {
  id: 'docs' | 'hygiene' | 'security' | 'maintainability';
  label: string;
  score: number;
  maxScore: number;
  details: string[];
  items: CategoryDetailItem[];
}

export interface ReadinessCheck {
  id: string;
  label: string;
  status: ReadinessStatus;
  detail: string;
  recommendation?: string;
  issueId?: string;
  ctaLabel?: string;
}

export type ResolutionMode = 'ai' | 'manual';

export interface ManualGuide {
  steps: string[];
  commands?: string[];
}

export interface FixDiff {
  actionType: 'create' | 'modify' | 'delete_cached' | 'cleanup';
  filePath: string;
  beforeContent: string;
  afterContent: string;
  language: string;
  gitCommand?: string;
}

export interface AuditIssue {
  id: string;
  title: string;
  severity: IssueSeverity;
  category: IssueCategory;
  affectedFiles: string[];
  pointGain: number;
  explanation: string;
  fixSummary: string;
  manualGuide: ManualGuide;
  diff: FixDiff;
  approved: boolean;
  solvedManually?: boolean;
  skipped: boolean;
}

export interface SecurityAlert {
  id: string;
  title: string;
  path: string;
  risk: string;
  severity: 'critical' | 'warning';
  issueId?: string;
  ctaLabel?: string;
}

export interface CommitHistoryPoint {
  sha: string;
  message: string;
  author: string;
  date: string;
  totalSizeBytes: number;
  sizeDeltaBytes: number;
  largeBlobs: { path: string; sizeBytes: number }[];
  qualityScore: number;
  suspiciousSpike: boolean;
}

export interface TechnicalDebtItem {
  id: string;
  type: 'monolith' | 'missing_tests' | 'undocumented_deps' | 'stale_file' | 'large_binary';
  path: string;
  metric: string;
  detail: string;
  severity: 'critical' | 'warning' | 'info';
}

export interface AchievementBadge {
  id: string;
  name: string;
  description: string;
  criteria: string;
  unlocked: boolean;
  icon: 'shield' | 'tree' | 'docs' | 'trophy' | 'zap' | 'git';
}

export interface RawFileEntry {
  path: string;
  size: number;
  type: 'file' | 'dir';
  lineCount?: number;
}

export interface ScanContext {
  repoName: string;
  owner: string;
  repoUrl?: string;
  defaultBranch: string;
  source: SourceType;
  files: RawFileEntry[];
  safeTextFiles: Record<string, string>;
  commitHistory?: CommitHistoryPoint[];
}

export interface ScanResult {
  id: string;
  repoName: string;
  owner: string;
  repoUrl?: string;
  defaultBranch: string;
  source: SourceType;
  scannedAt: string;
  totalFiles: number;
  totalBytes: number;
  files: FileNode[];
  rootNode: FileNode;
  stack: DetectedStack;
  securityAlerts: SecurityAlert[];
  hasEnvExample: boolean;
  hasTrackedEnv: boolean;
  readinessChecks: ReadinessCheck[];
  categories: CategoryScore[];
  totalScore: number;
  grade: string;
  executiveSummary: string;
  issues: AuditIssue[];
  commitHistory: CommitHistoryPoint[];
  technicalDebt: TechnicalDebtItem[];
  safeTextFiles: Record<string, string>;
}
