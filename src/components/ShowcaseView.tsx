import { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  Lock,
  Search,
  Shield,
  SlidersHorizontal,
  TrendingUp,
} from 'lucide-react';
import {
  INDIA_CITIES,
  INDIA_SECTORS,
  STARTUP_STAGES,
  type CurrencyDisplay,
  type ProtectionMode,
  type StartupTeaser,
} from '../types';
import { HERO_IMAGE } from '../data/seedStartups';
import { trackEvent } from '../lib/analytics';
import { formatFunding, protectionShortLabel } from '../lib/utils';
import { MediaImage } from './MediaImage';
import { ScoreRing } from './ScoreRing';
import HelixRibbonHero, { type HelixProject } from './ui/helix-ribbon-hero';
import PerspectiveTunnelHero, { type TunnelHeroItem } from './ui/perspective-tunnel-hero';

gsap.registerPlugin(ScrollTrigger);

interface ShowcaseViewProps {
  startups: StartupTeaser[];
  benchmarkSamples?: StartupTeaser[];
  loading: boolean;
  showingSamples?: boolean;
  currency: CurrencyDisplay;
  onCurrencyChange: (c: CurrencyDisplay) => void;
  bookmarkedIds: Set<string>;
  onToggleBookmark: (startup: StartupTeaser) => void;
  onOpenDossier: (startupId: string) => void;
  onOpenSubmit: () => void;
}

type SortOption = 'score' | 'momentum' | 'recent' | 'bookmarks' | 'funding';

const CATEGORY_META: Record<string, { label: string; subtitle: string }> = {
  HealthTech: {
    label: 'Healthcare',
    subtitle: 'Diagnostics, clinical AI, and ABDM-ready medical devices',
  },
  EdTech: {
    label: 'Education',
    subtitle: 'Learning platforms, upskilling, and vernacular test prep',
  },
  'FinTech & DPI': {
    label: 'FinTech & Payments',
    subtitle: 'UPI rails, OCEN credit, and vernacular merchant infrastructure',
  },
  'SaaS & AI': {
    label: 'SaaS & AI',
    subtitle: 'Enterprise automation, DPDP compliance, and developer tools',
  },
  'Climate & EV': {
    label: 'Climate & Mobility',
    subtitle: 'Battery swapping, clean energy micro-grids, and EV fleets',
  },
  AgriTech: {
    label: 'AgriTech & Food',
    subtitle: 'Precision optics, crop intelligence, and farm-gate logistics',
  },
  'DeepTech & Space': {
    label: 'DeepTech & Space',
    subtitle: 'Orbital propulsion, robotics, and frontier hardware IP',
  },
  'D2C & Consumer': {
    label: 'Consumer & D2C',
    subtitle: 'India-first consumer brands and omnichannel commerce',
  },
};

function getCategoryLabel(sector: string): string {
  return CATEGORY_META[sector]?.label ?? sector;
}

const PIPELINE_STEPS = [
  {
    index: '01',
    title: 'Lock Your IP & Pitch Teaser',
    accent: '#DC4A50',
    summary:
      'Keep proprietary architecture, unit economics, and customer traction inside a separate Firestore-locked Confidential Vault. Public visitors only see your safe teaser and immutable SHA-256 timestamp.',
    metricLabel: 'Default vault mode',
    metricValue: 'Approval-Gated',
    previewScores: [
      { label: 'Public Teaser', value: 100 },
      { label: 'SHA-256 Proof', value: 100 },
      { label: 'Vault Exposed', value: 0 },
    ],
  },
  {
    index: '02',
    title: 'India-Grounded AI Evaluation',
    accent: '#F7F3EE',
    summary:
      'A single-pass Gemini evaluation grounds your sector in live Indian market dynamics—UPI/ONDC/DPI tailwinds, RBI/SEBI/DPDP notes, and local incumbents—returning a calibrated 5-factor potential rating.',
    metricLabel: 'Free-tier quota guard',
    metricValue: '2 / day + Cache',
    previewScores: [
      { label: 'Market Opportunity', value: 91 },
      { label: 'Timing & Demand', value: 88 },
      { label: 'Innovation & Moat', value: 84 },
    ],
  },
  {
    index: '03',
    title: 'Vetted Deal Room & Messaging',
    accent: '#34D399',
    summary:
      'Review requester role, firm, and LinkedIn credibility before approving vault access. Switch on digital Mutual NDA signing for DeepTech secrets, watermark every approved view, and chat securely.',
    metricLabel: 'Access control',
    metricValue: 'Instant Revoke',
    previewScores: [
      { label: 'Audit Logged', value: 100 },
      { label: 'Dynamic Watermark', value: 100 },
      { label: 'Participant-Only Chat', value: 100 },
    ],
  },
] as const;

export function ShowcaseView({
  startups,
  benchmarkSamples = [],
  loading,
  showingSamples = false,
  currency,
  onCurrencyChange,
  bookmarkedIds,
  onToggleBookmark,
  onOpenDossier,
  onOpenSubmit,
}: ShowcaseViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const heroSpotlightRef = useRef<HTMLDivElement>(null);
  const heroGlareRef = useRef<HTMLDivElement>(null);
  const heroMediaRef = useRef<HTMLDivElement>(null);
  const pipelineRef = useRef<HTMLDivElement>(null);
  const kpiRef = useRef<HTMLDivElement>(null);
  const feedRef = useRef<HTMLDivElement>(null);

  const [activeStep, setActiveStep] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [sectorFilter, setSectorFilter] = useState('all');
  const [cityFilter, setCityFilter] = useState('all');
  const [stageFilter, setStageFilter] = useState('all');
  const [vaultFilter, setVaultFilter] = useState<'all' | ProtectionMode>('all');
  const [minScore, setMinScore] = useState(0);
  const [sortBy, setSortBy] = useState<SortOption>('score');
  const [showFilters, setShowFilters] = useState(true);

  // Debounced search query logging (privacy-safe aggregate interest tracking)
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) return;
    const timer = window.setTimeout(() => {
      trackEvent({
        eventType: 'search_query',
        view: 'showcase',
        label: trimmed,
      });
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  // Track category filter selections
  useEffect(() => {
    if (sectorFilter === 'all') return;
    trackEvent({
      eventType: 'sector_filter',
      view: 'showcase',
      label: getCategoryLabel(sectorFilter),
    });
  }, [sectorFilter]);

  const spotlight = useMemo(() => {
    if (startups.length === 0) return null;
    return [...startups].sort((a, b) => b.aiScore - a.aiScore)[0];
  }, [startups]);

  const tunnelItems = useMemo<TunnelHeroItem[]>(
    () =>
      startups.map((s) => ({
        id: s.id,
        src: s.coverImage || HERO_IMAGE,
        title: s.title,
      })),
    [startups]
  );

  const helixProjects = useMemo<HelixProject[]>(
    () =>
      startups.map((s) => ({
        id: s.id,
        src: s.coverImage || HERO_IMAGE,
        title: s.title,
      })),
    [startups]
  );

  const metrics = useMemo(() => {
    const count = startups.length;
    const totalFundingInr = startups.reduce((sum, s) => sum + (s.fundingGoalInr || 0), 0);
    const rated = startups.filter((s) => s.evaluationStatus === 'ready' && s.aiScore > 0);
    const avgScore = rated.length
      ? Math.round(rated.reduce((sum, s) => sum + s.aiScore, 0) / rated.length)
      : 0;
    const protectedCount = startups.filter((s) => s.protectionMode !== 'open').length;
    return { count, totalFundingInr, avgScore, protectedCount };
  }, [startups]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = startups.filter((s) => {
      if (sectorFilter !== 'all' && s.sector !== sectorFilter) return false;
      if (cityFilter !== 'all' && s.city !== cityFilter) return false;
      if (stageFilter !== 'all' && s.stage !== stageFilter) return false;
      if (vaultFilter !== 'all' && s.protectionMode !== vaultFilter) return false;
      if (minScore > 0 && s.aiScore < minScore) return false;
      if (q) {
        const hay = `${s.title} ${s.tagline} ${s.sector} ${s.city} ${s.problemTeaser} ${s.ownerName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      switch (sortBy) {
        case 'score':
          return b.aiScore - a.aiScore;
        case 'momentum': {
          const deltaA =
            a.scoreHistory && a.scoreHistory.length >= 2
              ? a.scoreHistory[a.scoreHistory.length - 1].score - a.scoreHistory[0].score
              : 0;
          const deltaB =
            b.scoreHistory && b.scoreHistory.length >= 2
              ? b.scoreHistory[b.scoreHistory.length - 1].score - b.scoreHistory[0].score
              : 0;
          return deltaB + b.milestoneProgress * 0.1 - (deltaA + a.milestoneProgress * 0.1);
        }
        case 'recent':
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        case 'bookmarks':
          return (b.bookmarkCount || 0) - (a.bookmarkCount || 0);
        case 'funding':
          return (b.fundingGoalInr || 0) - (a.fundingGoalInr || 0);
      }
    });
  }, [startups, searchQuery, sectorFilter, cityFilter, stageFilter, vaultFilter, minScore, sortBy]);

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const sector of INDIA_SECTORS) counts.set(sector, 0);
    for (const s of startups) {
      counts.set(s.sector, (counts.get(s.sector) ?? 0) + 1);
    }
    return counts;
  }, [startups]);

  const groupedStartups = useMemo(() => {
    const map = new Map<string, StartupTeaser[]>();
    for (const s of filtered) {
      const list = map.get(s.sector) ?? [];
      list.push(s);
      map.set(s.sector, list);
    }
    const orderedKeys = [
      ...INDIA_SECTORS.filter((sec) => (map.get(sec)?.length ?? 0) > 0),
      ...Array.from(map.keys()).filter((k) => !(INDIA_SECTORS as readonly string[]).includes(k)),
    ];
    return orderedKeys.map((sector) => ({
      sector,
      label: getCategoryLabel(sector),
      subtitle: CATEGORY_META[sector]?.subtitle ?? 'Vetted Indian startups in this category',
      items: map.get(sector) ?? [],
    }));
  }, [filtered]);

  const openCategories = useMemo(
    () =>
      INDIA_SECTORS.filter((sec) => (categoryCounts.get(sec) ?? 0) === 0).map((sec) => ({
        sector: sec,
        label: getCategoryLabel(sec),
      })),
    [categoryCounts]
  );

  // GSAP + ScrollTrigger interactive choreography (hero, KPI strip, scrubbed pipeline)
  useEffect(() => {
    if (!containerRef.current) return;

    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      let detachTilt: (() => void) | undefined;

      const ctx = gsap.context(() => {
        // 0. Crisp above-the-fold hero entrance (tight 55ms stagger)
        const heroItems = gsap.utils.toArray<HTMLElement>('[data-hero-item]');
        if (heroItems.length > 0) {
          gsap.from(heroItems, {
            y: 18,
            opacity: 0,
            duration: 0.55,
            stagger: 0.055,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
          });
        }

        // 1. Hero spotlight clip-path curtain + scroll depth parallax
        if (heroSpotlightRef.current) {
          gsap.fromTo(
            heroSpotlightRef.current,
            { clipPath: 'inset(0 0 14% 0)', scale: 0.97, opacity: 0 },
            {
              clipPath: 'inset(0 0 0% 0)',
              scale: 1,
              opacity: 1,
              duration: 0.65,
              ease: 'power3.out',
              clearProps: 'transform,opacity,clipPath',
            }
          );
        }

        if (heroMediaRef.current) {
          gsap.to(heroMediaRef.current, {
            yPercent: 14,
            scale: 1.06,
            ease: 'none',
            scrollTrigger: {
              trigger: heroSpotlightRef.current || heroMediaRef.current,
              start: 'top 20%',
              end: 'bottom top',
              scrub: true,
            },
          });
        }

        // 1b. Desktop-only quickTo 3D tilt + specular sheen on hero spotlight (hover-capable fine pointer)
        const spotlightEl = heroSpotlightRef.current;
        const glareEl = heroGlareRef.current;
        if (spotlightEl && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
          gsap.set(spotlightEl, { transformPerspective: 900 });
          const rotXTo = gsap.quickTo(spotlightEl, 'rotationX', {
            duration: 0.3,
            ease: 'power3.out',
          });
          const rotYTo = gsap.quickTo(spotlightEl, 'rotationY', {
            duration: 0.3,
            ease: 'power3.out',
          });
          const glareXTo = glareEl
            ? gsap.quickTo(glareEl, 'x', { duration: 0.25, ease: 'power3.out' })
            : null;
          const glareYTo = glareEl
            ? gsap.quickTo(glareEl, 'y', { duration: 0.25, ease: 'power3.out' })
            : null;

          const onPointerMove = (e: PointerEvent) => {
            const rect = spotlightEl.getBoundingClientRect();
            const px = e.clientX - rect.left;
            const py = e.clientY - rect.top;
            const nx = rect.width ? px / rect.width - 0.5 : 0;
            const ny = rect.height ? py / rect.height - 0.5 : 0;
            rotXTo(-ny * 9);
            rotYTo(nx * 9);
            if (glareEl && glareXTo && glareYTo) {
              glareEl.style.opacity = '1';
              glareXTo(px - 160);
              glareYTo(py - 160);
            }
          };
          const onPointerLeave = () => {
            rotXTo(0);
            rotYTo(0);
            if (glareEl) glareEl.style.opacity = '0';
          };

          spotlightEl.addEventListener('pointermove', onPointerMove);
          spotlightEl.addEventListener('pointerleave', onPointerLeave);
          detachTilt = () => {
            spotlightEl.removeEventListener('pointermove', onPointerMove);
            spotlightEl.removeEventListener('pointerleave', onPointerLeave);
          };
        }

        // 2. KPI strip lift-in (50ms stagger, never from scale 0)
        if (kpiRef.current) {
          gsap.from(kpiRef.current.querySelectorAll('[data-kpi]'), {
            y: 16,
            scale: 0.97,
            opacity: 0,
            duration: 0.48,
            stagger: 0.05,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
            scrollTrigger: {
              trigger: kpiRef.current,
              start: 'top 92%',
              once: true,
            },
          });
        }

        // 3. One-time gentle entrance for the 3-step pipeline (stages stay locked to user selection — never hijacked on scroll)
        if (pipelineRef.current) {
          gsap.from(pipelineRef.current.querySelectorAll('[data-pipeline-reveal]'), {
            y: 16,
            opacity: 0,
            duration: 0.48,
            stagger: 0.06,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
            scrollTrigger: {
              trigger: pipelineRef.current,
              start: 'top 86%',
              once: true,
            },
          });
        }
      }, containerRef);

      return () => {
        detachTilt?.();
        ctx.revert();
      };
    });

    return () => mm.revert();
  }, []);

  // Batched startup card reveals — MUST re-run when `loading` flips false so real cards get animated
  useEffect(() => {
    if (loading || !feedRef.current) return;

    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const ctx = gsap.context(() => {
        const cards = gsap.utils.toArray<HTMLElement>('[data-startup-card]');
        if (cards.length === 0) return;

        gsap.set(cards, { y: 24, scale: 0.96, opacity: 0 });
        const mediaFrames = cards
          .map((c) => c.querySelector<HTMLElement>('[data-card-media]'))
          .filter((el): el is HTMLElement => Boolean(el));
        if (mediaFrames.length > 0) {
          gsap.set(mediaFrames, { clipPath: 'inset(0 0 22% 0)', scale: 1.05 });
        }

        ScrollTrigger.batch(cards, {
          start: 'top 92%',
          once: true,
          onEnter: (batch) => {
            gsap.to(batch, {
              y: 0,
              scale: 1,
              opacity: 1,
              duration: 0.48,
              stagger: 0.055,
              ease: 'power3.out',
              clearProps: 'transform,opacity',
            });
            const batchMedia = (batch as HTMLElement[])
              .map((c) => c.querySelector<HTMLElement>('[data-card-media]'))
              .filter((el): el is HTMLElement => Boolean(el));
            if (batchMedia.length > 0) {
              gsap.to(batchMedia, {
                clipPath: 'inset(0 0 0% 0)',
                scale: 1,
                duration: 0.58,
                stagger: 0.055,
                ease: 'power3.out',
                clearProps: 'transform,clipPath',
              });
            }
          },
        });
      }, feedRef);

      const raf = requestAnimationFrame(() => ScrollTrigger.refresh());
      return () => {
        cancelAnimationFrame(raf);
        ctx.revert();
      };
    });

    return () => mm.revert();
  }, [loading, filtered.length, sectorFilter]);

  const currentStep = PIPELINE_STEPS[activeStep];

  function resetFilters() {
    setSearchQuery('');
    setSectorFilter('all');
    setCityFilter('all');
    setStageFilter('all');
    setVaultFilter('all');
    setMinScore(0);
    setSortBy('score');
  }

  return (
    <div ref={containerRef} className="pb-20 bg-[#0E0E10]">
      {/* Section 1: Deep Tech Crimson Helix Ribbon Hero */}
      <HelixRibbonHero
        height="calc(100svh - 66px)"
        topOffset="66px"
        screens={3.1}
        greeting="PITCH BOLD"
        name="VENTURES"
        projects={helixProjects}
        bio="VenturePulse backs India’s boldest founders with IP-locked confidential vaults, immutable SHA-256 timestamps, and live AI market ratings."
        background="#640C13"
        foreground="#f7f3ee"
        showNav={false}
        onSelectProject={(proj) => {
          if (proj.id) onOpenDossier(proj.id);
        }}
      />

      {/* Section 2: Action & Live Spotlight Band on Obsidian */}
      <section className="relative overflow-hidden border-b border-[#F7F3EE]/10 bg-[#0E0E10]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 right-[-10%] w-[480px] h-[480px] rounded-full bg-[#9E161E]/[0.14] blur-3xl"
        />
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-12 lg:py-16">
          <div className="grid lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-5">
              <p data-hero-item className="text-xs font-mono uppercase tracking-[0.14em] text-[#DC4A50]">
                India Edition · Bengaluru · Mumbai · Delhi NCR · Hyderabad
              </p>

              <h2
                data-hero-item
                className="text-[clamp(2rem,3.6vw,3.15rem)] font-bold leading-[1.06] text-[#F7F3EE]"
              >
                Share public teasers without exposing your moat.
              </h2>

              <p data-hero-item className="text-base text-[#A19C96] leading-relaxed max-w-[56ch]">
                Every pitch earns a live India-grounded AI potential rating while proprietary architecture, unit economics, and traction stay locked inside your Firestore vault until you approve each vetted investor.
              </p>

              <div data-hero-item className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={onOpenSubmit}
                  className="inline-flex items-center gap-2 px-5 py-3 text-xs font-bold uppercase tracking-[0.06em] rounded-md bg-[#9E161E] text-[#F7F3EE] hover:bg-[#B91C22] transition-colors cursor-pointer whitespace-nowrap"
                >
                  Submit your startup
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => feedRef.current?.scrollIntoView({ behavior: 'smooth' })}
                  className="inline-flex items-center gap-2 px-5 py-3 text-xs font-bold uppercase tracking-[0.06em] rounded-md bg-[#16161A] border border-[#F7F3EE]/15 text-[#F7F3EE] hover:bg-[#202026] transition-colors cursor-pointer whitespace-nowrap"
                >
                  Explore deal flow
                </button>
              </div>

              <div data-hero-item className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#A19C96] pt-1">
                <span>SHA-256 prior-art timestamp</span>
                <span aria-hidden="true" className="text-[#DC4A50]">·</span>
                <span>Optional digital NDA vault</span>
                <span aria-hidden="true" className="text-[#DC4A50]">·</span>
                <span>Participant-only messaging</span>
              </div>
            </div>

            {/* Right Spotlight Card with GSAP Parallax & desktop quickTo tilt */}
            <div
              ref={heroSpotlightRef}
              className="lg:col-span-6 relative rounded-lg overflow-hidden border border-[#F7F3EE]/12 bg-[#16161A] min-h-[300px] lg:min-h-[380px] will-change-transform"
            >
              <div ref={heroMediaRef} className="w-full h-[116%] -mt-[8%]">
                <MediaImage
                  src={spotlight?.coverImage || HERO_IMAGE}
                  alt={spotlight ? `${spotlight.title} showcase` : 'VenturePulse India deep-tech showcase'}
                  fallbackTitle={spotlight?.title || 'VenturePulse India'}
                  className="w-full h-full object-cover contrast-[1.05] saturate-[0.9]"
                />
              </div>
              <div
                ref={heroGlareRef}
                aria-hidden="true"
                className="pointer-events-none absolute top-0 left-0 w-80 h-80 rounded-full opacity-0 transition-opacity duration-300"
                style={{
                  background:
                    'radial-gradient(circle, rgba(158, 22, 30, 0.25) 0%, rgba(247, 243, 238, 0.05) 42%, transparent 70%)',
                }}
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#0E0E10]/78 via-[#0E0E10]/18 to-transparent"
              />
              {spotlight && (
                <button
                  type="button"
                  onClick={() => onOpenDossier(spotlight.id)}
                  className="absolute bottom-0 left-0 right-0 p-6 text-left group cursor-pointer"
                >
                  <div className="flex items-end justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#D6D3CE] mb-1.5">
                        Top Rated · {getCategoryLabel(spotlight.sector)} · {spotlight.city} · {protectionShortLabel(spotlight.protectionMode)}
                      </p>
                      <h3 className="text-xl sm:text-2xl font-bold tracking-[-0.02em] text-[#F7F3EE] group-hover:text-[#DC4A50] transition-colors truncate">
                        {spotlight.title}
                      </h3>
                      <p className="text-sm text-[#E5E0D8] line-clamp-1 mt-1 leading-snug">{spotlight.tagline}</p>
                      <p className="text-xs font-mono tabular-nums font-medium text-[#34D399] mt-2.5 tracking-tight">
                        Raising {formatFunding(spotlight.fundingGoalInr, currency)} · {spotlight.milestoneProgress}% roadmap shipped
                      </p>
                    </div>
                    <ScoreRing score={spotlight.aiScore} size={64} stroke={4.5} />
                  </div>
                </button>
              )}
            </div>
          </div>

          {/* Full-width 4-column KPI strip */}
          <div
            ref={kpiRef}
            className="grid grid-cols-2 lg:grid-cols-4 gap-5 mt-10 pt-8 border-t border-[#F7F3EE]/10"
          >
            <div data-kpi className="space-y-1.5">
              <p className="text-xs font-medium text-[#B0ABA4]">Active India pitches</p>
              <p className="font-mono tabular-nums text-2xl sm:text-3xl font-semibold tracking-tight text-[#F7F3EE]">
                {metrics.count}
              </p>
            </div>
            <div data-kpi className="space-y-1.5">
              <p className="text-xs font-medium text-[#B0ABA4]">Total capital sought</p>
              <p className="font-mono tabular-nums text-2xl sm:text-3xl font-semibold tracking-tight text-[#DC4A50]">
                {formatFunding(metrics.totalFundingInr, currency)}
              </p>
            </div>
            <div data-kpi className="space-y-1.5">
              <p className="text-xs font-medium text-[#B0ABA4]">Average AI rating</p>
              <p className="font-mono tabular-nums text-2xl sm:text-3xl font-semibold tracking-tight text-[#34D399]">
                {metrics.avgScore}
                <span className="font-sans text-sm text-[#A19C96] font-normal"> / 100</span>
              </p>
            </div>
            <div data-kpi className="space-y-1.5">
              <p className="text-xs font-medium text-[#B0ABA4]">Vault-protected ideas</p>
              <p className="font-mono tabular-nums text-2xl sm:text-3xl font-semibold tracking-tight text-[#F7F3EE]">
                {metrics.protectedCount}
                <span className="font-sans text-sm text-[#A19C96] font-normal"> of {metrics.count}</span>
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: Sleek Uncluttered 3D Perspective Tunnel Corridor */}
      <PerspectiveTunnelHero
        items={tunnelItems}
        onSelectItem={(item) => {
          if (item.id) onOpenDossier(item.id);
        }}
      />

      {/* Section 4: User-Controlled 3-Step Pipeline */}
      <section
        id="pipeline-section"
        ref={pipelineRef}
        className="border-b border-[#F7F3EE]/10 bg-[#121215]"
      >
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-14">
          <div
            data-pipeline-reveal
            className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6"
          >
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#F7F3EE]">
                How VenturePulse protects &amp; rates every idea
              </h2>
              <p className="text-sm text-[#A19C96] mt-1">
                Select a stage to inspect the exact workflow and percentages at your own pace.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs font-mono tabular-nums text-[#A19C96]">
                Stage {currentStep.index} of 03
              </span>
              <div className="flex items-center gap-1 ml-1">
                {PIPELINE_STEPS.map((st, idx) => (
                  <button
                    key={st.index}
                    type="button"
                    onClick={() => setActiveStep(idx)}
                    aria-label={`View stage ${st.index}: ${st.title}`}
                    className={`px-2 py-1 rounded text-[11px] font-mono tabular-nums border cursor-pointer ${
                      idx === activeStep
                        ? 'bg-[#9E161E] border-[#B91C22] text-[#F7F3EE]'
                        : 'bg-[#16161A] border-[#F7F3EE]/12 text-[#A19C96] hover:text-[#F7F3EE]'
                    }`}
                  >
                    {st.index}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Horizontal progress track synchronized to selected stage */}
          <div className="h-[3px] w-full bg-[#F7F3EE]/10 rounded-full overflow-hidden mb-8">
            <div
              className="h-full w-full origin-left bg-[#B91C22] transition-transform duration-[260ms] [transition-timing-function:var(--ease-out)]"
              style={{ transform: `scaleX(${(activeStep + 1) / PIPELINE_STEPS.length})` }}
            />
          </div>

          <div className="grid lg:grid-cols-12 gap-8 items-start">
            <div
              data-pipeline-reveal
              className="lg:col-span-7 divide-y divide-[#F7F3EE]/10 border-t border-b border-[#F7F3EE]/10"
            >
              {PIPELINE_STEPS.map((step, idx) => {
                const isActive = idx === activeStep;
                return (
                  <button
                    key={step.index}
                    type="button"
                    onClick={() => setActiveStep(idx)}
                    aria-pressed={isActive}
                    className={`relative w-full text-left py-5 px-4 transition-colors cursor-pointer ${
                      isActive ? 'bg-[#16161A]' : 'hover:bg-[#16161A]/50'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-0 bottom-0 w-[3px] origin-top transition-transform duration-[240ms] [transition-timing-function:var(--ease-out)]"
                      style={{
                        backgroundColor: step.accent,
                        transform: `scaleY(${isActive ? 1 : 0})`,
                      }}
                    />
                    <div className="flex items-baseline gap-4">
                      <span
                        className="font-mono text-xs font-semibold tabular-nums shrink-0 transition-colors duration-200"
                        style={{ color: isActive ? step.accent : '#78716C' }}
                      >
                        {step.index}.
                      </span>
                      <div className="min-w-0">
                        <h3
                          className={`text-base sm:text-lg font-semibold transition-colors ${
                            isActive ? 'text-[#F7F3EE]' : 'text-[#A19C96]'
                          }`}
                        >
                          {step.title}
                        </h3>
                        <p className="text-sm text-[#A19C96] mt-1.5 leading-relaxed">
                          {step.summary}
                        </p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Sticky preview card */}
            <div
              data-pipeline-reveal
              className="lg:col-span-5 lg:sticky lg:top-24 bg-[#16161A] border border-[#F7F3EE]/12 rounded-lg p-6 space-y-5"
            >
              <div
                key={currentStep.index}
                className="vp-blur-swap flex items-center justify-between border-b border-[#F7F3EE]/10 pb-4"
              >
                <div>
                  <p className="text-xs text-[#A8A29E]">{currentStep.metricLabel}</p>
                  <p
                    className="font-mono text-lg font-semibold mt-0.5"
                    style={{ color: currentStep.accent }}
                  >
                    {currentStep.metricValue}
                  </p>
                </div>
                <Shield className="w-6 h-6" style={{ color: currentStep.accent }} />
              </div>

              <div className="space-y-4">
                {currentStep.previewScores.map((bar, barIdx) => (
                  <div key={barIdx} className="space-y-1.5">
                    <div
                      key={`${currentStep.index}-${barIdx}`}
                      className="vp-blur-swap flex items-center justify-between text-xs"
                    >
                      <span className="text-[#E7E2DC]">{bar.label}</span>
                      <span className="font-mono tabular-nums text-[#F7F3EE]">{bar.value}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-[#0E0E0E] overflow-hidden">
                      <div
                        className="h-full w-full rounded-full origin-left transition-[transform,background-color] duration-[260ms] [transition-timing-function:var(--ease-out)]"
                        style={{
                          transform: `scaleX(${bar.value / 100})`,
                          backgroundColor: currentStep.accent,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <p className="text-xs text-[#A8A29E] pt-2 border-t border-[#F7F3EE]/10">
                Founders pick per startup between Approval-Only (ideal for fast angel outreach), NDA + Approval (strict DeepTech IP), or Open Showcase.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Live Startup Showcase Feed — Organized by Category */}
      <section ref={feedRef} id="showcase-feed" className="max-w-[1280px] mx-auto px-4 sm:px-6 pt-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-5">
          <div>
            <h2 className="font-editorial uppercase tracking-[0.02em] text-3xl sm:text-4xl text-[#F7F3EE]">
              India Startup Showcase
            </h2>
            <p className="text-sm text-[#A19C96] mt-1">
              {filtered.length} {filtered.length === 1 ? 'venture' : 'ventures'} across{' '}
              {groupedStartups.length} {groupedStartups.length === 1 ? 'category' : 'categories'}
              {showingSamples && (
                <span className="text-[#78716C]">
                  {' '}
                  · Curated samples shown until the first founder submits
                </span>
              )}
            </p>
          </div>

          <div className="flex items-center gap-3">
            {/* INR / USD currency segmented toggle */}
            <div className="flex items-center gap-1 p-1 bg-[#16161A] border border-[#F7F3EE]/10 rounded-lg">
              <button
                type="button"
                onClick={() => onCurrencyChange('INR')}
                className={`px-3 py-1.5 text-xs font-mono font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  currency === 'INR'
                    ? 'bg-[#9E161E] text-[#F7F3EE]'
                    : 'text-[#A19C96] hover:text-[#F7F3EE]'
                }`}
              >
                ₹ INR
              </button>
              <button
                type="button"
                onClick={() => onCurrencyChange('USD')}
                className={`px-3 py-1.5 text-xs font-mono font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  currency === 'USD'
                    ? 'bg-[#9E161E] text-[#F7F3EE]'
                    : 'text-[#A19C96] hover:text-[#F7F3EE]'
                }`}
              >
                $ USD
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowFilters((s) => !s)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-[#16161A] border border-[#F7F3EE]/10 text-[#E7E2DC] hover:text-[#F7F3EE] hover:border-[#F7F3EE]/25 cursor-pointer whitespace-nowrap transition-colors"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              {showFilters ? 'Hide filters' : 'Filters'}
            </button>
          </div>
        </div>

        {/* Sleek Category Bar */}
        <div
          role="tablist"
          aria-label="Startup categories"
          className="flex items-center gap-1 border-b border-[#F7F3EE]/10 overflow-x-auto pb-px mb-6"
        >
          <button
            type="button"
            role="tab"
            aria-selected={sectorFilter === 'all'}
            onClick={() => setSectorFilter('all')}
            className={`relative px-3.5 py-2.5 text-xs font-semibold uppercase tracking-[0.05em] whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              sectorFilter === 'all'
                ? 'text-[#F7F3EE] after:absolute after:left-0 after:right-0 after:bottom-0 after:h-[2px] after:bg-[#B91C22]'
                : 'text-[#A19C96] hover:text-[#F7F3EE]'
            }`}
          >
            All Categories
            <span className="ml-1.5 font-mono text-[11px] text-[#DC4A50] tabular-nums">
              {startups.length}
            </span>
          </button>
          {INDIA_SECTORS.map((sec) => {
            const count = categoryCounts.get(sec) ?? 0;
            const active = sectorFilter === sec;
            return (
              <button
                key={sec}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSectorFilter(sec)}
                className={`relative px-3.5 py-2.5 text-xs font-semibold uppercase tracking-[0.05em] whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'text-[#F7F3EE] after:absolute after:left-0 after:right-0 after:bottom-0 after:h-[2px] after:bg-[#B91C22]'
                    : 'text-[#A19C96] hover:text-[#F7F3EE]'
                }`}
              >
                {getCategoryLabel(sec)}
                <span
                  className={`ml-1.5 font-mono text-[11px] tabular-nums ${
                    active ? 'text-[#DC4A50]' : 'text-[#78716C]'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Filter Toolbar */}
        {showFilters && (
          <div className="bg-[#16161A] border border-[#F7F3EE]/10 rounded-xl p-4 sm:p-5 mb-8 space-y-4">
            <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="relative lg:col-span-2">
                <Search className="w-4 h-4 text-[#A19C96] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search startup, problem, category, or city…"
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-lg bg-[#0E0E10] border border-[#F7F3EE]/12 text-[#F7F3EE] placeholder:text-[#78716C] focus:border-[#B91C22]"
                />
              </div>

              <select
                aria-label="Filter by category"
                value={sectorFilter}
                onChange={(e) => setSectorFilter(e.target.value)}
                className="px-3 py-2 text-sm rounded-lg bg-[#0E0E10] border border-[#F7F3EE]/12 text-[#F7F3EE] focus:border-[#B91C22]"
              >
                <option value="all">All categories</option>
                {INDIA_SECTORS.map((s) => (
                  <option key={s} value={s}>
                    {getCategoryLabel(s)}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by Indian city"
                value={cityFilter}
                onChange={(e) => setCityFilter(e.target.value)}
                className="px-3 py-2 text-sm rounded-lg bg-[#0E0E10] border border-[#F7F3EE]/12 text-[#F7F3EE] focus:border-[#B91C22]"
              >
                <option value="all">All India hubs</option>
                {INDIA_CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by stage"
                value={stageFilter}
                onChange={(e) => setStageFilter(e.target.value)}
                className="px-3 py-2 text-sm rounded-lg bg-[#0E0E10] border border-[#F7F3EE]/12 text-[#F7F3EE] focus:border-[#B91C22]"
              >
                <option value="all">All stages</option>
                {STARTUP_STAGES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-[#F7F3EE]/10">
              {/* Vault mode segmented filter */}
              <div className="flex items-center gap-1 p-1 bg-[#0E0E10] border border-[#F7F3EE]/8 rounded-lg overflow-x-auto">
                {(
                  [
                    { id: 'all', label: 'All modes' },
                    { id: 'approval_only', label: 'Approval Vault' },
                    { id: 'nda_approval', label: 'NDA Vault' },
                    { id: 'open', label: 'Open Pitch' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setVaultFilter(tab.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      vaultFilter === tab.id
                        ? 'bg-[#202026] text-[#F7F3EE]'
                        : 'text-[#A19C96] hover:text-[#F7F3EE]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-5">
                <label className="flex items-center gap-2.5 text-xs text-[#E7E2DC]">
                  <span className="whitespace-nowrap">Min AI score:</span>
                  <input
                    type="range"
                    min={0}
                    max={90}
                    step={5}
                    value={minScore}
                    onChange={(e) => setMinScore(Number(e.target.value))}
                    className="w-24 accent-[#B91C22]"
                  />
                  <span className="font-mono tabular-nums w-6 text-[#DC4A50]">{minScore}</span>
                </label>

                <select
                  aria-label="Sort startups"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[#0E0E10] border border-[#F7F3EE]/12 text-[#F7F3EE] focus:border-[#B91C22]"
                >
                  <option value="score">Sort: Top AI Score</option>
                  <option value="momentum">Sort: Rising Momentum</option>
                  <option value="recent">Sort: Most Recent</option>
                  <option value="bookmarks">Sort: Most Saved</option>
                  <option value="funding">Sort: Funding Target</option>
                </select>

                {(searchQuery ||
                  sectorFilter !== 'all' ||
                  cityFilter !== 'all' ||
                  stageFilter !== 'all' ||
                  vaultFilter !== 'all' ||
                  minScore > 0) && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="text-xs text-[#DC4A50] hover:underline whitespace-nowrap cursor-pointer"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Loading skeleton */}
        {loading ? (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="bg-[#16161A] border border-[#F7F3EE]/10 rounded-xl overflow-hidden animate-pulse"
              >
                <div className="aspect-[4/3] bg-[#202026]" />
                <div className="p-5 space-y-3">
                  <div className="h-3 w-2/3 bg-[#202026] rounded" />
                  <div className="h-5 w-1/2 bg-[#202026] rounded" />
                  <div className="h-10 w-full bg-[#202026] rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="bg-[#16161A] border border-[#F7F3EE]/10 rounded-xl p-12 text-center space-y-3">
            <h3 className="text-lg font-semibold text-[#F7F3EE]">
              {sectorFilter !== 'all'
                ? `No pitches in ${getCategoryLabel(sectorFilter)} yet`
                : 'No matching startups yet'}
            </h3>
            <p className="text-sm text-[#A19C96] max-w-md mx-auto">
              Be the first founder to pitch in this category, or adjust your active filters.
            </p>
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={resetFilters}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#202026] text-[#F7F3EE] hover:bg-[#2A2A32] cursor-pointer transition-colors"
              >
                View all categories
              </button>
              <button
                type="button"
                onClick={onOpenSubmit}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#9E161E] text-[#F7F3EE] hover:bg-[#B91C22] cursor-pointer transition-colors"
              >
                Submit Idea
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-12">
            {groupedStartups.map((group, groupIdx) => (
              <div key={group.sector} className="space-y-5">
                {/* Category Header */}
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-3 border-b border-[#F7F3EE]/10">
                  <div className="flex items-baseline gap-3">
                    <span className="font-mono text-xs font-semibold tabular-nums text-[#DC4A50]">
                      {String(groupIdx + 1).padStart(2, '0')}
                    </span>
                    <div>
                      <h3 className="text-xl sm:text-2xl font-bold text-[#F7F3EE] tracking-tight">
                        {group.label}
                      </h3>
                      <p className="text-xs text-[#A19C96] mt-0.5">{group.subtitle}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-[#A19C96]">
                    <span>
                      {group.items.length} {group.items.length === 1 ? 'startup' : 'startups'}
                    </span>
                    {sectorFilter === 'all' && (
                      <button
                        type="button"
                        onClick={() => setSectorFilter(group.sector)}
                        className="text-[#DC4A50] hover:underline cursor-pointer"
                      >
                        Focus →
                      </button>
                    )}
                  </div>
                </div>

                {/* Category Grid */}
                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {group.items.map((s) => {
                    const saved = bookmarkedIds.has(s.id);
                    const scoreDelta =
                      s.scoreHistory && s.scoreHistory.length >= 2
                        ? s.scoreHistory[s.scoreHistory.length - 1].score - s.scoreHistory[0].score
                        : 0;

                    return (
                      <article
                        key={s.id}
                        data-startup-card
                        className="vp-card group bg-[#16161A] border border-[#F7F3EE]/10 rounded-lg overflow-hidden flex flex-col"
                      >
                        <button
                          type="button"
                          data-card-media
                          onClick={() => onOpenDossier(s.id)}
                          className="relative aspect-[4/3] w-full overflow-hidden bg-[#121215] cursor-pointer text-left"
                        >
                          <MediaImage
                            src={s.coverImage}
                            alt={s.title}
                            fallbackTitle={s.title}
                            className="vp-card-img w-full h-full object-cover contrast-[1.05] saturate-[0.9]"
                          />
                          <div
                            aria-hidden="true"
                            className="absolute inset-0 bg-gradient-to-t from-[#0E0E10]/65 via-transparent to-transparent"
                          />
                          <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-xs text-[#E5E0D8]">
                            <span className="font-mono tabular-nums text-[13px] font-semibold tracking-tight text-[#F7F3EE]">
                              {formatFunding(s.fundingGoalInr, currency)}
                            </span>
                            <span className="inline-flex items-center gap-1 font-medium text-[#E5E0D8]">
                              {s.protectionMode !== 'open' && <Lock className="w-3 h-3 text-[#DC4A50]" />}
                              {protectionShortLabel(s.protectionMode)}
                            </span>
                          </div>
                        </button>

                        <div className="p-5 flex-1 flex flex-col">
                          <div className="flex items-center gap-1.5 text-xs font-medium text-[#B0ABA4] truncate">
                            {s.isSeeded && (
                              <>
                                <span className="font-semibold text-[#DC4A50]">
                                  Sample
                                </span>
                                <span aria-hidden="true">·</span>
                              </>
                            )}
                            <span>{getCategoryLabel(s.sector)}</span>
                            <span aria-hidden="true">·</span>
                            <span>{s.city}</span>
                            <span aria-hidden="true">·</span>
                            <span>{s.stage}</span>
                          </div>

                          <div className="flex items-start justify-between gap-3 mt-2.5">
                            <button
                              type="button"
                              onClick={() => onOpenDossier(s.id)}
                              className="text-left min-w-0 cursor-pointer"
                            >
                              <h4 className="text-[19px] leading-snug font-bold tracking-[-0.015em] text-[#F7F3EE] group-hover:text-[#DC4A50] transition-colors truncate">
                                {s.title}
                              </h4>
                              <p className="text-xs font-medium text-[#A8A29C] mt-0.5">by {s.ownerName}</p>
                            </button>
                            <ScoreRing
                              score={s.aiScore}
                              size={48}
                              stroke={3.5}
                              pending={s.evaluationStatus === 'pending_quota'}
                            />
                          </div>

                          <p className="text-[13.5px] text-[#DEDAD4] line-clamp-2 mt-3 leading-[1.55]">
                            {s.tagline}
                          </p>

                          <div className="mt-auto pt-4 space-y-2.5">
                            <div className="flex items-center justify-between text-xs text-[#B0ABA4]">
                              <span>
                                Roadmap{' '}
                                <span className="font-mono tabular-nums font-semibold text-[#F7F3EE]">
                                  {s.milestoneProgress ?? 0}%
                                </span>
                              </span>
                              {scoreDelta > 0 ? (
                                <span className="inline-flex items-center gap-1 font-mono tabular-nums font-semibold text-[#34D399]">
                                  <TrendingUp className="w-3 h-3" />+{scoreDelta} pts
                                </span>
                              ) : s.evaluationStatus === 'pending_quota' ? (
                                <span className="font-medium text-[#F59E0B]">Pending AI score</span>
                              ) : (
                                <span className="font-medium text-[#C7C2BC]">{s.aiEvaluation?.verdict || 'Rated'}</span>
                              )}
                            </div>
                            <div className="h-1.5 rounded-full bg-[#0A0A0C] overflow-hidden">
                              <div
                                className="h-full w-full rounded-full origin-left bg-[#B91C22] transition-transform duration-300 [transition-timing-function:var(--ease-out)]"
                                style={{
                                  transform: `scaleX(${Math.max(0, Math.min(1, (s.milestoneProgress ?? 0) / 100))})`,
                                }}
                              />
                            </div>

                            <div className="flex items-center justify-between pt-2.5 border-t border-[#F7F3EE]/[0.08]">
                              <button
                                type="button"
                                onClick={() => onOpenDossier(s.id)}
                                className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-[0.01em] text-[#F7F3EE] hover:text-[#DC4A50] cursor-pointer whitespace-nowrap"
                              >
                                Open dossier
                                <ArrowRight className="w-3.5 h-3.5" />
                              </button>

                              <button
                                type="button"
                                onClick={() => onToggleBookmark(s)}
                                aria-label={saved ? 'Remove from watchlist' : 'Save to watchlist'}
                                className={`inline-flex items-center gap-1.5 text-xs font-mono tabular-nums font-medium px-2 py-1 rounded-md transition-colors cursor-pointer ${
                                  saved
                                    ? 'text-[#34D399] bg-[#34D399]/10'
                                    : 'text-[#A19C96] hover:text-[#F7F3EE] hover:bg-[#F7F3EE]/5'
                                }`}
                              >
                                {saved ? (
                                  <BookmarkCheck className="w-3.5 h-3.5" />
                                ) : (
                                  <Bookmark className="w-3.5 h-3.5" />
                                )}
                                {s.bookmarkCount || 0}
                              </button>
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            ))}

            {/* Curated Benchmark Examples while the first 1-3 live founder pitches are live */}
            {benchmarkSamples.length > 0 &&
              sectorFilter === 'all' &&
              !searchQuery &&
              cityFilter === 'all' &&
              stageFilter === 'all' &&
              vaultFilter === 'all' &&
              minScore === 0 && (
                <div className="pt-8 border-t border-[#F7F3EE]/10 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                    <div>
                      <p className="text-xs font-mono uppercase tracking-[0.12em] text-[#DC4A50]">
                        Curated Benchmark Examples
                      </p>
                      <p className="text-xs text-[#A19C96] mt-0.5">
                        Sample dossiers remain visible below until 4 live founder startups are published.
                      </p>
                    </div>
                  </div>
                  <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {benchmarkSamples.map((s) => (
                      <article
                        key={s.id}
                        className="vp-card group bg-[#16161A]/80 border border-[#F7F3EE]/10 rounded-lg overflow-hidden flex flex-col"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenDossier(s.id)}
                          className="relative aspect-[4/3] w-full overflow-hidden bg-[#121215] cursor-pointer text-left"
                        >
                          <MediaImage
                            src={s.coverImage}
                            alt={s.title}
                            fallbackTitle={s.title}
                            className="vp-card-img w-full h-full object-cover contrast-[1.05] saturate-[0.85]"
                          />
                          <div
                            aria-hidden="true"
                            className="absolute inset-0 bg-gradient-to-t from-[#0E0E10]/70 via-transparent to-transparent"
                          />
                          <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-xs text-[#E5E0D8]">
                            <span className="font-mono tabular-nums text-[13px] font-semibold tracking-tight text-[#F7F3EE]">
                              {formatFunding(s.fundingGoalInr, currency)}
                            </span>
                            <span className="text-[11px] font-semibold tracking-[0.02em] text-[#DC4A50]">
                              Sample benchmark
                            </span>
                          </div>
                        </button>
                        <div className="p-5 flex-1 flex flex-col">
                          <p className="text-xs font-medium text-[#B0ABA4] truncate">
                            {getCategoryLabel(s.sector)} · {s.city} · {s.stage}
                          </p>
                          <div className="flex items-start justify-between gap-3 mt-2">
                            <button
                              type="button"
                              onClick={() => onOpenDossier(s.id)}
                              className="text-left min-w-0 cursor-pointer"
                            >
                              <h4 className="text-[17px] leading-snug font-bold tracking-[-0.015em] text-[#F7F3EE] group-hover:text-[#DC4A50] transition-colors truncate">
                                {s.title}
                              </h4>
                              <p className="text-xs font-medium text-[#A8A29C] mt-0.5">by {s.ownerName}</p>
                            </button>
                            <ScoreRing score={s.aiScore} size={46} stroke={3.5} />
                          </div>
                          <p className="text-[13px] text-[#DEDAD4] line-clamp-2 mt-2.5 leading-[1.55]">
                            {s.tagline}
                          </p>
                        </div>
                      </article>
                    ))}
                  </div>
                </div>
              )}

            {/* Open categories awaiting first founder pitch */}
            {sectorFilter === 'all' &&
              !searchQuery &&
              cityFilter === 'all' &&
              stageFilter === 'all' &&
              vaultFilter === 'all' &&
              minScore === 0 &&
              openCategories.length > 0 && (
                <div className="pt-6 border-t border-[#F7F3EE]/10">
                  <p className="text-xs font-mono uppercase tracking-[0.12em] text-[#A19C96] mb-3">
                    Open Categories — Be First to Pitch
                  </p>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {openCategories.map((cat) => (
                      <button
                        key={cat.sector}
                        type="button"
                        onClick={onOpenSubmit}
                        className="flex items-center justify-between gap-2 px-4 py-3 rounded-lg bg-[#16161A] border border-[#F7F3EE]/10 hover:border-[#B91C22]/70 text-left transition-colors cursor-pointer group"
                      >
                        <div>
                          <p className="text-sm font-semibold text-[#F7F3EE] group-hover:text-[#DC4A50] transition-colors">
                            {cat.label}
                          </p>
                          <p className="text-[11px] text-[#78716C]">Submit first venture</p>
                        </div>
                        <ArrowRight className="w-3.5 h-3.5 text-[#A19C96] group-hover:text-[#DC4A50] shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
          </div>
        )}
      </section>
    </div>
  );
}
