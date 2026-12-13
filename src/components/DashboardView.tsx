import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Check,
  Download,
  ExternalLink,
  Pencil,
  Plus,
  RefreshCw,
  Shield,
  ShieldOff,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  computePitchHash,
  DAILY_AI_LIMIT,
  formatFunding,
  formatRelativeTime,
  formatShortDate,
  getUtcToday,
  protectionShortLabel,
  REEVAL_COOLDOWN_DAYS,
} from '../lib/utils';
import type {
  AccessGrant,
  AccessLog,
  AiEvaluationPublic,
  AiPrivateMemo,
  AiUsageDoc,
  CurrencyDisplay,
  Milestone,
  MilestoneStatus,
  ProtectionMode,
  PublicProfile,
  StartupTeaser,
  StartupVault,
} from '../types';
import type { ProfileLookupRequest } from './PublicProfileModal';
import { ScoreRing } from './ScoreRing';

interface DashboardViewProps {
  currentUid: string | null;
  currentProfile: PublicProfile | null;
  allStartups: StartupTeaser[];
  bookmarkedIds: Set<string>;
  aiUsage: AiUsageDoc | null;
  currency: CurrencyDisplay;
  onOpenAuth: () => void;
  onOpenDossier: (id: string) => void;
  onOpenSubmit: () => void;
  onToggleBookmark: (startup: StartupTeaser) => void;
  onOpenCertificate: (startup: StartupTeaser) => void;
  onEditStartup: (startup: StartupTeaser) => void;
  onInspectProfile: (req: ProfileLookupRequest) => void;
  onNotify: (tone: 'success' | 'info' | 'warning' | 'error', message: string) => void;
}

type DashTab = 'startups' | 'milestones' | 'vault' | 'saved';

const HOLD_DURATION_MS = 1400;

function HoldToDeleteButton({
  label,
  onConfirm,
}: {
  label: string;
  onConfirm: () => void;
}) {
  const [holding, setHolding] = useState(false);
  const timerRef = useRef<number | null>(null);
  const pointerIdRef = useRef<number | null>(null);

  const cancelHold = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    pointerIdRef.current = null;
    setHolding(false);
  };

  const startHold = () => {
    cancelHold();
    setHolding(true);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      pointerIdRef.current = null;
      setHolding(false);
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate(14);
      }
      onConfirm();
    }, HOLD_DURATION_MS);
  };

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  return (
    <button
      type="button"
      data-holding={holding ? 'true' : 'false'}
      aria-label={`${label} (hold to confirm)`}
      title="Press and hold to delete"
      onPointerDown={(e) => {
        if (pointerIdRef.current !== null) return;
        pointerIdRef.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        startHold();
      }}
      onPointerUp={(e) => {
        if (pointerIdRef.current === e.pointerId) cancelHold();
      }}
      onPointerCancel={cancelHold}
      onLostPointerCapture={cancelHold}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
          e.preventDefault();
          startHold();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === 'Enter' || e.key === ' ') cancelHold();
      }}
      onBlur={cancelHold}
      className="vp-hold-btn relative overflow-hidden inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-white/10 bg-[#0E0E10] text-xs font-medium text-[#A19C96] hover:text-[#FCA5A5] hover:border-[#F87171]/40 select-none touch-none cursor-pointer"
    >
      <Trash2 className="w-3.5 h-3.5 shrink-0" />
      <span className="whitespace-nowrap">{holding ? 'Hold…' : 'Delete'}</span>
      <span
        aria-hidden="true"
        className="vp-hold-overlay pointer-events-none absolute inset-0 inline-flex items-center justify-center gap-1.5 bg-[#EF4444] text-[#0A0A0C] font-semibold"
      >
        <Trash2 className="w-3.5 h-3.5 shrink-0" />
        <span className="whitespace-nowrap">Hold…</span>
      </span>
    </button>
  );
}

export function DashboardView({
  currentUid,
  currentProfile,
  allStartups,
  bookmarkedIds,
  aiUsage,
  currency,
  onOpenAuth,
  onOpenDossier,
  onOpenSubmit,
  onToggleBookmark,
  onOpenCertificate,
  onEditStartup,
  onInspectProfile,
  onNotify,
}: DashboardViewProps) {
  const [tab, setTab] = useState<DashTab>('startups');
  const [selectedStartupId, setSelectedStartupId] = useState<string>('');
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [newMTitle, setNewMTitle] = useState('');
  const [newMDate, setNewMDate] = useState('');
  const [newMNote, setNewMNote] = useState('');
  const [grants, setGrants] = useState<AccessGrant[]>([]);
  const [auditLogs, setAuditLogs] = useState<AccessLog[]>([]);
  const [reevalBusyId, setReevalBusyId] = useState<string | null>(null);

  const myStartups = useMemo(
    () =>
      allStartups
        .filter((s) => !s.isSeeded && currentUid && s.ownerUid === currentUid)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [allStartups, currentUid]
  );

  const savedStartups = useMemo(
    () => allStartups.filter((s) => bookmarkedIds.has(s.id)),
    [allStartups, bookmarkedIds]
  );

  const activeStartup = useMemo(
    () => myStartups.find((s) => s.id === selectedStartupId) || myStartups[0] || null,
    [myStartups, selectedStartupId]
  );

  useEffect(() => {
    if (!selectedStartupId && myStartups.length > 0) {
      setSelectedStartupId(myStartups[0].id);
    }
  }, [myStartups, selectedStartupId]);

  // Subscribe to milestones for selected startup
  useEffect(() => {
    if (!activeStartup) {
      setMilestones([]);
      return;
    }
    const mPath = `startups/${activeStartup.id}/milestones`;
    const unsub = onSnapshot(
      query(collection(db, mPath), orderBy('createdAt', 'asc')),
      (snap) => {
        setMilestones(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Milestone, 'id'>) })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, mPath)
    );
    return () => unsub();
  }, [activeStartup?.id]);

  // Subscribe to accessGrants & accessLogs across ALL of the founder's startups
  useEffect(() => {
    if (!currentUid || myStartups.length === 0) {
      setGrants([]);
      setAuditLogs([]);
      return;
    }

    const grantsByStartup = new Map<string, AccessGrant[]>();
    const logsByStartup = new Map<string, AccessLog[]>();
    const unsubs: Array<() => void> = [];

    for (const st of myStartups) {
      const gPath = `startups/${st.id}/accessGrants`;
      unsubs.push(
        onSnapshot(
          query(collection(db, gPath), where('ownerUid', '==', currentUid)),
          (snap) => {
            grantsByStartup.set(
              st.id,
              snap.docs.map((d) => ({
                id: d.id,
                startupTitle: st.title,
                ...(d.data() as Omit<AccessGrant, 'id'>),
              }))
            );
            const merged = Array.from(grantsByStartup.values())
              .flat()
              .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
            setGrants(merged);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, gPath)
        )
      );

      const lPath = `startups/${st.id}/accessLogs`;
      unsubs.push(
        onSnapshot(
          query(collection(db, lPath), where('ownerUid', '==', currentUid)),
          (snap) => {
            logsByStartup.set(
              st.id,
              snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AccessLog, 'id'>) }))
            );
            const merged = Array.from(logsByStartup.values())
              .flat()
              .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
              .slice(0, 40);
            setAuditLogs(merged);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, lPath)
        )
      );
    }

    return () => unsubs.forEach((u) => u());
  }, [currentUid, myStartups]);

  if (!currentUid || !currentProfile) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <div className="bg-[#16161A] border border-white/[0.08] rounded-xl p-10 space-y-4">
          <Shield className="w-8 h-8 text-[#DC4A50] mx-auto" />
          <h1 className="text-2xl font-bold text-[#F7F3EE]">Founder &amp; Investor Dashboard</h1>
          <p className="text-sm text-[#A19C96]">
            Sign in to track multiple startup ideas, approve or revoke NDA vault access, manage roadmap milestones, and monitor saved deals.
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="px-5 py-2.5 text-sm font-semibold rounded-lg bg-[#9E161E] text-[#F7F3EE] hover:bg-[#B91C22] cursor-pointer"
          >
            Sign in to continue
          </button>
        </div>
      </div>
    );
  }

  const today = getUtcToday();
  const usedToday = aiUsage && aiUsage.windowDate === today ? aiUsage.dailyCount : 0;
  const remainingToday = Math.max(0, DAILY_AI_LIMIT - usedToday);

  const ratedMine = myStartups.filter((s) => s.evaluationStatus === 'ready' && s.aiScore > 0);
  const avgScore = ratedMine.length
    ? Math.round(ratedMine.reduce((sum, s) => sum + s.aiScore, 0) / ratedMine.length)
    : 0;
  const pendingCount = grants.filter((g) => g.status === 'pending').length;
  const approvedCount = grants.filter((g) => g.status === 'approved').length;

  async function syncMilestoneTotals(startupId: string, list: Milestone[]) {
    const total = list.length;
    const completed = list.filter((m) => m.status === 'completed').length;
    const progress = total > 0 ? Math.round((completed / total) * 100) : 0;
    try {
      await updateDoc(doc(db, 'startups', startupId), {
        milestonesTotal: total,
        milestonesCompleted: completed,
        milestoneProgress: progress,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `startups/${startupId}`);
    }
  }

  async function handleAddMilestone(e: React.FormEvent) {
    e.preventDefault();
    if (!activeStartup || newMTitle.trim().length < 2) return;
    const now = new Date().toISOString();
    const mPath = `startups/${activeStartup.id}/milestones`;
    try {
      const ref = await addDoc(collection(db, mPath), {
        ownerUid: currentUid,
        title: newMTitle.trim().slice(0, 120),
        targetDate: newMDate.trim().slice(0, 30) || 'Upcoming',
        status: 'planned',
        note: newMNote.trim().slice(0, 400),
        createdAt: now,
      });
      await syncMilestoneTotals(activeStartup.id, [
        ...milestones,
        { id: ref.id, ownerUid: currentUid!, title: newMTitle.trim(), status: 'planned', createdAt: now },
      ]);
      setNewMTitle('');
      setNewMDate('');
      setNewMNote('');
      onNotify('success', 'Milestone added.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, mPath);
    }
  }

  async function handleMilestoneStatus(m: Milestone, status: MilestoneStatus) {
    if (!activeStartup) return;
    const path = `startups/${activeStartup.id}/milestones/${m.id}`;
    try {
      await updateDoc(doc(db, 'startups', activeStartup.id, 'milestones', m.id), { status });
      const next = milestones.map((item) => (item.id === m.id ? { ...item, status } : item));
      await syncMilestoneTotals(activeStartup.id, next);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  }

  async function handleDeleteMilestone(m: Milestone) {
    if (!activeStartup) return;
    const path = `startups/${activeStartup.id}/milestones/${m.id}`;
    try {
      await deleteDoc(doc(db, 'startups', activeStartup.id, 'milestones', m.id));
      await syncMilestoneTotals(
        activeStartup.id,
        milestones.filter((item) => item.id !== m.id)
      );
      onNotify('info', 'Milestone removed.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  }

  async function handleUpdateProtectionMode(startup: StartupTeaser, mode: ProtectionMode) {
    const path = `startups/${startup.id}`;
    try {
      await updateDoc(doc(db, 'startups', startup.id), {
        protectionMode: mode,
        updatedAt: new Date().toISOString(),
      });
      onNotify('success', `${startup.title} switched to ${protectionShortLabel(mode)}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  }

  async function handleGrantDecision(
    grant: AccessGrant,
    decision: 'approved' | 'denied' | 'revoked'
  ) {
    const now = new Date().toISOString();
    const gPath = `startups/${grant.startupId}/accessGrants/${grant.requesterUid}`;
    try {
      await updateDoc(doc(db, 'startups', grant.startupId, 'accessGrants', grant.requesterUid), {
        status: decision,
        reviewedAt: now,
      });
      await addDoc(collection(db, 'startups', grant.startupId, 'accessLogs'), {
        startupId: grant.startupId,
        ownerUid: currentUid,
        actorUid: currentUid,
        actorName: currentProfile!.displayName,
        actorRole: currentProfile!.role,
        action:
          decision === 'approved'
            ? 'access_approved'
            : decision === 'denied'
              ? 'access_denied'
              : 'access_revoked',
        detail: `${decision} vault access for ${grant.requesterName} (${grant.requesterRole}).`,
        createdAt: now,
      });
      onNotify(
        decision === 'approved' ? 'success' : 'info',
        `${grant.requesterName}'s vault access ${decision}.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, gPath);
    }
  }

  async function handleReevaluate(startup: StartupTeaser) {
    // Check 7-day cooldown (skip cooldown if startup is still pending initial score)
    const cooldownIso = aiUsage?.startupCooldowns?.[startup.id];
    if (
      startup.evaluationStatus === 'ready' &&
      cooldownIso &&
      new Date(cooldownIso).getTime() > Date.now()
    ) {
      onNotify(
        'warning',
        `Free-tier cooldown active for ${startup.title}. Next re-evaluation available on ${formatShortDate(cooldownIso)}.`
      );
      return;
    }

    if (remainingToday <= 0) {
      onNotify(
        'warning',
        `Daily free-tier limit reached (${DAILY_AI_LIMIT}/day). Try again tomorrow.`
      );
      return;
    }

    setReevalBusyId(startup.id);
    try {
      const vaultSnap = await getDoc(doc(db, 'startups', startup.id, 'vault', 'details'));
      const vaultData = vaultSnap.exists() ? (vaultSnap.data() as StartupVault) : null;

      const nextHash = await computePitchHash({
        title: startup.title,
        sector: startup.sector,
        stage: startup.stage,
        city: startup.city,
        problemTeaser: startup.problemTeaser,
        solutionDetails: vaultData?.solutionDetails || startup.problemTeaser,
        businessModel: vaultData?.businessModel || '',
        tractionMetrics: `${vaultData?.tractionMetrics || ''} (${startup.milestoneProgress}% roadmap shipped)`,
        fundingGoalInr: startup.fundingGoalInr,
      });

      const resp = await fetch('/api/evaluate-startup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uid: currentUid,
          title: startup.title,
          tagline: startup.tagline,
          sector: startup.sector,
          stage: startup.stage,
          city: startup.city,
          problemTeaser: startup.problemTeaser,
          solutionDetails: vaultData?.solutionDetails || startup.problemTeaser,
          uniqueMoat: vaultData?.uniqueMoat || '',
          businessModel: vaultData?.businessModel || '',
          tractionMetrics: `${vaultData?.tractionMetrics || ''} Roadmap shipped: ${startup.milestoneProgress}%.`,
          fundingGoalInr: startup.fundingGoalInr,
        }),
      });

      const data = (await resp.json()) as {
        error?: string;
        cached?: boolean;
        aiEvaluation?: AiEvaluationPublic;
        aiPrivateMemo?: AiPrivateMemo;
      };

      if (!resp.ok || !data.aiEvaluation) {
        onNotify('error', data.error || 'Could not re-evaluate right now.');
        return;
      }

      const now = new Date().toISOString();
      const newScore = data.aiEvaluation.overallScore;
      const history = [
        ...(startup.scoreHistory ?? []),
        {
          score: newScore,
          evaluatedAt: now,
          note: `${startup.milestoneProgress}% milestones shipped`,
        },
      ].slice(-20);

      await updateDoc(doc(db, 'startups', startup.id), {
        evaluationStatus: 'ready',
        aiScore: newScore,
        aiEvaluation: data.aiEvaluation,
        scoreHistory: history,
        pitchHash: nextHash,
        lastEvaluatedAt: now,
        updatedAt: now,
      });

      if (data.aiPrivateMemo && vaultSnap.exists()) {
        await updateDoc(doc(db, 'startups', startup.id, 'vault', 'details'), {
          aiPrivateMemo: data.aiPrivateMemo,
          updatedAt: now,
        });
      }

      const nextEligible = new Date(
        Date.now() + REEVAL_COOLDOWN_DAYS * 86_400_000
      ).toISOString();
      await setDoc(doc(db, 'aiUsage', currentUid!), {
        uid: currentUid,
        windowDate: today,
        dailyCount: data.cached ? usedToday : usedToday + 1,
        totalEvaluations: (aiUsage?.totalEvaluations ?? 0) + (data.cached ? 0 : 1),
        lastEvaluatedAt: now,
        startupCooldowns: {
          ...(aiUsage?.startupCooldowns ?? {}),
          [startup.id]: nextEligible,
        },
      });

      const delta = startup.aiScore > 0 ? newScore - startup.aiScore : 0;
      onNotify(
        'success',
        `${startup.title} rated ${newScore}/100${
          delta !== 0 ? ` (${delta > 0 ? '+' : ''}${delta} pts)` : ''
        }${data.cached ? ' · cached' : ''}.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `startups/${startup.id}`);
    } finally {
      setReevalBusyId(null);
    }
  }

  async function handleDeleteStartup(startup: StartupTeaser) {
    try {
      await deleteDoc(doc(db, 'startups', startup.id, 'vault', 'details')).catch(() => {});
      await deleteDoc(doc(db, 'startups', startup.id));
      onNotify('info', `Deleted "${startup.title}".`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `startups/${startup.id}`);
    }
  }

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-10 pb-20 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-[#F7F3EE]">Workspace Dashboard</h1>
          <p className="text-sm text-[#A19C96] mt-1">
            {currentProfile.displayName} · <span className="capitalize">{currentProfile.role}</span> ·{' '}
            {currentProfile.city}, India
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenSubmit}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-[#9E161E] text-[#F7F3EE] hover:bg-[#B91C22] cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          New startup idea
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 bg-[#16161A] border border-white/[0.08] rounded-xl p-5">
        <div>
          <p className="text-xs font-medium text-[#B0ABA4]">My startups</p>
          <p className="font-mono tabular-nums text-2xl sm:text-[26px] font-semibold tracking-tight text-[#F7F3EE] mt-1">
            {myStartups.length}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-[#B0ABA4]">Avg AI rating</p>
          <p className="font-mono tabular-nums text-2xl sm:text-[26px] font-semibold tracking-tight text-[#34D399] mt-1">
            {avgScore || '—'}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-[#B0ABA4]">Pending vault requests</p>
          <p className="font-mono tabular-nums text-2xl sm:text-[26px] font-semibold tracking-tight text-[#FBBF24] mt-1">
            {pendingCount}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-[#B0ABA4]">Approved viewers</p>
          <p className="font-mono tabular-nums text-2xl sm:text-[26px] font-semibold tracking-tight text-[#A78BFA] mt-1">
            {approvedCount}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-[#B0ABA4]">Free AI quota left</p>
          <p className="font-mono tabular-nums text-2xl sm:text-[26px] font-semibold tracking-tight text-[#DC4A50] mt-1">
            {remainingToday}
            <span className="font-sans text-sm font-normal text-[#A19C96]">/{DAILY_AI_LIMIT}</span>
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 bg-[#16161A] border border-white/[0.08] rounded-lg overflow-x-auto w-fit max-w-full">
        {(
          [
            { id: 'startups', label: `My Startups (${myStartups.length})` },
            { id: 'milestones', label: 'Milestone Tracker' },
            { id: 'vault', label: `Vault Access & IP (${pendingCount} pending)` },
            { id: 'saved', label: `Saved Deals (${savedStartups.length})` },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === item.id
                ? 'bg-[#202026] text-[#F7F3EE]'
                : 'text-[#A19C96] hover:text-[#F7F3EE]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Tab content with subtle blur bridge to prevent jarring teleports */}
      <div key={tab} className="vp-blur-swap">
      {/* Tab 1: My Startups */}
      {tab === 'startups' && (
        myStartups.length === 0 ? (
          <div className="bg-[#16161A] border border-white/[0.08] rounded-xl p-12 text-center space-y-3">
            <h2 className="text-lg font-semibold text-[#F7F3EE]">No startups submitted yet</h2>
            <p className="text-sm text-[#A19C96] max-w-md mx-auto">
              Publish your first India-focused pitch teaser, lock confidential details inside your vault, and get a live-grounded AI rating.
            </p>
            <button
              type="button"
              onClick={onOpenSubmit}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#9E161E] text-[#F7F3EE] hover:bg-[#B91C22] cursor-pointer"
            >
              Submit first idea
            </button>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.08] bg-[#16161A] border border-white/[0.08] rounded-xl">
            {myStartups.map((s) => {
              const cooldownIso = aiUsage?.startupCooldowns?.[s.id];
              const cooldownActive =
                s.evaluationStatus === 'ready' &&
                Boolean(cooldownIso && new Date(cooldownIso).getTime() > Date.now());
              const isBusy = reevalBusyId === s.id;

              return (
                <div
                  key={s.id}
                  className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5"
                >
                  <div className="flex items-start gap-4 min-w-0">
                    <ScoreRing
                      score={s.aiScore}
                      size={56}
                      stroke={4}
                      pending={s.evaluationStatus === 'pending_quota'}
                    />
                    <div className="min-w-0 space-y-1">
                      <button
                        type="button"
                        onClick={() => onOpenDossier(s.id)}
                        className="text-[18px] font-bold tracking-[-0.015em] text-[#F7F3EE] hover:text-[#DC4A50] text-left truncate block cursor-pointer"
                      >
                        {s.title}
                      </button>
                      <p className="text-xs font-medium text-[#B0ABA4]">
                        {s.sector} · {s.city} · {s.stage} ·{' '}
                        <span className="font-mono tabular-nums font-semibold text-[#34D399]">
                          {formatFunding(s.fundingGoalInr, currency)}
                        </span>{' '}
                        ·{' '}
                        <span className="font-mono tabular-nums">{s.milestoneProgress ?? 0}%</span> roadmap ·{' '}
                        <span className="font-mono tabular-nums">{s.bookmarkCount || 0}</span> saves
                      </p>
                      <p className="text-[11px] font-mono text-[#78716C] truncate">
                        SHA-256: {s.originHash.slice(0, 18)}… · Created {formatShortDate(s.createdAt)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <select
                      aria-label={`Protection mode for ${s.title}`}
                      value={s.protectionMode}
                      onChange={(e) =>
                        void handleUpdateProtectionMode(s, e.target.value as ProtectionMode)
                      }
                      className="px-2.5 py-2 text-xs rounded-lg bg-[#0E0E10] border border-white/10 text-[#F7F3EE]"
                    >
                      <option value="approval_only">Approval Vault</option>
                      <option value="nda_approval">NDA + Approval</option>
                      <option value="open">Open Showcase</option>
                    </select>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleReevaluate(s)}
                      title={
                        cooldownActive
                          ? `Next re-evaluation eligible ${formatShortDate(cooldownIso)}`
                          : 'Run India-grounded AI evaluation'
                      }
                      className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                        cooldownActive
                          ? 'bg-[#0E0E10] border-white/10 text-[#78716C]'
                          : 'bg-[#9E161E]/10 border-[#B91C22]/40 text-[#DC4A50] hover:bg-[#9E161E]/20'
                      }`}
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isBusy ? 'vp-spinner' : ''}`} />
                      {isBusy
                        ? 'Rating…'
                        : s.evaluationStatus === 'pending_quota'
                          ? 'Run AI rating'
                          : cooldownActive
                            ? `Ready ${formatShortDate(cooldownIso)}`
                            : 'Re-evaluate'}
                    </button>

                    <button
                      type="button"
                      onClick={() => onEditStartup(s)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-[#0E0E10] border border-white/10 text-[#F7F3EE] hover:border-white/25 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5 text-[#DC4A50]" />
                      Edit
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenCertificate(s)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-[#0E0E10] border border-white/10 text-[#D6D3CE] hover:text-[#F7F3EE] cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Certificate
                    </button>

                    <HoldToDeleteButton
                      label={`Delete ${s.title}`}
                      onConfirm={() => void handleDeleteStartup(s)}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )
      )}

      {/* Tab 2: Milestones */}
      {tab === 'milestones' && (
        myStartups.length === 0 ? (
          <div className="bg-[#16161A] border border-white/[0.08] rounded-xl p-10 text-center text-sm text-[#A19C96]">
            Submit a startup first to manage its execution milestones.
          </div>
        ) : (
          <div className="bg-[#16161A] border border-white/[0.08] rounded-xl p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <label className="text-xs text-[#A19C96]">Startup:</label>
                <select
                  value={activeStartup?.id || ''}
                  onChange={(e) => setSelectedStartupId(e.target.value)}
                  className="px-3 py-2 text-sm rounded-lg bg-[#0E0E10] border border-white/10 text-[#F7F3EE]"
                >
                  {myStartups.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title} ({s.milestoneProgress ?? 0}%)
                    </option>
                  ))}
                </select>
              </div>
              {activeStartup && (
                <span className="font-mono text-xs tabular-nums text-[#34D399]">
                  {activeStartup.milestonesCompleted ?? 0} of {activeStartup.milestonesTotal ?? 0}{' '}
                  completed ({activeStartup.milestoneProgress ?? 0}%)
                </span>
              )}
            </div>

            <form onSubmit={handleAddMilestone} className="grid sm:grid-cols-12 gap-3 pb-5 border-b border-white/[0.08]">
              <input
                type="text"
                value={newMTitle}
                onChange={(e) => setNewMTitle(e.target.value)}
                maxLength={120}
                required
                placeholder="New milestone (e.g. Close 5 Bengaluru pilot clinics)"
                className="sm:col-span-5 px-3 py-2 text-sm rounded-lg bg-[#0E0E10] border border-white/10 text-[#F7F3EE]"
              />
              <input
                type="text"
                value={newMDate}
                onChange={(e) => setNewMDate(e.target.value)}
                maxLength={30}
                placeholder="Target (e.g. Mar 2027)"
                className="sm:col-span-2 px-3 py-2 text-sm rounded-lg bg-[#0E0E10] border border-white/10 text-[#F7F3EE]"
              />
              <input
                type="text"
                value={newMNote}
                onChange={(e) => setNewMNote(e.target.value)}
                maxLength={400}
                placeholder="Progress note (optional)"
                className="sm:col-span-3 px-3 py-2 text-sm rounded-lg bg-[#0E0E10] border border-white/10 text-[#F7F3EE]"
              />
              <button
                type="submit"
                className="sm:col-span-2 px-4 py-2 text-xs font-semibold rounded-lg bg-[#9E161E] text-[#F7F3EE] hover:bg-[#B91C22] cursor-pointer"
              >
                Add milestone
              </button>
            </form>

            {milestones.length === 0 ? (
              <p className="text-sm text-[#A19C96]">No milestones yet.</p>
            ) : (
              <div className="divide-y divide-white/[0.07]">
                {milestones.map((m) => (
                  <div
                    key={m.id}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-medium text-[#F7F3EE]">{m.title}</p>
                      <p className="text-xs text-[#A19C96]">
                        {m.targetDate || 'TBD'}
                        {m.note ? ` · ${m.note}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        value={m.status}
                        onChange={(e) =>
                          void handleMilestoneStatus(m, e.target.value as MilestoneStatus)
                        }
                        className="px-2.5 py-1.5 text-xs rounded-lg bg-[#0E0E10] border border-white/10 text-[#F7F3EE]"
                      >
                        <option value="planned">Planned</option>
                        <option value="in_progress">In progress</option>
                        <option value="completed">Completed</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => void handleDeleteMilestone(m)}
                        aria-label="Delete milestone"
                        className="p-1.5 text-[#78716C] hover:text-[#F87171] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )
      )}

      {/* Tab 3: Vault Access & IP Audit Center */}
      {tab === 'vault' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-[#16161A] border border-white/[0.08] rounded-xl p-6 space-y-4">
            <h2 className="text-lg font-bold text-[#F7F3EE]">Vault Access &amp; NDA Requests</h2>
            {grants.length === 0 ? (
              <p className="text-sm text-[#A19C96]">
                No vault access requests yet. When investors or collaborators ask to unlock your protected pitch, their role, organization, LinkedIn link, and signed NDA appear here.
              </p>
            ) : (
              <div className="divide-y divide-white/[0.08]">
                {grants.map((g) => (
                  <div key={`${g.startupId}_${g.id}`} className="py-4 first:pt-0 last:pb-0 space-y-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-[#F7F3EE]">
                          <button
                            type="button"
                            onClick={() =>
                              onInspectProfile({
                                uid: g.requesterUid,
                                fallbackName: g.requesterName,
                                fallbackRole: g.requesterRole,
                                fallbackCity: g.requesterCity,
                                fallbackOrg: g.requesterOrg,
                                fallbackLinkedin: g.requesterLinkedin,
                              })
                            }
                            className="hover:text-[#DC4A50] hover:underline cursor-pointer text-left"
                          >
                            {g.requesterName}
                          </button>{' '}
                          <span className="font-normal text-xs text-[#A19C96] capitalize">
                            · {g.requesterRole}
                            {g.requesterOrg ? ` · ${g.requesterOrg}` : ''}
                            {g.requesterCity ? ` · ${g.requesterCity}` : ''}
                          </span>
                        </p>
                        <p className="text-xs text-[#A19C96] mt-0.5">
                          For <strong className="text-[#D6D3CE]">{g.startupTitle}</strong> ·{' '}
                          <span
                            className={
                              g.verificationStatus === 'profile_linked'
                                ? 'text-[#34D399]'
                                : 'text-[#FBBF24]'
                            }
                          >
                            {g.verificationStatus === 'profile_linked'
                              ? 'Profile Linked'
                              : 'Unverified Member'}
                          </span>
                          {g.ndaSigned && (
                            <span className="text-[#A78BFA]">
                              {' '}
                              · NDA signed ({g.ndaSignature})
                            </span>
                          )}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-semibold capitalize ${
                          g.status === 'approved'
                            ? 'text-[#34D399]'
                            : g.status === 'pending'
                              ? 'text-[#FBBF24]'
                              : 'text-[#F87171]'
                        }`}
                      >
                        {g.status}
                      </span>
                    </div>

                    <p className="text-xs text-[#D6D3CE] bg-[#0E0E10] px-3 py-2 rounded-lg">
                      &ldquo;{g.intentNote}&rdquo;
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-3 text-xs">
                        <button
                          type="button"
                          onClick={() =>
                            onInspectProfile({
                              uid: g.requesterUid,
                              fallbackName: g.requesterName,
                              fallbackRole: g.requesterRole,
                              fallbackCity: g.requesterCity,
                              fallbackOrg: g.requesterOrg,
                              fallbackLinkedin: g.requesterLinkedin,
                            })
                          }
                          className="inline-flex items-center gap-1 text-[#A78BFA] hover:underline cursor-pointer"
                        >
                          <UserCheck className="w-3 h-3" />
                          View profile
                        </button>
                        {g.requesterLinkedin && (
                          <a
                            href={g.requesterLinkedin}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[#DC4A50] hover:underline"
                          >
                            <ExternalLink className="w-3 h-3" />
                            LinkedIn
                          </a>
                        )}
                        <span className="text-[#78716C] font-mono text-[11px]">
                          {formatRelativeTime(g.createdAt)}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        {g.status === 'pending' && (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleGrantDecision(g, 'approved')}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-md bg-[#34D399] text-[#0A0A0C] hover:bg-[#4EE3AC] cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleGrantDecision(g, 'denied')}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-md bg-[#202026] text-[#FCA5A5] hover:bg-[#2A2A32] cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                              Deny
                            </button>
                          </>
                        )}
                        {g.status === 'approved' && (
                          <button
                            type="button"
                            onClick={() => void handleGrantDecision(g, 'revoked')}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-md bg-[#F87171]/15 text-[#FCA5A5] hover:bg-[#F87171]/25 cursor-pointer"
                          >
                            <ShieldOff className="w-3.5 h-3.5" />
                            Revoke access
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 bg-[#16161A] border border-white/[0.08] rounded-xl p-6 space-y-4">
            <h2 className="text-lg font-bold text-[#F7F3EE]">Immutable Access Audit Log</h2>
            {auditLogs.length === 0 ? (
              <p className="text-xs text-[#A19C96]">
                All NDA signatures, approvals, revocations, and watermarked vault views appear here.
              </p>
            ) : (
              <ol className="divide-y divide-white/[0.07] max-h-[420px] overflow-y-auto">
                {auditLogs.map((log) => (
                  <li key={log.id} className="py-2.5 first:pt-0 text-xs space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#F7F3EE]">{log.actorName}</span>
                      <span className="font-mono text-[10px] text-[#78716C]">
                        {formatRelativeTime(log.createdAt)}
                      </span>
                    </div>
                    <p className="text-[#A19C96]">{log.detail || log.action.replace('_', ' ')}</p>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      )}

      {/* Tab 4: Saved Watchlist */}
      {tab === 'saved' && (
        savedStartups.length === 0 ? (
          <div className="bg-[#16161A] border border-white/[0.08] rounded-xl p-10 text-center text-sm text-[#A19C96]">
            You haven&apos;t bookmarked any startups yet. Save deals from the Showcase to track their progress here.
          </div>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {savedStartups.map((s) => (
              <div
                key={s.id}
                className="bg-[#16161A] border border-white/[0.08] rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#B0ABA4] truncate">
                      {s.sector} · {s.city} · {s.stage}
                    </p>
                    <button
                      type="button"
                      onClick={() => onOpenDossier(s.id)}
                      className="text-[17px] font-bold tracking-[-0.015em] text-[#F7F3EE] hover:text-[#DC4A50] text-left truncate block mt-1 cursor-pointer"
                    >
                      {s.title}
                    </button>
                    <p className="text-[13px] text-[#DEDAD4] line-clamp-2 mt-1.5 leading-[1.5]">{s.tagline}</p>
                  </div>
                  <ScoreRing score={s.aiScore} size={46} stroke={3.5} />
                </div>
                <div className="flex items-center justify-between text-xs pt-3 border-t border-white/[0.06]">
                  <span className="font-mono tabular-nums font-semibold tracking-tight text-[#34D399]">
                    {formatFunding(s.fundingGoalInr, currency)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onToggleBookmark(s)}
                    className="font-medium text-[#A19C96] hover:text-[#F87171] cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      )}
      </div>
    </div>
  );
}
