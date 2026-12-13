import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Analytics } from '@vercel/analytics/react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  increment,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { X } from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from './lib/firebase';
import { SEEDED_INDIA_STARTUPS } from './data/seedStartups';
import { initAnalytics, isAdminEmail, trackEvent } from './lib/analytics';
import { getDeterministicThreadId, getUtcToday } from './lib/utils';
import type {
  AiUsageDoc,
  AppView,
  ConversationThread,
  CurrencyDisplay,
  PublicProfile,
  StartupTeaser,
  ToastNotice,
  UserRole,
} from './types';
import { AdminView } from './components/AdminView';
import { AuthModal } from './components/AuthModal';
import { CertificateModal } from './components/CertificateModal';
import { DashboardView } from './components/DashboardView';
import { DossierView } from './components/DossierView';
import { EditStartupModal } from './components/EditStartupModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { MessagesView } from './components/MessagesView';
import { ProfileView } from './components/ProfileView';
import { PublicProfileModal, type ProfileLookupRequest } from './components/PublicProfileModal';
import { ShowcaseView } from './components/ShowcaseView';
import { SubmitIdeaView } from './components/SubmitIdeaView';
import { TopBar } from './components/TopBar';

gsap.registerPlugin(ScrollTrigger);

const TOAST_DURATION_MS = 4800;
const DRAG_HYSTERESIS_PX = 8;
const SWIPE_DISTANCE_THRESHOLD = 96; // px

// Apple WWDC 2018 exponential momentum projection: current + (v / 1000) * d / (1 - d)
function projectMomentum(velocityPxPerSec: number, decelerationRate = 0.99): number {
  return ((velocityPxPerSec / 1000) * decelerationRate) / (1 - decelerationRate);
}

// Apple soft-boundary rubber-banding resistance
function rubberband(overshoot: number, dimension: number, constant = 0.55): number {
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}

function triggerHaptic(ms = 10) {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    navigator.vibrate(ms);
  }
}

function parseLocationPath(pathname: string): { view: AppView; startupId: string | null } {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean.startsWith('/startup/')) {
    const rawId = clean.slice('/startup/'.length).split('/')[0];
    if (rawId) {
      try {
        return { view: 'dossier', startupId: decodeURIComponent(rawId) };
      } catch {
        return { view: 'dossier', startupId: rawId };
      }
    }
  }
  if (clean === '/submit') return { view: 'submit', startupId: null };
  if (clean === '/dashboard') return { view: 'dashboard', startupId: null };
  if (clean === '/messages') return { view: 'messages', startupId: null };
  if (clean === '/profile') return { view: 'profile', startupId: null };
  if (clean === '/admin') return { view: 'admin', startupId: null };
  return { view: 'showcase', startupId: null };
}

function buildPathForView(view: AppView, startupId?: string | null): string {
  switch (view) {
    case 'dossier':
      return startupId ? `/startup/${encodeURIComponent(startupId)}` : '/';
    case 'submit':
      return '/submit';
    case 'dashboard':
      return '/dashboard';
    case 'messages':
      return '/messages';
    case 'profile':
      return '/profile';
    case 'admin':
      return '/admin';
    default:
      return '/';
  }
}

function ToastItem({
  toast,
  paused,
  onDismiss,
}: {
  toast: ToastNotice;
  paused: boolean;
  onDismiss: (id: string) => void;
}) {
  const elRef = useRef<HTMLDivElement>(null);
  const remainingRef = useRef<number>(TOAST_DURATION_MS);
  const startedAtRef = useRef<number>(Date.now());
  const timerRef = useRef<number | null>(null);

  const activePointerIdRef = useRef<number | null>(null);
  const dragStartXRef = useRef<number>(0);
  const committedDragRef = useRef<boolean>(false);
  const velocityHistoryRef = useRef<Array<{ x: number; t: number }>>([]);
  const [dragging, setDragging] = useState(false);
  const [tabHidden, setTabHidden] = useState(() =>
    typeof document !== 'undefined' ? document.hidden : false
  );

  // Pause auto-dismiss when user switches tabs
  useEffect(() => {
    const onVisibility = () => setTabHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // Pause-aware auto-dismiss timer
  useEffect(() => {
    if (paused || tabHidden || dragging) {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
        remainingRef.current = Math.max(0, remainingRef.current - (Date.now() - startedAtRef.current));
      }
      return;
    }

    startedAtRef.current = Date.now();
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      onDismiss(toast.id);
    }, remainingRef.current);

    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
        remainingRef.current = Math.max(0, remainingRef.current - (Date.now() - startedAtRef.current));
      }
    };
  }, [paused, tabHidden, dragging, toast.id, onDismiss]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    if (activePointerIdRef.current !== null) return; // multi-touch guard
    activePointerIdRef.current = e.pointerId;
    dragStartXRef.current = e.clientX;
    committedDragRef.current = false;
    velocityHistoryRef.current = [{ x: e.clientX, t: performance.now() }];
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId || !elRef.current) return;
    const rawDx = e.clientX - dragStartXRef.current;

    // 8px hysteresis before committing to horizontal swipe
    if (!committedDragRef.current) {
      if (Math.abs(rawDx) < DRAG_HYSTERESIS_PX) return;
      committedDragRef.current = true;
      elRef.current.style.transition = 'none';
    }

    const now = performance.now();
    const hist = velocityHistoryRef.current;
    hist.push({ x: e.clientX, t: now });
    // Keep only recent 100ms samples for accurate release velocity
    while (hist.length > 2 && now - hist[0].t > 100) hist.shift();

    const width = elRef.current.offsetWidth || 320;
    // Rubber-band smoothly if pulling left past the origin; 1:1 tracking right to dismiss
    const offset = rawDx < 0 ? rubberband(rawDx, width, 0.55) : rawDx;
    elRef.current.style.transform = `translateX(${offset}px)`;
    elRef.current.style.opacity = `${Math.max(0.25, 1 - Math.max(0, offset) / (width * 0.85))}`;
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    activePointerIdRef.current = null;
    setDragging(false);

    const el = elRef.current;
    if (!el || !committedDragRef.current) return;

    const dx = e.clientX - dragStartXRef.current;
    const hist = velocityHistoryRef.current;
    const first = hist[0];
    const last = hist[hist.length - 1];
    const dtSec = first && last ? Math.max(0.008, (last.t - first.t) / 1000) : 0.1;
    const velocityPxPerSec = first && last ? (last.x - first.x) / dtSec : 0;

    // Project resting point with Apple's exponential decay formula
    const projectedX = dx + projectMomentum(velocityPxPerSec, 0.99);

    if (dx > 0 && projectedX >= SWIPE_DISTANCE_THRESHOLD) {
      triggerHaptic(8);
      el.style.transition = 'transform 180ms var(--ease-out), opacity 180ms var(--ease-out)';
      el.style.transform = 'translateX(115%)';
      el.style.opacity = '0';
      window.setTimeout(() => onDismiss(toast.id), 175);
    } else {
      el.style.transition = 'transform 240ms var(--ease-out), opacity 220ms var(--ease-out)';
      el.style.transform = '';
      el.style.opacity = '';
    }
  };

  return (
    <div
      ref={elRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      className={`vp-toast pointer-events-auto select-none touch-pan-y flex items-start justify-between gap-3 px-4 py-3 rounded-lg border text-xs shadow-xl backdrop-blur-md cursor-grab active:cursor-grabbing ${
        toast.tone === 'success'
          ? 'bg-[#0E0E10]/95 border-[#34D399]/40 text-[#A7F3D0]'
          : toast.tone === 'warning'
            ? 'bg-[#0E0E10]/95 border-[#FBBF24]/40 text-[#FDE68A]'
            : toast.tone === 'error'
              ? 'bg-[#0E0E10]/95 border-[#F87171]/40 text-[#FCA5A5]'
              : 'bg-[#0E0E10]/95 border-[#B91C22]/40 text-[#E0F2FE]'
      }`}
    >
      <span className="leading-relaxed">{toast.message}</span>
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        aria-label="Dismiss notification"
        className="text-[#A19C96] hover:text-[#F7F3EE] shrink-0 cursor-pointer"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

function VenturePulseApp() {
  const initialRoute = useMemo(() => {
    if (typeof window === 'undefined') return { view: 'showcase' as AppView, startupId: null };
    return parseLocationPath(window.location.pathname);
  }, []);
  const [view, setView] = useState<AppView>(initialRoute.view);
  const [selectedStartupId, setSelectedStartupId] = useState<string | null>(initialRoute.startupId);
  const [currency, setCurrency] = useState<CurrencyDisplay>('INR');

  // Auth & Profile
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [aiUsage, setAiUsage] = useState<AiUsageDoc | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [certificateStartup, setCertificateStartup] = useState<StartupTeaser | null>(null);
  const [editingStartup, setEditingStartup] = useState<StartupTeaser | null>(null);
  const [inspectProfileReq, setInspectProfileReq] = useState<ProfileLookupRequest | null>(null);
  const pendingSignupMetaRef = useRef<{ displayName?: string; role?: UserRole; city?: string } | null>(
    null
  );

  // Live Firestore collections
  const [liveStartups, setLiveStartups] = useState<StartupTeaser[]>([]);
  const [startupsLoading, setStartupsLoading] = useState(true);
  const [bookmarkedIds, setBookmarkedIds] = useState<Set<string>>(new Set());
  const [seedBookmarkDeltas, setSeedBookmarkDeltas] = useState<Record<string, number>>({});
  const [threads, setThreads] = useState<ConversationThread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [pendingVaultRequests, setPendingVaultRequests] = useState(0);

  // Toasts
  const [toasts, setToasts] = useState<ToastNotice[]>([]);
  const [toastsHovered, setToastsHovered] = useState(false);
  const scrollProgressRef = useRef<HTMLDivElement>(null);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback((tone: ToastNotice['tone'], message: string) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, tone, message }]);
  }, []);

  // Global GSAP scroll progress bar
  useEffect(() => {
    const bar = scrollProgressRef.current;
    if (!bar) return;
    const st = ScrollTrigger.create({
      start: 0,
      end: 'max',
      onUpdate: (self) => {
        gsap.set(bar, { scaleX: self.progress });
      },
    });
    const raf = requestAnimationFrame(() => ScrollTrigger.refresh());
    return () => {
      cancelAnimationFrame(raf);
      st.kill();
    };
  }, [view, selectedStartupId, startupsLoading]);

  // Refresh ScrollTrigger & scroll top on route transition
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
    const timer = setTimeout(() => ScrollTrigger.refresh(), 120);
    return () => clearTimeout(timer);
  }, [view, selectedStartupId]);

  const navigate = useCallback((nextView: AppView, startupId?: string | null, replace = false) => {
    const resolvedId = nextView === 'dossier' ? (startupId ?? null) : null;
    setView(nextView);
    setSelectedStartupId(resolvedId);
    if (typeof window !== 'undefined') {
      const nextPath = buildPathForView(nextView, resolvedId);
      if (window.location.pathname !== nextPath) {
        if (replace) {
          window.history.replaceState(null, '', nextPath);
        } else {
          window.history.pushState(null, '', nextPath);
        }
      }
    }
  }, []);

  // Sync browser Back/Forward buttons with app view
  useEffect(() => {
    const handlePopState = () => {
      const parsed = parseLocationPath(window.location.pathname);
      setView(parsed.view);
      setSelectedStartupId(parsed.startupId);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Initialize Google Analytics 4 once on mount
  useEffect(() => {
    initAnalytics();
  }, []);

  // Track view changes (both GA4 and privacy-safe Firestore aggregate log)
  useEffect(() => {
    if (view === 'admin') return;
    trackEvent({
      eventType: 'page_view',
      view,
      targetId: view === 'dossier' ? selectedStartupId || undefined : undefined,
    });
  }, [view, selectedStartupId]);

  // Listen to Firebase Auth state and bootstrap user/profile docs
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setUser(fbUser);
      setAuthReady(true);

      if (!fbUser) {
        setProfile(null);
        setAiUsage(null);
        setBookmarkedIds(new Set());
        setThreads([]);
        setPendingVaultRequests(0);
        return;
      }

      const now = new Date().toISOString();
      const extra = pendingSignupMetaRef.current;
      pendingSignupMetaRef.current = null;

      try {
        // Private user PII doc
        const userRef = doc(db, 'users', fbUser.uid);
        const userSnap = await getDoc(userRef);
        if (!userSnap.exists()) {
          await setDoc(userRef, {
            uid: fbUser.uid,
            email: fbUser.email || 'unknown@venturepulse.in',
            provider: fbUser.providerData[0]?.providerId || 'password',
            onboardingComplete: Boolean(extra?.role),
            createdAt: now,
            updatedAt: now,
          });
          trackEvent({
            eventType: 'signup',
            view: 'showcase',
            label: extra?.role || 'founder',
          });
        }

        // Public profile doc
        const profRef = doc(db, 'publicProfiles', fbUser.uid);
        const profSnap = await getDoc(profRef);
        if (!profSnap.exists()) {
          const initialProfile: PublicProfile = {
            uid: fbUser.uid,
            displayName: (
              extra?.displayName ||
              fbUser.displayName ||
              fbUser.email?.split('@')[0] ||
              'Builder'
            ).slice(0, 80),
            photoURL: fbUser.photoURL || '',
            role: extra?.role || 'founder',
            city: extra?.city || 'Bengaluru',
            region: 'India',
            headline: '',
            bio: '',
            organization: '',
            linkedinUrl: '',
            ticketSizeInr: '',
            focusSectors: [],
            verificationStatus: 'unverified',
            updatedAt: now,
          };
          await setDoc(profRef, initialProfile);
          setProfile(initialProfile);
        } else {
          setProfile(profSnap.data() as PublicProfile);
        }

        // Initialize AI quota doc if missing
        const usageRef = doc(db, 'aiUsage', fbUser.uid);
        const usageSnap = await getDoc(usageRef);
        if (!usageSnap.exists()) {
          const initUsage: AiUsageDoc = {
            uid: fbUser.uid,
            windowDate: getUtcToday(),
            dailyCount: 0,
            totalEvaluations: 0,
            startupCooldowns: {},
          };
          await setDoc(usageRef, initUsage);
          setAiUsage(initUsage);
        } else {
          setAiUsage(usageSnap.data() as AiUsageDoc);
        }
      } catch (err) {
        console.error('Auth bootstrap error:', err);
      }
    });

    return () => unsub();
  }, []);

  // Real-time public startups teaser feed (accessible to guests & signed-in users)
  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'startups'), orderBy('createdAt', 'desc')),
      (snap) => {
        setLiveStartups(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StartupTeaser, 'id'>) }))
        );
        setStartupsLoading(false);
      },
      (err) => {
        console.error('Startups snapshot error:', err);
        setStartupsLoading(false);
      }
    );
    return () => unsub();
  }, []);

  // Real-time owner-scoped subscriptions once signed in
  useEffect(() => {
    if (!authReady || !user) return;

    const unsubUsage = onSnapshot(
      doc(db, 'aiUsage', user.uid),
      (snap) => {
        if (snap.exists()) setAiUsage(snap.data() as AiUsageDoc);
      },
      (err) => handleFirestoreError(err, OperationType.GET, `aiUsage/${user.uid}`)
    );

    const unsubBookmarks = onSnapshot(
      query(collection(db, 'bookmarks'), where('uid', '==', user.uid)),
      (snap) => {
        setBookmarkedIds(
          new Set(snap.docs.map((d) => String((d.data() as { startupId: string }).startupId)))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'bookmarks')
    );

    const unsubThreads = onSnapshot(
      query(collection(db, 'conversations'), where('participantIds', 'array-contains', user.uid)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ConversationThread, 'id'>) }))
          .sort(
            (a, b) =>
              new Date(b.lastMessageAt || b.createdAt).getTime() -
              new Date(a.lastMessageAt || a.createdAt).getTime()
          );
        setThreads(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'conversations')
    );

    return () => {
      unsubUsage();
      unsubBookmarks();
      unsubThreads();
    };
  }, [authReady, user]);

  // Track pending vault requests badge across founder's own startups
  useEffect(() => {
    if (!user) {
      setPendingVaultRequests(0);
      return;
    }
    const mine = liveStartups.filter((s) => s.ownerUid === user.uid);
    if (mine.length === 0) {
      setPendingVaultRequests(0);
      return;
    }

    const counts = new Map<string, number>();
    const unsubs = mine.map((s) =>
      onSnapshot(
        query(collection(db, 'startups', s.id, 'accessGrants'), where('ownerUid', '==', user.uid)),
        (snap) => {
          const pending = snap.docs.filter(
            (d) => (d.data() as { status?: string }).status === 'pending'
          ).length;
          counts.set(s.id, pending);
          setPendingVaultRequests(Array.from(counts.values()).reduce((a, b) => a + b, 0));
        },
        () => {}
      )
    );
    return () => unsubs.forEach((u) => u());
  }, [user, liveStartups]);

  // Soft-launch mode: keep curated samples full-screen at 0 live startups, show as benchmarks below 4 live startups, retire at 4+
  const seededList = useMemo(
    () =>
      SEEDED_INDIA_STARTUPS.map((b) => ({
        ...b.teaser,
        bookmarkCount: b.teaser.bookmarkCount + (seedBookmarkDeltas[b.teaser.id] || 0),
      })),
    [seedBookmarkDeltas]
  );
  const showingSamples = !startupsLoading && liveStartups.length === 0;
  const showcasePrimary = liveStartups.length > 0 ? liveStartups : seededList;
  const benchmarkSamples =
    !startupsLoading && liveStartups.length > 0 && liveStartups.length < 4 ? seededList : [];
  const allStartups = useMemo(() => {
    if (liveStartups.length === 0) return seededList;
    if (liveStartups.length < 4) return [...liveStartups, ...seededList];
    return liveStartups;
  }, [liveStartups, seededList]);

  const selectedStartup = useMemo(
    () => allStartups.find((s) => s.id === selectedStartupId) || null,
    [allStartups, selectedStartupId]
  );

  const unreadMessages = useMemo(
    () => (user ? threads.filter((t) => Boolean(t.unreadBy?.[user.uid])).length : 0),
    [threads, user]
  );

  async function handleToggleBookmark(startup: StartupTeaser) {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    const alreadySaved = bookmarkedIds.has(startup.id);
    const bmId = `${user.uid}_${startup.id}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);

    try {
      if (alreadySaved) {
        await deleteDoc(doc(db, 'bookmarks', bmId));
        if (startup.isSeeded) {
          setSeedBookmarkDeltas((prev) => ({ ...prev, [startup.id]: 0 }));
        } else {
          await updateDoc(doc(db, 'startups', startup.id), {
            bookmarkCount: increment(-1),
          }).catch(() => {});
        }
        notify('info', `Removed ${startup.title} from saved watchlist.`);
      } else {
        await setDoc(doc(db, 'bookmarks', bmId), {
          uid: user.uid,
          startupId: startup.id,
          createdAt: new Date().toISOString(),
        });
        if (startup.isSeeded) {
          setSeedBookmarkDeltas((prev) => ({ ...prev, [startup.id]: 1 }));
        } else {
          await updateDoc(doc(db, 'startups', startup.id), {
            bookmarkCount: increment(1),
          }).catch(() => {});
        }
        triggerHaptic(10);
        trackEvent({
          eventType: 'bookmark',
          view,
          label: startup.title,
          targetId: startup.id,
        });
        notify('success', `Saved ${startup.title} to your watchlist.`);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `bookmarks/${bmId}`);
    }
  }

  async function handleStartMessage(startup: StartupTeaser) {
    if (!user || !profile) {
      setAuthModalOpen(true);
      notify('info', 'Sign in to start a private conversation with the founder.');
      return;
    }
    if (startup.ownerUid === user.uid) {
      notify('info', 'This is your own startup.');
      return;
    }

    const threadId = getDeterministicThreadId(user.uid, startup.ownerUid, startup.id);
    const alreadyLoaded = threads.find((t) => t.id === threadId);
    if (alreadyLoaded) {
      setActiveThreadId(threadId);
      navigate('messages');
      return;
    }

    const threadRef = doc(db, 'conversations', threadId);
    try {
      const existing = await getDoc(threadRef).catch(() => null);
      if (!existing || !existing.exists()) {
        const now = new Date().toISOString();
        const myPhoto = profile.photoURL && profile.photoURL.startsWith('https://') ? profile.photoURL : '';
        await setDoc(threadRef, {
          participantIds: [user.uid, startup.ownerUid],
          participants: {
            [user.uid]: {
              displayName: profile.displayName,
              role: profile.role,
              city: profile.city,
              organization: profile.organization || '',
              ...(myPhoto ? { photoURL: myPhoto } : {}),
            },
            [startup.ownerUid]: {
              displayName: startup.ownerName,
              role: (startup.ownerRole as UserRole) || 'founder',
              city: startup.city,
              organization: startup.title,
            },
          },
          startupId: startup.id,
          startupTitle: startup.title,
          startupStage: startup.stage,
          startupCity: startup.city,
          startupScore: startup.aiScore,
          isSampleThread: Boolean(startup.isSeeded),
          lastMessageText: '',
          lastSenderId: user.uid,
          lastMessageAt: now,
          unreadBy: { [user.uid]: false, [startup.ownerUid]: false },
          lastReadAt: { [user.uid]: now },
          blockedBy: { [user.uid]: false, [startup.ownerUid]: false },
          createdAt: now,
        });
        trackEvent({
          eventType: 'message_started',
          view: 'messages',
          label: startup.title,
          targetId: startup.id,
        });
      }
      setActiveThreadId(threadId);
      navigate('messages');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `conversations/${threadId}`);
      notify('error', 'Could not open conversation. Please try again in a moment.');
    }
  }

  async function handleSaveProfile(updated: Partial<PublicProfile>) {
    if (!user || !profile) return;
    const now = new Date().toISOString();
    const merged: PublicProfile = { ...profile, ...updated, uid: user.uid, updatedAt: now };
    const clean = Object.fromEntries(
      Object.entries(merged).filter(([, v]) => v !== undefined)
    ) as PublicProfile;
    try {
      await setDoc(doc(db, 'publicProfiles', user.uid), clean);
      await updateDoc(doc(db, 'users', user.uid), {
        onboardingComplete: true,
        updatedAt: now,
      }).catch(() => {});
      setProfile(clean);
      notify('success', 'Profile & credibility links updated.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `publicProfiles/${user.uid}`);
      throw err;
    }
  }

  async function handleSignOut() {
    await signOut(auth);
    notify('info', 'Signed out.');
    navigate('showcase');
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#0E0E10] text-[#F7F3EE]">
      <TopBar
        view={view}
        onNavigate={(next) => navigate(next)}
        userEmail={user?.email ?? null}
        isAdmin={isAdminEmail(user?.email)}
        profile={profile}
        unreadMessages={unreadMessages}
        pendingVaultRequests={pendingVaultRequests}
        onOpenAuth={() => setAuthModalOpen(true)}
        onOpenProfile={() => navigate('profile')}
        onOpenAdmin={() => navigate('admin')}
        onSignOut={() => void handleSignOut()}
        scrollProgressRef={scrollProgressRef}
      />

      <main className="flex-1">
        {view === 'showcase' && (
          <ShowcaseView
            startups={showcasePrimary}
            benchmarkSamples={benchmarkSamples}
            loading={startupsLoading}
            showingSamples={showingSamples}
            currency={currency}
            onCurrencyChange={setCurrency}
            bookmarkedIds={bookmarkedIds}
            onToggleBookmark={(s) => void handleToggleBookmark(s)}
            onOpenDossier={(id) => {
              const target = allStartups.find((s) => s.id === id);
              trackEvent({
                eventType: 'dossier_view',
                view: 'dossier',
                label: target?.title || id,
                targetId: id,
              });
              navigate('dossier', id);
            }}
            onOpenSubmit={() => navigate('submit')}
          />
        )}

        {view === 'dossier' && selectedStartup && (
          <DossierView
            startup={selectedStartup}
            currency={currency}
            onCurrencyChange={setCurrency}
            currentUid={user?.uid ?? null}
            currentProfile={profile}
            isBookmarked={bookmarkedIds.has(selectedStartup.id)}
            onToggleBookmark={(s) => void handleToggleBookmark(s)}
            onBack={() => navigate('showcase')}
            onOpenAuth={() => setAuthModalOpen(true)}
            onStartMessage={(s) => void handleStartMessage(s)}
            onOpenCertificate={(s) => setCertificateStartup(s)}
            onEditStartup={(s) => setEditingStartup(s)}
            onInspectProfile={(req) => setInspectProfileReq(req)}
            onNotify={notify}
          />
        )}

        {view === 'dossier' && !selectedStartup && (
          <div className="max-w-lg mx-auto px-4 py-24 text-center">
            <div className="bg-[#16161A] border border-white/[0.08] rounded-xl p-10 space-y-4">
              {startupsLoading ? (
                <>
                  <div className="w-8 h-8 rounded-full border-2 border-[#DC4A50] border-t-transparent vp-spinner mx-auto" />
                  <h1 className="text-lg font-semibold text-[#F7F3EE]">Loading startup dossier…</h1>
                  <p className="text-xs text-[#A19C96]">
                    Fetching live India startup records and AI benchmarks.
                  </p>
                </>
              ) : (
                <>
                  <h1 className="text-xl font-bold text-[#F7F3EE]">Startup pitch not found</h1>
                  <p className="text-sm text-[#A19C96]">
                    This listing may have been removed or the shared link may have expired.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate('showcase')}
                    className="px-5 py-2.5 text-xs font-semibold rounded-lg bg-[#9E161E] text-[#F7F3EE] hover:bg-[#B91C22] cursor-pointer"
                  >
                    Back to Showcase
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {view === 'submit' && (
          <SubmitIdeaView
            currentUid={user?.uid ?? null}
            currentProfile={profile}
            existingStartups={allStartups}
            aiUsage={aiUsage}
            currency={currency}
            onOpenAuth={() => setAuthModalOpen(true)}
            onCreated={(id) => {
              trackEvent({
                eventType: 'pitch_submitted',
                view: 'submit',
                targetId: id,
              });
              navigate('dossier', id);
            }}
            onCancel={() => navigate('showcase')}
            onNotify={notify}
          />
        )}

        {view === 'dashboard' && (
          <DashboardView
            currentUid={user?.uid ?? null}
            currentProfile={profile}
            allStartups={allStartups}
            bookmarkedIds={bookmarkedIds}
            aiUsage={aiUsage}
            currency={currency}
            onOpenAuth={() => setAuthModalOpen(true)}
            onOpenDossier={(id) => navigate('dossier', id)}
            onOpenSubmit={() => navigate('submit')}
            onToggleBookmark={(s) => void handleToggleBookmark(s)}
            onOpenCertificate={(s) => setCertificateStartup(s)}
            onEditStartup={(s) => setEditingStartup(s)}
            onInspectProfile={(req) => setInspectProfileReq(req)}
            onNotify={notify}
          />
        )}

        {view === 'messages' && (
          <MessagesView
            currentUid={user?.uid ?? null}
            currentProfile={profile}
            threads={threads}
            startups={allStartups}
            activeThreadId={activeThreadId}
            onSelectThread={(id) => setActiveThreadId(id)}
            onStartMessage={(s) => void handleStartMessage(s)}
            onOpenAuth={() => setAuthModalOpen(true)}
            onOpenDossier={(id) => navigate('dossier', id)}
            onInspectProfile={(req) => setInspectProfileReq(req)}
            onNotify={notify}
          />
        )}

        {view === 'profile' && (
          <ProfileView
            userEmail={user?.email ?? null}
            profile={profile}
            myPitchCount={user ? liveStartups.filter((s) => s.ownerUid === user.uid).length : 0}
            savedCount={bookmarkedIds.size}
            onBack={() => navigate('showcase')}
            onOpenAuth={() => setAuthModalOpen(true)}
            onSave={handleSaveProfile}
          />
        )}

        {view === 'admin' && (
          <AdminView
            userEmail={user?.email ?? null}
            emailVerified={Boolean(user?.emailVerified)}
            liveStartups={liveStartups}
            currency={currency}
            onBack={() => navigate('showcase')}
            onOpenAuth={() => setAuthModalOpen(true)}
            onOpenDossier={(id) => navigate('dossier', id)}
            onNotify={notify}
          />
        )}
      </main>

      <footer className="border-t border-[#F7F3EE]/10 bg-[#0A0A0A]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#A8A29E]">
          <div>
            <span className="font-display font-bold uppercase tracking-wide text-[#F7F3EE]">VenturePulse</span>
            <span className="mx-2 text-[#DC4A50]">·</span>
            <span>India-first startup showcase &amp; IP-gated deal room</span>
          </div>
          <p className="max-w-lg sm:text-right">
            AI ratings are informational market analysis, not SEBI-registered investment advice. No equity transactions occur on-platform.
          </p>
        </div>
      </footer>

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthSuccess={(extra) => {
          if (extra) pendingSignupMetaRef.current = extra;
          notify('success', 'Signed in to VenturePulse.');
        }}
      />

      <CertificateModal
        startup={certificateStartup}
        onClose={() => setCertificateStartup(null)}
      />

      <EditStartupModal
        startup={editingStartup}
        currentUid={user?.uid ?? null}
        currency={currency}
        onClose={() => setEditingStartup(null)}
        onNotify={notify}
      />

      <PublicProfileModal
        request={inspectProfileReq}
        onClose={() => setInspectProfileReq(null)}
      />

      {/* Toast Notifications (Sonner-style: hover/tab pause + momentum swipe-to-dismiss) */}
      <div
        aria-live="polite"
        onPointerEnter={() => setToastsHovered(true)}
        onPointerLeave={() => setToastsHovered(false)}
        className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm w-[calc(100%-2.5rem)] pointer-events-none"
      >
        {toasts.map((t) => (
          <ToastItem
            key={t.id}
            toast={t}
            paused={toastsHovered}
            onDismiss={dismissToast}
          />
        ))}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <VenturePulseApp />
      <Analytics />
    </ErrorBoundary>
  );
}
