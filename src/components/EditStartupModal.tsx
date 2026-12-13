import React, { useEffect, useRef, useState } from 'react';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { Camera, CheckCircle2, Lock, Upload, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { COVER_PRESETS } from '../data/seedStartups';
import {
  compressCoverImageFile,
  computePitchHash,
  formatFunding,
  isValidHttpUrl,
} from '../lib/utils';
import {
  INDIA_CITIES,
  INDIA_SECTORS,
  STARTUP_STAGES,
  type CurrencyDisplay,
  type ProtectionMode,
  type StartupStage,
  type StartupTeaser,
  type StartupVault,
  type ToastNotice,
} from '../types';
import { MediaImage } from './MediaImage';

interface EditStartupModalProps {
  startup: StartupTeaser | null;
  currentUid: string | null;
  currency: CurrencyDisplay;
  onClose: () => void;
  onSaved?: () => void;
  onNotify: (tone: ToastNotice['tone'], message: string) => void;
}

const SEEKING_OPTIONS = [
  'Angel Check',
  'Pre-Seed Investment',
  'Seed Lead',
  'Technical Co-Founder',
  'GTM Co-Founder',
  'Domain Advisor',
];

export function EditStartupModal({
  startup,
  currentUid,
  currency,
  onClose,
  onSaved,
  onNotify,
}: EditStartupModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [section, setSection] = useState<'teaser' | 'vault'>('teaser');
  const [loadingVault, setLoadingVault] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [coverError, setCoverError] = useState('');

  // Public teaser fields
  const [title, setTitle] = useState('');
  const [tagline, setTagline] = useState('');
  const [sector, setSector] = useState<string>(INDIA_SECTORS[0]);
  const [city, setCity] = useState<string>('Bengaluru');
  const [stage, setStage] = useState<StartupStage>('MVP');
  const [fundingLakhs, setFundingLakhs] = useState('0');
  const [problemTeaser, setProblemTeaser] = useState('');
  const [coverImage, setCoverImage] = useState('');
  const [seeking, setSeeking] = useState<string[]>([]);

  // Confidential vault fields
  const [protectionMode, setProtectionMode] = useState<ProtectionMode>('approval_only');
  const [solutionDetails, setSolutionDetails] = useState('');
  const [uniqueMoat, setUniqueMoat] = useState('');
  const [businessModel, setBusinessModel] = useState('');
  const [tractionMetrics, setTractionMetrics] = useState('');
  const [gtmStrategy, setGtmStrategy] = useState('');
  const [deckUrl, setDeckUrl] = useState('');

  useEffect(() => {
    if (!startup) return;
    setSection('teaser');
    setTitle(startup.title || '');
    setTagline(startup.tagline || '');
    setSector(startup.sector || INDIA_SECTORS[0]);
    setCity(startup.city || 'Bengaluru');
    setStage(startup.stage || 'MVP');
    setFundingLakhs(String(Math.round((startup.fundingGoalInr || 0) / 100_000)));
    setProblemTeaser(startup.problemTeaser || '');
    setCoverImage(startup.coverImage || COVER_PRESETS[0].url);
    setSeeking(startup.seeking || []);
    setProtectionMode(startup.protectionMode || 'approval_only');
    setCoverError('');

    let cancelled = false;
    setLoadingVault(true);
    getDoc(doc(db, 'startups', startup.id, 'vault', 'details'))
      .then((snap) => {
        if (cancelled) return;
        if (snap.exists()) {
          const v = snap.data() as StartupVault;
          setSolutionDetails(v.solutionDetails || '');
          setUniqueMoat(v.uniqueMoat || '');
          setBusinessModel(v.businessModel || '');
          setTractionMetrics(v.tractionMetrics || '');
          setGtmStrategy(v.gtmStrategy || '');
          setDeckUrl(v.deckUrl || '');
        } else {
          setSolutionDetails('');
          setUniqueMoat('');
          setBusinessModel('');
          setTractionMetrics('');
          setGtmStrategy('');
          setDeckUrl('');
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingVault(false);
      });

    return () => {
      cancelled = true;
    };
  }, [startup]);

  if (!startup) return null;

  const fundingGoalInr = Math.max(0, Math.round((Number(fundingLakhs) || 0) * 100_000));
  const isCustomCover =
    Boolean(coverImage) && !COVER_PRESETS.some((preset) => preset.url === coverImage);

  function toggleSeeking(item: string) {
    setSeeking((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : prev.length < 4 ? [...prev, item] : prev
    );
  }

  async function handleCoverUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCoverError('');
    setUploadingCover(true);
    try {
      const dataUrl = await compressCoverImageFile(file);
      setCoverImage(dataUrl);
      onNotify('success', 'Custom 4:3 cover prepared.');
    } catch (err) {
      setCoverError(err instanceof Error ? err.message : 'Failed to process cover image.');
    } finally {
      setUploadingCover(false);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!startup || !currentUid || startup.ownerUid !== currentUid) return;

    if (title.trim().length < 2) {
      setSection('teaser');
      onNotify('warning', 'Startup name must be at least 2 characters.');
      return;
    }
    if (tagline.trim().length < 5) {
      setSection('teaser');
      onNotify('warning', 'Tagline must be at least 5 characters.');
      return;
    }
    if (problemTeaser.trim().length < 15) {
      setSection('teaser');
      onNotify('warning', 'Problem teaser must be at least 15 characters.');
      return;
    }
    if (solutionDetails.trim().length < 15) {
      setSection('vault');
      onNotify('warning', 'Proprietary solution overview must be at least 15 characters.');
      return;
    }
    if (businessModel.trim().length < 8) {
      setSection('vault');
      onNotify('warning', 'Business model must be at least 8 characters.');
      return;
    }
    if (deckUrl.trim() && !isValidHttpUrl(deckUrl)) {
      setSection('vault');
      onNotify('warning', 'Enter a valid https:// pitch deck URL.');
      return;
    }

    setSaving(true);
    const now = new Date().toISOString();
    try {
      const nextPitchHash = await computePitchHash({
        title,
        sector,
        stage,
        city,
        problemTeaser,
        solutionDetails,
        businessModel,
        tractionMetrics,
        fundingGoalInr,
      });

      const teaserPath = `startups/${startup.id}`;
      try {
        await updateDoc(doc(db, 'startups', startup.id), {
          title: title.trim().slice(0, 90),
          tagline: tagline.trim().slice(0, 160),
          coverImage,
          sector,
          stage,
          city,
          protectionMode,
          problemTeaser: problemTeaser.trim().slice(0, 600),
          fundingGoalInr,
          seeking,
          pitchHash: nextPitchHash,
          updatedAt: now,
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, teaserPath);
      }

      const vaultPath = `startups/${startup.id}/vault/details`;
      try {
        await setDoc(
          doc(db, 'startups', startup.id, 'vault', 'details'),
          {
            ownerUid: currentUid,
            solutionDetails: solutionDetails.trim().slice(0, 2500),
            uniqueMoat: uniqueMoat.trim().slice(0, 1500),
            businessModel: businessModel.trim().slice(0, 1500),
            tractionMetrics: tractionMetrics.trim().slice(0, 1200),
            gtmStrategy: gtmStrategy.trim().slice(0, 1500),
            deckUrl: deckUrl.trim().slice(0, 400),
            updatedAt: now,
          },
          { merge: true }
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, vaultPath);
      }

      onNotify('success', `Updated "${title.trim()}" pitch and confidential vault.`);
      onSaved?.();
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="vp-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-startup-title"
    >
      <div className="vp-modal relative w-full max-w-2xl max-h-[92vh] flex flex-col bg-[#16161A] border border-[#F7F3EE]/12 rounded-xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#F7F3EE]/10 flex items-center justify-between gap-4 bg-[#121215]">
          <div className="min-w-0">
            <h2 id="edit-startup-title" className="text-lg font-bold text-[#F7F3EE] truncate">
              Edit Pitch &amp; Confidential Vault
            </h2>
            <p className="text-xs text-[#A19C96] truncate">
              SHA-256 origin proof stays locked · Updates live across Showcase and Dossier
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close edit modal"
            className="p-2 text-[#A19C96] hover:text-[#F7F3EE] rounded-lg hover:bg-white/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Section switcher */}
        <div className="px-6 pt-4 flex items-center gap-2 border-b border-[#F7F3EE]/8 pb-3">
          <button
            type="button"
            onClick={() => setSection('teaser')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
              section === 'teaser'
                ? 'bg-[#9E161E] text-[#F7F3EE]'
                : 'bg-[#0E0E10] text-[#A19C96] hover:text-[#F7F3EE]'
            }`}
          >
            01. Public Teaser &amp; Cover
          </button>
          <button
            type="button"
            onClick={() => setSection('vault')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
              section === 'vault'
                ? 'bg-[#9E161E] text-[#F7F3EE]'
                : 'bg-[#0E0E10] text-[#A19C96] hover:text-[#F7F3EE]'
            }`}
          >
            <Lock className="w-3 h-3" />
            02. Confidential Vault
          </button>
        </div>

        {/* Form body */}
        <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-6 space-y-4">
          {section === 'teaser' ? (
            <>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#D6D3CE] mb-1">
                    Startup name *
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    maxLength={90}
                    required
                    className="w-full px-3 py-2 text-sm rounded-lg bg-[#0E0E10] border border-white/10 text-[#F7F3EE]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#D6D3CE] mb-1">Sector *</label>
                  <select
                    value={sector}
                    onChange={(e) => setSector(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg bg-[#0E0E10] border border-white/10 text-[#F7F3EE]"
                  >
                    {INDIA_SECTORS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#D6D3CE] mb-1">
                  One-line public tagline *
                </label>
                <input
                  type="text"
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  maxLength={160}
                  required
                  className="w-full px-3 py-2 text-sm rounded-lg bg-[#0E0E10] border border-white/10 text-[#F7F3EE]"
                />
              </div>

              <div className="grid sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#D6D3CE] mb-1">India hub</label>
                  <select
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg bg-[#0E0E10] border border-white/10 text-[#F7F3EE]"
                  >
                    {INDIA_CITIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#D6D3CE] mb-1">Stage</label>
                  <select
                    value={stage}
                    onChange={(e) => setStage(e.target.value as StartupStage)}
                    className="w-full px-3 py-2 text-sm rounded-lg bg-[#0E0E10] border border-white/10 text-[#F7F3EE]"
                  >
                    {STARTUP_STAGES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#D6D3CE] mb-1">
                    Funding ask (₹ Lakhs)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={50000}
                    step={5}
                    value={fundingLakhs}
                    onChange={(e) => setFundingLakhs(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg bg-[#0E0E10] border border-white/10 text-[#F7F3EE]"
                  />
                  <p className="text-[11px] font-mono text-[#34D399] mt-1">
                    {formatFunding(fundingGoalInr, currency)}
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#D6D3CE] mb-1">
                  Public problem teaser *
                </label>
                <textarea
                  value={problemTeaser}
                  onChange={(e) => setProblemTeaser(e.target.value)}
                  rows={3}
                  maxLength={600}
                  required
                  className="w-full px-3 py-2 text-sm rounded-lg bg-[#0E0E10] border border-white/10 text-[#F7F3EE]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#D6D3CE] mb-1.5">
                  Looking for (up to 4)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {SEEKING_OPTIONS.map((item) => {
                    const active = seeking.includes(item);
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => toggleSeeking(item)}
                        className={`px-2.5 py-1 text-xs font-medium rounded-md border cursor-pointer ${
                          active
                            ? 'bg-[#9E161E]/20 border-[#B91C22] text-[#DC4A50]'
                            : 'bg-[#0E0E10] border-white/10 text-[#A19C96] hover:text-[#F7F3EE]'
                        }`}
                      >
                        {item}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Cover image picker + custom upload */}
              <div className="space-y-2.5 pt-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-medium text-[#D6D3CE]">Showcase cover image</label>
                  <div className="flex items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleCoverUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploadingCover}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold rounded-md bg-[#202026] border border-[#F7F3EE]/12 text-[#F7F3EE] hover:border-[#B91C22] cursor-pointer"
                    >
                      <Upload className="w-3 h-3 text-[#DC4A50]" />
                      {uploadingCover ? 'Optimizing…' : 'Upload custom image'}
                    </button>
                  </div>
                </div>

                {coverError && <p className="text-xs text-[#FCA5A5]">{coverError}</p>}

                {isCustomCover && (
                  <div className="flex items-center gap-3 p-2.5 rounded-lg bg-[#0E0E10] border border-[#34D399]/30">
                    <div className="w-24 aspect-[4/3] rounded overflow-hidden shrink-0">
                      <MediaImage src={coverImage} alt="Custom cover" className="w-full h-full object-cover" />
                    </div>
                    <div className="flex-1 min-w-0 text-xs">
                      <p className="font-medium text-[#34D399] inline-flex items-center gap-1">
                        <Camera className="w-3.5 h-3.5" />
                        Custom cover selected
                      </p>
                      <p className="text-[11px] text-[#A19C96]">
                        Cropped to 4:3 showcase format.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCoverImage(COVER_PRESETS[0].url)}
                      className="text-xs text-[#A19C96] hover:text-[#F7F3EE] px-2 py-1 cursor-pointer"
                    >
                      Reset
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {COVER_PRESETS.map((preset) => (
                    <button
                      key={preset.url}
                      type="button"
                      onClick={() => setCoverImage(preset.url)}
                      title={preset.label}
                      className={`aspect-[4/3] rounded-lg overflow-hidden border-2 cursor-pointer ${
                        coverImage === preset.url
                          ? 'border-[#B91C22] scale-[1.03]'
                          : 'border-transparent opacity-70 hover:opacity-100'
                      }`}
                    >
                      <MediaImage src={preset.url} alt={preset.label} className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : loadingVault ? (
            <p className="text-xs text-[#A19C96] py-8">Loading confidential vault…</p>
          ) : (
            <>
              <div className="grid sm:grid-cols-3 gap-2.5">
                {(
                  [
                    { id: 'approval_only' as const, label: 'Approval Only' },
                    { id: 'nda_approval' as const, label: 'NDA + Approval' },
                    { id: 'open' as const, label: 'Open Showcase' },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setProtectionMode(mode.id)}
                    className={`px-3 py-2 text-xs font-semibold rounded-lg border cursor-pointer ${
                      protectionMode === mode.id
                        ? 'bg-[#202026] border-[#DC4A50] text-[#F7F3EE]'
                        : 'bg-[#0E0E10] border-white/10 text-[#A19C96] hover:text-[#F7F3EE]'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-xs font-medium text-[#D6D3CE] mb-1">
                  Proprietary solution architecture *
                </label>
                <textarea
                  value={solutionDetails}
                  onChange={(e) => setSolutionDetails(e.target.value)}
                  rows={4}
                  maxLength={2500}
                  required
                  className="w-full px-3 py-2 text-sm rounded-lg bg-[#0E0E10] border border-white/10 text-[#F7F3EE]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#D6D3CE] mb-1">
                  Unique moat &amp; IP advantage
                </label>
                <textarea
                  value={uniqueMoat}
                  onChange={(e) => setUniqueMoat(e.target.value)}
                  rows={2}
                  maxLength={1500}
                  className="w-full px-3 py-2 text-sm rounded-lg bg-[#0E0E10] border border-white/10 text-[#F7F3EE]"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#D6D3CE] mb-1">
                    Business model &amp; unit economics *
                  </label>
                  <textarea
                    value={businessModel}
                    onChange={(e) => setBusinessModel(e.target.value)}
                    rows={3}
                    maxLength={1500}
                    required
                    className="w-full px-3 py-2 text-sm rounded-lg bg-[#0E0E10] border border-white/10 text-[#F7F3EE]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#D6D3CE] mb-1">
                    Current traction &amp; pilots
                  </label>
                  <textarea
                    value={tractionMetrics}
                    onChange={(e) => setTractionMetrics(e.target.value)}
                    rows={3}
                    maxLength={1200}
                    className="w-full px-3 py-2 text-sm rounded-lg bg-[#0E0E10] border border-white/10 text-[#F7F3EE]"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#D6D3CE] mb-1">
                    Go-to-market plan
                  </label>
                  <input
                    type="text"
                    value={gtmStrategy}
                    onChange={(e) => setGtmStrategy(e.target.value)}
                    maxLength={1500}
                    className="w-full px-3 py-2 text-sm rounded-lg bg-[#0E0E10] border border-white/10 text-[#F7F3EE]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#D6D3CE] mb-1">
                    External pitch deck URL
                  </label>
                  <input
                    type="url"
                    value={deckUrl}
                    onChange={(e) => setDeckUrl(e.target.value)}
                    maxLength={400}
                    placeholder="https://docsend.com/..."
                    className="w-full px-3 py-2 text-sm rounded-lg bg-[#0E0E10] border border-white/10 text-[#F7F3EE]"
                  />
                </div>
              </div>
            </>
          )}

          {/* Footer actions */}
          <div className="pt-4 border-t border-[#F7F3EE]/10 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-[#A19C96] hover:text-[#F7F3EE] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || loadingVault}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold rounded-lg bg-[#9E161E] text-[#F7F3EE] hover:bg-[#B91C22] disabled:opacity-60 cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {saving ? 'Saving changes…' : 'Save changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
