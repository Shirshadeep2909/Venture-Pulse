import React, { useMemo, useRef, useState } from 'react';
import { addDoc, collection, doc, setDoc } from 'firebase/firestore';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  Cpu,
  Lock,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { COVER_PRESETS } from '../data/seedStartups';
import {
  compressCoverImageFile,
  computeOwnershipHash,
  computePitchHash,
  DAILY_AI_LIMIT,
  detectPublicOverlap,
  formatFunding,
  getUtcToday,
  isValidHttpUrl,
  REEVAL_COOLDOWN_DAYS,
} from '../lib/utils';
import {
  INDIA_CITIES,
  INDIA_SECTORS,
  STARTUP_STAGES,
  type AiEvaluationPublic,
  type AiPrivateMemo,
  type AiUsageDoc,
  type CurrencyDisplay,
  type ProtectionMode,
  type PublicProfile,
  type StartupStage,
  type StartupTeaser,
} from '../types';
import { MediaImage } from './MediaImage';

interface SubmitIdeaViewProps {
  currentUid: string | null;
  currentProfile: PublicProfile | null;
  existingStartups: StartupTeaser[];
  aiUsage: AiUsageDoc | null;
  currency: CurrencyDisplay;
  onOpenAuth: () => void;
  onCreated: (startupId: string) => void;
  onCancel: () => void;
  onNotify: (tone: 'success' | 'info' | 'warning' | 'error', message: string) => void;
}

const SEEKING_OPTIONS = [
  'Angel Check',
  'Pre-Seed Investment',
  'Seed Lead',
  'Technical Co-Founder',
  'GTM Co-Founder',
  'Domain Advisor',
];

export function SubmitIdeaView({
  currentUid,
  currentProfile,
  existingStartups,
  aiUsage,
  currency,
  onOpenAuth,
  onCreated,
  onCancel,
  onNotify,
}: SubmitIdeaViewProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1: Public Teaser
  const [title, setTitle] = useState('');
  const [tagline, setTagline] = useState('');
  const [sector, setSector] = useState<string>(INDIA_SECTORS[0]);
  const [city, setCity] = useState<string>(currentProfile?.city || 'Bengaluru');
  const [stage, setStage] = useState<StartupStage>('MVP');
  const [fundingLakhs, setFundingLakhs] = useState<string>('75'); // ₹75 L default
  const [problemTeaser, setProblemTeaser] = useState('');
  const [coverImage, setCoverImage] = useState<string>(COVER_PRESETS[0].url);
  const [seeking, setSeeking] = useState<string[]>(['Angel Check']);

  // Step 2: Confidential IP Vault
  const [protectionMode, setProtectionMode] = useState<ProtectionMode>('approval_only');
  const [solutionDetails, setSolutionDetails] = useState('');
  const [uniqueMoat, setUniqueMoat] = useState('');
  const [businessModel, setBusinessModel] = useState('');
  const [tractionMetrics, setTractionMetrics] = useState('');
  const [gtmStrategy, setGtmStrategy] = useState('');
  const [deckUrl, setDeckUrl] = useState('');

  // Step 3: Submission state
  const coverFileRef = useRef<HTMLInputElement>(null);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [coverError, setCoverError] = useState('');
  const [busy, setBusy] = useState(false);
  const [pipelineStage, setPipelineStage] = useState('');
  const [apiError, setApiError] = useState('');

  const isCustomCover =
    Boolean(coverImage) && !COVER_PRESETS.some((preset) => preset.url === coverImage);

  async function handleCoverUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCoverError('');
    setUploadingCover(true);
    try {
      const dataUrl = await compressCoverImageFile(file);
      setCoverImage(dataUrl);
      onNotify('success', 'Custom 4:3 cover image ready.');
    } catch (err) {
      setCoverError(err instanceof Error ? err.message : 'Could not process selected image.');
    } finally {
      setUploadingCover(false);
    }
  }

  const fundingGoalInr = Math.max(0, Math.round((Number(fundingLakhs) || 0) * 100_000));

  const today = getUtcToday();
  const usedToday = aiUsage && aiUsage.windowDate === today ? aiUsage.dailyCount : 0;
  const remainingToday = Math.max(0, DAILY_AI_LIMIT - usedToday);

  const overlapMatch = useMemo(() => {
    const candidate = `${title} ${tagline} ${problemTeaser}`;
    return detectPublicOverlap(candidate, existingStartups);
  }, [title, tagline, problemTeaser, existingStartups]);

  if (!currentUid || !currentProfile) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
        <div className="bg-[#16161A] border border-white/[0.08] rounded-xl p-10 space-y-4">
          <Lock className="w-8 h-8 text-[#DC4A50] mx-auto" />
          <h1 className="text-2xl font-bold text-[#F7F3EE]">Sign in to submit your startup</h1>
          <p className="text-sm text-[#A19C96]">
            You can submit multiple ideas, lock sensitive details inside an NDA or approval-gated vault, and generate an immutable SHA-256 ownership certificate.
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="px-5 py-2.5 text-sm font-semibold rounded-lg bg-[#9E161E] text-[#F7F3EE] hover:bg-[#B91C22] cursor-pointer"
          >
            Sign in or create account
          </button>
        </div>
      </div>
    );
  }

  function toggleSeeking(item: string) {
    setSeeking((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : prev.length < 4 ? [...prev, item] : prev
    );
  }

  function validateStep1(): string | null {
    if (title.trim().length < 2) return 'Enter a startup name or codename (2+ characters).';
    if (tagline.trim().length < 5) return 'Enter a concise one-line tagline (5+ characters).';
    if (problemTeaser.trim().length < 15) return 'Describe the public problem teaser (15+ characters).';
    return null;
  }

  function validateStep2(): string | null {
    if (solutionDetails.trim().length < 15) return 'Describe your solution inside the vault (15+ characters).';
    if (businessModel.trim().length < 8) return 'Enter your business model or revenue plan.';
    if (deckUrl.trim() && !isValidHttpUrl(deckUrl)) return 'Enter a valid https:// pitch deck URL.';
    return null;
  }

  async function publishStartup(runAi: boolean) {
    setApiError('');
    const err1 = validateStep1();
    if (err1) {
      setStep(1);
      onNotify('warning', err1);
      return;
    }
    const err2 = validateStep2();
    if (err2) {
      setStep(2);
      onNotify('warning', err2);
      return;
    }

    setBusy(true);
    try {
      const now = new Date().toISOString();
      setPipelineStage('Computing immutable SHA-256 proof-of-ownership hash…');
      const originHash = await computeOwnershipHash({
        ownerUid: currentUid!,
        title,
        problemTeaser,
        solutionDetails,
        createdAt: now,
      });

      const pitchHash = await computePitchHash({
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

      let aiEvaluation: AiEvaluationPublic | undefined;
      let aiPrivateMemo: AiPrivateMemo | undefined;
      let evaluationStatus: 'ready' | 'pending_quota' = 'pending_quota';
      let aiScore = 0;
      let wasCached = false;

      if (runAi) {
        if (remainingToday <= 0) {
          setApiError(
            `You have used all ${DAILY_AI_LIMIT} free-tier AI evaluations for today. Click "Publish as Pending AI Score" below to publish now and run scoring tomorrow.`
          );
          setBusy(false);
          setPipelineStage('');
          return;
        }

        setPipelineStage('Grounding sector in live Indian market research via Gemini…');
        const resp = await fetch('/api/evaluate-startup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            uid: currentUid,
            title: title.trim(),
            tagline: tagline.trim(),
            sector,
            stage,
            city,
            problemTeaser: problemTeaser.trim(),
            solutionDetails: solutionDetails.trim(),
            uniqueMoat: uniqueMoat.trim(),
            businessModel: businessModel.trim(),
            tractionMetrics: tractionMetrics.trim(),
            fundingGoalInr,
          }),
        });

        const data = (await resp.json()) as {
          error?: string;
          cached?: boolean;
          aiEvaluation?: AiEvaluationPublic;
          aiPrivateMemo?: AiPrivateMemo;
        };

        if (!resp.ok || !data.aiEvaluation) {
          setApiError(
            data.error ||
              'AI evaluation could not finish right now. You can retry or publish now as Pending AI Score.'
          );
          setBusy(false);
          setPipelineStage('');
          return;
        }

        aiEvaluation = data.aiEvaluation;
        aiPrivateMemo = data.aiPrivateMemo;
        aiScore = aiEvaluation.overallScore;
        evaluationStatus = 'ready';
        wasCached = Boolean(data.cached);
      }

      setPipelineStage('Saving public teaser & locking confidential vault in Firestore…');
      const startupRef = doc(collection(db, 'startups'));
      const startupId = startupRef.id;

      const suggestedMilestones = aiPrivateMemo?.suggestedMilestones ?? [
        'Validate core problem with 15 Indian target customers',
        'Complete functional MVP and onboarding flow',
        'Close first 3 pilot LOIs or paid beta users',
      ];

      const teaserDoc: Record<string, unknown> = {
        ownerUid: currentUid,
        ownerName: currentProfile!.displayName,
        ownerRole: currentProfile!.role,
        title: title.trim().slice(0, 90),
        tagline: tagline.trim().slice(0, 160),
        coverImage,
        sector,
        stage,
        city,
        region: 'India',
        protectionMode,
        problemTeaser: problemTeaser.trim().slice(0, 600),
        fundingGoalInr,
        seeking,
        bookmarkCount: 0,
        milestoneProgress: 0,
        milestonesCompleted: 0,
        milestonesTotal: suggestedMilestones.length,
        evaluationStatus,
        aiScore,
        scoreHistory:
          evaluationStatus === 'ready'
            ? [{ score: aiScore, evaluatedAt: now, note: 'Initial submission' }]
            : [],
        pitchHash,
        originHash,
        createdAt: now,
        updatedAt: now,
      };
      if (aiEvaluation) {
        teaserDoc.aiEvaluation = aiEvaluation;
        teaserDoc.lastEvaluatedAt = now;
      }

      try {
        await setDoc(startupRef, teaserDoc);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `startups/${startupId}`);
      }

      // Separate strictly-locked confidential vault document
      const vaultDoc: Record<string, unknown> = {
        ownerUid: currentUid,
        solutionDetails: solutionDetails.trim().slice(0, 2500),
        uniqueMoat: uniqueMoat.trim().slice(0, 1500),
        businessModel: businessModel.trim().slice(0, 1500),
        tractionMetrics: tractionMetrics.trim().slice(0, 1200),
        gtmStrategy: gtmStrategy.trim().slice(0, 1500),
        deckUrl: deckUrl.trim().slice(0, 400),
        updatedAt: now,
      };
      if (aiPrivateMemo) {
        vaultDoc.aiPrivateMemo = aiPrivateMemo;
      }

      try {
        await setDoc(doc(db, 'startups', startupId, 'vault', 'details'), vaultDoc);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `startups/${startupId}/vault/details`);
      }

      // Seed initial milestones
      for (const mTitle of suggestedMilestones) {
        try {
          await addDoc(collection(db, 'startups', startupId, 'milestones'), {
            ownerUid: currentUid,
            title: mTitle.slice(0, 120),
            targetDate: 'Next 60 days',
            status: 'planned',
            note: aiPrivateMemo ? 'Suggested from AI market analysis' : '',
            createdAt: now,
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `startups/${startupId}/milestones`);
        }
      }

      // Record free-tier AI usage & 7-day startup cooldown in Firestore
      if (runAi && evaluationStatus === 'ready') {
        const nextEligible = new Date(
          Date.now() + REEVAL_COOLDOWN_DAYS * 86_400_000
        ).toISOString();
        const prevCooldowns = aiUsage?.startupCooldowns ?? {};
        try {
          await setDoc(doc(db, 'aiUsage', currentUid!), {
            uid: currentUid,
            windowDate: today,
            dailyCount: wasCached ? usedToday : usedToday + 1,
            totalEvaluations: (aiUsage?.totalEvaluations ?? 0) + (wasCached ? 0 : 1),
            lastEvaluatedAt: now,
            startupCooldowns: {
              ...prevCooldowns,
              [startupId]: nextEligible,
            },
          });
        } catch (err) {
          console.warn('Could not sync aiUsage doc:', err);
        }
      }

      onNotify(
        'success',
        evaluationStatus === 'ready'
          ? `${title.trim()} published with AI score ${aiScore}/100${wasCached ? ' (cached — 0 quota used)' : ''}!`
          : `${title.trim()} published as Pending AI Evaluation.`
      );
      onCreated(startupId);
    } finally {
      setBusy(false);
      setPipelineStage('');
    }
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 pb-20 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1.5 text-xs text-[#A19C96] hover:text-[#F7F3EE] mb-3 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back
          </button>
          <h1 className="text-3xl font-bold text-[#F7F3EE]">Submit a Startup Idea</h1>
          <p className="text-sm text-[#A19C96] mt-1">
            Public teasers drive discovery; proprietary details stay inside your locked vault.
          </p>
        </div>

        <div className="text-right text-xs">
          <p className="text-[#A19C96]">Free-tier AI quota today</p>
          <p className="font-mono tabular-nums font-semibold text-[#DC4A50]">
            {remainingToday} of {DAILY_AI_LIMIT} remaining
          </p>
        </div>
      </div>

      {/* Step Indicator */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { num: 1 as const, label: '01. Public Teaser' },
          { num: 2 as const, label: '02. Confidential Vault' },
          { num: 3 as const, label: '03. Verify & Rate' },
        ].map((item) => (
          <button
            key={item.num}
            type="button"
            disabled={busy}
            onClick={() => setStep(item.num)}
            className={`py-2.5 px-3 text-xs font-semibold rounded-lg border text-left transition-colors cursor-pointer ${
              step === item.num
                ? 'bg-[#16161A] border-[#B91C22] text-[#F7F3EE]'
                : step > item.num
                  ? 'bg-[#16161A]/60 border-[#34D399]/40 text-[#34D399]'
                  : 'bg-[#0E0E10] border-white/[0.08] text-[#A19C96]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="bg-[#16161A] border border-white/[0.08] rounded-xl p-6 sm:p-7 space-y-5">
        {step === 1 && (
          <>
            <div>
              <h2 className="text-lg font-bold text-[#F7F3EE]">Public Showcase Teaser</h2>
              <p className="text-xs text-[#A19C96] mt-0.5">
                Visible to all VenturePulse visitors. Avoid pasting secret formulas or proprietary algorithms here.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#D6D3CE] mb-1">
                  Startup name or codename *
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={90}
                  placeholder="e.g. BharatGrid Storage"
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
                placeholder="e.g. Solar-buffered LFP backup micro-grids for Tier-2 cold-storage warehouses."
                className="w-full px-3 py-2 text-sm rounded-lg bg-[#0E0E10] border border-white/10 text-[#F7F3EE]"
              />
            </div>

            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#D6D3CE] mb-1">India hub *</label>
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
                <label className="block text-xs font-medium text-[#D6D3CE] mb-1">Stage *</label>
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
                  Displays as {formatFunding(fundingGoalInr, currency)} (0 = Bootstrapped)
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#D6D3CE] mb-1">
                High-level problem statement (public) *
              </label>
              <textarea
                value={problemTeaser}
                onChange={(e) => setProblemTeaser(e.target.value)}
                rows={3}
                maxLength={600}
                placeholder="Summarize the market pain point and why it matters in India right now."
                className="w-full px-3 py-2 text-sm rounded-lg bg-[#0E0E10] border border-white/10 text-[#F7F3EE]"
              />
              <p className="text-[11px] text-[#78716C] text-right font-mono tabular-nums">
                {problemTeaser.length}/600
              </p>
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
                      className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#9E161E]/15 border-[#B91C22] text-[#DC4A50]'
                          : 'bg-[#0E0E10] border-white/10 text-[#A19C96] hover:text-[#F7F3EE]'
                      }`}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-medium text-[#D6D3CE]">
                  Showcase cover image
                </label>
                <div className="flex items-center gap-2">
                  <input
                    ref={coverFileRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleCoverUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingCover}
                    onClick={() => coverFileRef.current?.click()}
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
                    <MediaImage src={coverImage} alt="Custom cover preview" className="w-full h-full object-cover" />
                  </div>
                  <div className="flex-1 min-w-0 text-xs">
                    <p className="font-medium text-[#34D399] inline-flex items-center gap-1">
                      <Camera className="w-3.5 h-3.5" />
                      Custom cover image uploaded
                    </p>
                    <p className="text-[11px] text-[#A19C96]">
                      Automatically cropped to 4:3 showcase format.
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

              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                {COVER_PRESETS.map((preset) => (
                  <button
                    key={preset.url}
                    type="button"
                    onClick={() => setCoverImage(preset.url)}
                    title={preset.label}
                    className={`aspect-[4/3] rounded-lg overflow-hidden border-2 transition-[transform,border-color,opacity] duration-150 cursor-pointer ${
                      coverImage === preset.url
                        ? 'border-[#B91C22] scale-[1.03]'
                        : 'border-transparent opacity-70 hover:opacity-100'
                    }`}
                  >
                    <MediaImage
                      src={preset.url}
                      alt={preset.label}
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            </div>

            <div className="flex justify-end pt-3 border-t border-white/[0.08]">
              <button
                type="button"
                onClick={() => {
                  const err = validateStep1();
                  if (err) onNotify('warning', err);
                  else setStep(2);
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-lg bg-[#9E161E] text-[#F7F3EE] hover:bg-[#B91C22] cursor-pointer"
              >
                Next: Confidential Vault
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <div>
              <h2 className="text-lg font-bold text-[#F7F3EE]">Confidential Pitch Vault</h2>
              <p className="text-xs text-[#A19C96] mt-0.5">
                Stored in an isolated Firestore subcollection blocked from unauthorized browsers unless set to Open.
              </p>
            </div>

            {/* 3-Tier Vault Mode Selector */}
            <div className="grid sm:grid-cols-3 gap-3">
              {(
                [
                  {
                    id: 'approval_only' as const,
                    title: 'Approval Only',
                    tag: 'Recommended',
                    desc: 'Vault is locked until you approve each requester. No mandatory NDA friction for busy VCs.',
                  },
                  {
                    id: 'nda_approval' as const,
                    title: 'NDA + Approval',
                    tag: 'Strict IP',
                    desc: 'Requires signed digital Mutual NDA + your explicit approval. Best for DeepTech & hardware.',
                  },
                  {
                    id: 'open' as const,
                    title: 'Open Showcase',
                    tag: 'Max Reach',
                    desc: 'Full pitch visible publicly for fastest community feedback and co-founder discovery.',
                  },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setProtectionMode(m.id)}
                  className={`p-3.5 rounded-lg border text-left transition-colors cursor-pointer space-y-1 ${
                    protectionMode === m.id
                      ? 'bg-[#202026] border-[#A78BFA] text-[#F7F3EE]'
                      : 'bg-[#0E0E10] border-white/10 text-[#A19C96] hover:text-[#F7F3EE]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#F7F3EE]">{m.title}</span>
                    <span className="text-[10px] font-mono text-[#DC4A50]">{m.tag}</span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-[#A19C96]">{m.desc}</p>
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
                placeholder="How does your product work under the hood?"
                className="w-full px-3 py-2 text-sm rounded-lg bg-[#0E0E10] border border-white/10 text-[#F7F3EE]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#D6D3CE] mb-1">
                Unique moat / IP / unfair advantage
              </label>
              <textarea
                value={uniqueMoat}
                onChange={(e) => setUniqueMoat(e.target.value)}
                rows={2}
                maxLength={1500}
                placeholder="Proprietary datasets, filed patents, exclusive distribution partnerships, domain pedigree…"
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
                  placeholder="Pricing in ₹, margins, distribution fees, subscription cadence…"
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
                  placeholder="Waitlist, pilot LOIs, MRR in ₹, active users, lab benchmarks…"
                  className="w-full px-3 py-2 text-sm rounded-lg bg-[#0E0E10] border border-white/10 text-[#F7F3EE]"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#D6D3CE] mb-1">
                  Go-to-market plan (India)
                </label>
                <input
                  type="text"
                  value={gtmStrategy}
                  onChange={(e) => setGtmStrategy(e.target.value)}
                  maxLength={1500}
                  placeholder="First wedge city, channel, or anchor partners"
                  className="w-full px-3 py-2 text-sm rounded-lg bg-[#0E0E10] border border-white/10 text-[#F7F3EE]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#D6D3CE] mb-1">
                  External pitch deck URL (optional)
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

            <div className="flex items-center justify-between pt-3 border-t border-white/[0.08]">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#A19C96] hover:text-[#F7F3EE] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back
              </button>
              <button
                type="button"
                onClick={() => {
                  const err = validateStep2();
                  if (err) onNotify('warning', err);
                  else setStep(3);
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-lg bg-[#9E161E] text-[#F7F3EE] hover:bg-[#B91C22] cursor-pointer"
              >
                Next: Verify &amp; Rate
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <div>
              <h2 className="text-lg font-bold text-[#F7F3EE]">Review, IP Check &amp; AI Evaluation</h2>
              <p className="text-xs text-[#A19C96] mt-0.5">
                Your submission receives an immutable SHA-256 prior-art timestamp in Firestore.
              </p>
            </div>

            <div className="bg-[#0E0E10] border border-white/[0.08] rounded-lg p-4 space-y-2 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-[#F7F3EE] text-base">{title}</span>
                <span className="font-mono text-xs text-[#34D399]">
                  {formatFunding(fundingGoalInr, currency)}
                </span>
              </div>
              <p className="text-xs text-[#A19C96]">
                {sector} · {city}, India · {stage} ·{' '}
                {protectionMode === 'nda_approval'
                  ? 'NDA + Approval Vault'
                  : protectionMode === 'approval_only'
                    ? 'Approval-Only Vault'
                    : 'Open Showcase'}
              </p>
              <p className="text-xs text-[#D6D3CE] pt-1">{tagline}</p>
            </div>

            {/* Public overlap screening */}
            {overlapMatch ? (
              <div className="flex items-start gap-3 p-4 rounded-lg bg-[#FBBF24]/10 border border-[#FBBF24]/30 text-xs text-[#FDE68A]">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#FBBF24]" />
                <div className="space-y-1">
                  <p className="font-semibold">
                    Possible conceptual overlap ({overlapMatch.similarity}%) with public teaser &ldquo;
                    {overlapMatch.startup.title}&rdquo;
                  </p>
                  <p className="text-[#D6D3CE]">
                    This screen checks public teasers only (never private vaults). Highlight your unique differentiation before publishing so investors immediately see what sets your startup apart.
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2.5 p-3.5 rounded-lg bg-[#34D399]/10 border border-[#34D399]/25 text-xs text-[#6EE7B7]">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>No high-overlap duplicate detected against existing public teasers.</span>
              </div>
            )}

            {/* Free-tier quota explanation */}
            <div className="p-4 rounded-lg bg-[#10151E] border border-white/[0.08] text-xs text-[#A19C96] space-y-1.5">
              <div className="flex items-center justify-between text-[#F7F3EE] font-medium">
                <span className="inline-flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5 text-[#DC4A50]" />
                  Live India-Grounded AI Evaluation (Free Tier)
                </span>
                <span className="font-mono tabular-nums text-[#DC4A50]">
                  {remainingToday}/{DAILY_AI_LIMIT} left today
                </span>
              </div>
              <p>
                Only sanitized sector keywords are used for live web search—never your confidential vault solution. Re-evaluations have a {REEVAL_COOLDOWN_DAYS}-day cooldown per startup and identical pitches are cached to preserve free quota.
              </p>
            </div>

            {busy && pipelineStage && (
              <div className="flex items-center gap-3 p-4 rounded-lg bg-[#9E161E]/10 border border-[#B91C22]/30 text-xs text-[#E0F2FE]">
                <div className="w-4 h-4 border-2 border-[#B91C22] border-t-transparent rounded-full vp-spinner shrink-0" />
                <span>{pipelineStage}</span>
              </div>
            )}

            {apiError && (
              <div className="p-4 rounded-lg bg-[#F87171]/10 border border-[#F87171]/30 text-xs text-[#FCA5A5]">
                {apiError}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/[0.08]">
              <button
                type="button"
                disabled={busy}
                onClick={() => setStep(2)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#A19C96] hover:text-[#F7F3EE] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back
              </button>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void publishStartup(false)}
                  className="px-4 py-2.5 text-xs font-semibold rounded-lg bg-[#202026] text-[#F7F3EE] hover:bg-[#2A2A32] transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  Publish (Pending AI Score)
                </button>
                <button
                  type="button"
                  disabled={busy || remainingToday <= 0}
                  onClick={() => void publishStartup(true)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-lg bg-[#9E161E] text-[#F7F3EE] hover:bg-[#B91C22] transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {busy ? 'Evaluating…' : 'Publish & Run AI Rating'}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
