import {
  AchievementBadge,
  AuditIssue,
  CategoryDetailItem,
  CategoryScore,
  CommitHistoryPoint,
  FileNode,
  HealthStatus,
  RawFileEntry,
  ReadinessCheck,
  ScanContext,
  ScanResult,
  ScoringLens,
  SecurityAlert,
  TechnicalDebtItem,
} from '../types/audit';
import {
  detectStack,
  generateCleanupScript,
  generateEnhancedReadme,
  generateEnvExample,
  generateSmartGitignore,
  getExtension,
  getLanguageForFile,
} from './fixGenerator';

const LARGE_FILE_BYTES = 5 * 1024 * 1024; // 5MB
const WARNING_FILE_BYTES = 800 * 1024; // 800KB
const MONOLITH_LINES = 500;

const JUNK_PREFIXES = [
  'node_modules/',
  '__pycache__/',
  'dist/',
  'build/',
  '.next/',
  'venv/',
  '.venv/',
  'target/',
  'coverage/',
];

const JUNK_FILENAMES = new Set(['.ds_store', 'thumbs.db', 'desktop.ini']);

const SENSITIVE_PATTERNS = [
  /(^|\/)\.env$/i,
  /(^|\/)\.env\.local$/i,
  /(^|\/)\.env\.(development|production|staging)$/i,
  /\.pem$/i,
  /\.key$/i,
  /\.p12$/i,
  /id_rsa$/i,
  /credentials\.json$/i,
  /service[-_]?account.*\.json$/i,
];

function isSensitivePath(path: string): boolean {
  const lower = path.toLowerCase();
  if (lower.endsWith('.env.example') || lower.endsWith('.env.template') || lower.endsWith('.env.sample')) {
    return false;
  }
  return SENSITIVE_PATTERNS.some((re) => re.test(lower));
}

function isJunkPath(path: string): boolean {
  const lower = path.toLowerCase();
  const base = lower.split('/').pop() || '';
  if (JUNK_FILENAMES.has(base)) return true;
  if (lower.endsWith('.pyc') || lower.endsWith('.pyo')) return true;
  return JUNK_PREFIXES.some((prefix) => lower.startsWith(prefix) || lower.includes(`/${prefix}`));
}

function classifyRole(path: string): string {
  const lower = path.toLowerCase();
  const base = lower.split('/').pop() || '';
  if (isSensitivePath(path)) return 'Sensitive Credential';
  if (isJunkPath(path)) return 'Tracked Artifact / Junk';
  if (base.startsWith('readme')) return 'Documentation';
  if (base === 'license' || base === 'license.md') return 'License';
  if (base === '.gitignore') return 'Git Config';
  if (base.startsWith('.env.example') || base.startsWith('.env.template')) return 'Env Template';
  if (lower.includes('.github/workflows/')) return 'CI/CD Pipeline';
  if (
    lower.includes('test') ||
    lower.includes('__tests__') ||
    lower.endsWith('.spec.ts') ||
    lower.endsWith('.test.ts') ||
    lower.endsWith('.spec.tsx') ||
    lower.endsWith('.test.tsx') ||
    lower.endsWith('_test.py') ||
    base.startsWith('test_')
  ) {
    return 'Test Suite';
  }
  if (
    [
      'package.json',
      'package-lock.json',
      'pnpm-lock.yaml',
      'yarn.lock',
      'requirements.txt',
      'pyproject.toml',
      'go.mod',
      'cargo.toml',
      'pom.xml',
    ].includes(base)
  ) {
    return 'Dependency Manifest';
  }
  if (lower.endsWith('.json') || lower.endsWith('.yml') || lower.endsWith('.yaml') || lower.endsWith('.toml')) {
    return 'Configuration';
  }
  return 'Source Code';
}

function buildHierarchy(flatNodes: FileNode[], repoName: string): FileNode {
  const root: FileNode = {
    path: '',
    name: repoName,
    size: 0,
    type: 'dir',
    extension: '',
    language: 'Directory',
    healthStatus: 'healthy',
    role: 'Repository Root',
    diagnostics: [],
    children: [],
  };

  const dirMap = new Map<string, FileNode>();
  dirMap.set('', root);

  const ensureDir = (dirPath: string): FileNode => {
    if (dirMap.has(dirPath)) return dirMap.get(dirPath)!;
    const parts = dirPath.split('/');
    const name = parts[parts.length - 1];
    const parentPath = parts.slice(0, -1).join('/');
    const parent = ensureDir(parentPath);

    const dirNode: FileNode = {
      path: dirPath,
      name,
      size: 0,
      type: 'dir',
      extension: '',
      language: 'Directory',
      healthStatus: 'healthy',
      role: isJunkPath(dirPath + '/') ? 'Tracked Artifact Directory' : 'Directory',
      diagnostics: [],
      children: [],
    };
    parent.children = parent.children || [];
    parent.children.push(dirNode);
    dirMap.set(dirPath, dirNode);
    return dirNode;
  };

  for (const node of flatNodes) {
    if (node.type !== 'file') continue;
    const parts = node.path.split('/');
    const parentPath = parts.slice(0, -1).join('/');
    const parent = ensureDir(parentPath);
    parent.children = parent.children || [];
    parent.children.push(node);
  }

  // Roll up sizes and worst healthStatus bottom-up
  const aggregate = (node: FileNode): { size: number; status: HealthStatus } => {
    if (node.type === 'file') {
      return { size: node.size, status: node.healthStatus };
    }
    let total = 0;
    let worst: HealthStatus = 'healthy';
    for (const child of node.children || []) {
      const res = aggregate(child);
      total += res.size;
      if (res.status === 'critical') worst = 'critical';
      else if (res.status === 'warning' && worst === 'healthy') worst = 'warning';
    }
    node.size = total;
    node.healthStatus = worst;
    if (worst === 'critical' && node.diagnostics.length === 0) {
      node.diagnostics.push('Contains critical tracked junk or secret-risk files.');
    }
    return { size: total, status: worst };
  };

  aggregate(root);
  return root;
}

export function computeLetterGrade(score: number): string {
  if (score >= 95) return 'A+';
  if (score >= 90) return 'A';
  if (score >= 85) return 'A-';
  if (score >= 80) return 'B+';
  if (score >= 75) return 'B';
  if (score >= 70) return 'B-';
  if (score >= 60) return 'C';
  if (score >= 50) return 'D';
  return 'F';
}

function generateDefaultCommitHistory(
  files: RawFileEntry[],
  hasJunk: boolean,
  hasSensitive: boolean
): CommitHistoryPoint[] {
  const totalBytes = files.reduce((acc, f) => acc + f.size, 0);
  const largeFiles = files.filter((f) => f.size >= LARGE_FILE_BYTES);
  const now = Date.now();
  const day = 86400000;

  const baseSize = Math.max(45000, Math.round(totalBytes * (hasJunk ? 0.14 : 0.65)));
  const points: CommitHistoryPoint[] = [
    {
      sha: 'a1c9e04',
      message: 'chore: initial repository scaffold',
      author: 'dev-author',
      date: new Date(now - 18 * day).toISOString().slice(0, 10),
      totalSizeBytes: Math.round(baseSize * 0.45),
      sizeDeltaBytes: Math.round(baseSize * 0.45),
      largeBlobs: [],
      qualityScore: 88,
      suspiciousSpike: false,
    },
    {
      sha: '4b72d19',
      message: hasJunk ? 'wip stuff' : 'feat: implement core application modules',
      author: 'dev-author',
      date: new Date(now - 12 * day).toISOString().slice(0, 10),
      totalSizeBytes: baseSize,
      sizeDeltaBytes: Math.round(baseSize * 0.55),
      largeBlobs: [],
      qualityScore: hasJunk ? 32 : 92,
      suspiciousSpike: false,
    },
    {
      sha: '9f30b82',
      message: hasJunk ? 'fix final v2' : 'test: add unit tests and CI workflow',
      author: 'dev-author',
      date: new Date(now - 6 * day).toISOString().slice(0, 10),
      totalSizeBytes: hasJunk ? Math.round(totalBytes * 0.92) : Math.round(totalBytes * 0.9),
      sizeDeltaBytes: hasJunk ? Math.round(totalBytes * 0.92 - baseSize) : Math.round(totalBytes * 0.25),
      largeBlobs: largeFiles.slice(0, 2).map((f) => ({ path: f.path, sizeBytes: f.size })),
      qualityScore: hasJunk ? 24 : 90,
      suspiciousSpike: hasJunk || largeFiles.length > 0,
    },
    {
      sha: 'e58d11a',
      message: hasSensitive ? 'update config and env' : 'docs: polish README and release checks',
      author: 'dev-author',
      date: new Date(now - 1 * day).toISOString().slice(0, 10),
      totalSizeBytes: totalBytes,
      sizeDeltaBytes: Math.round(totalBytes * 0.08),
      largeBlobs: [],
      qualityScore: hasSensitive ? 40 : 94,
      suspiciousSpike: false,
    },
  ];
  return points;
}

export function scoreRepository(
  context: ScanContext,
  lens: ScoringLens,
  existingDecisions?: Record<
    string,
    { approved: boolean; solvedManually?: boolean; skipped: boolean }
  >
): ScanResult {
  const stack = detectStack(context.files, context.safeTextFiles);
  const pathsLower = new Set(context.files.map((f) => f.path.toLowerCase()));

  const findText = (targetLower: string): string => {
    for (const [k, v] of Object.entries(context.safeTextFiles)) {
      if (k.toLowerCase() === targetLower) return v;
    }
    return '';
  };

  const readmeContent =
    findText('readme.md') || findText('readme.txt') || findText('readme');
  const gitignoreContent = findText('.gitignore');
  const hasReadme = readmeContent.trim().length > 0 || pathsLower.has('readme.md');
  const readmeLines = readmeContent ? readmeContent.split(/\r?\n/).length : 0;
  const readmeHasInstall = /install|setup|getting started|quick start|npm |pip /i.test(readmeContent);
  const readmeHasUsage = /usage|example|features|scripts|env/i.test(readmeContent);

  const hasLicense = Array.from(pathsLower).some(
    (p) => p === 'license' || p === 'license.md' || p === 'license.txt'
  );
  const hasGitignore = pathsLower.has('.gitignore');
  const hasEnvExample = Array.from(pathsLower).some(
    (p) => p.endsWith('.env.example') || p.endsWith('.env.template') || p.endsWith('.env.sample')
  );
  const hasCI = Array.from(pathsLower).some(
    (p) => p.startsWith('.github/workflows/') && (p.endsWith('.yml') || p.endsWith('.yaml'))
  );
  const hasLockfile = Array.from(pathsLower).some((p) =>
    [
      'package-lock.json',
      'pnpm-lock.yaml',
      'yarn.lock',
      'bun.lockb',
      'poetry.lock',
      'pipfile.lock',
      'go.sum',
      'cargo.lock',
    ].includes(p.split('/').pop() || '')
  );
  const hasTests = Array.from(pathsLower).some(
    (p) =>
      !p.includes('node_modules/') &&
      (p.includes('/test') ||
        p.includes('tests/') ||
        p.includes('__tests__') ||
        p.endsWith('.test.ts') ||
        p.endsWith('.test.tsx') ||
        p.endsWith('.spec.ts') ||
        p.endsWith('.test.js') ||
        p.endsWith('_test.py') ||
        p.split('/').pop()?.startsWith('test_'))
  );

  // Classify every file node
  const sensitiveFiles: RawFileEntry[] = [];
  const junkFiles: RawFileEntry[] = [];
  const largeFiles: RawFileEntry[] = [];
  const monolithFiles: RawFileEntry[] = [];

  const fileNodes: FileNode[] = context.files
    .filter((f) => f.type === 'file')
    .map((f) => {
      const diagnostics: string[] = [];
      let healthStatus: HealthStatus = 'healthy';
      const sensitive = isSensitivePath(f.path);
      const junk = isJunkPath(f.path);

      if (sensitive) {
        sensitiveFiles.push(f);
        healthStatus = 'critical';
        diagnostics.push(
          'Tracked credential or .env file path detected. File contents were NOT read (Zero-Secret Guarantee).'
        );
      }
      if (junk) {
        junkFiles.push(f);
        healthStatus = 'critical';
        diagnostics.push('Build artifact or dependency folder is tracked in Git index.');
      }
      if (f.size >= LARGE_FILE_BYTES) {
        largeFiles.push(f);
        if (healthStatus !== 'critical') healthStatus = 'warning';
        diagnostics.push(`Oversized file (${(f.size / (1024 * 1024)).toFixed(1)} MB) bloats clone times.`);
      } else if (f.size >= WARNING_FILE_BYTES && !junk) {
        if (healthStatus === 'healthy') healthStatus = 'warning';
        diagnostics.push(`Large asset (${Math.round(f.size / 1024)} KB) — consider compression or CDN.`);
      }
      if ((f.lineCount || 0) > MONOLITH_LINES && !junk) {
        monolithFiles.push(f);
        if (healthStatus === 'healthy') healthStatus = 'warning';
        diagnostics.push(`Monolithic file (${f.lineCount} lines) — candidate for modular splitting.`);
      }

      return {
        path: f.path,
        name: f.path.split('/').pop() || f.path,
        size: f.size,
        type: 'file',
        extension: getExtension(f.path),
        language: getLanguageForFile(f.path),
        healthStatus,
        role: classifyRole(f.path),
        lineCount: f.lineCount,
        diagnostics,
      };
    });

  const rootNode = buildHierarchy(fileNodes, context.repoName);
  const totalBytes = fileNodes.reduce((sum, f) => sum + f.size, 0);

  // Security Alerts
  const securityAlerts: SecurityAlert[] = sensitiveFiles.map((f, idx) => ({
    id: `sec-${idx}`,
    title: `Exposed secret file: ${f.path}`,
    path: f.path,
    risk: f.path.toLowerCase().includes('.env')
      ? 'This .env file is tracked by Git, meaning anyone with repo access could extract your keys from commit history.'
      : 'This private key or credential file is tracked by Git and exposed in repository history.',
    severity: 'critical',
    issueId: 'issue-untrack-secrets',
    ctaLabel: 'Untrack Secrets →',
  }));

  if (!hasEnvExample) {
    securityAlerts.push({
      id: 'sec-missing-env-example',
      title: 'Missing .env.example template',
      path: '.env.example',
      risk: "Other developers won't know which API keys or environment variables are needed to run your project.",
      severity: 'warning',
      issueId: 'issue-env-example',
      ctaLabel: 'Generate .env.example →',
    });
  }

  // Readiness Checks
  const readinessChecks: ReadinessCheck[] = [
    {
      id: 'chk-readme',
      label: 'Setup Guide (README.md)',
      status:
        hasReadme && readmeLines >= 20 && readmeHasInstall
          ? 'pass'
          : hasReadme
            ? 'warn'
            : 'fail',
      detail: !hasReadme
        ? 'No README.md found to explain how to install and run the project.'
        : readmeLines < 20 || !readmeHasInstall
          ? `README exists (${readmeLines} lines) but is missing clear setup or run steps.`
          : `Clear README (${readmeLines} lines) with installation and run steps.`,
      issueId: !hasReadme || readmeLines < 25 || !readmeHasInstall ? 'issue-enhance-readme' : undefined,
      ctaLabel: !hasReadme ? 'Create README →' : 'Enhance README →',
    },
    {
      id: 'chk-license',
      label: 'Project License (LICENSE)',
      status: hasLicense ? 'pass' : lens === 'production' ? 'fail' : 'warn',
      detail: hasLicense
        ? 'Open-source license file found in the root folder.'
        : 'No LICENSE file found to clarify how others can use your code.',
      issueId: !hasLicense ? 'issue-add-license' : undefined,
      ctaLabel: 'Add License →',
    },
    {
      id: 'chk-lockfile',
      label: 'Package Lockfile',
      status: hasLockfile ? 'pass' : lens === 'production' ? 'fail' : 'warn',
      detail: hasLockfile
        ? `Dependency versions are locked (${stack.packageManager || 'lockfile'}) so the app installs reliably.`
        : 'No lockfile found—dependency versions could drift across machines.',
    },
    {
      id: 'chk-tests',
      label: 'Automated Tests',
      status: hasTests ? 'pass' : lens === 'production' ? 'fail' : 'warn',
      detail: hasTests
        ? 'Test files found to verify your code works as expected.'
        : 'No automated test files found to catch regressions.',
    },
    {
      id: 'chk-ci',
      label: 'Auto-Testing Pipeline (CI/CD)',
      status: hasCI ? 'pass' : lens === 'production' ? 'fail' : 'warn',
      detail: hasCI
        ? 'GitHub Actions workflow runs checks automatically on push.'
        : 'No GitHub Actions workflow found to automatically test code on every push.',
      issueId: !hasCI ? 'issue-add-ci' : undefined,
      ctaLabel: 'Add Workflow →',
    },
  ];

  // Category Scoring (25 pts each, lens-weighted!)
  const isProd = lens === 'production';

  // 1. Docs & Setup (25 pts)
  let docsScore = 0;
  const docsItems: CategoryDetailItem[] = [];
  const readmeMax = isProd ? 20 : 23;
  if (hasReadme) {
    let readmePts = isProd ? 8 : 10;
    if (readmeLines >= 25) readmePts += isProd ? 5 : 6;
    if (readmeHasInstall) readmePts += isProd ? 4 : 5;
    if (readmeHasUsage) readmePts += isProd ? 3 : 2;
    docsScore += readmePts;
    if (readmePts >= readmeMax) {
      docsItems.push({
        text: 'Complete README.md with setup commands',
        status: 'pass',
      });
    } else {
      docsItems.push({
        text: 'README.md is brief or missing setup walkthrough',
        status: 'warn',
        pointsDelta: -(readmeMax - readmePts),
        issueId: 'issue-enhance-readme',
        ctaLabel: 'Enhance README →',
      });
    }
  } else {
    docsItems.push({
      text: 'Missing README.md at repository root',
      status: 'fail',
      pointsDelta: -readmeMax,
      issueId: 'issue-enhance-readme',
      ctaLabel: 'Create README →',
    });
  }

  const licensePts = isProd ? 5 : 2;
  if (hasLicense) {
    docsScore += licensePts;
    docsItems.push({
      text: 'LICENSE file included',
      status: 'pass',
    });
  } else {
    docsItems.push({
      text: 'Missing LICENSE file for usage clarity',
      status: 'warn',
      pointsDelta: -licensePts,
      issueId: 'issue-add-license',
      ctaLabel: 'Add License →',
    });
  }
  docsScore = Math.min(25, Math.max(0, docsScore));

  // 2. Folder Cleanliness (25 pts)
  let hygieneScore = 25;
  const hygieneItems: CategoryDetailItem[] = [];
  const hasNodeModules = junkFiles.some((f) => f.path.toLowerCase().includes('node_modules/'));
  const hasPycache = junkFiles.some((f) => f.path.toLowerCase().includes('__pycache__/'));
  const hasBuildArtifacts = junkFiles.some(
    (f) =>
      !f.path.toLowerCase().includes('node_modules/') &&
      ['dist/', 'build/', '.next/'].some((p) => f.path.toLowerCase().includes(p))
  );
  const hasOsJunk = junkFiles.some((f) => JUNK_FILENAMES.has(f.path.toLowerCase().split('/').pop() || ''));

  if (!hasGitignore) {
    const delta = isProd ? 8 : 9;
    hygieneScore -= delta;
    hygieneItems.push({
      text: 'Missing .gitignore file to block junk files',
      status: 'fail',
      pointsDelta: -delta,
      issueId: 'issue-smart-gitignore',
      ctaLabel: 'Fix →',
    });
  } else if (gitignoreContent && gitignoreContent.split(/\r?\n/).length < 5) {
    hygieneScore -= 3;
    hygieneItems.push({
      text: '.gitignore is too short and misses common artifacts',
      status: 'warn',
      pointsDelta: -3,
      issueId: 'issue-smart-gitignore',
      ctaLabel: 'Fix →',
    });
  } else {
    hygieneItems.push({
      text: '.gitignore file is present',
      status: 'pass',
    });
  }

  if (hasNodeModules) {
    hygieneScore -= 10;
    hygieneItems.push({
      text: 'node_modules/ is uploaded to Git (makes repo huge)',
      status: 'fail',
      pointsDelta: -10,
      issueId: 'issue-smart-cleanup',
      ctaLabel: 'Clean Up →',
    });
  }
  if (hasPycache || hasBuildArtifacts) {
    hygieneScore -= 5;
    hygieneItems.push({
      text: 'Build folders or __pycache__/ uploaded to Git',
      status: 'fail',
      pointsDelta: -5,
      issueId: 'issue-smart-cleanup',
      ctaLabel: 'Clean Up →',
    });
  }
  if (hasOsJunk) {
    hygieneScore -= 2;
    hygieneItems.push({
      text: 'OS metadata files (.DS_Store) tracked in Git',
      status: 'warn',
      pointsDelta: -2,
      issueId: 'issue-smart-cleanup',
      ctaLabel: 'Clean Up →',
    });
  }
  if (largeFiles.length > 0) {
    const delta = Math.min(6, largeFiles.length * 3);
    hygieneScore -= delta;
    hygieneItems.push({
      text: `${largeFiles.length} large file${largeFiles.length > 1 ? 's' : ''} over 5MB found in repository`,
      status: 'fail',
      pointsDelta: -delta,
      issueId: 'issue-smart-cleanup',
      ctaLabel: 'Clean Up →',
    });
  }
  hygieneScore = Math.min(25, Math.max(0, hygieneScore));
  if (hygieneScore === 25) {
    hygieneItems.push({
      text: 'No node_modules/, build junk, or >5MB files tracked',
      status: 'pass',
    });
  }

  // 3. Secrets & Config (25 pts)
  let securityScore = 25;
  const securityItems: CategoryDetailItem[] = [];
  if (sensitiveFiles.length > 0) {
    const delta = isProd ? 16 : 18;
    securityScore -= delta;
    securityItems.push({
      text: `${sensitiveFiles.length} .env or private key file(s) exposed in Git`,
      status: 'fail',
      pointsDelta: -delta,
      issueId: 'issue-untrack-secrets',
      ctaLabel: 'Untrack →',
    });
  } else {
    securityItems.push({
      text: 'No .env or private key files exposed',
      status: 'pass',
    });
  }
  if (!hasEnvExample) {
    securityScore -= 5;
    securityItems.push({
      text: 'Missing .env.example template for environment variables',
      status: 'warn',
      pointsDelta: -5,
      issueId: 'issue-env-example',
      ctaLabel: 'Fix →',
    });
  } else {
    securityItems.push({
      text: '.env.example template included',
      status: 'pass',
    });
  }
  if (hasGitignore && !gitignoreContent.includes('.env')) {
    securityScore -= 3;
    securityItems.push({
      text: '.gitignore does not explicitly block .env files',
      status: 'warn',
      pointsDelta: -3,
      issueId: 'issue-smart-gitignore',
      ctaLabel: 'Fix →',
    });
  }
  securityScore = Math.min(25, Math.max(0, securityScore));

  // 4. Code & Testing (25 pts)
  let maintScore = 0;
  const maintItems: CategoryDetailItem[] = [];
  const lockPts = isProd ? 8 : 10;
  if (hasLockfile) {
    maintScore += lockPts;
    maintItems.push({
      text: 'Package lockfile keeps dependencies consistent',
      status: 'pass',
    });
  } else {
    maintItems.push({
      text: 'Missing package lockfile (installs may vary)',
      status: 'warn',
      pointsDelta: -lockPts,
    });
  }

  const testPts = isProd ? 9 : 6;
  if (hasTests) {
    maintScore += testPts;
    maintItems.push({
      text: 'Automated test files detected',
      status: 'pass',
    });
  } else {
    maintItems.push({
      text: 'No unit or integration test files found',
      status: isProd ? 'fail' : 'warn',
      pointsDelta: -testPts,
    });
  }

  const ciPts = isProd ? 6 : 3;
  if (hasCI) {
    maintScore += ciPts;
    maintItems.push({
      text: 'GitHub Actions CI workflow active',
      status: 'pass',
    });
  } else {
    maintItems.push({
      text: 'No GitHub Actions CI workflow configured',
      status: 'warn',
      pointsDelta: -ciPts,
      issueId: 'issue-add-ci',
      ctaLabel: 'Add Workflow →',
    });
  }

  const monoPts = isProd ? 2 : 6;
  if (monolithFiles.length === 0) {
    maintScore += monoPts;
    maintItems.push({
      text: 'Clean modular file sizes (<500 lines)',
      status: 'pass',
    });
  } else {
    maintItems.push({
      text: `${monolithFiles.length} very long file${monolithFiles.length > 1 ? 's' : ''} (>500 lines) could be split into smaller modules`,
      status: 'warn',
      pointsDelta: -monoPts,
    });
  }
  maintScore = Math.min(25, Math.max(0, maintScore));

  const categories: CategoryScore[] = [
    {
      id: 'docs',
      label: 'Docs & Setup',
      score: docsScore,
      maxScore: 25,
      details: docsItems.map((i) => i.text),
      items: docsItems,
    },
    {
      id: 'hygiene',
      label: 'Folder Cleanliness',
      score: hygieneScore,
      maxScore: 25,
      details: hygieneItems.map((i) => i.text),
      items: hygieneItems,
    },
    {
      id: 'security',
      label: 'Secrets & Config',
      score: securityScore,
      maxScore: 25,
      details: securityItems.map((i) => i.text),
      items: securityItems,
    },
    {
      id: 'maintainability',
      label: 'Code & Testing',
      score: maintScore,
      maxScore: 25,
      details: maintItems.map((i) => i.text),
      items: maintItems,
    },
  ];

  const totalScore = categories.reduce((sum, c) => sum + c.score, 0);
  const grade = computeLetterGrade(totalScore);

  // Build prioritized remediation issues
  const issues: AuditIssue[] = [];

  if (sensitiveFiles.length > 0) {
    const sensPaths = sensitiveFiles.map((f) => f.path);
    const { script, primaryCommand } = generateCleanupScript([], sensPaths);
    issues.push({
      id: 'issue-untrack-secrets',
      title: 'Untrack Exposed .env & Credential Paths',
      severity: 'critical',
      category: 'Security',
      affectedFiles: sensPaths,
      pointGain: isProd ? 16 : 18,
      explanation:
        'Tracking .env or private key files exposes secrets in Git history and allows anyone with repo access to extract credentials. RepoPulse never reads .env contents, and recommends untracking the paths immediately while keeping your local files intact.',
      fixSummary: 'Untrack sensitive paths from Git index via git rm --cached and rotate exposed keys.',
      manualGuide: {
        steps: [
          `Open your terminal in the root of ${context.repoName} and run the untracking command below (this keeps your local files safe while removing them from Git).`,
          'Make sure .env and *.pem / *.key patterns are listed inside your .gitignore file.',
          'Rotate any API keys or secrets that were previously pushed to a remote repository, then commit the index cleanup.',
        ],
        commands: [
          primaryCommand,
          'git commit -m "chore: untrack exposed env and credential files"',
        ],
      },
      diff: {
        actionType: 'delete_cached',
        filePath: 'cleanup-secrets.sh',
        beforeContent: sensPaths.map((p) => `# Currently tracked in Git index:\n${p}`).join('\n'),
        afterContent: script,
        language: 'bash',
        gitCommand: primaryCommand,
      },
      approved: existingDecisions?.['issue-untrack-secrets']?.approved ?? false,
      solvedManually: existingDecisions?.['issue-untrack-secrets']?.solvedManually ?? false,
      skipped: existingDecisions?.['issue-untrack-secrets']?.skipped ?? false,
    });
  }

  if (junkFiles.length > 0 || largeFiles.length > 0) {
    // Group junk folders cleanly so cleanup commands are crisp
    const junkTargets = new Set<string>();
    for (const jf of junkFiles) {
      const lower = jf.path.toLowerCase();
      const matchedPrefix = JUNK_PREFIXES.find((p) => lower.startsWith(p) || lower.includes(`/${p}`));
      if (matchedPrefix) {
        const idx = lower.indexOf(matchedPrefix);
        junkTargets.add(jf.path.slice(0, idx + matchedPrefix.length));
      } else {
        junkTargets.add(jf.path);
      }
    }
    for (const lf of largeFiles) {
      junkTargets.add(lf.path);
    }
    const targetList = Array.from(junkTargets);
    const { script, primaryCommand } = generateCleanupScript(targetList, []);
    const junkGain = Math.min(25 - hygieneScore, (hasNodeModules ? 10 : 0) + (hasPycache || hasBuildArtifacts ? 5 : 0) + (hasOsJunk ? 2 : 0) + Math.min(6, largeFiles.length * 3));

    if (targetList.length > 0 && junkGain > 0) {
      issues.push({
        id: 'issue-smart-cleanup',
        title: 'Untrack Build Artifacts, Dependencies & Large Blobs',
        severity: hasNodeModules ? 'critical' : 'warning',
        category: 'Smart Cleanup',
        affectedFiles: targetList.slice(0, 8),
        pointGain: Math.max(4, junkGain),
        explanation:
          'Tracked dependency directories (node_modules/, __pycache__/), OS metadata (.DS_Store), and >5MB binary artifacts bloat repository clone times and pollute pull request diffs.',
        fixSummary: 'Generate safe cleanup.sh script with git rm --cached commands.',
        manualGuide: {
          steps: [
            'Run the git rm --cached command below to remove tracked dependency folders or large blobs from Git without deleting them from your disk.',
            'Verify those folders (like node_modules/ or dist/) are added to your .gitignore so they are not re-committed.',
            'Commit the cleaned Git index and push your changes.',
          ],
          commands: [
            primaryCommand,
            'git commit -m "chore: untrack build artifacts and oversized blobs"',
          ],
        },
        diff: {
          actionType: 'cleanup',
          filePath: 'cleanup.sh',
          beforeContent: targetList.map((t) => `[TRACKED IN GIT] ${t}`).join('\n'),
          afterContent: script,
          language: 'bash',
          gitCommand: primaryCommand,
        },
        approved: existingDecisions?.['issue-smart-cleanup']?.approved ?? false,
        solvedManually: existingDecisions?.['issue-smart-cleanup']?.solvedManually ?? false,
        skipped: existingDecisions?.['issue-smart-cleanup']?.skipped ?? false,
      });
    }
  }

  const generatedGitignore = generateSmartGitignore(stack, gitignoreContent);
  const gitignoreNeedsUpgrade =
    !hasGitignore ||
    !gitignoreContent.includes('.env') ||
    (stack.ecosystems.includes('node') && !gitignoreContent.includes('node_modules')) ||
    (stack.ecosystems.includes('python') && !gitignoreContent.includes('__pycache__'));

  if (gitignoreNeedsUpgrade) {
    issues.push({
      id: 'issue-smart-gitignore',
      title: hasGitignore ? 'Upgrade .gitignore for Detected Stack' : 'Create Stack-Aware .gitignore',
      severity: !hasGitignore ? 'critical' : 'warning',
      category: 'Gitignore',
      affectedFiles: ['.gitignore'],
      pointGain: !hasGitignore ? (isProd ? 8 : 9) : 3,
      explanation: `Detected ${stack.frameworks.join(', ') || stack.primaryLanguage} stack. Adding comprehensive ignore rules prevents future accidental commits of build outputs, OS junk, and .env secrets.`,
      fixSummary: `Generate tailored .gitignore covering ${stack.ecosystems.join(', ') || 'standard'} artifacts.`,
      manualGuide: {
        steps: [
          'Open or create a file named .gitignore in the root directory of your repository.',
          `Add ignore rules for your stack (${stack.ecosystems.join(', ') || 'Node/Python'}), OS files (.DS_Store), and secret configs (.env, *.pem).`,
          'Save the file and commit it so future builds never pollute your Git history.',
        ],
        commands: [
          'printf ".env\\n.env.local\\nnode_modules/\\ndist/\\n.DS_Store\\n" >> .gitignore',
          'git add .gitignore && git commit -m "chore: update .gitignore rules"',
        ],
      },
      diff: {
        actionType: hasGitignore ? 'modify' : 'create',
        filePath: '.gitignore',
        beforeContent: gitignoreContent || '# (File does not exist)',
        afterContent: generatedGitignore,
        language: 'ini',
      },
      approved: existingDecisions?.['issue-smart-gitignore']?.approved ?? false,
      solvedManually: existingDecisions?.['issue-smart-gitignore']?.solvedManually ?? false,
      skipped: existingDecisions?.['issue-smart-gitignore']?.skipped ?? false,
    });
  }

  if (!hasEnvExample) {
    const generatedEnv = generateEnvExample(context.safeTextFiles, stack);
    issues.push({
      id: 'issue-env-example',
      title: 'Generate .env.example Configuration Template',
      severity: 'warning',
      category: 'Security',
      affectedFiles: ['.env.example'],
      pointGain: 5,
      explanation:
        'Without an .env.example file, new contributors and deployment pipelines have no safe reference for required environment variables. Generated strictly from source code references without reading any .env file.',
      fixSummary: 'Create .env.example with safe placeholder keys.',
      manualGuide: {
        steps: [
          'Create a new file named .env.example in your project root folder.',
          'Copy your required environment variable names (e.g., PORT, DATABASE_URL, API_KEY) with safe placeholder values—never paste real secrets.',
          'Commit .env.example to Git so teammates know what variables to configure locally.',
        ],
        commands: [
          'touch .env.example',
          'git add .env.example && git commit -m "docs: add .env.example template"',
        ],
      },
      diff: {
        actionType: 'create',
        filePath: '.env.example',
        beforeContent: '# (File does not exist)',
        afterContent: generatedEnv,
        language: 'ini',
      },
      approved: existingDecisions?.['issue-env-example']?.approved ?? false,
      solvedManually: existingDecisions?.['issue-env-example']?.solvedManually ?? false,
      skipped: existingDecisions?.['issue-env-example']?.skipped ?? false,
    });
  }

  if (!hasReadme || readmeLines < 25 || !readmeHasInstall) {
    const generatedReadme = generateEnhancedReadme(context, stack, readmeContent);
    issues.push({
      id: 'issue-enhance-readme',
      title: hasReadme ? 'Enhance README.md with Quick Start & Stack Docs' : 'Create Structured README.md',
      severity: !hasReadme ? 'critical' : 'warning',
      category: 'Docs',
      affectedFiles: ['README.md'],
      pointGain: !hasReadme ? (isProd ? 16 : 20) : (isProd ? 7 : 9),
      explanation:
        'A clear README with Features, Tech Stack, Quick Start commands, and Environment Variables dramatically lowers onboarding friction for reviewers, judges, and maintainers.',
      fixSummary: 'Generate structured Markdown onboarding sections tailored to detected scripts.',
      manualGuide: {
        steps: [
          'Open README.md in your project root (or create it if missing).',
          'Add clear sections for Features, Tech Stack, Quick Start (install & run commands), and required Environment Variables.',
          'Preview the Markdown and commit README.md so anyone can launch your app in under 2 minutes.',
        ],
        commands: ['git add README.md && git commit -m "docs: improve README setup guide"'],
      },
      diff: {
        actionType: hasReadme ? 'modify' : 'create',
        filePath: 'README.md',
        beforeContent: readmeContent || '# (File does not exist)',
        afterContent: generatedReadme,
        language: 'markdown',
      },
      approved: existingDecisions?.['issue-enhance-readme']?.approved ?? false,
      solvedManually: existingDecisions?.['issue-enhance-readme']?.solvedManually ?? false,
      skipped: existingDecisions?.['issue-enhance-readme']?.skipped ?? false,
    });
  }

  if (!hasLicense) {
    const year = new Date().getFullYear();
    const licenseText = `MIT License\n\nCopyright (c) ${year} ${context.owner || context.repoName}\n\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof this software and associated documentation files (the "Software"), to deal\nin the Software without restriction, including without limitation the rights\nto use, copy, modify, merge, publish, distribute, sublicense, and/or sell\ncopies of the Software, and to permit persons to whom the Software is\nfurnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all\ncopies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\nIMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,\nFITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE\nAUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER\nLIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,\nOUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE\nSOFTWARE.\n`;
    issues.push({
      id: 'issue-add-license',
      title: 'Add MIT LICENSE for Distribution Clarity',
      severity: 'optimization',
      category: 'Docs',
      affectedFiles: ['LICENSE'],
      pointGain: isProd ? 5 : 2,
      explanation:
        'Repositories without an explicit LICENSE default to all-rights-reserved, blocking reuse and failing enterprise compliance checklists.',
      fixSummary: 'Add standard MIT LICENSE file at repository root.',
      manualGuide: {
        steps: [
          'Create a file named LICENSE (uppercase, no extension) in the root of your repository.',
          'Paste a standard open-source license such as MIT with the current year and your name/organization.',
          'Commit the LICENSE file to make your usage permissions explicit.',
        ],
        commands: ['git add LICENSE && git commit -m "docs: add MIT LICENSE"'],
      },
      diff: {
        actionType: 'create',
        filePath: 'LICENSE',
        beforeContent: '# (File does not exist)',
        afterContent: licenseText,
        language: 'text',
      },
      approved: existingDecisions?.['issue-add-license']?.approved ?? false,
      solvedManually: existingDecisions?.['issue-add-license']?.solvedManually ?? false,
      skipped: existingDecisions?.['issue-add-license']?.skipped ?? false,
    });
  }

  if (!hasCI) {
    const ciYaml = stack.ecosystems.includes('python')
      ? `name: CI Verification\n\non:\n  push:\n    branches: [ main ]\n  pull_request:\n    branches: [ main ]\n\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - uses: actions/setup-python@v5\n        with:\n          python-version: '3.12'\n      - run: pip install -r requirements.txt\n      - run: pytest\n`
      : `name: CI Verification\n\non:\n  push:\n    branches: [ main ]\n  pull_request:\n    branches: [ main ]\n\njobs:\n  build-and-test:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - uses: actions/setup-node@v4\n        with:\n          node-version: '20'\n      - run: npm ci\n      - run: npm run build\n      - run: npm test --if-present\n`;
    issues.push({
      id: 'issue-add-ci',
      title: 'Add GitHub Actions CI Verification Workflow',
      severity: isProd ? 'warning' : 'optimization',
      category: 'Maintainability',
      affectedFiles: ['.github/workflows/ci.yml'],
      pointGain: isProd ? 6 : 3,
      explanation:
        'Automated CI checks catch broken builds and regressions before merging pull requests.',
      fixSummary: 'Create .github/workflows/ci.yml tailored to detected stack.',
      manualGuide: {
        steps: [
          'Create the directory .github/workflows/ in your repository root.',
          'Add a ci.yml file that checks out your code, installs dependencies, runs your build, and executes tests on push and pull_request.',
          'Commit and push to trigger your first automated GitHub Actions check.',
        ],
        commands: [
          'mkdir -p .github/workflows && touch .github/workflows/ci.yml',
          'git add .github/workflows/ci.yml && git commit -m "ci: add automated build and test workflow"',
        ],
      },
      diff: {
        actionType: 'create',
        filePath: '.github/workflows/ci.yml',
        beforeContent: '# (File does not exist)',
        afterContent: ciYaml,
        language: 'yaml',
      },
      approved: existingDecisions?.['issue-add-ci']?.approved ?? false,
      solvedManually: existingDecisions?.['issue-add-ci']?.solvedManually ?? false,
      skipped: existingDecisions?.['issue-add-ci']?.skipped ?? false,
    });
  }

  // Technical Debt Radar
  const technicalDebt: TechnicalDebtItem[] = [];
  for (const mf of monolithFiles) {
    technicalDebt.push({
      id: `debt-mono-${mf.path}`,
      type: 'monolith',
      path: mf.path,
      metric: `${mf.lineCount} lines`,
      detail: 'Exceeds 500-line threshold; consider splitting into smaller single-responsibility modules.',
      severity: 'warning',
    });
  }
  for (const lf of largeFiles) {
    technicalDebt.push({
      id: `debt-bin-${lf.path}`,
      type: 'large_binary',
      path: lf.path,
      metric: `${(lf.size / (1024 * 1024)).toFixed(1)} MB`,
      detail: 'Large binary object committed directly to Git history.',
      severity: 'critical',
    });
  }
  if (!hasTests) {
    technicalDebt.push({
      id: 'debt-no-tests',
      type: 'missing_tests',
      path: 'tests/',
      metric: '0 test files',
      detail: 'No unit or integration test suite detected across source directories.',
      severity: isProd ? 'critical' : 'warning',
    });
  }
  if (!hasLockfile && (stack.ecosystems.includes('node') || stack.ecosystems.includes('python'))) {
    technicalDebt.push({
      id: 'debt-no-lockfile',
      type: 'undocumented_deps',
      path: stack.ecosystems.includes('node') ? 'package.json' : 'requirements.txt',
      metric: 'Unpinned versions',
      detail: 'Dependencies lack a lockfile for deterministic installations.',
      severity: 'warning',
    });
  }
  // Check stale/ghost backup files
  const staleFiles = fileNodes.filter((f) =>
    /(_old|_backup|\.bak|\.tmp|copy\.|untitled)/i.test(f.name)
  );
  for (const sf of staleFiles) {
    technicalDebt.push({
      id: `debt-stale-${sf.path}`,
      type: 'stale_file',
      path: sf.path,
      metric: `${Math.round(sf.size / 1024)} KB`,
      detail: 'Appears to be a stale backup or temporary file left in source tree.',
      severity: 'info',
    });
  }

  const commitHistory =
    context.commitHistory ||
    generateDefaultCommitHistory(context.files, junkFiles.length > 0, sensitiveFiles.length > 0);

  let executiveSummary = '';
  if (totalScore >= 88) {
    executiveSummary = `Production-ready repository (${totalScore}/100, Grade ${grade}). Clean tree hygiene, strong documentation, and zero tracked secrets.`;
  } else if (totalScore >= 65) {
    executiveSummary = `Solid foundation (${totalScore}/100, Grade ${grade}) with targeted opportunities to harden CI/CD, documentation, or ignore rules.`;
  } else {
    executiveSummary = `High-priority remediation needed (${totalScore}/100, Grade ${grade}). Critical risks include ${
      sensitiveFiles.length > 0 ? 'tracked .env/credential paths' : 'missing safeguards'
    }${junkFiles.length > 0 ? ' and committed build/dependency bloat' : ''}.`;
  }

  return {
    id: `${context.owner}-${context.repoName}-${Date.now()}`,
    repoName: context.repoName,
    owner: context.owner,
    repoUrl: context.repoUrl,
    defaultBranch: context.defaultBranch,
    source: context.source,
    scannedAt: new Date().toISOString(),
    totalFiles: fileNodes.length,
    totalBytes,
    files: fileNodes,
    rootNode,
    stack,
    securityAlerts,
    hasEnvExample,
    hasTrackedEnv: sensitiveFiles.length > 0,
    readinessChecks,
    categories,
    totalScore,
    grade,
    executiveSummary,
    issues,
    commitHistory,
    technicalDebt,
    safeTextFiles: context.safeTextFiles,
  };
}

export function calculateProjectedScore(scan: ScanResult): {
  projectedScore: number;
  projectedGrade: string;
  approvedCount: number;
  aiApprovedCount: number;
  manualSolvedCount: number;
  totalIssues: number;
  pointsAdded: number;
} {
  const aiApproved = scan.issues.filter((i) => i.approved && !i.skipped);
  const manualSolved = scan.issues.filter((i) => !i.approved && i.solvedManually && !i.skipped);
  const resolvedIssues = [...aiApproved, ...manualSolved];
  const rawAdded = resolvedIssues.reduce((sum, i) => sum + i.pointGain, 0);
  const projectedScore = Math.min(100, scan.totalScore + rawAdded);
  return {
    projectedScore,
    projectedGrade: computeLetterGrade(projectedScore),
    approvedCount: resolvedIssues.length,
    aiApprovedCount: aiApproved.length,
    manualSolvedCount: manualSolved.length,
    totalIssues: scan.issues.length,
    pointsAdded: projectedScore - scan.totalScore,
  };
}

export function computeAchievements(
  scan: ScanResult,
  projectedScore: number
): AchievementBadge[] {
  const isResolved = (id: string) =>
    scan.issues.some((i) => i.id === id && (i.approved || i.solvedManually) && !i.skipped);

  const hasUntrackSecretsApproved = isResolved('issue-untrack-secrets');
  const hasCleanupApproved = isResolved('issue-smart-cleanup');
  const hasReadmeApproved = isResolved('issue-enhance-readme');

  const readmeCheck = scan.readinessChecks.find((c) => c.id === 'chk-readme');
  const ciCheck = scan.readinessChecks.find((c) => c.id === 'chk-ci');

  const zeroLeak = !scan.hasTrackedEnv || hasUntrackSecretsApproved;
  const cleanTree =
    !scan.files.some((f) => f.role === 'Tracked Artifact / Junk') || hasCleanupApproved;
  const docsChamp = readmeCheck?.status === 'pass' || hasReadmeApproved;
  const ciReady = ciCheck?.status === 'pass' || isResolved('issue-add-ci');
  const club90 = projectedScore >= 90;
  const club100 = projectedScore >= 98;

  return [
    {
      id: 'badge-zero-leak',
      name: 'Zero-Leak Guardian',
      description: 'No tracked .env, private key, or credential files in Git index.',
      criteria: 'Zero tracked secret files (or remediation approved)',
      unlocked: zeroLeak,
      icon: 'shield',
    },
    {
      id: 'badge-clean-tree',
      name: 'Clean Tree Architect',
      description: 'Free of tracked node_modules/, __pycache__/, and >5MB blobs.',
      criteria: 'Zero tracked build junk in repository tree',
      unlocked: cleanTree,
      icon: 'tree',
    },
    {
      id: 'badge-docs-champ',
      name: 'Docs Champion',
      description: 'Features a structured README.md with Quick Start & Stack setup.',
      criteria: 'README.md readiness check passed or enhanced',
      unlocked: docsChamp,
      icon: 'docs',
    },
    {
      id: 'badge-ci-auto',
      name: 'Pipeline Automator',
      description: 'Automated verification workflow configured in .github/workflows.',
      criteria: 'GitHub Actions workflow active or staged',
      unlocked: ciReady,
      icon: 'git',
    },
    {
      id: 'badge-90-club',
      name: 'Release Ready (90+)',
      description: 'Achieved an A-grade or higher projected repository health score.',
      criteria: 'Reach 90+ projected RepoPulse score',
      unlocked: club90,
      icon: 'zap',
    },
    {
      id: 'badge-100-club',
      name: '100/100 Club',
      description: 'Near-perfect engineering hygiene across all four audit pillars.',
      criteria: 'Reach 98–100 projected RepoPulse score',
      unlocked: club100,
      icon: 'trophy',
    },
  ];
}
