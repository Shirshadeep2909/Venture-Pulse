import type { CurrencyDisplay, ProtectionMode, StartupTeaser } from '../types';

const INR_PER_USD = 85;

export const DAILY_AI_LIMIT = 2;
export const REEVAL_COOLDOWN_DAYS = 7;

export function formatFunding(amountInr: number, currency: CurrencyDisplay): string {
  if (!Number.isFinite(amountInr) || amountInr <= 0) {
    return currency === 'INR' ? 'Bootstrapped' : 'Bootstrapped';
  }
  if (currency === 'USD') {
    const usd = amountInr / INR_PER_USD;
    if (usd >= 1_000_000) {
      return `$${(usd / 1_000_000).toFixed(2).replace(/\.00$/, '')}M`;
    }
    if (usd >= 1_000) {
      return `$${Math.round(usd / 1_000)}K`;
    }
    return `$${Math.round(usd)}`;
  }

  // Indian numbering system: Cr (1e7), L (1e5)
  if (amountInr >= 10_000_000) {
    const cr = amountInr / 10_000_000;
    return `₹${cr.toFixed(cr >= 10 ? 1 : 2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1')} Cr`;
  }
  if (amountInr >= 100_000) {
    const lakhs = amountInr / 100_000;
    return `₹${lakhs.toFixed(lakhs >= 10 ? 0 : 1).replace(/\.0$/, '')} L`;
  }
  return `₹${Math.round(amountInr).toLocaleString('en-IN')}`;
}

export function formatShortDate(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatRelativeTime(iso?: string): string {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 60_000) return 'Just now';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  if (diff < 7 * 86_400_000) return `${Math.floor(diff / 86_400_000)}d ago`;
  return formatShortDate(iso);
}

export function protectionLabel(mode: ProtectionMode): string {
  switch (mode) {
    case 'approval_only':
      return 'Approval-gated vault';
    case 'nda_approval':
      return 'NDA + approval vault';
    case 'open':
      return 'Open showcase';
  }
}

export function protectionShortLabel(mode: ProtectionMode): string {
  switch (mode) {
    case 'approval_only':
      return 'Approval Vault';
    case 'nda_approval':
      return 'NDA Vault';
    case 'open':
      return 'Open Pitch';
  }
}

export function scoreToneClass(score: number): { text: string; ring: string; label: string } {
  if (score >= 82) {
    return { text: 'text-[#34D399]', ring: '#34D399', label: 'High Conviction' };
  }
  if (score >= 70) {
    return { text: 'text-[#DC4A50]', ring: '#DC4A50', label: 'Strong Potential' };
  }
  if (score >= 55) {
    return { text: 'text-[#FBBF24]', ring: '#FBBF24', label: 'Promising' };
  }
  return { text: 'text-[#F87171]', ring: '#F87171', label: 'Early Concept' };
}

export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function computeOwnershipHash(params: {
  ownerUid: string;
  title: string;
  problemTeaser: string;
  solutionDetails: string;
  createdAt: string;
}): Promise<string> {
  const canonical = [
    'VENTUREPULSE-INDIA-PRIOR-ART-V1',
    params.ownerUid,
    params.title.trim(),
    params.problemTeaser.trim(),
    params.solutionDetails.trim(),
    params.createdAt,
  ].join('|');
  return sha256Hex(canonical);
}

export async function computePitchHash(params: {
  title: string;
  sector: string;
  stage: string;
  city: string;
  problemTeaser: string;
  solutionDetails: string;
  businessModel: string;
  tractionMetrics: string;
  fundingGoalInr: number;
}): Promise<string> {
  return sha256Hex(
    JSON.stringify({
      title: params.title.trim().toLowerCase(),
      sector: params.sector,
      stage: params.stage,
      city: params.city,
      problemTeaser: params.problemTeaser.trim().toLowerCase(),
      solutionDetails: params.solutionDetails.trim().toLowerCase(),
      businessModel: params.businessModel.trim().toLowerCase(),
      tractionMetrics: params.tractionMetrics.trim().toLowerCase(),
      fundingGoalInr: params.fundingGoalInr,
    })
  );
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'your', 'our',
  'are', 'was', 'were', 'have', 'has', 'india', 'indian', 'platform', 'app',
  'using', 'startup', 'solution', 'helps', 'build', 'built', 'across', 'their',
]);

function tokenize(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  return new Set(words);
}

export function detectPublicOverlap(
  candidateText: string,
  existingStartups: StartupTeaser[],
  excludeId?: string
): { startup: StartupTeaser; similarity: number } | null {
  const candTokens = tokenize(candidateText);
  if (candTokens.size < 5) return null;

  let best: { startup: StartupTeaser; similarity: number } | null = null;
  for (const s of existingStartups) {
    if (excludeId && s.id === excludeId) continue;
    const targetTokens = tokenize(`${s.title} ${s.tagline} ${s.problemTeaser}`);
    if (targetTokens.size < 4) continue;
    let intersection = 0;
    for (const t of candTokens) {
      if (targetTokens.has(t)) intersection++;
    }
    const union = new Set([...candTokens, ...targetTokens]).size;
    const score = union > 0 ? intersection / union : 0;
    if (score >= 0.38 && (!best || score > best.similarity)) {
      best = { startup: s, similarity: Math.round(score * 100) };
    }
  }
  return best;
}

export function getMutualNdaText(startupTitle: string, founderName: string): string {
  return `VENTUREPULSE MUTUAL NON-DISCLOSURE AGREEMENT (v1.0 — INDIA)

This digital confidentiality commitment covers proprietary information inside the Confidential Vault of "${startupTitle}" owned by ${founderName}.

1. Confidential Information: Includes technical architecture, product roadmap, moat/IP notes, unit economics, customer traction, and private AI risk reports accessed after founder approval.
2. Non-Use & Non-Disclosure: Recipient agrees to evaluate this information strictly for potential investment, advisory, or collaboration discussions, and will not copy, distribute, reverse-engineer, or disclose it to third parties without written consent.
3. Exceptions: Excludes publicly available information, prior independently developed concepts, or disclosures required by law.
4. Revocation & Audit: Access may be revoked by the founder at any time. All vault access events are logged with viewer identity and UTC timestamp.
5. Note: This record creates a timestamped digital audit commitment under the Information Technology Act, 2000 (India). For high-value transactions, parties should execute counsel-reviewed agreements.`;
}

export function downloadOwnershipCertificate(startup: StartupTeaser): void {
  const cert = {
    documentType: 'VenturePulse Proof-of-Submission Certificate',
    version: '1.0',
    jurisdictionHint: 'India (Prior-Art Digital Timestamp Receipt)',
    startupId: startup.id,
    title: startup.title,
    sector: startup.sector,
    city: startup.city,
    ownerUid: startup.ownerUid,
    ownerName: startup.ownerName,
    createdAtUtc: startup.createdAt,
    algorithm: 'SHA-256',
    originHash: startup.originHash,
    protectionMode: startup.protectionMode,
    exportedAtUtc: new Date().toISOString(),
    disclaimer:
      'This cryptographic fingerprint verifies the exact timestamped submission recorded on VenturePulse. It is a prior-art evidentiary receipt and does not replace formal patent or trademark registration.',
  };

  const blob = new Blob([JSON.stringify(cert, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `venturepulse-proof-${startup.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function downloadPrintableHtmlCertificate(startup: StartupTeaser): void {
  const created = new Date(startup.createdAt);
  const ist = Number.isNaN(created.getTime())
    ? startup.createdAt
    : created.toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      }) + ' IST';
  const utc = Number.isNaN(created.getTime())
    ? startup.createdAt
    : created.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>VenturePulse Certificate — ${escapeHtml(startup.title)}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #e2e8f0; color: #0f172a; margin: 0; padding: 32px; }
  .sheet { max-width: 780px; margin: 0 auto; background: #fafbfd; border: 2px solid #cbd5e1; padding: 48px; border-radius: 10px; }
  .top { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 1px solid #cbd5e1; padding-bottom: 20px; }
  .brand { font-size: 26px; font-weight: 800; letter-spacing: -0.02em; margin: 0; }
  .sub { font-size: 12px; color: #475569; margin: 4px 0 0; }
  .badge { font-size: 12px; font-weight: 700; color: #047857; text-align: right; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  .center { text-align: center; padding: 28px 0; }
  .kicker { font-size: 11px; letter-spacing: 0.2em; color: #475569; margin: 0 0 8px; }
  h1 { font-size: 32px; margin: 0 0 8px; }
  .tagline { font-size: 14px; color: #334155; max-width: 560px; margin: 0 auto; line-height: 1.5; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 18px 32px; border-top: 1px solid #cbd5e1; border-bottom: 1px solid #cbd5e1; padding: 22px 0; }
  .label { font-size: 11px; color: #64748b; margin: 0 0 4px; }
  .val { font-size: 14px; font-weight: 600; margin: 0; }
  .hashbox { background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 8px; padding: 16px; margin-top: 24px; }
  .hash { font-size: 12px; word-break: break-all; line-height: 1.6; margin: 6px 0; }
  .foot { display: flex; justify-content: space-between; gap: 24px; margin-top: 28px; font-size: 11px; color: #64748b; line-height: 1.5; }
  @media print { body { background: #fff; padding: 0; } .sheet { border: 1px solid #94a3b8; border-radius: 0; max-width: none; } }
</style>
</head>
<body>
  <div class="sheet">
    <div class="top">
      <div>
        <p class="brand">VenturePulse</p>
        <p class="sub">India Startup Showcase · Cryptographic Prior-Art Registry</p>
      </div>
      <div class="badge">
        Immutable Timestamp<br/>
        <span class="mono" style="font-size:11px;color:#64748b;font-weight:400;">ID: ${escapeHtml(startup.id)}</span>
      </div>
    </div>
    <div class="center">
      <p class="kicker mono">CERTIFICATE OF SUBMISSION</p>
      <h1>${escapeHtml(startup.title)}</h1>
      <p class="tagline">${escapeHtml(startup.tagline)}</p>
    </div>
    <div class="grid">
      <div><p class="label">Submitted by (Founder)</p><p class="val">${escapeHtml(startup.ownerName)}</p></div>
      <div><p class="label">Sector &amp; India Hub</p><p class="val">${escapeHtml(startup.sector)} · ${escapeHtml(startup.city)}, India</p></div>
      <div><p class="label">Recorded Date (IST)</p><p class="val mono" style="font-size:12px;">${escapeHtml(ist)}</p></div>
      <div><p class="label">Canonical Timestamp (UTC)</p><p class="val mono" style="font-size:12px;">${escapeHtml(utc)}</p></div>
      <div><p class="label">Stage at Record</p><p class="val">${escapeHtml(startup.stage)}</p></div>
      <div><p class="label">Vault Protection Mode</p><p class="val">${escapeHtml(protectionLabel(startup.protectionMode))}</p></div>
    </div>
    <div class="hashbox">
      <p class="label" style="font-weight:700;color:#334155;">SHA-256 Digital Fingerprint (Origin Hash)</p>
      <p class="hash mono">${escapeHtml(startup.originHash)}</p>
      <p class="sub">One-way cryptographic hash derived from founder UID, title, problem teaser, confidential solution text, and canonical UTC timestamp.</p>
    </div>
    <div class="foot">
      <p style="max-width:460px;margin:0;">Notice: This certificate is a tamper-evident digital submission receipt recorded on VenturePulse. It does not reveal confidential vault contents and does not replace formal patent, copyright, or trademark registration.</p>
      <div style="text-align:right;white-space:nowrap;">
        <strong style="color:#0f172a;">VenturePulse India</strong><br/>
        <span class="mono">Issued ${escapeHtml(new Date().toISOString().slice(0, 10))}</span>
      </div>
    </div>
  </div>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `venturepulse-certificate-${startup.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.html`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function isValidHttpUrl(val: string): boolean {
  if (!val.trim()) return true;
  try {
    const parsed = new URL(val.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function getUtcToday(): string {
  return new Date().toISOString().slice(0, 10);
}

export function getDeterministicThreadId(uidA: string, uidB: string, startupId: string): string {
  const [first, second] = [uidA, uidB].sort();
  return `${first}_${second}_${startupId}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
}

const MAX_COVER_DATA_URL_LENGTH = 140_000;

export async function compressCoverImageFile(file: File): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Please upload a JPG, PNG, or WebP image.');
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error('Image must be under 12 MB.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read the selected image.'));
      el.src = objectUrl;
    });

    const targetW = 720;
    const targetH = 540; // 4:3 showcase card ratio
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is unavailable in this browser.');

    const srcRatio = img.width / img.height;
    const dstRatio = targetW / targetH;
    let sx = 0;
    let sy = 0;
    let sw = img.width;
    let sh = img.height;
    if (srcRatio > dstRatio) {
      sw = img.height * dstRatio;
      sx = (img.width - sw) / 2;
    } else if (srcRatio < dstRatio) {
      sh = img.width / dstRatio;
      sy = (img.height - sh) / 2;
    }
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);

    for (const q of [0.82, 0.72, 0.6, 0.48]) {
      const dataUrl = canvas.toDataURL('image/jpeg', q);
      if (dataUrl.length <= MAX_COVER_DATA_URL_LENGTH) {
        return dataUrl;
      }
    }
    throw new Error('Could not compress image small enough. Try a simpler photo.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

