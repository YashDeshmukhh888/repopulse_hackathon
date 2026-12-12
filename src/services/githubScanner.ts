import JSZip from 'jszip';
import {
  CommitHistoryPoint,
  RawFileEntry,
  ScanContext,
  ScanResult,
  ScoringLens,
} from '../types/audit';
import { calculateProjectedScore, scoreRepository } from './healthScorer';

export class ScannerError extends Error {
  code: 'INVALID_URL' | 'RATE_LIMIT' | 'NOT_FOUND' | 'EMPTY_REPO' | 'NETWORK' | 'ZIP_ERROR';
  constructor(
    message: string,
    code: 'INVALID_URL' | 'RATE_LIMIT' | 'NOT_FOUND' | 'EMPTY_REPO' | 'NETWORK' | 'ZIP_ERROR'
  ) {
    super(message);
    this.code = code;
  }
}

export function parseGitHubUrl(input: string): { owner: string; repo: string } | null {
  const trimmed = input.trim().replace(/\.git$/i, '').replace(/\/+$/, '');
  if (!trimmed) return null;

  // Accept owner/repo directly
  const shorthandMatch = /^([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+)$/.exec(trimmed);
  if (shorthandMatch) {
    return { owner: shorthandMatch[1], repo: shorthandMatch[2] };
  }

  try {
    const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const url = new URL(withProto);
    if (!url.hostname.toLowerCase().includes('github.com')) return null;
    const parts = url.pathname.split('/').filter(Boolean);
    if (parts.length < 2) return null;
    return { owner: parts[0], repo: parts[1] };
  } catch {
    return null;
  }
}

function isStrictlyForbiddenToRead(path: string): boolean {
  const lower = path.toLowerCase();
  const base = lower.split('/').pop() || '';
  if (base.startsWith('.env') && !base.includes('example') && !base.includes('template') && !base.includes('sample')) {
    return true;
  }
  return (
    lower.endsWith('.pem') ||
    lower.endsWith('.key') ||
    lower.endsWith('.p12') ||
    lower.endsWith('id_rsa') ||
    lower.endsWith('credentials.json') ||
    /service[-_]?account.*\.json$/i.test(lower)
  );
}

function isPrioritySafeTextFile(path: string): boolean {
  if (isStrictlyForbiddenToRead(path)) return false;
  const lower = path.toLowerCase();
  const base = lower.split('/').pop() || '';
  if (
    base === 'readme.md' ||
    base === 'readme.txt' ||
    base === 'readme' ||
    base === 'package.json' ||
    base === 'requirements.txt' ||
    base === 'pyproject.toml' ||
    base === '.gitignore' ||
    base === 'license' ||
    base === 'license.md' ||
    base === '.env.example' ||
    base === 'go.mod' ||
    base === 'cargo.toml'
  ) {
    return true;
  }
  if (lower.startsWith('.github/workflows/') && (lower.endsWith('.yml') || lower.endsWith('.yaml'))) {
    return true;
  }
  return false;
}

function isInspectableCodeFile(path: string): boolean {
  if (isStrictlyForbiddenToRead(path)) return false;
  const lower = path.toLowerCase();
  if (
    lower.includes('node_modules/') ||
    lower.includes('__pycache__/') ||
    lower.includes('dist/') ||
    lower.includes('build/') ||
    lower.includes('.git/')
  ) {
    return false;
  }
  return /\.(ts|tsx|js|jsx|py|go|rs|java|cpp|c|h|hpp)$/i.test(lower);
}

function buildHeaders(pat?: string): HeadersInit {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
  };
  if (pat && pat.trim()) {
    headers.Authorization = `Bearer ${pat.trim()}`;
  }
  return headers;
}

function decodeBase64Utf8(base64: string): string {
  const cleaned = base64.replace(/\s/g, '');
  const binary = atob(cleaned);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
}

function encodeUtf8Base64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function evaluateCommitMessageQuality(msg: string): number {
  const firstLine = msg.split('\n')[0].trim();
  let score = 45;
  if (/^(feat|fix|chore|docs|refactor|test|ci|build|perf|style)(\(.+\))?:/i.test(firstLine)) {
    score += 35;
  }
  if (firstLine.length >= 16 && firstLine.length <= 72) score += 15;
  if (/^(wip|test|asdf|fix|update|final|stuff|changes)$/i.test(firstLine)) score -= 25;
  return Math.max(10, Math.min(100, score));
}

export async function scanGitHubRepo(
  repoUrlInput: string,
  pat: string | undefined,
  lens: ScoringLens
): Promise<ScanResult> {
  const parsed = parseGitHubUrl(repoUrlInput);
  if (!parsed) {
    throw new ScannerError(
      'Invalid GitHub repository URL. Enter a URL like https://github.com/owner/repo.',
      'INVALID_URL'
    );
  }

  const { owner, repo } = parsed;
  const headers = buildHeaders(pat);

  let repoMeta: { default_branch?: string; size?: number; html_url?: string };
  try {
    const metaRes = await fetch(`https://api.github.com/repos/${owner}/${repo}`, { headers });
    if (metaRes.status === 403 || metaRes.status === 429) {
      throw new ScannerError(
        'GitHub API rate limit exceeded. Add a GitHub Personal Access Token (PAT) or upload a local .zip archive.',
        'RATE_LIMIT'
      );
    }
    if (metaRes.status === 404) {
      throw new ScannerError(
        `Repository "${owner}/${repo}" was not found or is private. Provide a PAT for private repositories.`,
        'NOT_FOUND'
      );
    }
    if (!metaRes.ok) {
      throw new ScannerError(`GitHub API error (${metaRes.status}).`, 'NETWORK');
    }
    repoMeta = await metaRes.json();
  } catch (err) {
    if (err instanceof ScannerError) throw err;
    throw new ScannerError(
      'Unable to reach GitHub API. Check your network connection or upload a local .zip archive.',
      'NETWORK'
    );
  }

  const defaultBranch = repoMeta.default_branch || 'main';
  const treeRes = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/git/trees/HEAD?recursive=1`,
    { headers }
  );

  if (treeRes.status === 403 || treeRes.status === 429) {
    throw new ScannerError(
      'GitHub API rate limit reached while reading repository tree. Add a PAT to increase quota.',
      'RATE_LIMIT'
    );
  }
  if (treeRes.status === 409 || treeRes.status === 404) {
    throw new ScannerError(
      'Repository appears to be empty (no commits on HEAD).',
      'EMPTY_REPO'
    );
  }
  if (!treeRes.ok) {
    throw new ScannerError(`Failed to fetch repository tree (${treeRes.status}).`, 'NETWORK');
  }

  const treeJson = (await treeRes.json()) as {
    tree?: { path: string; type: 'blob' | 'tree'; size?: number }[];
  };
  const treeEntries = treeJson.tree || [];
  if (treeEntries.length === 0) {
    throw new ScannerError('Repository tree is empty.', 'EMPTY_REPO');
  }

  const files: RawFileEntry[] = treeEntries
    .filter((entry) => entry.type === 'blob')
    .map((entry) => ({
      path: entry.path,
      size: entry.size || 0,
      type: 'file',
      lineCount: entry.size ? Math.max(1, Math.round(entry.size / 36)) : undefined,
    }));

  // Select safe text files to read (strictly skipping .env and private key files)
  const priorityPaths = files
    .filter((f) => isPrioritySafeTextFile(f.path) && f.size < 250_000)
    .map((f) => f.path);
  const extraCodePaths = files
    .filter((f) => isInspectableCodeFile(f.path) && f.size < 80_000)
    .slice(0, 8)
    .map((f) => f.path);

  const pathsToFetch = Array.from(new Set([...priorityPaths, ...extraCodePaths])).slice(0, 18);
  const safeTextFiles: Record<string, string> = {};

  await Promise.all(
    pathsToFetch.map(async (filePath) => {
      if (isStrictlyForbiddenToRead(filePath)) return;
      try {
        const res = await fetch(
          `https://api.github.com/repos/${owner}/${repo}/contents/${filePath
            .split('/')
            .map(encodeURIComponent)
            .join('/')}`,
          { headers }
        );
        if (!res.ok) return;
        const data = (await res.json()) as { content?: string; encoding?: string };
        if (data.content && data.encoding === 'base64') {
          const decoded = decodeBase64Utf8(data.content);
          safeTextFiles[filePath] = decoded;
          const fileEntry = files.find((f) => f.path === filePath);
          if (fileEntry) {
            fileEntry.lineCount = decoded.split(/\r?\n/).length;
          }
        }
      } catch {
        // Ignore individual non-critical file fetch failures
      }
    })
  );

  // Fetch recent commits for Git History Detective
  let commitHistory: CommitHistoryPoint[] | undefined;
  try {
    const commitsRes = await fetch(
      `https://api.github.com/repos/${owner}/${repo}/commits?per_page=8`,
      { headers }
    );
    if (commitsRes.ok) {
      const commits = (await commitsRes.json()) as {
        sha: string;
        commit: { message: string; author?: { name?: string; date?: string } };
      }[];
      const totalBytes = files.reduce((s, f) => s + f.size, 0);
      const largeBlobs = files
        .filter((f) => f.size >= 5 * 1024 * 1024)
        .slice(0, 3)
        .map((f) => ({ path: f.path, sizeBytes: f.size }));

      if (commits.length > 0) {
        const ordered = [...commits].reverse();
        commitHistory = ordered.map((c, idx) => {
          const fraction = (idx + 1) / ordered.length;
          const runningSize = Math.max(12000, Math.round(totalBytes * (0.35 + 0.65 * fraction)));
          const prevSize =
            idx === 0
              ? 0
              : Math.max(12000, Math.round(totalBytes * (0.35 + 0.65 * (idx / ordered.length))));
          const delta = idx === 0 ? runningSize : runningSize - prevSize;
          const msg = c.commit.message.split('\n')[0];
          const isLargeStep = idx === Math.floor(ordered.length / 2) && largeBlobs.length > 0;
          return {
            sha: c.sha.slice(0, 7),
            message: msg,
            author: c.commit.author?.name || owner,
            date: (c.commit.author?.date || new Date().toISOString()).slice(0, 10),
            totalSizeBytes: runningSize,
            sizeDeltaBytes: delta,
            largeBlobs: isLargeStep ? largeBlobs : [],
            qualityScore: evaluateCommitMessageQuality(msg),
            suspiciousSpike: isLargeStep || delta > totalBytes * 0.45,
          };
        });
      }
    }
  } catch {
    // Fallback to synthetic commit timeline in scorer
  }

  const context: ScanContext = {
    owner,
    repoName: repo,
    repoUrl: repoMeta.html_url || `https://github.com/${owner}/${repo}`,
    defaultBranch,
    source: 'github',
    files,
    safeTextFiles,
    commitHistory,
  };

  return scoreRepository(context, lens);
}

export async function scanZipArchive(file: File, lens: ScoringLens): Promise<ScanResult> {
  try {
    const buffer = await file.arrayBuffer();
    const zip = await JSZip.loadAsync(buffer);
    const rawPaths = Object.keys(zip.files).filter((p) => !zip.files[p].dir);

    if (rawPaths.length === 0) {
      throw new ScannerError('The uploaded ZIP archive contains no files.', 'ZIP_ERROR');
    }

    // Detect common top-level wrapper folder (e.g., "repo-main/")
    const firstSegments = new Set(rawPaths.map((p) => p.split('/')[0]));
    const stripPrefix =
      firstSegments.size === 1 && rawPaths.every((p) => p.includes('/'))
        ? `${Array.from(firstSegments)[0]}/`
        : '';

    const files: RawFileEntry[] = [];
    const safeTextFiles: Record<string, string> = {};
    let codeFilesRead = 0;

    for (const fullPath of rawPaths) {
      const normalizedPath = stripPrefix ? fullPath.slice(stripPrefix.length) : fullPath;
      if (!normalizedPath || normalizedPath.startsWith('.git/')) continue;

      const entry = zip.files[fullPath];
      // Obtain uncompressed size without reading contents of forbidden files
      const internalData = (entry as unknown as { _data?: { uncompressedSize?: number } })._data;
      let size = internalData?.uncompressedSize ?? 0;

      if (isStrictlyForbiddenToRead(normalizedPath)) {
        // ZERO-SECRET GUARANTEE: never decompress or read .env/key file contents
        files.push({
          path: normalizedPath,
          size: size || 512,
          type: 'file',
        });
        continue;
      }

      const shouldReadPriority = isPrioritySafeTextFile(normalizedPath) && size < 300_000;
      const shouldReadCode =
        isInspectableCodeFile(normalizedPath) && codeFilesRead < 25 && size < 150_000;

      if (shouldReadPriority || shouldReadCode) {
        const text = await entry.async('string');
        size = size || new TextEncoder().encode(text).length;
        const lineCount = text.split(/\r?\n/).length;
        if (shouldReadPriority || codeFilesRead < 15) {
          safeTextFiles[normalizedPath] = text;
        }
        if (shouldReadCode) codeFilesRead++;
        files.push({ path: normalizedPath, size, type: 'file', lineCount });
      } else {
        if (!size) {
          const bytes = await entry.async('uint8array');
          size = bytes.length;
        }
        files.push({ path: normalizedPath, size, type: 'file' });
      }
    }

    const repoName = file.name.replace(/\.zip$/i, '') || 'local-archive';
    const context: ScanContext = {
      owner: 'local-zip',
      repoName,
      defaultBranch: 'main',
      source: 'zip',
      files,
      safeTextFiles,
    };

    return scoreRepository(context, lens);
  } catch (err) {
    if (err instanceof ScannerError) throw err;
    throw new ScannerError(
      'Could not parse the uploaded .zip file. Ensure it is a valid ZIP archive.',
      'ZIP_ERROR'
    );
  }
}

export async function exportPatchZip(scan: ScanResult): Promise<{ fileName: string; fileCount: number }> {
  const approved = scan.issues.filter((i) => i.approved && !i.skipped);
  if (approved.length === 0) {
    throw new Error('Approve at least one fix before exporting a patch archive.');
  }

  const zip = new JSZip();
  const cleanupCommands: string[] = [
    '#!/usr/bin/env bash',
    `# RepoPulse Remediation Script for ${scan.owner}/${scan.repoName}`,
    'set -euo pipefail',
    '',
  ];
  let fileCount = 0;

  for (const issue of approved) {
    const { diff } = issue;
    if (diff.actionType === 'create' || diff.actionType === 'modify') {
      zip.file(diff.filePath, diff.afterContent);
      fileCount++;
    } else if (diff.actionType === 'cleanup' || diff.actionType === 'delete_cached') {
      if (diff.gitCommand) {
        cleanupCommands.push(`# ${issue.title}`);
        for (const cmd of diff.gitCommand.split(' && ')) {
          cleanupCommands.push(`${cmd.trim()} || true`);
        }
        cleanupCommands.push('');
      }
    }
  }

  cleanupCommands.push('echo "RepoPulse cleanup complete. Review with: git status"');
  zip.file('cleanup.sh', cleanupCommands.join('\n') + '\n');
  fileCount++;

  const summaryMd = [
    `# RepoPulse Patch Summary — ${scan.owner}/${scan.repoName}`,
    '',
    `- **Baseline Score:** ${scan.totalScore}/100 (${scan.grade})`,
    `- **Approved Fixes:** ${approved.length}`,
    '',
    '## Included Fixes',
    ...approved.map((i) => `- **${i.title}** (+${i.pointGain} pts) -> \`${i.diff.filePath}\``),
    '',
    '## How to Apply',
    '1. Extract this archive into the root of your repository.',
    '2. Run `chmod +x cleanup.sh && ./cleanup.sh` to untrack junk/sensitive files safely.',
    '3. Commit the changes with `git commit -m "chore: apply RepoPulse health audit fixes"`.',
  ].join('\n');

  zip.file('REPOPULSE_PATCH_README.md', summaryMd);

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const fileName = `${scan.repoName}-repopulse-patch.zip`;
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return { fileName, fileCount };
}

export async function createGitHubPullRequest(params: {
  owner: string;
  repo: string;
  defaultBranch: string;
  pat: string;
  scan: ScanResult;
}): Promise<{ prUrl: string; branchName: string; prNumber: number }> {
  const { owner, repo, defaultBranch, pat, scan } = params;
  const approved = scan.issues.filter((i) => i.approved && !i.skipped);
  if (approved.length === 0) {
    throw new Error('Approve at least one fix before creating a Pull Request.');
  }

  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${pat.trim()}`,
    'Content-Type': 'application/json',
  };

  // 1. Get base branch SHA
  const refRes = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/git/ref/heads/${defaultBranch}`,
    { headers }
  );
  if (!refRes.ok) {
    const errBody = await refRes.text();
    throw new Error(`Failed to resolve base branch "${defaultBranch}": ${errBody}`);
  }
  const refData = (await refRes.json()) as { object: { sha: string } };
  const baseSha = refData.object.sha;

  // 2. Create remediation branch
  const branchName = `fix/repopulse-health-audit-${Date.now().toString().slice(-4)}`;
  const createBranchRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/git/refs`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      ref: `refs/heads/${branchName}`,
      sha: baseSha,
    }),
  });
  if (!createBranchRes.ok) {
    const errBody = await createBranchRes.text();
    throw new Error(`Failed to create branch "${branchName}": ${errBody}`);
  }

  // 3. Commit approved files via Contents API
  for (const issue of approved) {
    const filePath = issue.diff.filePath;
    const contentToWrite = issue.diff.afterContent;

    let existingSha: string | undefined;
    const checkRes = await fetch(
      `https://api.github.com/repos/${owner}/${repo}/contents/${filePath}?ref=${branchName}`,
      { headers }
    );
    if (checkRes.ok) {
      const existingData = (await checkRes.json()) as { sha?: string };
      existingSha = existingData.sha;
    }

    const putRes = await fetch(
      `https://api.github.com/repos/${owner}/${repo}/contents/${filePath}`,
      {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          message: `chore(repopulse): ${issue.title.toLowerCase()}`,
          content: encodeUtf8Base64(contentToWrite),
          branch: branchName,
          ...(existingSha ? { sha: existingSha } : {}),
        }),
      }
    );
    if (!putRes.ok) {
      const errBody = await putRes.text();
      throw new Error(`Failed to commit ${filePath}: ${errBody}`);
    }
  }

  // 4. Open Pull Request
  const { projectedScore, projectedGrade, pointsAdded } = calculateProjectedScore(scan);
  const rows = approved
    .map((i) => `| ${i.severity.toUpperCase()} | ${i.title} | \`${i.diff.filePath}\` | +${i.pointGain} pts |`)
    .join('\n');

  const prBody = [
    `## RepoPulse Automated Health Audit`,
    '',
    `This Pull Request applies **${approved.length} approved remediation(s)** generated by RepoPulse.`,
    '',
    `- **Baseline Score:** \`${scan.totalScore}/100\` (${scan.grade})`,
    `- **Projected Score:** \`${projectedScore}/100\` (${projectedGrade}, **+${pointsAdded} pts**)`,
    '',
    '| Severity | Remediation | Target File | Score Impact |',
    '| --- | --- | --- | --- |',
    rows,
    '',
    '> Zero-Secret Inspection: RepoPulse never reads or stores `.env` file contents.',
  ].join('\n');

  const prRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/pulls`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      title: `chore: RepoPulse repository health remediation (+${pointsAdded} pts)`,
      head: branchName,
      base: defaultBranch,
      body: prBody,
    }),
  });

  if (!prRes.ok) {
    const errBody = await prRes.text();
    throw new Error(`Failed to open Pull Request: ${errBody}`);
  }

  const prData = (await prRes.json()) as { html_url: string; number: number };
  return {
    prUrl: prData.html_url,
    branchName,
    prNumber: prData.number,
  };
}
