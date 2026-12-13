import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  setDoc,
} from 'firebase/firestore';
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileSignature,
  Lock,
  MessageSquare,
  Pencil,
  Share2,
  ShieldCheck,
  Star,
  Trash2,
  Unlock,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { getSeedBundle } from '../data/seedStartups';
import {
  formatFunding,
  formatShortDate,
  getMutualNdaText,
  protectionLabel,
  scoreToneClass,
  sha256Hex,
} from '../lib/utils';
import type {
  AccessGrant,
  CurrencyDisplay,
  FeedbackItem,
  Milestone,
  PublicProfile,
  StartupTeaser,
  StartupVault,
  UserRole,
} from '../types';
import { MediaImage } from './MediaImage';
import type { ProfileLookupRequest } from './PublicProfileModal';
import { ScoreRing } from './ScoreRing';

gsap.registerPlugin(ScrollTrigger);

interface DossierViewProps {
  startup: StartupTeaser;
  currency: CurrencyDisplay;
  onCurrencyChange: (c: CurrencyDisplay) => void;
  currentUid: string | null;
  currentProfile: PublicProfile | null;
  isBookmarked: boolean;
  onToggleBookmark: (startup: StartupTeaser) => void;
  onBack: () => void;
  onOpenAuth: () => void;
  onStartMessage: (startup: StartupTeaser) => void;
  onOpenCertificate: (startup: StartupTeaser) => void;
  onEditStartup?: (startup: StartupTeaser) => void;
  onInspectProfile: (req: ProfileLookupRequest) => void;
  onNotify: (tone: 'success' | 'info' | 'warning' | 'error', message: string) => void;
}

export function DossierView({
  startup,
  currency,
  onCurrencyChange,
  currentUid,
  currentProfile,
  isBookmarked,
  onToggleBookmark,
  onBack,
  onOpenAuth,
  onStartMessage,
  onOpenCertificate,
  onEditStartup,
  onInspectProfile,
  onNotify,
}: DossierViewProps) {
  const dossierRef = useRef<HTMLDivElement>(null);
  const heroCoverRef = useRef<HTMLDivElement>(null);
  const isOwner = Boolean(currentUid && currentUid === startup.ownerUid);
  const isSeeded = Boolean(startup.isSeeded);
  const seedBundle = isSeeded ? getSeedBundle(startup.id) : undefined;

  const [chartType, setChartType] = useState<'radar' | 'bar'>('radar');
  const [vault, setVault] = useState<StartupVault | null>(null);
  const [vaultLoading, setVaultLoading] = useState(false);
  const [myGrant, setMyGrant] = useState<AccessGrant | null>(null);
  const [milestones, setMilestones] = useState<Milestone[]>(seedBundle?.milestones ?? []);
  const [feedback, setFeedback] = useState<FeedbackItem[]>(seedBundle?.feedback ?? []);

  // Demo-only local unlock state for seeded startups
  const [seedRequestSubmitted, setSeedRequestSubmitted] = useState(false);

  // Access request modal state
  const [requestOpen, setRequestOpen] = useState(false);
  const [intentNote, setIntentNote] = useState('');
  const [ndaSignature, setNdaSignature] = useState('');
  const [ndaAgreed, setNdaAgreed] = useState(false);
  const [submittingGrant, setSubmittingGrant] = useState(false);

  // Feedback form state
  const [fbRating, setFbRating] = useState(4);
  const [fbCategory, setFbCategory] = useState<FeedbackItem['category']>('Market');
  const [fbComment, setFbComment] = useState('');
  const [submittingFb, setSubmittingFb] = useState(false);

  // GSAP ScrollTrigger entrance & section reveals
  useEffect(() => {
    if (!dossierRef.current) return;
    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const ctx = gsap.context(() => {
        if (heroCoverRef.current) {
          gsap.fromTo(
            heroCoverRef.current,
            { clipPath: 'inset(0 0 10% 0)', scale: 1.03 },
            {
              clipPath: 'inset(0 0 0% 0)',
              scale: 1,
              duration: 0.55,
              ease: 'power3.out',
              clearProps: 'transform,clipPath',
            }
          );
        }

        const sections = gsap.utils.toArray<HTMLElement>('[data-dossier-section]');
        if (sections.length > 0) {
          gsap.set(sections, { y: 14, scale: 0.985, opacity: 0 });
          ScrollTrigger.batch(sections, {
            start: 'top 90%',
            once: true,
            onEnter: (batch) => {
              gsap.to(batch, {
                y: 0,
                scale: 1,
                opacity: 1,
                duration: 0.44,
                stagger: 0.05,
                ease: 'power3.out',
                clearProps: 'transform,opacity',
              });
            },
          });
        }
      }, dossierRef);
      return () => ctx.revert();
    });
    return () => mm.revert();
  }, [startup.id]);

  // Subscribe to milestones & feedback for live Firestore startups
  useEffect(() => {
    if (isSeeded) {
      setMilestones(seedBundle?.milestones ?? []);
      setFeedback(seedBundle?.feedback ?? []);
      return;
    }

    const mPath = `startups/${startup.id}/milestones`;
    const unsubM = onSnapshot(
      query(collection(db, mPath), orderBy('createdAt', 'asc')),
      (snap) => {
        setMilestones(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Milestone, 'id'>) })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, mPath)
    );

    const fPath = `startups/${startup.id}/feedback`;
    const unsubF = onSnapshot(
      query(collection(db, fPath), orderBy('createdAt', 'desc')),
      (snap) => {
        setFeedback(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FeedbackItem, 'id'>) })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, fPath)
    );

    return () => {
      unsubM();
      unsubF();
    };
  }, [startup.id, isSeeded, seedBundle]);

  // Listen to viewer's own access grant on protected live startups
  useEffect(() => {
    if (isSeeded || !currentUid || isOwner || startup.protectionMode === 'open') {
      setMyGrant(null);
      return;
    }

    const gPath = `startups/${startup.id}/accessGrants/${currentUid}`;
    const unsub = onSnapshot(
      doc(db, 'startups', startup.id, 'accessGrants', currentUid),
      (snap) => {
        if (snap.exists()) {
          setMyGrant({ id: snap.id, ...(snap.data() as Omit<AccessGrant, 'id'>) });
        } else {
          setMyGrant(null);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, gPath)
    );

    return () => unsub();
  }, [startup.id, startup.protectionMode, currentUid, isOwner, isSeeded]);

  const canReadVault =
    startup.protectionMode === 'open' || isOwner || myGrant?.status === 'approved';

  // Fetch confidential vault ONLY when permitted by Firestore rules
  useEffect(() => {
    if (isSeeded) {
      setVault(canReadVault ? (seedBundle?.vault ?? null) : null);
      return;
    }
    if (!canReadVault) {
      setVault(null);
      return;
    }

    let cancelled = false;
    async function loadVault() {
      setVaultLoading(true);
      const vPath = `startups/${startup.id}/vault/details`;
      try {
        const snap = await getDoc(doc(db, 'startups', startup.id, 'vault', 'details'));
        if (!cancelled) {
          setVault(snap.exists() ? (snap.data() as StartupVault) : null);
        }
        // Record audit log for non-owner viewing protected vault
        if (
          !cancelled &&
          snap.exists() &&
          currentUid &&
          !isOwner &&
          startup.protectionMode !== 'open'
        ) {
          const logKey = `vp_viewed_${startup.id}_${currentUid}`;
          if (!sessionStorage.getItem(logKey)) {
            sessionStorage.setItem(logKey, '1');
            await addDoc(collection(db, 'startups', startup.id, 'accessLogs'), {
              startupId: startup.id,
              ownerUid: startup.ownerUid,
              actorUid: currentUid,
              actorName: currentProfile?.displayName || 'Approved Viewer',
              actorRole: currentProfile?.role || 'investor',
              action: 'vault_viewed',
              detail: 'Opened watermarked confidential vault.',
              createdAt: new Date().toISOString(),
            });
          }
        }
      } catch (err) {
        if (!cancelled) {
          console.error('Vault access check failed:', err);
          setVault(null);
        }
      } finally {
        if (!cancelled) setVaultLoading(false);
      }
    }
    void loadVault();
    return () => {
      cancelled = true;
    };
  }, [startup.id, startup.ownerUid, startup.protectionMode, canReadVault, isSeeded, seedBundle, currentUid, isOwner, currentProfile]);

  async function handleSubmitAccessRequest(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUid || !currentProfile) {
      onOpenAuth();
      return;
    }
    if (intentNote.trim().length < 5) {
      onNotify('warning', 'Briefly describe why you want to inspect the confidential vault.');
      return;
    }

    const requiresNda = startup.protectionMode === 'nda_approval';
    if (requiresNda && (!ndaAgreed || ndaSignature.trim().length < 2)) {
      onNotify('warning', 'Please review the Mutual NDA, check agreement, and enter your full legal signature.');
      return;
    }

    if (isSeeded) {
      setSeedRequestSubmitted(true);
      setRequestOpen(false);
      onNotify(
        'info',
        'Demo showcase request simulated. Submit or browse a live founder pitch to test end-to-end Firestore approval.'
      );
      return;
    }

    setSubmittingGrant(true);
    try {
      const now = new Date().toISOString();
      const ndaText = getMutualNdaText(startup.title, startup.ownerName);
      const ndaTermsHash = requiresNda ? await sha256Hex(ndaText) : '';

      const grantPath = `startups/${startup.id}/accessGrants/${currentUid}`;
      try {
        await setDoc(doc(db, 'startups', startup.id, 'accessGrants', currentUid), {
          startupId: startup.id,
          startupTitle: startup.title,
          ownerUid: startup.ownerUid,
          requesterUid: currentUid,
          requesterName: currentProfile.displayName,
          requesterRole: currentProfile.role,
          requesterOrg: currentProfile.organization || '',
          requesterLinkedin: currentProfile.linkedinUrl || '',
          requesterCity: currentProfile.city || 'India',
          verificationStatus: currentProfile.verificationStatus || 'unverified',
          intentNote: intentNote.trim().slice(0, 500),
          ndaSigned: requiresNda,
          ndaSignature: requiresNda ? ndaSignature.trim().slice(0, 100) : '',
          ndaTermsHash,
          status: 'pending',
          createdAt: now,
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, grantPath);
      }

      const logPath = `startups/${startup.id}/accessLogs`;
      try {
        await addDoc(collection(db, logPath), {
          startupId: startup.id,
          ownerUid: startup.ownerUid,
          actorUid: currentUid,
          actorName: currentProfile.displayName,
          actorRole: currentProfile.role,
          action: requiresNda ? 'nda_signed' : 'access_requested',
          detail: requiresNda
            ? `Signed digital Mutual NDA (${ndaSignature.trim().slice(0, 40)}) and requested vault access.`
            : 'Requested approval-only vault access.',
          createdAt: now,
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, logPath);
      }

      setRequestOpen(false);
      setIntentNote('');
      setNdaSignature('');
      setNdaAgreed(false);
      onNotify('success', 'Vault access request sent. The founder will review and approve from their dashboard.');
    } finally {
      setSubmittingGrant(false);
    }
  }

  async function handleSubmitFeedback(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUid || !currentProfile) {
      onOpenAuth();
      return;
    }
    if (fbComment.trim().length < 5) {
      onNotify('warning', 'Write at least a brief evaluation note (5+ chars).');
      return;
    }

    if (isSeeded) {
      const localItem: FeedbackItem = {
        id: `local_${Date.now()}`,
        authorUid: currentUid,
        authorName: currentProfile.displayName,
        authorRole: currentProfile.role,
        authorOrg: currentProfile.organization,
        rating: fbRating,
        category: fbCategory,
        comment: fbComment.trim().slice(0, 1000),
        createdAt: new Date().toISOString(),
      };
      setFeedback((prev) => [localItem, ...prev]);
      setFbComment('');
      onNotify('success', 'Evaluation posted to this showcase preview.');
      return;
    }

    setSubmittingFb(true);
    const fPath = `startups/${startup.id}/feedback`;
    try {
      await addDoc(collection(db, fPath), {
        authorUid: currentUid,
        authorName: currentProfile.displayName,
        authorRole: currentProfile.role,
        authorOrg: currentProfile.organization || '',
        rating: fbRating,
        category: fbCategory,
        comment: fbComment.trim().slice(0, 1000),
        createdAt: new Date().toISOString(),
      });
      setFbComment('');
      onNotify('success', 'Feedback published.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, fPath);
    } finally {
      setSubmittingFb(false);
    }
  }

  async function handleDeleteFeedback(item: FeedbackItem) {
    if (isSeeded) {
      setFeedback((prev) => prev.filter((f) => f.id !== item.id));
      return;
    }
    const path = `startups/${startup.id}/feedback/${item.id}`;
    try {
      await deleteDoc(doc(db, 'startups', startup.id, 'feedback', item.id));
      onNotify('info', 'Feedback removed.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  }

  const aiEval = startup.aiEvaluation;
  const chartData = (aiEval?.factors ?? []).map((f) => ({
    subject: f.name.replace('Opportunity', 'Opp.').replace('Feasibility', 'Feas.').replace('Clarity', ''),
    fullName: f.name,
    score: f.score,
  }));

  const showWatermark = !isOwner && startup.protectionMode !== 'open' && Boolean(vault);
  const watermarkLabel = `${currentProfile?.displayName || 'Authorized Viewer'} · ${
    currentUid ? currentUid.slice(0, 6) : 'VP'
  } · ${new Date().toISOString().slice(0, 10)}`;

  const tone = scoreToneClass(startup.aiScore);

  async function handleCopyShareLink() {
    const url = `${window.location.origin}/startup/${encodeURIComponent(startup.id)}`;
    try {
      await navigator.clipboard.writeText(url);
      onNotify('success', 'Shareable startup link copied.');
    } catch {
      onNotify('info', `Share link: ${url}`);
    }
  }

  return (
    <div ref={dossierRef} className="max-w-[1160px] mx-auto px-4 sm:px-6 py-8 pb-20 space-y-10">
      {/* Top breadcrumb + actions */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#A19C96] hover:text-[#F7F3EE] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Showcase
        </button>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-[#16161A] border border-white/[0.08] rounded-lg">
            <button
              type="button"
              onClick={() => onCurrencyChange('INR')}
              className={`px-2.5 py-1 text-xs font-mono rounded-md cursor-pointer ${
                currency === 'INR' ? 'bg-[#202026] text-[#DC4A50]' : 'text-[#A19C96]'
              }`}
            >
              ₹
            </button>
            <button
              type="button"
              onClick={() => onCurrencyChange('USD')}
              className={`px-2.5 py-1 text-xs font-mono rounded-md cursor-pointer ${
                currency === 'USD' ? 'bg-[#202026] text-[#DC4A50]' : 'text-[#A19C96]'
              }`}
            >
              $
            </button>
          </div>

          <button
            type="button"
            onClick={() => onToggleBookmark(startup)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
              isBookmarked
                ? 'bg-[#34D399]/10 border-[#34D399]/40 text-[#34D399]'
                : 'bg-[#16161A] border-white/10 text-[#F7F3EE] hover:bg-[#202026]'
            }`}
          >
            {isBookmarked ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
            {isBookmarked ? 'Saved' : 'Save'} ({startup.bookmarkCount || 0})
          </button>

          <button
            type="button"
            onClick={() => void handleCopyShareLink()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-[#16161A] border border-white/10 text-[#D6D3CE] hover:text-[#F7F3EE] hover:bg-[#202026] transition-colors cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5" />
            Share
          </button>

          {isOwner && !isSeeded && onEditStartup && (
            <button
              type="button"
              onClick={() => onEditStartup(startup)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#202026] border border-white/15 text-[#F7F3EE] hover:bg-[#2A2A32] transition-colors cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5 text-[#DC4A50]" />
              Edit Pitch &amp; Vault
            </button>
          )}

          {!isOwner && (
            <button
              type="button"
              onClick={() => onStartMessage(startup)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#9E161E] text-[#F7F3EE] hover:bg-[#B91C22] transition-colors cursor-pointer"
            >
              <MessageSquare className="w-4 h-4" />
              Message Founder
            </button>
          )}
        </div>
      </div>

      {/* Hero Header */}
      <div className="grid lg:grid-cols-12 gap-8 items-stretch">
        <div
          ref={heroCoverRef}
          className="lg:col-span-5 rounded-xl overflow-hidden border border-white/10 bg-[#16161A] min-h-[250px]"
        >
          <MediaImage
            src={startup.coverImage}
            alt={startup.title}
            fallbackTitle={startup.title}
            className="w-full h-full object-cover"
          />
        </div>

        <div className="lg:col-span-7 flex flex-col justify-between space-y-5">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#B0ABA4]">
              <span>{startup.sector}</span>
              <span aria-hidden="true">·</span>
              <span>{startup.city}, India</span>
              <span aria-hidden="true">·</span>
              <span>{startup.stage}</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#A78BFA]">{protectionLabel(startup.protectionMode)}</span>
            </div>

            <h1 className="text-3xl sm:text-4xl font-bold tracking-[-0.025em] text-[#F7F3EE] leading-[1.12]">
              {startup.title}
            </h1>
            <p className="text-[15.5px] sm:text-base text-[#DEDAD4] leading-[1.6]">{startup.tagline}</p>
            <p className="text-xs font-medium text-[#A8A29C]">
              Founded by{' '}
              <button
                type="button"
                onClick={() =>
                  onInspectProfile({
                    uid: startup.ownerUid,
                    fallbackName: startup.ownerName,
                    fallbackRole: (startup.ownerRole as UserRole) || 'founder',
                    fallbackCity: startup.city,
                    isSeeded,
                  })
                }
                className="font-semibold text-[#F7F3EE] hover:text-[#DC4A50] hover:underline cursor-pointer"
              >
                {startup.ownerName}
              </button>{' '}
              · Timestamped{' '}
              <span className="font-mono tabular-nums">{formatShortDate(startup.createdAt)}</span>
              {isSeeded ? ' · Curated India showcase sample' : ''}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-4 pt-4 border-t border-white/[0.08]">
            <div>
              <p className="text-xs font-medium text-[#B0ABA4]">Funding target</p>
              <p className="font-mono tabular-nums text-xl sm:text-[22px] font-semibold tracking-tight text-[#F7F3EE] mt-1">
                {formatFunding(startup.fundingGoalInr, currency)}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-[#B0ABA4]">AI potential rating</p>
              <p className={`font-mono tabular-nums text-xl sm:text-[22px] font-semibold tracking-tight mt-1 ${tone.text}`}>
                {startup.evaluationStatus === 'pending_quota' ? 'Pending' : `${startup.aiScore} / 100`}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-[#B0ABA4]">Roadmap shipped</p>
              <p className="font-mono tabular-nums text-xl sm:text-[22px] font-semibold tracking-tight text-[#34D399] mt-1">
                {startup.milestoneProgress ?? 0}%
              </p>
            </div>
          </div>

          {/* Public teaser problem */}
          <div className="pt-4 border-t border-white/[0.08] space-y-1.5">
            <h2 className="text-xs font-semibold text-[#A19C96]">Public problem teaser</h2>
            <p className="text-sm text-[#D6D3CE] leading-relaxed">{startup.problemTeaser}</p>
          </div>

          {/* Immutable SHA-256 prior-art bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-[#10151E] border border-white/[0.07] text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <ShieldCheck className="w-4 h-4 text-[#34D399] shrink-0" />
              <span className="text-[#A19C96] shrink-0">SHA-256 proof:</span>
              <span className="font-mono text-[11px] text-[#D6D3CE] truncate">
                {startup.originHash.slice(0, 22)}…{startup.originHash.slice(-6)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onOpenCertificate(startup)}
              className="inline-flex items-center gap-1 text-[#DC4A50] hover:underline whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Certificate
            </button>
          </div>
        </div>
      </div>

      {/* AI Predictive Market Evaluation */}
      <section
        data-dossier-section
        className="bg-[#16161A] border border-white/[0.08] rounded-xl p-6 sm:p-7 space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/[0.08] pb-5">
          <div className="flex items-center gap-4">
            <ScoreRing
              score={startup.aiScore}
              size={78}
              stroke={5}
              pending={startup.evaluationStatus === 'pending_quota'}
            />
            <div>
              <h2 className="text-xl font-bold text-[#F7F3EE]">AI Predictive Market Evaluation</h2>
              <p className="text-sm text-[#A19C96] mt-0.5">
                {startup.evaluationStatus === 'pending_quota'
                  ? 'Awaiting free-tier AI evaluation slot.'
                  : `${aiEval?.verdict || tone.label} · Evaluated ${formatShortDate(aiEval?.evaluatedAt)}`}
              </p>
            </div>
          </div>

          {aiEval && (
            <div className="flex items-center gap-1 p-1 bg-[#0E0E10] rounded-lg self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setChartType('radar')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                  chartType === 'radar' ? 'bg-[#202026] text-[#F7F3EE]' : 'text-[#A19C96]'
                }`}
              >
                Radar
              </button>
              <button
                type="button"
                onClick={() => setChartType('bar')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                  chartType === 'bar' ? 'bg-[#202026] text-[#F7F3EE]' : 'text-[#A19C96]'
                }`}
              >
                Bar
              </button>
            </div>
          )}
        </div>

        {aiEval ? (
          <>
            <div className="grid lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-5 h-[270px]">
                <ResponsiveContainer width="100%" height="100%">
                  {chartType === 'radar' ? (
                    <RadarChart data={chartData}>
                      <PolarGrid stroke="rgba(255,255,255,0.12)" />
                      <PolarAngleAxis
                        dataKey="subject"
                        tick={{ fill: '#D6D3CE', fontSize: 11 }}
                      />
                      <PolarRadiusAxis
                        domain={[0, 100]}
                        tick={{ fill: '#78716C', fontSize: 10 }}
                        axisLine={false}
                      />
                      <Radar
                        name="Score"
                        dataKey="score"
                        stroke="#DC4A50"
                        fill="#B91C22"
                        fillOpacity={0.28}
                        strokeWidth={2}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0E0E10',
                          border: '1px solid rgba(255,255,255,0.12)',
                          borderRadius: '8px',
                          fontSize: '12px',
                        }}
                      />
                    </RadarChart>
                  ) : (
                    <BarChart data={chartData} layout="vertical" margin={{ left: 10, right: 16 }}>
                      <XAxis type="number" domain={[0, 100]} tick={{ fill: '#78716C', fontSize: 11 }} />
                      <YAxis
                        type="category"
                        dataKey="subject"
                        width={96}
                        tick={{ fill: '#D6D3CE', fontSize: 11 }}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0E0E10',
                          border: '1px solid rgba(255,255,255,0.12)',
                          borderRadius: '8px',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="score" fill="#B91C22" radius={[0, 4, 4, 0]} barSize={18} />
                    </BarChart>
                  )}
                </ResponsiveContainer>
              </div>

              <div className="lg:col-span-7 space-y-4">
                {aiEval.factors.map((f) => (
                  <div key={f.name} className="space-y-1">
                    <div className="flex items-center justify-between text-[13px]">
                      <span className="font-semibold text-[#F7F3EE]">{f.name}</span>
                      <span className="font-mono tabular-nums font-semibold tracking-tight text-[#DC4A50]">
                        {f.score} / 100
                      </span>
                    </div>
                    <p className="text-[13px] text-[#B0ABA4] leading-[1.55]">{f.rationale}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-6 pt-5 border-t border-white/[0.08]">
              <div className="space-y-1.5">
                <h3 className="text-xs font-semibold text-[#34D399]">India market snapshot</h3>
                <p className="text-sm text-[#D6D3CE] leading-relaxed">{aiEval.indiaMarketSnapshot}</p>
              </div>
              <div className="space-y-1.5">
                <h3 className="text-xs font-semibold text-[#FBBF24]">Regulatory &amp; compliance context</h3>
                <p className="text-sm text-[#D6D3CE] leading-relaxed">{aiEval.regulatoryNote}</p>
              </div>
            </div>

            {aiEval.sources && aiEval.sources.length > 0 && (
              <div className="pt-4 border-t border-white/[0.08] space-y-2">
                <h3 className="text-xs font-semibold text-[#A19C96]">Grounded web citations</h3>
                <div className="flex flex-wrap gap-x-5 gap-y-2">
                  {aiEval.sources.map((src, i) => (
                    <a
                      key={`${src.uri}_${i}`}
                      href={src.uri}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-[#DC4A50] hover:underline max-w-xs truncate"
                    >
                      <ExternalLink className="w-3 h-3 shrink-0" />
                      <span className="truncate">{src.title}</span>
                    </a>
                  ))}
                </div>
              </div>
            )}

            {startup.scoreHistory && startup.scoreHistory.length > 1 && (
              <div className="pt-4 border-t border-white/[0.08] space-y-2">
                <h3 className="text-xs font-semibold text-[#A19C96]">Score progression</h3>
                <div className="flex flex-wrap items-center gap-4 text-xs">
                  {startup.scoreHistory.map((h, i) => (
                    <div key={`${h.evaluatedAt}_${i}`} className="flex items-center gap-2">
                      <span className="font-mono tabular-nums font-semibold text-[#34D399]">
                        {h.score}
                      </span>
                      <span className="text-[#A19C96]">
                        {formatShortDate(h.evaluatedAt)}
                        {h.note ? ` (${h.note})` : ''}
                      </span>
                      {i < (startup.scoreHistory?.length ?? 0) - 1 && (
                        <span className="text-[#78716C]" aria-hidden="true">→</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : (
          <p className="text-sm text-[#A19C96]">
            This startup was published while conserving free-tier AI quota. The founder can trigger the live India-grounded market evaluation from their dashboard once quota is available.
          </p>
        )}

        <p className="text-[11px] text-[#78716C] pt-3 border-t border-white/[0.06]">
          Disclaimer: VenturePulse AI ratings are automated informational market estimates, not SEBI-registered investment advice. VenturePulse facilitates discovery and discussion only and does not process securities or equity transactions.
        </p>
      </section>

      {/* Confidential IP Vault */}
      <section
        data-dossier-section
        className={`relative overflow-hidden bg-[#16161A] border rounded-xl p-6 sm:p-7 ${
          canReadVault ? 'border-[#34D399]/30' : 'border-[#A78BFA]/35'
        }`}
        onContextMenu={(e) => {
          if (showWatermark) e.preventDefault();
        }}
        onCopy={(e) => {
          if (showWatermark) {
            e.preventDefault();
            onNotify('warning', 'Copying from an NDA/approval-gated confidential vault is disabled.');
          }
        }}
      >
        {/* Subtle dynamic viewer watermark */}
        {showWatermark && (
          <div
            aria-hidden="true"
            className="pointer-events-none select-none absolute inset-0 overflow-hidden opacity-[0.06] grid grid-cols-2 gap-16 p-8 -rotate-12"
          >
            {Array.from({ length: 8 }).map((_, idx) => (
              <div key={idx} className="font-mono text-xs text-[#F7F3EE] whitespace-nowrap">
                CONFIDENTIAL · {watermarkLabel}
              </div>
            ))}
          </div>
        )}

        <div className="relative z-10 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
            <div className="flex items-center gap-3">
              {canReadVault ? (
                <Unlock className="w-5 h-5 text-[#34D399]" />
              ) : (
                <Lock className="w-5 h-5 text-[#A78BFA]" />
              )}
              <div>
                <h2 className="text-xl font-bold text-[#F7F3EE]">Confidential Pitch Vault</h2>
                <p className="text-xs text-[#A19C96]">
                  {startup.protectionMode === 'open'
                    ? 'Open showcase — founder made full pitch details public.'
                    : isOwner
                      ? 'Owner view — encrypted in transit and blocked in Firestore for unapproved users.'
                      : canReadVault
                        ? `Access granted · Watermarked for ${currentProfile?.displayName || 'you'} · View logged.`
                        : 'Proprietary solution, moat, unit economics, traction & private AI risk memo are locked at the database level.'}
                </p>
              </div>
            </div>

            {!canReadVault && (
              <div>
                {myGrant?.status === 'pending' || seedRequestSubmitted ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FBBF24]">
                    <Clock className="w-4 h-4" />
                    Request pending founder review
                  </span>
                ) : myGrant?.status === 'denied' || myGrant?.status === 'revoked' ? (
                  <span className="text-xs font-semibold text-[#F87171] capitalize">
                    Access {myGrant.status} by founder
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (!currentUid) {
                        onOpenAuth();
                      } else {
                        setRequestOpen(true);
                      }
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-[#A78BFA] text-[#0A0A0C] hover:bg-[#BC9FFC] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <FileSignature className="w-4 h-4" />
                    {startup.protectionMode === 'nda_approval'
                      ? 'Sign NDA & request access'
                      : 'Request vault access'}
                  </button>
                )}
              </div>
            )}
          </div>

          {vaultLoading ? (
            <p className="text-sm text-[#A19C96] py-6">Loading authorized vault…</p>
          ) : canReadVault && vault ? (
            <div className={`space-y-6 ${showWatermark ? 'vault-protected-text' : ''}`}>
              <div className="grid md:grid-cols-2 gap-6">
                <div className="space-y-1.5">
                  <h3 className="text-xs font-semibold text-[#DC4A50]">Proprietary solution architecture</h3>
                  <p className="text-sm text-[#E2E8F0] leading-relaxed whitespace-pre-line">
                    {vault.solutionDetails}
                  </p>
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-xs font-semibold text-[#DC4A50]">Unique moat &amp; IP advantage</h3>
                  <p className="text-sm text-[#E2E8F0] leading-relaxed whitespace-pre-line">
                    {vault.uniqueMoat || 'Not specified yet.'}
                  </p>
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-xs font-semibold text-[#34D399]">Business model &amp; unit economics</h3>
                  <p className="text-sm text-[#E2E8F0] leading-relaxed whitespace-pre-line">
                    {vault.businessModel}
                  </p>
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-xs font-semibold text-[#34D399]">Traction &amp; pilot metrics</h3>
                  <p className="text-sm text-[#E2E8F0] leading-relaxed whitespace-pre-line">
                    {vault.tractionMetrics || 'Pre-traction / concept stage.'}
                  </p>
                </div>
              </div>

              {vault.gtmStrategy && (
                <div className="space-y-1.5 pt-4 border-t border-white/[0.08]">
                  <h3 className="text-xs font-semibold text-[#D6D3CE]">Go-to-market strategy</h3>
                  <p className="text-sm text-[#E2E8F0] leading-relaxed">{vault.gtmStrategy}</p>
                </div>
              )}

              {vault.deckUrl && (
                <a
                  href={vault.deckUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#DC4A50] hover:underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open external pitch deck
                </a>
              )}

              {vault.aiPrivateMemo && (
                <div className="pt-5 border-t border-white/[0.08] space-y-4">
                  <div>
                    <h3 className="text-xs font-semibold text-[#A78BFA] mb-1">
                      Private AI investor memo
                    </h3>
                    <p className="text-sm text-[#E2E8F0] leading-relaxed">
                      {vault.aiPrivateMemo.executiveThesis}
                    </p>
                  </div>
                  <div className="grid md:grid-cols-3 gap-5 text-xs">
                    <div className="space-y-1.5">
                      <p className="font-semibold text-[#34D399]">Key strengths</p>
                      <ul className="space-y-1 text-[#D6D3CE] list-disc list-inside">
                        {vault.aiPrivateMemo.strengths.map((st, i) => (
                          <li key={i}>{st}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="space-y-1.5">
                      <p className="font-semibold text-[#F87171]">Key risks</p>
                      <ul className="space-y-1 text-[#D6D3CE] list-disc list-inside">
                        {vault.aiPrivateMemo.keyRisks.map((rk, i) => (
                          <li key={i}>{rk}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="space-y-1.5">
                      <p className="font-semibold text-[#D6D3CE]">Comparable players</p>
                      <p className="text-[#A19C96] leading-relaxed">
                        {vault.aiPrivateMemo.competitors.join(' · ') || '—'}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="py-6 space-y-2 text-sm text-[#A19C96]">
              <p>
                This startup uses{' '}
                <strong className="text-[#F7F3EE]">{protectionLabel(startup.protectionMode)}</strong>.
                Confidential fields are not sent to your browser until{' '}
                <strong className="text-[#F7F3EE]">{startup.ownerName}</strong> reviews your profile
                and grants access.
              </p>
              <p className="text-xs text-[#78716C]">
                Protected sections: Proprietary Solution · IP &amp; Moat · Unit Economics · Exact Traction · GTM Playbook · Private AI Risk Memo.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Milestones & Feedback 2-column */}
      <div className="grid lg:grid-cols-12 gap-8 items-start">
        {/* Milestones */}
        <section
          data-dossier-section
          className="lg:col-span-5 bg-[#16161A] border border-white/[0.08] rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-[#F7F3EE]">Execution Milestones</h2>
            <span className="font-mono text-xs tabular-nums text-[#34D399]">
              {startup.milestoneProgress ?? 0}% complete
            </span>
          </div>

          {milestones.length === 0 ? (
            <p className="text-sm text-[#A19C96]">No public milestones added yet.</p>
          ) : (
            <ol className="divide-y divide-white/[0.07]">
              {milestones.map((m) => (
                <li key={m.id} className="py-3.5 first:pt-1 last:pb-1 space-y-1">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm font-medium text-[#F7F3EE]">{m.title}</p>
                    <span
                      className={`text-[11px] font-medium whitespace-nowrap shrink-0 ${
                        m.status === 'completed'
                          ? 'text-[#34D399]'
                          : m.status === 'in_progress'
                            ? 'text-[#DC4A50]'
                            : 'text-[#A19C96]'
                      }`}
                    >
                      {m.status === 'completed'
                        ? 'Completed'
                        : m.status === 'in_progress'
                          ? 'In progress'
                          : 'Planned'}
                    </span>
                  </div>
                  <p className="text-xs text-[#A19C96]">
                    {m.targetDate ? `${m.targetDate}` : 'TBD'}
                    {m.note ? ` · ${m.note}` : ''}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </section>

        {/* Feedback */}
        <section
          data-dossier-section
          className="lg:col-span-7 bg-[#16161A] border border-white/[0.08] rounded-xl p-6 space-y-5"
        >
          <h2 className="text-lg font-bold text-[#F7F3EE]">
            Investor &amp; Peer Feedback ({feedback.length})
          </h2>

          <form onSubmit={handleSubmitFeedback} className="space-y-3 pb-5 border-b border-white/[0.08]">
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setFbRating(star)}
                    aria-label={`Rate ${star} out of 5`}
                    className="p-0.5 cursor-pointer"
                  >
                    <Star
                      className={`w-4 h-4 ${
                        star <= fbRating
                          ? 'fill-[#FBBF24] text-[#FBBF24]'
                          : 'text-[#475569]'
                      }`}
                    />
                  </button>
                ))}
              </div>
              <select
                value={fbCategory}
                onChange={(e) => setFbCategory(e.target.value as FeedbackItem['category'])}
                className="px-2.5 py-1.5 text-xs rounded-lg bg-[#0E0E10] border border-white/10 text-[#F7F3EE]"
              >
                <option value="Market">Market</option>
                <option value="Product">Product</option>
                <option value="Business Model">Business Model</option>
                <option value="Execution">Execution</option>
                <option value="General">General</option>
              </select>
            </div>

            <textarea
              value={fbComment}
              onChange={(e) => setFbComment(e.target.value)}
              rows={2}
              maxLength={1000}
              placeholder={
                currentUid
                  ? 'Share constructive evaluation, market insight, or due-diligence questions…'
                  : 'Sign in to post structured evaluation feedback…'
              }
              className="w-full px-3 py-2 text-sm rounded-lg bg-[#0E0E10] border border-white/10 text-[#F7F3EE] placeholder:text-[#78716C]"
            />

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submittingFb}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#202026] text-[#F7F3EE] hover:bg-[#2A2A32] transition-colors cursor-pointer disabled:opacity-60"
              >
                {currentUid ? (submittingFb ? 'Posting…' : 'Post evaluation') : 'Sign in to comment'}
              </button>
            </div>
          </form>

          {feedback.length === 0 ? (
            <p className="text-sm text-[#A19C96]">No evaluations yet. Share the first constructive note.</p>
          ) : (
            <div className="divide-y divide-white/[0.07]">
              {feedback.map((item) => (
                <div key={item.id} className="py-4 first:pt-0 last:pb-0 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5 text-[#A19C96]">
                      <button
                        type="button"
                        onClick={() =>
                          onInspectProfile({
                            uid: item.authorUid,
                            fallbackName: item.authorName,
                            fallbackRole: item.authorRole,
                            fallbackOrg: item.authorOrg,
                            isSeeded,
                          })
                        }
                        className="font-semibold text-[#F7F3EE] hover:text-[#DC4A50] hover:underline cursor-pointer"
                      >
                        {item.authorName}
                      </button>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize">{item.authorRole}</span>
                      {item.authorOrg && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{item.authorOrg}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>{item.category}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono tabular-nums text-[#FBBF24]">
                        {item.rating}/5
                      </span>
                      {currentUid === item.authorUid && (
                        <button
                          type="button"
                          onClick={() => handleDeleteFeedback(item)}
                          aria-label="Delete your feedback"
                          className="text-[#78716C] hover:text-[#F87171] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-sm text-[#D6D3CE] leading-relaxed">{item.comment}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Vault Access / Digital NDA Request Modal */}
      {requestOpen && (
        <div
          className="vp-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="vp-modal w-full max-w-lg max-h-[90vh] overflow-y-auto bg-[#16161A] border border-white/10 rounded-xl p-6 space-y-4">
            <h3 className="text-lg font-bold text-[#F7F3EE]">
              {startup.protectionMode === 'nda_approval'
                ? 'Sign Mutual NDA & Request Vault Access'
                : 'Request Confidential Vault Access'}
            </h3>
            <p className="text-xs text-[#A19C96]">
              Shared with founder <strong className="text-[#F7F3EE]">{startup.ownerName}</strong>: your
              name ({currentProfile?.displayName}), role ({currentProfile?.role}), organization (
              {currentProfile?.organization || 'Not listed'}), and{' '}
              {currentProfile?.linkedinUrl ? 'linked profile URL' : 'unverified status'}.
            </p>

            <form onSubmit={handleSubmitAccessRequest} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#D6D3CE] mb-1">
                  Purpose of access request
                </label>
                <textarea
                  value={intentNote}
                  onChange={(e) => setIntentNote(e.target.value)}
                  rows={3}
                  maxLength={500}
                  required
                  placeholder="e.g. Evaluating pre-seed ClimateTech deals in Bengaluru (₹25L–₹50L angel ticket)."
                  className="w-full px-3 py-2 text-sm rounded-lg bg-[#0E0E10] border border-white/10 text-[#F7F3EE] placeholder:text-[#78716C]"
                />
              </div>

              {startup.protectionMode === 'nda_approval' && (
                <>
                  <div className="bg-[#10151E] border border-white/[0.08] rounded-lg p-3.5 max-h-44 overflow-y-auto text-[11px] font-mono text-[#D6D3CE] whitespace-pre-wrap leading-relaxed">
                    {getMutualNdaText(startup.title, startup.ownerName)}
                  </div>
                  <label className="flex items-start gap-2.5 text-xs text-[#D6D3CE] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={ndaAgreed}
                      onChange={(e) => setNdaAgreed(e.target.checked)}
                      className="mt-0.5 accent-[#B91C22]"
                      required
                    />
                    <span>
                      I agree to the Mutual Non-Disclosure terms above. A SHA-256 fingerprint of this agreement and my timestamp will be logged.
                    </span>
                  </label>
                  <div>
                    <label className="block text-xs font-medium text-[#D6D3CE] mb-1">
                      Typed legal signature (full name)
                    </label>
                    <input
                      type="text"
                      value={ndaSignature}
                      onChange={(e) => setNdaSignature(e.target.value)}
                      maxLength={100}
                      required
                      placeholder={currentProfile?.displayName || 'Your full legal name'}
                      className="w-full px-3 py-2 text-sm rounded-lg bg-[#0E0E10] border border-white/10 text-[#F7F3EE]"
                    />
                  </div>
                </>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRequestOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-[#A19C96] hover:text-[#F7F3EE]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingGrant}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#A78BFA] text-[#0A0A0C] hover:bg-[#BC9FFC] disabled:opacity-60 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {submittingGrant ? 'Sending…' : 'Submit request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
