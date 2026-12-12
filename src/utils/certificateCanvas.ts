import { ScanResult } from '../types/audit';

export function computeVerificationId(
  owner: string,
  repoName: string,
  score: number,
  grade: string
): string {
  const seed = `${owner}/${repoName}`;
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) % 1000;
  }
  const code = String(Math.abs(hash)).padStart(3, '0');
  const cleanGrade = grade.replace(/[^A-Z0-9+-]/gi, '');
  return `RP-${code}-${score}${cleanGrade}`;
}

export function getCertificateAccent(score: number): {
  text: string;
  bg: string;
  border: string;
  bar: string;
} {
  if (score >= 80) {
    return {
      text: '#1A7F37',
      bg: '#F0FDF4',
      border: '#ACEEBB',
      bar: '#1A7F37',
    };
  }
  if (score >= 60) {
    return {
      text: '#9A6700',
      bg: '#FFFBEB',
      border: '#EAD28B',
      bar: '#9A6700',
    };
  }
  return {
    text: '#CF222E',
    bg: '#FFF5F5',
    border: '#F7B4B8',
    bar: '#CF222E',
  };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export async function renderCertificatePng(params: {
  scan: ScanResult;
  displayScore: number;
  displayGrade: string;
  verificationId: string;
  issuedDate: string;
}): Promise<Blob> {
  const { scan, displayScore, displayGrade, verificationId, issuedDate } = params;

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const width = 880;
  const height = 520;
  const pixelRatio = 2;

  const canvas = document.createElement('canvas');
  canvas.width = width * pixelRatio;
  canvas.height = height * pixelRatio;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context.');
  }

  ctx.scale(pixelRatio, pixelRatio);

  // 1. Crisp off-white paper surface & outer border (#D0D7DE)
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = '#D0D7DE';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, width - 1, height - 1);

  // 2. Inner double-line architectural frame (#E4E4E7)
  ctx.strokeStyle = '#E4E4E7';
  ctx.lineWidth = 1;
  ctx.strokeRect(14.5, 14.5, width - 29, height - 29);
  ctx.strokeRect(19.5, 19.5, width - 39, height - 39);

  const accent = getCertificateAccent(displayScore);

  // 3. Header Row
  // Minimal geometric square logo mark
  drawRoundedRect(ctx, 42, 40, 38, 38, 6);
  ctx.fillStyle = '#1F2328';
  ctx.fill();

  // Inner geometric pulse square inside logo
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2;
  ctx.strokeRect(51, 49, 20, 20);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(58, 56, 6, 6);

  // Header titles
  ctx.fillStyle = '#57606A';
  ctx.font = '600 11px "JetBrains Mono", monospace';
  ctx.fillText('REPOPULSE VERIFIED AUDIT', 94, 53);

  ctx.fillStyle = '#1F2328';
  ctx.font = '700 22px "Inter", -apple-system, sans-serif';
  ctx.fillText('Repository Health Certificate', 94, 77);

  // Right: Square Score Stamp
  const stampW = 148;
  const stampH = 58;
  const stampX = width - 42 - stampW;
  const stampY = 34;

  drawRoundedRect(ctx, stampX, stampY, stampW, stampH, 8);
  ctx.fillStyle = accent.bg;
  ctx.fill();
  ctx.strokeStyle = accent.border;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = accent.text;
  ctx.font = '700 22px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`${displayScore} / 100`, stampX + stampW / 2, stampY + 29);

  ctx.font = '600 12px "Inter", -apple-system, sans-serif';
  ctx.fillText(`Grade ${displayGrade}`, stampX + stampW / 2, stampY + 47);
  ctx.textAlign = 'left';

  // 4. Repository Metadata Strip
  const metaY = 108;
  const metaH = 44;
  drawRoundedRect(ctx, 42, metaY, width - 84, metaH, 6);
  ctx.fillStyle = '#F6F8FA';
  ctx.fill();
  ctx.strokeStyle = '#D0D7DE';
  ctx.lineWidth = 1;
  ctx.stroke();

  const metaItems = [
    { label: 'REPOSITORY', value: `${scan.owner}/${scan.repoName}`, x: 56, maxW: 280 },
    { label: 'STANDARD', value: 'Production Standard', x: 356, maxW: 165 },
    { label: 'ISSUED', value: issuedDate, x: 538, maxW: 135 },
    { label: 'VERIFICATION ID', value: verificationId, x: 690, maxW: 135 },
  ];

  for (const item of metaItems) {
    ctx.fillStyle = '#57606A';
    ctx.font = '600 9px "JetBrains Mono", monospace';
    ctx.fillText(item.label, item.x, metaY + 16);

    ctx.fillStyle = '#1F2328';
    ctx.font = '600 12px "JetBrains Mono", monospace';
    let text = item.value;
    while (ctx.measureText(text).width > item.maxW && text.length > 6) {
      text = text.slice(0, -4) + '...';
    }
    ctx.fillText(text, item.x, metaY + 34);
  }

  // 5. Middle Section (2-Column Grid)
  const colTop = 176;
  const leftX = 42;
  const colW = 382;
  const rightX = 456;

  // Left Column: Category Breakdown
  ctx.fillStyle = '#57606A';
  ctx.font = '700 11px "JetBrains Mono", monospace';
  ctx.fillText('CATEGORY BREAKDOWN', leftX, colTop);

  ctx.strokeStyle = '#E4E4E7';
  ctx.beginPath();
  ctx.moveTo(leftX, colTop + 8);
  ctx.lineTo(leftX + colW, colTop + 8);
  ctx.stroke();

  scan.categories.forEach((cat, idx) => {
    const rowY = colTop + 34 + idx * 54;
    const pct = Math.max(0, Math.min(1, cat.score / cat.maxScore));
    const catColor = pct >= 0.8 ? '#1A7F37' : pct >= 0.55 ? '#9A6700' : '#CF222E';

    ctx.fillStyle = '#1F2328';
    ctx.font = '600 13px "Inter", -apple-system, sans-serif';
    ctx.fillText(cat.label, leftX, rowY);

    ctx.fillStyle = '#1F2328';
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`${cat.score}/${cat.maxScore}`, leftX + colW, rowY);
    ctx.textAlign = 'left';

    // Track
    drawRoundedRect(ctx, leftX, rowY + 10, colW, 8, 4);
    ctx.fillStyle = '#EAECEF';
    ctx.fill();

    // Fill
    if (pct > 0) {
      drawRoundedRect(ctx, leftX, rowY + 10, Math.max(8, colW * pct), 8, 4);
      ctx.fillStyle = catColor;
      ctx.fill();
    }
  });

  // Right Column: Launch Readiness Summary
  ctx.fillStyle = '#57606A';
  ctx.font = '700 11px "JetBrains Mono", monospace';
  ctx.fillText('LAUNCH READINESS SUMMARY', rightX, colTop);

  ctx.strokeStyle = '#E4E4E7';
  ctx.beginPath();
  ctx.moveTo(rightX, colTop + 8);
  ctx.lineTo(rightX + colW, colTop + 8);
  ctx.stroke();

  const shortLabels: Record<string, string> = {
    'chk-readme': 'README.md Setup Guide',
    'chk-license': 'Project License (LICENSE)',
    'chk-lockfile': 'Dependency Lockfile',
    'chk-tests': 'Automated Test Suite',
    'chk-ci': 'CI/CD Pipeline (.github/workflows)',
  };

  scan.readinessChecks.forEach((chk, idx) => {
    const rowY = colTop + 26 + idx * 43;
    const isPass = chk.status === 'pass';

    drawRoundedRect(ctx, rightX, rowY, colW, 34, 6);
    ctx.fillStyle = '#F6F8FA';
    ctx.fill();
    ctx.strokeStyle = '#E4E4E7';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#1F2328';
    ctx.font = '500 12px "Inter", -apple-system, sans-serif';
    ctx.fillText(shortLabels[chk.id] || chk.label, rightX + 12, rowY + 21);

    // PASS / FAIL badge
    const badgeW = 54;
    const badgeH = 20;
    const badgeX = rightX + colW - badgeW - 10;
    const badgeY = rowY + 7;

    drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 4);
    ctx.fillStyle = isPass ? '#DAFBE1' : '#FFEBE9';
    ctx.fill();
    ctx.strokeStyle = isPass ? '#ACEEBB' : '#FF8182';
    ctx.stroke();

    ctx.fillStyle = isPass ? '#1A7F37' : '#CF222E';
    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(isPass ? 'PASS' : 'FAIL', badgeX + badgeW / 2, badgeY + 13.5);
    ctx.textAlign = 'left';
  });

  // 6. Footer Seal
  const footerY = 442;
  ctx.strokeStyle = '#D0D7DE';
  ctx.beginPath();
  ctx.moveTo(42, footerY);
  ctx.lineTo(width - 42, footerY);
  ctx.stroke();

  // Left: Lock mark + Privacy Verified
  ctx.strokeStyle = '#1A7F37';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(50, footerY + 25, 4, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = '#1A7F37';
  drawRoundedRect(ctx, 44, footerY + 25, 12, 10, 2);
  ctx.fill();

  ctx.fillStyle = '#57606A';
  ctx.font = '500 11.5px "Inter", -apple-system, sans-serif';
  ctx.fillText(
    'Privacy Verified: .env secret values were never read or stored.',
    64,
    footerY + 33
  );

  // Right: Digital signature / stamp block
  ctx.textAlign = 'right';
  ctx.fillStyle = '#1F2328';
  ctx.font = '700 12px "JetBrains Mono", monospace';
  ctx.fillText('Verified by RepoPulse Engine', width - 42, footerY + 27);

  ctx.fillStyle = '#57606A';
  ctx.font = '500 10px "JetBrains Mono", monospace';
  ctx.fillText(`Signature: ${verificationId}`, width - 42, footerY + 42);
  ctx.textAlign = 'left';

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to encode certificate PNG.'));
    }, 'image/png');
  });
}
