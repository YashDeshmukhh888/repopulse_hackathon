import {
  AuditIssue,
  DetectedStack,
  LanguageBreakdown,
  RawFileEntry,
  ScanContext,
} from '../types/audit';

const EXTENSION_LANGUAGE_MAP: Record<string, { name: string; color: string }> = {
  ts: { name: 'TypeScript', color: '#3178C6' },
  tsx: { name: 'TypeScript', color: '#3178C6' },
  js: { name: 'JavaScript', color: '#F7DF1E' },
  jsx: { name: 'JavaScript', color: '#F7DF1E' },
  mjs: { name: 'JavaScript', color: '#F7DF1E' },
  cjs: { name: 'JavaScript', color: '#F7DF1E' },
  py: { name: 'Python', color: '#3776AB' },
  go: { name: 'Go', color: '#00ADD8' },
  rs: { name: 'Rust', color: '#DEA584' },
  java: { name: 'Java', color: '#B07219' },
  cpp: { name: 'C++', color: '#F34B7D' },
  cc: { name: 'C++', color: '#F34B7D' },
  c: { name: 'C', color: '#555555' },
  h: { name: 'C/C++ Header', color: '#8B5CF6' },
  hpp: { name: 'C/C++ Header', color: '#8B5CF6' },
  css: { name: 'CSS', color: '#563D7C' },
  scss: { name: 'SCSS', color: '#C6538C' },
  html: { name: 'HTML', color: '#E34C26' },
  json: { name: 'JSON', color: '#6366F1' },
  yml: { name: 'YAML', color: '#CB171E' },
  yaml: { name: 'YAML', color: '#CB171E' },
  md: { name: 'Markdown', color: '#06B6D4' },
  sh: { name: 'Shell', color: '#89E051' },
  sql: { name: 'SQL', color: '#E38C00' },
};

export function getExtension(filePath: string): string {
  const base = filePath.split('/').pop() || '';
  const idx = base.lastIndexOf('.');
  if (idx <= 0) return '';
  return base.slice(idx + 1).toLowerCase();
}

export function getLanguageForFile(filePath: string): string {
  const ext = getExtension(filePath);
  if (EXTENSION_LANGUAGE_MAP[ext]) {
    return EXTENSION_LANGUAGE_MAP[ext].name;
  }
  const lower = filePath.toLowerCase();
  if (lower.endsWith('dockerfile')) return 'Docker';
  if (lower.endsWith('makefile')) return 'Makefile';
  return 'Other';
}

export function detectStack(
  files: RawFileEntry[],
  safeTextFiles: Record<string, string>
): DetectedStack {
  const paths = files.map((f) => f.path.toLowerCase());
  const langBytes: Record<string, { bytes: number; color: string }> = {};
  let totalCodeBytes = 0;

  for (const file of files) {
    if (file.type !== 'file') continue;
    // Exclude tracked vendored junk from language breakdown so stack stays accurate
    if (
      file.path.includes('node_modules/') ||
      file.path.includes('__pycache__/') ||
      file.path.includes('.git/')
    ) {
      continue;
    }
    const ext = getExtension(file.path);
    const meta = EXTENSION_LANGUAGE_MAP[ext];
    if (meta) {
      if (!langBytes[meta.name]) {
        langBytes[meta.name] = { bytes: 0, color: meta.color };
      }
      const size = Math.max(file.size, 120);
      langBytes[meta.name].bytes += size;
      totalCodeBytes += size;
    }
  }

  const languages: LanguageBreakdown[] = Object.entries(langBytes)
    .map(([name, data]) => ({
      name,
      bytes: data.bytes,
      percentage: totalCodeBytes > 0 ? Math.round((data.bytes / totalCodeBytes) * 1000) / 10 : 0,
      color: data.color,
    }))
    .sort((a, b) => b.bytes - a.bytes)
    .slice(0, 7);

  const primaryLanguage = languages[0]?.name || 'Unknown';
  const ecosystems = new Set<string>();
  const frameworks = new Set<string>();
  let packageManager: string | undefined;

  const hasPkgJson = paths.some((p) => p === 'package.json' || p.endsWith('/package.json'));
  const hasRequirements = paths.some((p) => p.endsWith('requirements.txt') || p.endsWith('pyproject.toml'));
  const hasGoMod = paths.some((p) => p.endsWith('go.mod'));
  const hasCargo = paths.some((p) => p.endsWith('cargo.toml'));
  const hasPom = paths.some((p) => p.endsWith('pom.xml') || p.endsWith('build.gradle'));
  const hasCpp = paths.some((p) => p.endsWith('.cpp') || p.endsWith('.hpp') || p.endsWith('cmakelists.txt'));

  if (hasPkgJson || languages.some((l) => l.name === 'TypeScript' || l.name === 'JavaScript')) {
    ecosystems.add('node');
  }
  if (hasRequirements || languages.some((l) => l.name === 'Python')) {
    ecosystems.add('python');
  }
  if (hasGoMod || languages.some((l) => l.name === 'Go')) ecosystems.add('go');
  if (hasCargo || languages.some((l) => l.name === 'Rust')) ecosystems.add('rust');
  if (hasPom || languages.some((l) => l.name === 'Java')) ecosystems.add('java');
  if (hasCpp) ecosystems.add('cpp');

  if (paths.some((p) => p.endsWith('pnpm-lock.yaml'))) packageManager = 'pnpm';
  else if (paths.some((p) => p.endsWith('yarn.lock'))) packageManager = 'yarn';
  else if (paths.some((p) => p.endsWith('package-lock.json'))) packageManager = 'npm';
  else if (paths.some((p) => p.endsWith('bun.lockb') || p.endsWith('bun.lock'))) packageManager = 'bun';
  else if (paths.some((p) => p.endsWith('poetry.lock'))) packageManager = 'poetry';
  else if (hasRequirements) packageManager = 'pip';
  else if (hasPkgJson) packageManager = 'npm (no lockfile)';

  const pkgContent = safeTextFiles['package.json'] || '';
  if (pkgContent) {
    if (pkgContent.includes('"react"')) {
      frameworks.add('React');
      ecosystems.add('react');
    }
    if (pkgContent.includes('"next"')) {
      frameworks.add('Next.js');
      ecosystems.add('nextjs');
    }
    if (pkgContent.includes('"vite"')) {
      frameworks.add('Vite');
      ecosystems.add('vite');
    }
    if (pkgContent.includes('"tailwindcss"')) frameworks.add('Tailwind CSS');
    if (pkgContent.includes('"express"')) frameworks.add('Express');
    if (pkgContent.includes('"typescript"') || languages.some((l) => l.name === 'TypeScript')) {
      frameworks.add('TypeScript');
    }
  }

  const reqContent = (safeTextFiles['requirements.txt'] || safeTextFiles['pyproject.toml'] || '').toLowerCase();
  if (reqContent) {
    if (reqContent.includes('fastapi')) frameworks.add('FastAPI');
    if (reqContent.includes('django')) frameworks.add('Django');
    if (reqContent.includes('flask')) frameworks.add('Flask');
    if (reqContent.includes('pytorch') || reqContent.includes('torch')) frameworks.add('PyTorch');
  }

  if (paths.some((p) => p.includes('dockerfile'))) frameworks.add('Docker');
  if (paths.some((p) => p.includes('.github/workflows/'))) frameworks.add('GitHub Actions');

  return {
    primaryLanguage,
    languages,
    frameworks: Array.from(frameworks),
    packageManager,
    ecosystems: Array.from(ecosystems),
  };
}

export function generateSmartGitignore(
  stack: DetectedStack,
  existingGitignore: string
): string {
  const sections: string[] = [
    '# Generated by RepoPulse Smart .gitignore Generator',
    '',
    '# OS & Editor Artifacts',
    '.DS_Store',
    'Thumbs.db',
    '.vscode/*',
    '!.vscode/extensions.json',
    '.idea/',
    '*.swp',
    '*.swo',
    '',
    '# Environment & Secrets (Zero-Secret Guard)',
    '.env',
    '.env.local',
    '.env.*.local',
    '*.pem',
    '*.key',
    '*.p12',
    'secrets/',
  ];

  if (stack.ecosystems.includes('node') || stack.ecosystems.includes('react') || stack.ecosystems.includes('vite') || stack.ecosystems.includes('nextjs')) {
    sections.push(
      '',
      '# Node.js / Frontend',
      'node_modules/',
      'dist/',
      'build/',
      '.next/',
      'out/',
      'coverage/',
      '.turbo/',
      'npm-debug.log*',
      'yarn-debug.log*',
      'pnpm-debug.log*',
      '*.tsbuildinfo'
    );
  }

  if (stack.ecosystems.includes('python')) {
    sections.push(
      '',
      '# Python',
      '__pycache__/',
      '*.py[cod]',
      '*$py.class',
      '.venv/',
      'venv/',
      '.pytest_cache/',
      '.mypy_cache/',
      '*.egg-info/',
      '.coverage'
    );
  }

  if (stack.ecosystems.includes('java')) {
    sections.push(
      '',
      '# Java / JVM',
      'target/',
      '*.class',
      '*.jar',
      '.gradle/',
      'build/'
    );
  }

  if (stack.ecosystems.includes('cpp')) {
    sections.push(
      '',
      '# C / C++',
      '*.o',
      '*.obj',
      '*.exe',
      '*.out',
      'cmake-build-*/'
    );
  }

  if (stack.ecosystems.includes('go')) {
    sections.push(
      '',
      '# Go',
      'bin/',
      'vendor/',
      '*.test',
      'coverage.out'
    );
  }

  if (stack.ecosystems.includes('rust')) {
    sections.push(
      '',
      '# Rust',
      'target/',
      '**/*.rs.bk'
    );
  }

  // Preserve custom user rules from existing .gitignore if present
  if (existingGitignore.trim()) {
    const existingLines = existingGitignore
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#'));
    const generatedSet = new Set(sections.map((l) => l.trim()));
    const customExtras = existingLines.filter((l) => !generatedSet.has(l));
    if (customExtras.length > 0) {
      sections.push('', '# Preserved Custom Rules', ...customExtras);
    }
  }

  return sections.join('\n') + '\n';
}

export function generateCleanupScript(
  junkTargets: string[],
  sensitivePaths: string[]
): { script: string; primaryCommand: string } {
  const uniquePaths = Array.from(new Set([...sensitivePaths, ...junkTargets]));
  const commands = uniquePaths.map((target) => {
    const isDir = target.endsWith('/') || !target.split('/').pop()?.includes('.');
    return isDir ? `git rm -r --cached "${target.replace(/\/$/, '')}"` : `git rm --cached "${target}"`;
  });

  const script = [
    '#!/usr/bin/env bash',
    '# RepoPulse Safe Cleanup Script',
    '# Untracks build artifacts, dependencies, and sensitive files WITHOUT deleting local copies.',
    'set -euo pipefail',
    '',
    'echo "Running RepoPulse Git index cleanup..."',
    ...commands.map((cmd) => `${cmd} || true`),
    '',
    'echo "Cleanup complete! Review changes with: git status"',
    'echo "Next: git commit -m \\"chore: untrack build artifacts and sensitive configs\\""',
  ].join('\n') + '\n';

  return {
    script,
    primaryCommand: commands.join(' && '),
  };
}

export function extractEnvVariablesFromSafeText(
  safeTextFiles: Record<string, string>,
  stack: DetectedStack
): string[] {
  const vars = new Set<string>();
  const envRegexes = [
    /process\.env\.([A-Z][A-Z0-9_]{2,})/g,
    /import\.meta\.env\.([A-Z][A-Z0-9_]{2,})/g,
    /os\.environ\.get\(\s*["']([A-Z][A-Z0-9_]{2,})["']/g,
    /os\.getenv\(\s*["']([A-Z][A-Z0-9_]{2,})["']/g,
  ];

  for (const [path, content] of Object.entries(safeTextFiles)) {
    // Strictly never inspect .env files
    if (path.split('/').pop()?.startsWith('.env')) continue;
    for (const regex of envRegexes) {
      regex.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = regex.exec(content)) !== null) {
        if (match[1] && match[1] !== 'NODE_ENV') {
          vars.add(match[1]);
        }
      }
    }
  }

  if (vars.size === 0) {
    if (stack.ecosystems.includes('node')) {
      vars.add('PORT');
      vars.add('DATABASE_URL');
      vars.add('API_SECRET_KEY');
    } else if (stack.ecosystems.includes('python')) {
      vars.add('APP_ENV');
      vars.add('DATABASE_URL');
      vars.add('SECRET_KEY');
    } else {
      vars.add('APP_PORT');
      vars.add('API_KEY');
    }
  }

  return Array.from(vars).sort();
}

export function generateEnvExample(
  safeTextFiles: Record<string, string>,
  stack: DetectedStack
): string {
  const vars = extractEnvVariablesFromSafeText(safeTextFiles, stack);
  const lines = [
    '# Environment Configuration Template (Safe to Commit)',
    '# Copy to .env and populate with your local credentials.',
    '# Generated by RepoPulse without reading any .env file contents.',
    '',
  ];

  for (const key of vars) {
    if (key.includes('PORT')) lines.push(`${key}=3000`);
    else if (key.includes('URL') || key.includes('URI')) lines.push(`${key}=https://example.com`);
    else if (key.includes('ENV') || key.includes('MODE')) lines.push(`${key}=development`);
    else lines.push(`${key}=your_${key.toLowerCase()}_here`);
  }

  return lines.join('\n') + '\n';
}

export function generateEnhancedReadme(
  context: ScanContext,
  stack: DetectedStack,
  existingReadme: string
): string {
  const title = context.repoName || 'Project Repository';
  const pm = stack.packageManager?.startsWith('pnpm')
    ? 'pnpm'
    : stack.packageManager?.startsWith('yarn')
      ? 'yarn'
      : 'npm';

  const installCmd = stack.ecosystems.includes('python')
    ? 'pip install -r requirements.txt'
    : stack.ecosystems.includes('go')
      ? 'go mod download'
      : `${pm} install`;

  const devCmd = stack.ecosystems.includes('python')
    ? 'python main.py'
    : stack.ecosystems.includes('go')
      ? 'go run .'
      : `${pm} run dev`;

  const techList =
    stack.frameworks.length > 0
      ? stack.frameworks.map((fw) => `- **${fw}**`).join('\n')
      : `- **${stack.primaryLanguage}**`;

  const envVars = extractEnvVariablesFromSafeText(context.safeTextFiles, stack);
  const envTable = envVars
    .map((v) => `| \`${v}\` | Required configuration value | \`-\` |`)
    .join('\n');

  const preservedIntro = existingReadme
    .split(/\r?\n/)
    .filter((l) => l.trim() && !l.startsWith('#'))
    .slice(0, 3)
    .join('\n');

  return [
    `# ${title}`,
    '',
    preservedIntro || `Automated repository overview and developer onboarding guide for **${title}**.`,
    '',
    '## Features',
    '- Modular source architecture with clear separation of concerns',
    '- Reproducible local development and dependency configuration',
    '- Environment-driven configuration using `.env.example` templates',
    '',
    '## Tech Stack',
    techList,
    '',
    '## Quick Start',
    '',
    '```bash',
    '# 1. Clone the repository',
    `git clone ${context.repoUrl || `https://github.com/${context.owner}/${context.repoName}.git`}`,
    `cd ${context.repoName}`,
    '',
    '# 2. Install dependencies',
    installCmd,
    '',
    '# 3. Configure environment variables',
    'cp .env.example .env',
    '',
    '# 4. Start development server',
    devCmd,
    '```',
    '',
    '## Environment Variables',
    '',
    '| Variable | Description | Default |',
    '| --- | --- | --- |',
    envTable,
    '',
    '## License',
    'MIT License — see [LICENSE](./LICENSE) for details.',
  ].join('\n') + '\n';
}

export async function enhanceIssueWithAI(
  issue: AuditIssue,
  repoName: string,
  geminiApiKey?: string
): Promise<string | null> {
  try {
    const res = await fetch('/api/ai-enhance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        repoName,
        issueTitle: issue.title,
        category: issue.category,
        affectedFiles: issue.affectedFiles,
        apiKey: geminiApiKey,
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { insight?: string };
    return data.insight || null;
  } catch {
    return null;
  }
}
