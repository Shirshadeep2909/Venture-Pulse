import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Download,
  Eye,
  Filter,
  Globe,
  Laptop,
  Lock,
  MessageSquare,
  RefreshCw,
  Rocket,
  Search,
  Shield,
  Smartphone,
  Sparkles,
  Tablet,
  Trash2,
  Users,
} from 'lucide-react';
import { db, firebaseProjectId } from '../lib/firebase';
import { ADMIN_EMAIL, getGaMeasurementId, isAdminEmail } from '../lib/analytics';
import { formatFunding, formatShortDate } from '../lib/utils';
import type {
  AiUsageDoc,
  AnalyticsEvent,
  AnalyticsEventType,
  CurrencyDisplay,
  PrivateUserRecord,
  PublicProfile,
  StartupTeaser,
  ToastNotice,
} from '../types';

interface AdminViewProps {
  userEmail: string | null;
  emailVerified: boolean;
  liveStartups: StartupTeaser[];
  currency: CurrencyDisplay;
  onBack: () => void;
  onOpenAuth: () => void;
  onOpenDossier: (startupId: string) => void;
  onNotify: (tone: ToastNotice['tone'], message: string) => void;
}

type AdminTab = 'overview' | 'entries' | 'submissions' | 'users';
type DateRange = '7d' | '14d' | '30d' | 'all';

const EVENT_LABELS: Record<AnalyticsEventType, string> = {
  page_view: 'Page view',
  dossier_view: 'Dossier opened',
  sector_filter: 'Category filter',
  search_query: 'Search entered',
  bookmark: 'Watchlist save',
  message_started: 'Chat started',
  pitch_submitted: 'Pitch submitted',
  signup: 'New sign-up',
};

function getRangeCutoff(range: DateRange): number {
  if (range === 'all') return 0;
  const days = range === '7d' ? 7 : range === '14d' ? 14 : 30;
  return Date.now() - days * 86_400_000;
}

function csvEscape(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\n]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}

function downloadCsv(filename: string, headers: string[], rows: unknown[][]): void {
  const content = [headers.map(csvEscape).join(','), ...rows.map((r) => r.map(csvEscape).join(','))].join('\n');
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function AdminView({
  userEmail,
  emailVerified,
  liveStartups,
  currency,
  onBack,
  onOpenAuth,
  onOpenDossier,
  onNotify,
}: AdminViewProps) {
  const authorized = isAdminEmail(userEmail) && emailVerified;
  const gaId = getGaMeasurementId();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [range, setRange] = useState<DateRange>('14d');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastRefreshed, setLastRefreshed] = useState<string | null>(null);

  const [events, setEvents] = useState<AnalyticsEvent[]>([]);
  const [users, setUsers] = useState<PrivateUserRecord[]>([]);
  const [profiles, setProfiles] = useState<Record<string, PublicProfile>>({});
  const [usageMap, setUsageMap] = useState<Record<string, AiUsageDoc>>({});

  const [eventFilter, setEventFilter] = useState<'all' | AnalyticsEventType>('all');
  const [userSearch, setUserSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!authorized) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const [evSnap, usersSnap, profSnap, usageSnap] = await Promise.all([
        getDocs(query(collection(db, 'analyticsEvents'), orderBy('createdAt', 'desc'), limit(400))),
        getDocs(query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(200))),
        getDocs(query(collection(db, 'publicProfiles'), limit(200))),
        getDocs(query(collection(db, 'aiUsage'), limit(200))),
      ]);

      setEvents(evSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AnalyticsEvent, 'id'>) })));
      setUsers(usersSnap.docs.map((d) => d.data() as PrivateUserRecord));

      const pMap: Record<string, PublicProfile> = {};
      profSnap.docs.forEach((d) => {
        const data = d.data() as PublicProfile;
        pMap[data.uid || d.id] = data;
      });
      setProfiles(pMap);

      const uMap: Record<string, AiUsageDoc> = {};
      usageSnap.docs.forEach((d) => {
        const data = d.data() as AiUsageDoc;
        uMap[data.uid || d.id] = data;
      });
      setUsageMap(uMap);
      setLastRefreshed(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to load admin metrics.';
      setErrorMsg(message);
    } finally {
      setLoading(false);
    }
  }, [authorized]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredEvents = useMemo(() => {
    const cutoff = getRangeCutoff(range);
    if (!cutoff) return events;
    return events.filter((e) => new Date(e.createdAt).getTime() >= cutoff);
  }, [events, range]);

  const metrics = useMemo(() => {
    const pageViews = filteredEvents.filter((e) => e.eventType === 'page_view');
    const uniqueSessions = new Set(filteredEvents.map((e) => e.sessionId)).size;
    const dossierViews = filteredEvents.filter((e) => e.eventType === 'dossier_view').length;
    const searches = filteredEvents.filter((e) => e.eventType === 'search_query').length;
    const chatsStarted = filteredEvents.filter((e) => e.eventType === 'message_started').length;
    const totalAiEvals = Object.values(usageMap).reduce(
      (sum, u) => sum + (Number(u.totalEvaluations) || 0),
      0
    );

    return {
      pageViews: pageViews.length,
      uniqueSessions,
      dossierViews,
      searches,
      chatsStarted,
      totalUsers: users.length,
      livePitches: liveStartups.length,
      totalAiEvals,
    };
  }, [filteredEvents, usageMap, users.length, liveStartups.length]);

  const dailySeries = useMemo(() => {
    const days = range === '7d' ? 7 : range === '30d' ? 30 : 14;
    const buckets: Array<{ dateKey: string; label: string; views: number; sessions: Set<string> }> = [];
    for (let i = days - 1; i >= 0; i -= 1) {
      const d = new Date(Date.now() - i * 86_400_000);
      const key = d.toISOString().slice(0, 10);
      buckets.push({
        dateKey: key,
        label: d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
        views: 0,
        sessions: new Set(),
      });
    }
    const byKey = new Map(buckets.map((b) => [b.dateKey, b]));
    filteredEvents.forEach((ev) => {
      const b = byKey.get(ev.dateKey);
      if (!b) return;
      if (ev.eventType === 'page_view') b.views += 1;
      b.sessions.add(ev.sessionId);
    });
    return buckets.map((b) => ({
      date: b.label,
      views: b.views,
      visitors: b.sessions.size,
    }));
  }, [filteredEvents, range]);

  const topViews = useMemo(() => {
    const counts = new Map<string, number>();
    filteredEvents
      .filter((e) => e.eventType === 'page_view')
      .forEach((e) => {
        counts.set(e.view, (counts.get(e.view) || 0) + 1);
      });
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name: name.charAt(0).toUpperCase() + name.slice(1), count }))
      .sort((a, b) => b.count - a.count);
  }, [filteredEvents]);

  const deviceSplit = useMemo(() => {
    const seen = new Map<string, 'mobile' | 'tablet' | 'desktop'>();
    filteredEvents.forEach((e) => {
      if (!seen.has(e.sessionId)) seen.set(e.sessionId, e.device);
    });
    const counts = { desktop: 0, mobile: 0, tablet: 0 };
    seen.forEach((dev) => {
      counts[dev] += 1;
    });
    const total = Math.max(1, seen.size);
    return {
      total: seen.size,
      desktop: { count: counts.desktop, pct: Math.round((counts.desktop / total) * 100) },
      mobile: { count: counts.mobile, pct: Math.round((counts.mobile / total) * 100) },
      tablet: { count: counts.tablet, pct: Math.round((counts.tablet / total) * 100) },
    };
  }, [filteredEvents]);

  const topReferrers = useMemo(() => {
    const seen = new Map<string, string>();
    filteredEvents.forEach((e) => {
      if (!seen.has(e.sessionId)) seen.set(e.sessionId, e.referrer || 'direct');
    });
    const counts = new Map<string, number>();
    seen.forEach((ref) => counts.set(ref, (counts.get(ref) || 0) + 1));
    return Array.from(counts.entries())
      .map(([host, count]) => ({ host, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [filteredEvents]);

  const topStartupsOpened = useMemo(() => {
    const counts = new Map<string, { label: string; targetId?: string; count: number }>();
    filteredEvents
      .filter((e) => e.eventType === 'dossier_view' && e.label)
      .forEach((e) => {
        const key = e.targetId || e.label!;
        const prev = counts.get(key);
        counts.set(key, {
          label: e.label!,
          targetId: e.targetId,
          count: (prev?.count || 0) + 1,
        });
      });
    return Array.from(counts.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [filteredEvents]);

  const aggregatedSearches = useMemo(() => {
    const map = new Map<string, { term: string; count: number; lastSeen: string }>();
    filteredEvents
      .filter((e) => e.eventType === 'search_query' && e.label)
      .forEach((e) => {
        const key = e.label!.toLowerCase();
        const prev = map.get(key);
        if (!prev) {
          map.set(key, { term: e.label!, count: 1, lastSeen: e.createdAt });
        } else {
          prev.count += 1;
          if (e.createdAt > prev.lastSeen) prev.lastSeen = e.createdAt;
        }
      });
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [filteredEvents]);

  const aggregatedSectors = useMemo(() => {
    const map = new Map<string, number>();
    filteredEvents
      .filter((e) => e.eventType === 'sector_filter' && e.label)
      .forEach((e) => {
        map.set(e.label!, (map.get(e.label!) || 0) + 1);
      });
    return Array.from(map.entries())
      .map(([sector, count]) => ({ sector, count }))
      .sort((a, b) => b.count - a.count);
  }, [filteredEvents]);

  const streamEvents = useMemo(() => {
    const list =
      eventFilter === 'all'
        ? filteredEvents
        : filteredEvents.filter((e) => e.eventType === eventFilter);
    return list.slice(0, 100);
  }, [filteredEvents, eventFilter]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (!q) return true;
      const p = profiles[u.uid];
      return (
        u.email.toLowerCase().includes(q) ||
        (p?.displayName || '').toLowerCase().includes(q) ||
        (p?.city || '').toLowerCase().includes(q) ||
        (p?.role || '').toLowerCase().includes(q)
      );
    });
  }, [users, profiles, userSearch]);

  async function handleRemoveStartup(startup: StartupTeaser) {
    setDeletingId(startup.id);
    try {
      await deleteDoc(doc(db, 'startups', startup.id));
      onNotify('success', `Removed "${startup.title}" from the showcase.`);
      setConfirmDeleteId(null);
    } catch {
      onNotify('error', 'Failed to remove startup. Please verify admin permissions.');
    } finally {
      setDeletingId(null);
    }
  }

  function handleExportUsersCsv() {
    const rows = filteredUsers.map((u) => {
      const p = profiles[u.uid];
      const ai = usageMap[u.uid];
      return [
        p?.displayName || '',
        u.email,
        p?.role || '',
        p?.city || '',
        p?.organization || '',
        p?.verificationStatus || 'unverified',
        ai?.totalEvaluations ?? 0,
        u.provider || '',
        u.createdAt,
      ];
    });
    downloadCsv(
      `venturepulse-users-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Name', 'Email', 'Role', 'City', 'Organization', 'Verification', 'AI Evals', 'Provider', 'Joined At'],
      rows
    );
    onNotify('success', 'Exported users CSV.');
  }

  function handleExportEventsCsv() {
    const rows = filteredEvents.map((e) => [
      e.createdAt,
      e.eventType,
      e.view,
      e.label || '',
      e.targetId || '',
      e.device,
      e.referrer,
      e.sessionId,
      e.uid || 'guest',
    ]);
    downloadCsv(
      `venturepulse-analytics-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Timestamp', 'Event', 'View', 'Label', 'Target ID', 'Device', 'Referrer', 'Session', 'User'],
      rows
    );
    onNotify('success', 'Exported analytics CSV.');
  }

  if (!userEmail) {
    return (
      <div className="max-w-[760px] mx-auto px-4 sm:px-6 py-24 text-center">
        <div className="w-12 h-12 rounded-xl bg-[#9E161E]/20 border border-[#DC4A50]/30 flex items-center justify-center mx-auto mb-5">
          <Lock className="w-5 h-5 text-[#DC4A50]" />
        </div>
        <h1 className="font-display text-3xl uppercase tracking-tight text-[#F7F3EE]">
          Admin Console Locked
        </h1>
        <p className="mt-2 text-sm text-[#A19C96]">
          Sign in with your verified platform owner account to view site traffic, search queries, and submissions.
        </p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={onOpenAuth}
            className="px-5 py-2.5 text-xs font-bold uppercase tracking-[0.06em] rounded-md bg-[#9E161E] text-[#F7F3EE] hover:bg-[#B91C22] cursor-pointer"
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={onBack}
            className="px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.06em] rounded-md bg-[#16161A] border border-[#F7F3EE]/12 text-[#F7F3EE] hover:bg-[#202026] cursor-pointer"
          >
            Back to Showcase
          </button>
        </div>
      </div>
    );
  }

  if (!authorized) {
    return (
      <div className="max-w-[760px] mx-auto px-4 sm:px-6 py-24 text-center">
        <div className="w-12 h-12 rounded-xl bg-[#9E161E]/20 border border-[#DC4A50]/30 flex items-center justify-center mx-auto mb-5">
          <Shield className="w-5 h-5 text-[#DC4A50]" />
        </div>
        <h1 className="font-display text-3xl uppercase tracking-tight text-[#F7F3EE]">
          Access Restricted
        </h1>
        <p className="mt-2 text-sm text-[#A19C96] max-w-md mx-auto">
          {isAdminEmail(userEmail)
            ? 'Please sign in with Google using your verified email address so Firestore security rules can authorize admin access.'
            : `This console is strictly locked to the verified VenturePulse owner (${ADMIN_EMAIL}).`}
        </p>
        <button
          type="button"
          onClick={onBack}
          className="mt-6 px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.06em] rounded-md bg-[#16161A] border border-[#F7F3EE]/12 text-[#F7F3EE] hover:bg-[#202026] cursor-pointer"
        >
          Return to Showcase
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#F7F3EE]/10 pb-6">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs text-[#A19C96] hover:text-[#F7F3EE] mb-3 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Showcase
          </button>
          <div className="flex items-center gap-2.5">
            <Shield className="w-5 h-5 text-[#DC4A50]" />
            <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#DC4A50]">
              Owner-Only Analytics &amp; Moderation
            </span>
          </div>
          <h1 className="mt-1 font-display text-3xl sm:text-4xl uppercase tracking-tight text-[#F7F3EE]">
            Admin Console
          </h1>
          <p className="mt-1 text-xs text-[#A19C96]">
            Aggregate traffic, visitor searches, registered members, and live startup submissions. Private 1-on-1 chat bodies remain strictly participant-only.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md bg-[#16161A] border border-[#F7F3EE]/10 p-0.5">
            {(['7d', '14d', '30d', 'all'] as DateRange[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`px-2.5 py-1.5 text-[11px] font-mono uppercase rounded cursor-pointer transition-colors ${
                  range === r
                    ? 'bg-[#9E161E] text-[#F7F3EE]'
                    : 'text-[#A19C96] hover:text-[#F7F3EE]'
                }`}
              >
                {r === 'all' ? 'All' : r}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExportEventsCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md bg-[#16161A] border border-[#F7F3EE]/12 text-[#E5E0D8] hover:bg-[#202026] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>

          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md bg-[#9E161E] text-[#F7F3EE] hover:bg-[#B91C22] disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            {loading ? 'Refreshing…' : lastRefreshed ? `Updated ${lastRefreshed}` : 'Refresh'}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-lg bg-[#9E161E]/15 border border-[#DC4A50]/40 text-xs text-[#FCA5A5]">
          Could not load Firestore admin data: {errorMsg}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Page Views', value: metrics.pageViews, icon: Eye, accent: 'text-[#F7F3EE]' },
          { label: 'Unique Sessions', value: metrics.uniqueSessions, icon: Activity, accent: 'text-[#DC4A50]' },
          { label: 'Registered Users', value: metrics.totalUsers, icon: Users, accent: 'text-[#F7F3EE]' },
          { label: 'Live Pitches', value: metrics.livePitches, icon: Rocket, accent: 'text-[#34D399]' },
          { label: 'Dossiers Opened', value: metrics.dossierViews, icon: BarChart3, accent: 'text-[#F7F3EE]' },
          { label: 'AI Evals Run', value: metrics.totalAiEvals, icon: Sparkles, accent: 'text-[#FBBF24]' },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="p-4 rounded-xl bg-[#16161A] border border-[#F7F3EE]/10 flex flex-col justify-between gap-2"
            >
              <div className="flex items-center justify-between text-[#A19C96]">
                <span className="text-[11px] uppercase tracking-[0.06em] font-medium">
                  {kpi.label}
                </span>
                <Icon className="w-3.5 h-3.5" />
              </div>
              <p className={`font-mono text-2xl font-semibold tabular-nums ${kpi.accent}`}>
                {kpi.value.toLocaleString('en-IN')}
              </p>
            </div>
          );
        })}
      </div>

      {/* Sub-navigation tabs */}
      <div className="flex items-center gap-2 overflow-x-auto border-b border-[#F7F3EE]/10 pb-2">
        {(
          [
            { id: 'overview', label: 'Traffic & GA4' },
            { id: 'entries', label: `Searches & Activity (${filteredEvents.length})` },
            { id: 'submissions', label: `Submitted Pitches (${liveStartups.length})` },
            { id: 'users', label: `Members (${users.length})` },
          ] as Array<{ id: AdminTab; label: string }>
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-2 text-xs font-semibold uppercase tracking-[0.05em] rounded-md whitespace-nowrap cursor-pointer transition-colors ${
              tab === t.id
                ? 'bg-[#9E161E] text-[#F7F3EE]'
                : 'text-[#A19C96] hover:text-[#F7F3EE] hover:bg-[#16161A]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: OVERVIEW */}
      {tab === 'overview' && (
        <div className="space-y-5">
          {/* Google Analytics 4 Connection Card */}
          <div className="p-5 rounded-xl bg-gradient-to-r from-[#3B070C]/55 via-[#16161A] to-[#16161A] border border-[#DC4A50]/25 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                {gaId ? (
                  <CheckCircle2 className="w-4 h-4 text-[#34D399]" />
                ) : (
                  <BarChart3 className="w-4 h-4 text-[#DC4A50]" />
                )}
                <h2 className="text-sm font-semibold text-[#F7F3EE]">
                  Google Analytics 4 {gaId ? `Connected (${gaId})` : 'Ready to Connect'}
                </h2>
              </div>
              {gaId ? (
                <p className="text-xs text-[#C7C2BC]">
                  Page views, dossier opens, searches, category filters, bookmarks, sign-ups, and pitch submissions are streaming to GA4 with anonymized IP.
                </p>
              ) : (
                <p className="text-xs text-[#C7C2BC] max-w-2xl leading-relaxed">
                  Built-in Firestore tracking is already live right now. To also forward traffic to Google Analytics 4 (countries, bounce rate, acquisition), create a GA4 Web Stream at{' '}
                  <span className="font-mono text-[#F7F3EE]">analytics.google.com</span>, copy its{' '}
                  <span className="font-mono text-[#F7F3EE]">G-XXXXXXXXXX</span> Measurement ID, and add it as{' '}
                  <span className="font-mono text-[#DC4A50]">VITE_GA_MEASUREMENT_ID</span> in AI Studio Secrets.
                </p>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href="https://analytics.google.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-[#202026] border border-[#F7F3EE]/15 text-[#F7F3EE] hover:bg-[#2A2A32]"
              >
                Open GA4
                <ArrowUpRight className="w-3.5 h-3.5" />
              </a>
              <a
                href={`https://console.firebase.google.com/project/${firebaseProjectId}/overview`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-[#16161A] border border-[#F7F3EE]/12 text-[#C7C2BC] hover:text-[#F7F3EE]"
              >
                Firebase
                <ArrowUpRight className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 p-5 rounded-xl bg-[#16161A] border border-[#F7F3EE]/10">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-semibold text-[#F7F3EE]">Daily Views &amp; Visitors</h3>
                  <p className="text-[11px] text-[#A19C96]">
                    Last {range === '7d' ? '7' : range === '30d' ? '30' : '14'} days (UTC)
                  </p>
                </div>
                <div className="flex items-center gap-4 text-[11px] text-[#A19C96]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#DC4A50]" />
                    Views
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#34D399]" />
                    Sessions
                  </span>
                </div>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={dailySeries} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="vpViewsGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#DC4A50" stopOpacity={0.45} />
                        <stop offset="95%" stopColor="#DC4A50" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="vpSessGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#34D399" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#34D399" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(247,243,238,0.06)" />
                    <XAxis dataKey="date" stroke="#78716C" fontSize={11} tickLine={false} />
                    <YAxis stroke="#78716C" fontSize={11} tickLine={false} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0E0E10',
                        border: '1px solid rgba(247,243,238,0.14)',
                        borderRadius: '8px',
                        fontSize: '12px',
                        color: '#F7F3EE',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="views"
                      name="Page Views"
                      stroke="#DC4A50"
                      strokeWidth={2}
                      fill="url(#vpViewsGrad)"
                    />
                    <Area
                      type="monotone"
                      dataKey="visitors"
                      name="Unique Sessions"
                      stroke="#34D399"
                      strokeWidth={2}
                      fill="url(#vpSessGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="p-5 rounded-xl bg-[#16161A] border border-[#F7F3EE]/10 flex flex-col justify-between gap-5">
              <div>
                <h3 className="text-sm font-semibold text-[#F7F3EE] mb-3">Views by Page</h3>
                {topViews.length === 0 ? (
                  <p className="text-xs text-[#A19C96] py-8 text-center">No page views recorded yet.</p>
                ) : (
                  <div className="h-44 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={topViews} layout="vertical" margin={{ top: 0, right: 10, left: 4, bottom: 0 }}>
                        <XAxis type="number" hide allowDecimals={false} />
                        <YAxis
                          type="category"
                          dataKey="name"
                          stroke="#C7C2BC"
                          fontSize={11}
                          width={76}
                          tickLine={false}
                          axisLine={false}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#0E0E10',
                            border: '1px solid rgba(247,243,238,0.14)',
                            borderRadius: '8px',
                            fontSize: '12px',
                            color: '#F7F3EE',
                          }}
                        />
                        <Bar dataKey="count" name="Views" fill="#9E161E" radius={[0, 4, 4, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-[#F7F3EE]/10 space-y-2.5">
                <p className="text-[11px] uppercase tracking-[0.06em] text-[#A19C96] font-medium">
                  Devices ({deviceSplit.total} sessions)
                </p>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="p-2.5 rounded-lg bg-[#0E0E10] border border-[#F7F3EE]/8">
                    <Laptop className="w-3.5 h-3.5 text-[#DC4A50] mb-1" />
                    <p className="font-mono font-semibold text-[#F7F3EE]">{deviceSplit.desktop.pct}%</p>
                    <p className="text-[10px] text-[#A19C96]">Desktop</p>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#0E0E10] border border-[#F7F3EE]/8">
                    <Smartphone className="w-3.5 h-3.5 text-[#34D399] mb-1" />
                    <p className="font-mono font-semibold text-[#F7F3EE]">{deviceSplit.mobile.pct}%</p>
                    <p className="text-[10px] text-[#A19C96]">Mobile</p>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#0E0E10] border border-[#F7F3EE]/8">
                    <Tablet className="w-3.5 h-3.5 text-[#FBBF24] mb-1" />
                    <p className="font-mono font-semibold text-[#F7F3EE]">{deviceSplit.tablet.pct}%</p>
                    <p className="text-[10px] text-[#A19C96]">Tablet</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Breakdown row */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-5 rounded-xl bg-[#16161A] border border-[#F7F3EE]/10">
              <div className="flex items-center gap-2 mb-3">
                <Globe className="w-4 h-4 text-[#DC4A50]" />
                <h3 className="text-sm font-semibold text-[#F7F3EE]">Traffic Sources</h3>
              </div>
              {topReferrers.length === 0 ? (
                <p className="text-xs text-[#A19C96]">No referrers yet.</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {topReferrers.map((r) => (
                    <li key={r.host} className="flex items-center justify-between gap-2">
                      <span className="text-[#E5E0D8] truncate font-mono text-[11px]">{r.host}</span>
                      <span className="font-mono text-[#A19C96] tabular-nums">{r.count}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="p-5 rounded-xl bg-[#16161A] border border-[#F7F3EE]/10">
              <div className="flex items-center gap-2 mb-3">
                <Rocket className="w-4 h-4 text-[#34D399]" />
                <h3 className="text-sm font-semibold text-[#F7F3EE]">Most Opened Dossiers</h3>
              </div>
              {topStartupsOpened.length === 0 ? (
                <p className="text-xs text-[#A19C96]">No dossier views yet.</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {topStartupsOpened.map((s) => (
                    <li key={s.targetId || s.label} className="flex items-center justify-between gap-2">
                      {s.targetId ? (
                        <button
                          type="button"
                          onClick={() => onOpenDossier(s.targetId!)}
                          className="text-[#E5E0D8] hover:text-[#DC4A50] truncate text-left cursor-pointer"
                        >
                          {s.label}
                        </button>
                      ) : (
                        <span className="text-[#E5E0D8] truncate">{s.label}</span>
                      )}
                      <span className="font-mono text-[#A19C96] tabular-nums">{s.count}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="p-5 rounded-xl bg-[#16161A] border border-[#F7F3EE]/10">
              <div className="flex items-center gap-2 mb-3">
                <MessageSquare className="w-4 h-4 text-[#FBBF24]" />
                <h3 className="text-sm font-semibold text-[#F7F3EE]">Engagement Summary</h3>
              </div>
              <ul className="space-y-2.5 text-xs">
                <li className="flex items-center justify-between">
                  <span className="text-[#A19C96]">Search queries entered</span>
                  <span className="font-mono text-[#F7F3EE] tabular-nums">{metrics.searches}</span>
                </li>
                <li className="flex items-center justify-between">
                  <span className="text-[#A19C96]">Category filters clicked</span>
                  <span className="font-mono text-[#F7F3EE] tabular-nums">
                    {aggregatedSectors.reduce((s, x) => s + x.count, 0)}
                  </span>
                </li>
                <li className="flex items-center justify-between">
                  <span className="text-[#A19C96]">Founder chats started</span>
                  <span className="font-mono text-[#F7F3EE] tabular-nums">{metrics.chatsStarted}</span>
                </li>
                <li className="flex items-center justify-between">
                  <span className="text-[#A19C96]">Watchlist saves</span>
                  <span className="font-mono text-[#F7F3EE] tabular-nums">
                    {filteredEvents.filter((e) => e.eventType === 'bookmark').length}
                  </span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SEARCHES & ACTIVITY */}
      {tab === 'entries' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="p-5 rounded-xl bg-[#16161A] border border-[#F7F3EE]/10">
              <div className="flex items-center gap-2 mb-3">
                <Search className="w-4 h-4 text-[#DC4A50]" />
                <h3 className="text-sm font-semibold text-[#F7F3EE]">Top Search Queries Entered</h3>
              </div>
              {aggregatedSearches.length === 0 ? (
                <p className="text-xs text-[#A19C96] py-6">
                  No searches captured in this window yet. Debounced searches from the Showcase bar will appear here.
                </p>
              ) : (
                <div className="divide-y divide-[#F7F3EE]/8 max-h-72 overflow-y-auto">
                  {aggregatedSearches.map((item) => (
                    <div key={item.term} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                      <span className="text-[#F7F3EE] font-medium truncate">“{item.term}”</span>
                      <div className="flex items-center gap-3 shrink-0 font-mono text-[11px] text-[#A19C96]">
                        <span>{formatShortDate(item.lastSeen)}</span>
                        <span className="px-2 py-0.5 rounded bg-[#202026] text-[#F7F3EE] tabular-nums">
                          {item.count}×
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-5 rounded-xl bg-[#16161A] border border-[#F7F3EE]/10">
              <div className="flex items-center gap-2 mb-3">
                <Filter className="w-4 h-4 text-[#34D399]" />
                <h3 className="text-sm font-semibold text-[#F7F3EE]">Most Filtered Categories</h3>
              </div>
              {aggregatedSectors.length === 0 ? (
                <p className="text-xs text-[#A19C96] py-6">No category filter clicks recorded yet.</p>
              ) : (
                <div className="space-y-2.5 max-h-72 overflow-y-auto">
                  {aggregatedSectors.map((item) => {
                    const max = aggregatedSectors[0]?.count || 1;
                    const pct = Math.round((item.count / max) * 100);
                    return (
                      <div key={item.sector} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[#E5E0D8]">{item.sector}</span>
                          <span className="font-mono text-[#A19C96] tabular-nums">{item.count}</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-[#0E0E10] overflow-hidden">
                          <div className="h-full bg-[#9E161E]" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="p-5 rounded-xl bg-[#16161A] border border-[#F7F3EE]/10">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <h3 className="text-sm font-semibold text-[#F7F3EE]">Recent Event Stream</h3>
              <select
                value={eventFilter}
                onChange={(e) => setEventFilter(e.target.value as 'all' | AnalyticsEventType)}
                className="px-3 py-1.5 text-xs rounded-md bg-[#0E0E10] border border-[#F7F3EE]/14 text-[#F7F3EE] focus:outline-none focus:border-[#DC4A50]"
              >
                <option value="all">All event types</option>
                {(Object.keys(EVENT_LABELS) as AnalyticsEventType[]).map((k) => (
                  <option key={k} value={k}>
                    {EVENT_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>

            {streamEvents.length === 0 ? (
              <p className="text-xs text-[#A19C96] py-8 text-center">No matching events yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#F7F3EE]/10 text-[11px] uppercase tracking-[0.06em] text-[#A19C96]">
                      <th className="py-2 pr-3 font-medium">Time</th>
                      <th className="py-2 pr-3 font-medium">Event</th>
                      <th className="py-2 pr-3 font-medium">Page</th>
                      <th className="py-2 pr-3 font-medium">Detail / Entered</th>
                      <th className="py-2 pr-3 font-medium">Visitor</th>
                      <th className="py-2 font-medium">Device</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F7F3EE]/6">
                    {streamEvents.map((ev) => {
                      const prof = ev.uid ? profiles[ev.uid] : undefined;
                      return (
                        <tr key={ev.id} className="hover:bg-[#F7F3EE]/[0.02]">
                          <td className="py-2.5 pr-3 font-mono text-[11px] text-[#A19C96] whitespace-nowrap">
                            {new Date(ev.createdAt).toLocaleString('en-IN', {
                              day: 'numeric',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </td>
                          <td className="py-2.5 pr-3 whitespace-nowrap text-[#F7F3EE]">
                            {EVENT_LABELS[ev.eventType]}
                          </td>
                          <td className="py-2.5 pr-3 capitalize text-[#C7C2BC]">{ev.view}</td>
                          <td className="py-2.5 pr-3 text-[#E5E0D8] max-w-[260px] truncate">
                            {ev.label || '—'}
                          </td>
                          <td className="py-2.5 pr-3 text-[#A19C96] whitespace-nowrap">
                            {prof ? prof.displayName : ev.uid ? 'Signed-in' : 'Guest'}
                          </td>
                          <td className="py-2.5 capitalize text-[#A19C96]">{ev.device}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: SUBMITTED PITCHES */}
      {tab === 'submissions' && (
        <div className="p-5 rounded-xl bg-[#16161A] border border-[#F7F3EE]/10">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-[#F7F3EE]">Live Founder Submissions</h3>
              <p className="text-[11px] text-[#A19C96]">
                {liveStartups.length === 0
                  ? 'No real pitches submitted yet — Showcase is currently in soft-launch sample mode.'
                  : 'Sample listings are automatically hidden while real founder pitches are live.'}
              </p>
            </div>
          </div>

          {liveStartups.length === 0 ? (
            <div className="py-14 text-center text-xs text-[#A19C96]">
              When founders submit startups via “Submit Idea”, they will appear here for review and moderation.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#F7F3EE]/10 text-[11px] uppercase tracking-[0.06em] text-[#A19C96]">
                    <th className="py-2 pr-3 font-medium">Startup</th>
                    <th className="py-2 pr-3 font-medium">Founder</th>
                    <th className="py-2 pr-3 font-medium">Sector &amp; Stage</th>
                    <th className="py-2 pr-3 font-medium">Goal</th>
                    <th className="py-2 pr-3 font-medium">AI Score</th>
                    <th className="py-2 pr-3 font-medium">Submitted</th>
                    <th className="py-2 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F7F3EE]/8">
                  {liveStartups.map((s) => (
                    <tr key={s.id} className="hover:bg-[#F7F3EE]/[0.02]">
                      <td className="py-3 pr-3 max-w-[240px]">
                        <p className="font-semibold text-[#F7F3EE] truncate">{s.title}</p>
                        <p className="text-[11px] text-[#A19C96] truncate">{s.tagline}</p>
                      </td>
                      <td className="py-3 pr-3 whitespace-nowrap">
                        <p className="text-[#E5E0D8]">{s.ownerName}</p>
                        <p className="text-[11px] text-[#A19C96]">{s.city}</p>
                      </td>
                      <td className="py-3 pr-3 whitespace-nowrap text-[#C7C2BC]">
                        {s.sector} · {s.stage}
                      </td>
                      <td className="py-3 pr-3 font-mono text-[#E5E0D8] whitespace-nowrap">
                        {formatFunding(s.fundingGoalInr, currency)}
                      </td>
                      <td className="py-3 pr-3 font-mono font-semibold text-[#34D399]">
                        {s.aiScore}/100
                      </td>
                      <td className="py-3 pr-3 font-mono text-[11px] text-[#A19C96] whitespace-nowrap">
                        {formatShortDate(s.createdAt)}
                      </td>
                      <td className="py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onOpenDossier(s.id)}
                            className="px-2.5 py-1 rounded bg-[#202026] text-[#F7F3EE] hover:bg-[#2B2B33] text-[11px] cursor-pointer"
                          >
                            Open
                          </button>
                          {confirmDeleteId === s.id ? (
                            <button
                              type="button"
                              disabled={deletingId === s.id}
                              onClick={() => void handleRemoveStartup(s)}
                              className="px-2.5 py-1 rounded bg-[#9E161E] text-[#F7F3EE] hover:bg-[#B91C22] text-[11px] cursor-pointer"
                            >
                              {deletingId === s.id ? 'Removing…' : 'Confirm'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(s.id)}
                              aria-label={`Remove ${s.title}`}
                              className="p-1.5 rounded text-[#A19C96] hover:text-[#FCA5A5] hover:bg-[#9E161E]/20 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: MEMBERS */}
      {tab === 'users' && (
        <div className="p-5 rounded-xl bg-[#16161A] border border-[#F7F3EE]/10">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-3.5 h-3.5 text-[#A19C96] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Filter by name, email, role, or city…"
                className="w-full pl-9 pr-3 py-2 text-xs rounded-md bg-[#0E0E10] border border-[#F7F3EE]/14 text-[#F7F3EE] placeholder:text-[#78716C] focus:outline-none focus:border-[#DC4A50]"
              />
            </div>
            <button
              type="button"
              onClick={handleExportUsersCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md bg-[#202026] border border-[#F7F3EE]/12 text-[#F7F3EE] hover:bg-[#2A2A32] cursor-pointer self-start sm:self-auto"
            >
              <Download className="w-3.5 h-3.5" />
              Export Members CSV
            </button>
          </div>

          {filteredUsers.length === 0 ? (
            <p className="text-xs text-[#A19C96] py-10 text-center">No registered members found.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#F7F3EE]/10 text-[11px] uppercase tracking-[0.06em] text-[#A19C96]">
                    <th className="py-2 pr-3 font-medium">Member</th>
                    <th className="py-2 pr-3 font-medium">Email</th>
                    <th className="py-2 pr-3 font-medium">Role</th>
                    <th className="py-2 pr-3 font-medium">City</th>
                    <th className="py-2 pr-3 font-medium">AI Evals</th>
                    <th className="py-2 font-medium">Joined</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F7F3EE]/8">
                  {filteredUsers.map((u) => {
                    const p = profiles[u.uid];
                    const ai = usageMap[u.uid];
                    return (
                      <tr key={u.uid} className="hover:bg-[#F7F3EE]/[0.02]">
                        <td className="py-2.5 pr-3 whitespace-nowrap">
                          <div className="flex items-center gap-2.5">
                            <span className="w-7 h-7 rounded overflow-hidden bg-[#9E161E]/30 border border-[#F7F3EE]/12 flex items-center justify-center text-[10px] font-bold text-[#F7F3EE] shrink-0">
                              {p?.photoURL ? (
                                <img src={p.photoURL} alt="" className="w-full h-full object-cover" />
                              ) : (
                                (p?.displayName || u.email).slice(0, 2).toUpperCase()
                              )}
                            </span>
                            <div>
                              <p className="font-medium text-[#F7F3EE]">
                                {p?.displayName || u.email.split('@')[0]}
                              </p>
                              {p?.organization && (
                                <p className="text-[11px] text-[#A19C96]">{p.organization}</p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-[11px] text-[#C7C2BC]">{u.email}</td>
                        <td className="py-2.5 pr-3 capitalize text-[#E5E0D8]">{p?.role || '—'}</td>
                        <td className="py-2.5 pr-3 text-[#A19C96]">{p?.city || '—'}</td>
                        <td className="py-2.5 pr-3 font-mono text-[#E5E0D8] tabular-nums">
                          {ai?.totalEvaluations ?? 0}
                        </td>
                        <td className="py-2.5 font-mono text-[11px] text-[#A19C96] whitespace-nowrap">
                          {formatShortDate(u.createdAt)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
