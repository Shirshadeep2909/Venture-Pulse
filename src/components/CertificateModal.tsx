import { useState } from 'react';
import { Check, Copy, Download, FileCode2, Printer, ShieldCheck, X } from 'lucide-react';
import {
  downloadOwnershipCertificate,
  downloadPrintableHtmlCertificate,
  protectionLabel,
} from '../lib/utils';
import type { StartupTeaser } from '../types';

interface CertificateModalProps {
  startup: StartupTeaser | null;
  onClose: () => void;
}

export function CertificateModal({ startup, onClose }: CertificateModalProps) {
  const [copied, setCopied] = useState(false);

  if (!startup) return null;

  const utcDate = new Date(startup.createdAt);
  const istFormatted = Number.isNaN(utcDate.getTime())
    ? startup.createdAt
    : utcDate.toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      }) + ' IST';

  const utcFormatted = Number.isNaN(utcDate.getTime())
    ? startup.createdAt
    : utcDate.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';

  async function handleCopyHash() {
    if (!startup) return;
    try {
      await navigator.clipboard.writeText(startup.originHash);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard blocked in sandbox
    }
  }

  return (
    <div
      className="vp-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 print:static print:bg-white print:p-0 print:block"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cert-title"
    >
      <div className="vp-modal w-full max-w-2xl max-h-[92vh] overflow-y-auto bg-[#16161A] border border-white/10 rounded-xl shadow-2xl print:max-w-none print:max-h-none print:overflow-visible print:border-0 print:shadow-none print:bg-white">
        {/* Action Toolbar (hidden when printing) */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-white/[0.08] bg-[#0E0E10]">
          <span className="text-xs font-semibold text-[#F7F3EE]">
            Proof-of-Submission Certificate
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#9E161E] text-[#F7F3EE] hover:bg-[#B91C22] cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={() => downloadPrintableHtmlCertificate(startup)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#202026] text-[#F7F3EE] hover:bg-[#2A2A32] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download HTML
            </button>
            <button
              type="button"
              onClick={() => downloadOwnershipCertificate(startup)}
              title="Download machine-readable JSON archive"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-[#A19C96] hover:text-[#F7F3EE] rounded-lg hover:bg-white/5 cursor-pointer"
            >
              <FileCode2 className="w-3.5 h-3.5" />
              JSON
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close certificate"
              className="p-1.5 text-[#A19C96] hover:text-[#F7F3EE] rounded-lg hover:bg-white/5 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Crisp Document */}
        <div className="p-5 sm:p-7 print:p-0">
          <div
            id="printable-certificate"
            className="bg-[#FAFBFD] text-[#0F172A] rounded-lg border-2 border-[#0F172A]/15 p-7 sm:p-10 space-y-6 relative print:rounded-none print:border-[#0F172A]/30"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 border-b border-[#0F172A]/15 pb-5">
              <div>
                <p className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
                  VenturePulse
                </p>
                <p className="text-xs text-[#475569] mt-0.5">
                  India Startup Showcase · Cryptographic Prior-Art Registry
                </p>
              </div>
              <div className="text-right">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#047857]">
                  <ShieldCheck className="w-4 h-4" />
                  Immutable Timestamp
                </span>
                <p className="font-mono text-[11px] text-[#78716C] mt-0.5">
                  ID: {startup.id.slice(0, 16)}
                </p>
              </div>
            </div>

            {/* Title block */}
            <div className="space-y-1.5 text-center py-2">
              <p className="text-[11px] font-mono tracking-[0.18em] text-[#475569]">
                CERTIFICATE OF SUBMISSION
              </p>
              <h2 id="cert-title" className="font-display text-3xl font-bold text-[#0F172A]">
                {startup.title}
              </h2>
              <p className="text-sm text-[#334155] max-w-lg mx-auto">{startup.tagline}</p>
            </div>

            {/* Details grid */}
            <div className="grid sm:grid-cols-2 gap-x-8 gap-y-4 py-5 border-t border-b border-[#0F172A]/12 text-sm">
              <div>
                <p className="text-[11px] font-medium text-[#78716C]">Submitted by (Founder)</p>
                <p className="font-semibold text-[#0F172A] mt-0.5">{startup.ownerName}</p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-[#78716C]">Sector &amp; India Hub</p>
                <p className="font-semibold text-[#0F172A] mt-0.5">
                  {startup.sector} · {startup.city}, India
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-[#78716C]">Recorded Date (IST)</p>
                <p className="font-mono text-xs font-semibold text-[#0F172A] mt-0.5 tabular-nums">
                  {istFormatted}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-[#78716C]">Canonical Timestamp (UTC)</p>
                <p className="font-mono text-xs font-semibold text-[#0F172A] mt-0.5 tabular-nums">
                  {utcFormatted}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-[#78716C]">Stage at Record</p>
                <p className="font-semibold text-[#0F172A] mt-0.5">{startup.stage}</p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-[#78716C]">Vault Protection Mode</p>
                <p className="font-semibold text-[#0F172A] mt-0.5">
                  {protectionLabel(startup.protectionMode)}
                </p>
              </div>
            </div>

            {/* SHA-256 Fingerprint */}
            <div className="bg-[#F7F3EE] border border-[#D6D3CE] rounded-lg p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold text-[#334155]">
                  SHA-256 Digital Fingerprint (Origin Hash)
                </p>
                <button
                  type="button"
                  onClick={() => void handleCopyHash()}
                  className="no-print inline-flex items-center gap-1 text-[11px] font-medium text-[#0284C7] hover:underline cursor-pointer"
                >
                  <span key={copied ? 'copied' : 'copy'} className="vp-blur-swap inline-flex items-center gap-1">
                    {copied ? <Check className="w-3 h-3 text-[#047857]" /> : <Copy className="w-3 h-3" />}
                    {copied ? 'Copied' : 'Copy'}
                  </span>
                </button>
              </div>
              <p className="font-mono text-xs text-[#0F172A] break-all leading-relaxed select-all">
                {startup.originHash}
              </p>
              <p className="text-[11px] text-[#475569]">
                One-way cryptographic hash generated from founder UID, title, problem teaser, confidential solution text, and canonical UTC timestamp. Locked as immutable in Firestore security rules.
              </p>
            </div>

            {/* Footer / Legal note */}
            <div className="pt-2 flex flex-col sm:flex-row sm:items-end justify-between gap-4 text-[11px] text-[#78716C]">
              <p className="max-w-md leading-relaxed">
                Notice: This document serves as a tamper-evident digital submission timestamp receipt on VenturePulse. It does not reveal confidential vault contents and does not replace formal patent, copyright, or trademark registration.
              </p>
              <div className="sm:text-right shrink-0">
                <p className="font-semibold text-[#0F172A]">VenturePulse India</p>
                <p className="font-mono text-[10px]">
                  Issued {new Date().toISOString().slice(0, 10)}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
