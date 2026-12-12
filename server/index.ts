import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3001;

app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'repopulse',
    zeroSecretMode: true,
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/badge.svg', (req, res) => {
  const scoreRaw = Number(req.query.score ?? 92);
  const score = Number.isFinite(scoreRaw) ? Math.max(0, Math.min(100, Math.round(scoreRaw))) : 92;
  const label = String(req.query.label || 'RepoPulse').slice(0, 24);
  const color = score >= 85 ? '#10B981' : score >= 65 ? '#F59E0B' : '#F43F5E';
  const valueText = `${score}/100`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="148" height="20" role="img" aria-label="${label}: ${valueText}">
  <linearGradient id="s" x2="0" y2="100%">
    <stop offset="0" stop-color="#bbb" stop-opacity=".1"/>
    <stop offset="1" stop-opacity=".1"/>
  </linearGradient>
  <clipPath id="r"><rect width="148" height="20" rx="3" fill="#fff"/></clipPath>
  <g clip-path="url(#r)">
    <rect width="84" height="20" fill="#18181B"/>
    <rect x="84" width="64" height="20" fill="${color}"/>
    <rect width="148" height="20" fill="url(#s)"/>
  </g>
  <g fill="#fff" text-anchor="middle" font-family="Inter,Verdana,Geneva,sans-serif" font-size="11">
    <text x="42" y="14" fill="#E4E4E7">${label}</text>
    <text x="116" y="14" font-weight="700" fill="#09090B">${valueText}</text>
  </g>
</svg>`;

  res.setHeader('Content-Type', 'image/svg+xml');
  res.setHeader('Cache-Control', 'no-cache');
  res.send(svg);
});

app.post('/api/ai-enhance', async (req, res) => {
  const { repoName, issueTitle, category, affectedFiles, apiKey } = req.body as {
    repoName?: string;
    issueTitle?: string;
    category?: string;
    affectedFiles?: string[];
    apiKey?: string;
  };

  const resolvedKey = apiKey || process.env.GEMINI_API_KEY;
  if (!resolvedKey) {
    return res.json({
      insight: `Deterministic Engineering Guidance for ${repoName || 'repository'}: Resolving "${issueTitle}" (${category}) across ${(affectedFiles || []).join(', ')} reduces onboarding friction and prevents accidental exposure or repository bloat.`,
      provider: 'deterministic',
    });
  }

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(
        resolvedKey
      )}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: `You are a staff software engineer reviewing repository "${repoName}". Explain in 2 concise sentences why "${issueTitle}" (category: ${category}, files: ${(affectedFiles || []).join(', ')}) matters in production and how the proposed fix resolves it.`,
                },
              ],
            },
          ],
        }),
      }
    );

    if (!response.ok) {
      return res.status(200).json({
        insight: `Resolving "${issueTitle}" strengthens repository hygiene, reproducibility, and security posture.`,
        provider: 'fallback',
      });
    }

    const data = (await response.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    return res.json({
      insight: text || `Resolving "${issueTitle}" improves repository reliability.`,
      provider: 'gemini',
    });
  } catch {
    return res.json({
      insight: `Resolving "${issueTitle}" strengthens repository hygiene and release readiness.`,
      provider: 'fallback',
    });
  }
});

const distDir = path.resolve(__dirname, '../dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`RepoPulse API server listening on http://localhost:${PORT}`);
});
