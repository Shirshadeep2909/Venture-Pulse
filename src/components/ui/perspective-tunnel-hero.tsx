"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  motion,
  useTransform,
  useReducedMotion,
  useMotionValue,
  useSpring,
  type MotionValue,
} from "framer-motion";
import { COVER_PRESETS } from "../../data/seedStartups";

export interface TunnelHeroItem {
  id?: string;
  src: string;
  title: string;
}

export interface PerspectiveTunnelHeroProps {
  items?: TunnelHeroItem[];
  eyebrow?: string;
  heading?: React.ReactNode;
  description?: string;
  onSelectItem?: (item: TunnelHeroItem) => void;
}

interface TunnelCardData {
  item: TunnelHeroItem;
  angleCos: number;
  angleSin: number;
  radiusFactorX: number;
  radiusFactorY: number;
  rotationZ: number;
  index: number;
}

interface StageDimensions {
  width: number;
  height: number;
  isMobile: boolean;
}

const DEFAULT_ITEMS: TunnelHeroItem[] = COVER_PRESETS.map((p) => ({
  src: p.url,
  title: p.label,
}));

const CAMERA_SPRING_CONFIG = { stiffness: 58, damping: 26, mass: 0.5 };

function buildTunnelCards(items: TunnelHeroItem[]): TunnelCardData[] {
  const source = items.length > 0 ? items : DEFAULT_ITEMS;
  const expanded: TunnelHeroItem[] = [];
  const targetCount = Math.max(9, source.length);
  for (let i = 0; i < targetCount; i++) {
    expanded.push(source[i % source.length]);
  }

  return expanded.map((item, i) => {
    const goldenAngle = i * 137.5 * (Math.PI / 180);
    const radiusFactorX = 0.27 + (i % 3) * 0.075;
    const radiusFactorY = 0.24 + (i % 2) * 0.085;

    return {
      item,
      angleCos: Math.cos(goldenAngle),
      angleSin: Math.sin(goldenAngle),
      radiusFactorX,
      radiusFactorY,
      rotationZ: (i % 2 === 0 ? 1 : -1) * (2.2 + (i % 4) * 1.6),
      index: i,
    };
  });
}

function useCameraParallax(enabled: boolean) {
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const x = useSpring(rawX, CAMERA_SPRING_CONFIG);
  const y = useSpring(rawY, CAMERA_SPRING_CONFIG);

  useEffect(() => {
    if (!enabled) return;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;

    const onMove = (e: PointerEvent) => {
      rawX.set((e.clientX / window.innerWidth - 0.5) * 2);
      rawY.set((e.clientY / window.innerHeight - 0.5) * 2);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [enabled, rawX, rawY]);

  return { x, y };
}

interface TunnelCardProps {
  card: TunnelCardData;
  progress: MotionValue<number>;
  pointer: { x: MotionValue<number>; y: MotionValue<number> };
  total: number;
  stage: StageDimensions;
  onSelect?: (item: TunnelHeroItem) => void;
}

function TunnelCard({
  card,
  progress,
  pointer,
  total,
  stage,
  onSelect,
}: TunnelCardProps) {
  const staggerSpan = 0.54;
  const start = (card.index / total) * (1 - staggerSpan);
  const end = start + staggerSpan;

  const localProgress = useTransform(progress, [start, end], [0, 1]);

  const farZ = stage.isMobile ? -1100 : -1600;
  const nearZ = stage.isMobile ? 320 : 460;
  const z = useTransform(localProgress, [0, 1], [farZ, nearZ]);

  const opacity = useTransform(localProgress, [0, 0.18, 0.8, 0.97], [0, 1, 1, 0]);
  const pointerEvents = useTransform(opacity, (v) => (v > 0.25 ? "auto" : "none"));

  const cardWidth = stage.isMobile
    ? Math.max(132, Math.min(176, stage.width * 0.36))
    : Math.max(185, Math.min(265, stage.width * 0.18));

  const baseX = card.angleCos * (stage.width * card.radiusFactorX);
  const baseY = card.angleSin * (stage.height * card.radiusFactorY);
  const panStrength = stage.isMobile ? 16 : 36;

  const transform = useTransform(
    [z, pointer.x, pointer.y],
    ([currZ, px, py]: number[]) => {
      const offsetX = baseX - px * panStrength;
      const offsetY = baseY - py * panStrength;
      return `translate3d(calc(-50% + ${offsetX}px), calc(-50% + ${offsetY}px), ${currZ}px) rotateZ(${card.rotationZ}deg)`;
    }
  );

  return (
    <motion.div
      style={{
        width: cardWidth,
        transform,
        opacity,
        pointerEvents,
        zIndex: card.index + 1,
      }}
      className="absolute left-1/2 top-1/2 aspect-[4/5] will-change-transform select-none"
    >
      <button
        type="button"
        aria-label={`Open ${card.item.title} dossier`}
        onClick={() => onSelect?.(card.item)}
        className="group relative h-full w-full overflow-hidden rounded-xl bg-[#16161A] text-left shadow-[0_24px_60px_-15px_rgba(0,0,0,0.9)] ring-1 ring-[#F7F3EE]/12 transition-[box-shadow,border-color,transform] duration-200 [transition-timing-function:var(--ease-out)] hover:ring-[#B91C22]/80 hover:shadow-[0_24px_64px_-12px_rgba(158,22,30,0.4)] cursor-pointer"
      >
        <img
          src={card.item.src}
          alt={card.item.title}
          draggable={false}
          className="h-full w-full object-cover contrast-[1.06] saturate-[0.9] transition-transform duration-300 [transition-timing-function:var(--ease-out)] group-hover:scale-105"
        />
      </button>
    </motion.div>
  );
}

export default function PerspectiveTunnelHero({
  items,
  eyebrow = "Spatial Deal Flow Corridor",
  heading = (
    <>
      INDIA&apos;S NEXT
      <br />
      CATEGORY LEADERS.
    </>
  ),
  description = "Vetted deep-tech, payments, climate, and healthcare founders. Select any frame to open its investor dossier.",
  onSelectItem,
}: PerspectiveTunnelHeroProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const touchYRef = useRef<number | null>(null);
  const reduce = useReducedMotion();

  const cards = useMemo(() => buildTunnelCards(items ?? DEFAULT_ITEMS), [items]);

  const [stage, setStage] = useState<StageDimensions>({
    width: 1280,
    height: 760,
    isMobile: false,
  });

  useEffect(() => {
    const updateDimensions = () => {
      const el = containerRef.current;
      const w = el ? el.clientWidth : window.innerWidth;
      const h = el ? el.clientHeight : window.innerHeight;
      setStage({
        width: w,
        height: h,
        isMobile: window.innerWidth < 768,
      });
    };

    updateDimensions();
    window.addEventListener("resize", updateDimensions);
    return () => window.removeEventListener("resize", updateDimensions);
  }, []);

  const rawProgress = useMotionValue(0.22);
  const smoothProgress = useSpring(rawProgress, {
    stiffness: 78,
    damping: 30,
    restDelta: 0.0001,
  });

  // Boundary-aware wheel & touch handler (cleanly releases to normal page scroll at edges)
  useEffect(() => {
    const el = containerRef.current;
    if (!el || reduce) return;

    const handleWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;
      const current = rawProgress.get();
      const delta = e.deltaY * 0.00075;
      const goingForward = delta > 0 && current < 0.998;
      const goingBackward = delta < 0 && current > 0.002;

      if (goingForward || goingBackward) {
        e.preventDefault();
        rawProgress.set(Math.min(1, Math.max(0, current + delta)));
      }
    };

    const handleTouchStart = (e: TouchEvent) => {
      touchYRef.current = e.touches[0]?.clientY ?? null;
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (touchYRef.current === null) return;
      const y = e.touches[0]?.clientY;
      if (typeof y !== "number") return;
      const dy = touchYRef.current - y;
      touchYRef.current = y;
      const current = rawProgress.get();
      const delta = dy * 0.0018;
      const goingForward = delta > 0 && current < 0.998;
      const goingBackward = delta < 0 && current > 0.002;
      if (goingForward || goingBackward) {
        e.preventDefault();
        rawProgress.set(Math.min(1, Math.max(0, current + delta)));
      }
    };

    const handleTouchEnd = () => {
      touchYRef.current = null;
    };

    el.addEventListener("wheel", handleWheel, { passive: false });
    el.addEventListener("touchstart", handleTouchStart, { passive: true });
    el.addEventListener("touchmove", handleTouchMove, { passive: false });
    el.addEventListener("touchend", handleTouchEnd, { passive: true });
    return () => {
      el.removeEventListener("wheel", handleWheel);
      el.removeEventListener("touchstart", handleTouchStart);
      el.removeEventListener("touchmove", handleTouchMove);
      el.removeEventListener("touchend", handleTouchEnd);
    };
  }, [rawProgress, reduce]);

  const pointer = useCameraParallax(!reduce);

  const titleScale = useTransform(smoothProgress, [0, 0.5, 1], [0.9, 1, 1.14]);
  const titleOpacity = useTransform(smoothProgress, [0, 0.14, 0.86, 1], [0.85, 1, 1, 0.35]);

  if (reduce) {
    const uniqueItems = (items && items.length > 0 ? items : DEFAULT_ITEMS).slice(0, 6);
    return (
      <section
        id="tunnel-section"
        className="relative overflow-hidden border-b border-[#F7F3EE]/10 bg-[#0B0B0D] py-14 px-4 sm:px-6"
      >
        <div className="max-w-[1280px] mx-auto space-y-6">
          <div className="text-center max-w-xl mx-auto space-y-2">
            <p className="text-xs font-mono uppercase tracking-[0.25em] text-[#DC4A50]">
              {eyebrow}
            </p>
            <h2 className="text-3xl sm:text-4xl font-editorial uppercase text-[#F7F3EE] leading-tight">
              {heading}
            </h2>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {uniqueItems.map((item, idx) => (
              <button
                key={`${item.id ?? item.title}_${idx}`}
                type="button"
                aria-label={`Open ${item.title} dossier`}
                onClick={() => onSelectItem?.(item)}
                className="group relative aspect-[4/5] overflow-hidden rounded-xl bg-[#16161A] border border-[#F7F3EE]/12 hover:border-[#B91C22]/80 cursor-pointer"
              >
                <img
                  src={item.src}
                  alt={item.title}
                  className="w-full h-full object-cover contrast-[1.06] saturate-[0.9]"
                />
              </button>
            ))}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      id="tunnel-section"
      ref={containerRef}
      aria-label="Interactive 3D startup showcase corridor"
      className="relative h-[74svh] min-h-[500px] max-h-[780px] w-full overflow-hidden border-b border-[#F7F3EE]/10 bg-[#0B0B0D] text-[#F7F3EE] select-none flex items-center justify-center"
      style={{
        perspective: stage.isMobile ? "880px" : "1200px",
        transformStyle: "preserve-3d",
      }}
    >
      {/* Subtle architectural dot grid & deep crimson ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(rgba(247,243,238,0.11)_1px,transparent_1px)] [background-size:28px_28px] [mask-image:radial-gradient(ellipse_70%_70%_at_50%_50%,#000_50%,transparent_100%)] opacity-50"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(138,18,26,0.34)_0%,rgba(100,12,19,0.12)_38%,transparent_72%)]"
      />

      {/* Fine depth rings */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute h-[42vmin] w-[42vmin] rounded-full border border-[#B91C22]/25"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute h-[68vmin] w-[68vmin] rounded-full border border-[#F7F3EE]/[0.07]"
      />

      {/* Central Anchor Typography */}
      <motion.div
        style={{ scale: titleScale, opacity: titleOpacity }}
        className="pointer-events-none z-0 flex flex-col items-center text-center px-6 max-w-2xl"
      >
        <p className="text-[11px] font-mono uppercase tracking-[0.32em] text-[#DC4A50] mb-3">
          {eyebrow}
        </p>
        <h2 className="text-4xl sm:text-6xl md:text-7xl font-editorial uppercase tracking-tight leading-[0.94] text-[#F7F3EE]">
          {heading}
        </h2>
        {description && (
          <p className="mt-4 max-w-[44ch] text-xs sm:text-sm text-[#A19C96] leading-relaxed">
            {description}
          </p>
        )}
      </motion.div>

      {/* 3D Z-Space Plane */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{ transformStyle: "preserve-3d" }}
      >
        {cards.map((card) => (
          <TunnelCard
            key={card.index}
            card={card}
            progress={smoothProgress}
            pointer={pointer}
            total={cards.length}
            stage={stage}
            onSelect={onSelectItem}
          />
        ))}
      </div>
    </section>
  );
}
