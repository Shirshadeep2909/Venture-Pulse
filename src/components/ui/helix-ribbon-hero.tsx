"use client";

import * as React from "react";
import { COVER_PRESETS } from "../../data/seedStartups";

/**
 * HelixRibbonHero — an editorial scroll-pinned hero on a flat vermilion field.
 * Two-line display typography lands letter-by-letter beside an inset frame;
 * scrolling pulls the headline lines apart while a 3D curved ribbon of startup
 * screenshots rises around a helix and spins past, before six projects land in
 * a clickable, captioned grid.
 */

export type HelixProject = {
  /** Optional entity id for click routing. */
  id?: string;
  /** Screenshot, about 3:2. */
  src: string;
  /** Caption under the card in the closing grid. */
  title: string;
};

export interface HelixRibbonHeroProps {
  /** Stage height. Must be a definite length. */
  height?: string;
  /** Sticky top offset (e.g. '64px' when rendered below a sticky header). */
  topOffset?: string;
  /** Screen heights of scroll the story takes. */
  screens?: number;
  /** First line of the headline. */
  greeting?: string;
  /** Second line, set under the first. */
  name?: string;
  portrait?: string;
  portraitAlt?: string;
  /** Up to twelve ride the ribbon; the first six fill the closing grid. */
  projects?: HelixProject[];
  /** Render the optional internal top bar (disable when app provides its own TopBar). */
  showNav?: boolean;
  brand?: string;
  links?: { label: string; href: string }[];
  cta?: { label: string; href: string };
  /** Small label beside the headline. */
  count?: string;
  bio?: string;
  scrollHint?: string;
  /** Field colour (default Swiss editorial vermilion). */
  background?: string;
  /** Type colour (default warm bone paper). */
  foreground?: string;
  autoPlay?: boolean;
  /** Google Fonts stylesheet, or null when loaded globally in index.html. */
  fontHref?: string | null;
  /** Optional handler when clicking a landed grid card. */
  onSelectProject?: (project: HelixProject) => void;
  className?: string;
}

const DEFAULT_PROJECTS: HelixProject[] = Array.from({ length: 12 }, (_, i) => {
  const preset = COVER_PRESETS[i % COVER_PRESETS.length];
  return {
    src: preset.url,
    title: preset.label,
  };
});

const DEFAULT_LINKS = [
  { label: "Showcase", href: "#showcase-feed" },
  { label: "Workflow", href: "#pipeline-section" },
  { label: "Corridor", href: "#tunnel-section" },
];

// #region motion
export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
/** 0 before a, 1 after b, linear between. */
export const seg = (p: number, a: number, b: number) => clamp01((p - a) / (b - a));
export const easeInOut = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
export const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
export const easeSine = (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * t);

/** Scroll windows of the story, 0 to 1 over the pin. */
export const PHASE = {
  bio: [0, 0.06],
  split: [0.08, 0.36],
  helix: [0.02, 0.62],
  grid: [0.53, 0.63],
  gridStagger: 0.026,
  gridScroll: [0.8, 1],
  /** reduced motion: fades in place instead */
  calmOut: [0.04, 0.2],
  calmIn: [0.42, 0.58],
};

/** Cards per helix turn, and the turn's rise in card heights. */
export const HELIX = { perTurn: 7, slices: 4, pitch: 1.34, tiltZ: -17, tiltX: -9 };

/** Headline lines slide apart: line one right, line two left, by this fraction of the width. */
export function headline(p: number) {
  const t = easeInOut(seg(p, PHASE.split[0], PHASE.split[1]));
  return { l1: t, l2: -t, gone: t >= 1 };
}

/** Where the ribbon is: rise 0 = hidden below, 1 = gone above; spin in radians. */
export function helix(p: number) {
  const t = seg(p, PHASE.helix[0], PHASE.helix[1]);
  return { rise: easeSine(t) * 0.35 + t * 0.65, spin: -0.85 * Math.PI + t * 2.1 * Math.PI, t };
}

/** Landing progress of grid card i. */
export function gridCard(p: number, i: number) {
  const a = PHASE.grid[0] + i * PHASE.gridStagger;
  return easeOut(seg(p, a, a + (PHASE.grid[1] - PHASE.grid[0])));
}

export function gridScroll(p: number) {
  return easeInOut(seg(p, PHASE.gridScroll[0], PHASE.gridScroll[1]));
}

/** Autoplay: play forward, hold on the grid, rewind, rest on the hero, repeat. */
export const AUTO = { play: 10000, hold: 2400, rewind: 3400, rest: 1600 };
export function autoProgress(ms: number) {
  const cycle = AUTO.play + AUTO.hold + AUTO.rewind + AUTO.rest;
  const m = ((ms % cycle) + cycle) % cycle;
  if (m < AUTO.play) return easeSine(m / AUTO.play);
  if (m < AUTO.play + AUTO.hold) return 1;
  if (m < AUTO.play + AUTO.hold + AUTO.rewind)
    return 1 - easeSine((m - AUTO.play - AUTO.hold) / AUTO.rewind);
  return 0;
}
// #endregion

const CSS = [
  ".hrh-root{position:relative;width:100%;isolation:isolate}",
  ".hrh-root img{max-width:none;display:block}",
  ".hrh-stage{position:sticky;overflow:hidden;color:var(--hrh-fg);background:radial-gradient(ellipse 85% 75% at 50% 42%,var(--hrh-bg) 0%,#3B070C 100%);--hrh-g:clamp(16px,2.2vw,32px);font-family:'Plus Jakarta Sans',ui-sans-serif,system-ui,sans-serif}",
  ".hrh-view{position:absolute;inset:0;perspective-origin:50% 50%}",
  ".hrh-scene{position:absolute;left:50%;top:50%;width:0;height:0;transform-style:preserve-3d}",
  ".hrh-screw,.hrh-group{position:absolute;left:0;top:0;width:0;height:0;transform-style:preserve-3d}",
  ".hrh-slice{position:absolute;left:0;top:0;transform-origin:0 0;background-repeat:no-repeat;backface-visibility:hidden}",
  ".hrh-line{position:absolute;left:0;top:0;white-space:nowrap;font-family:Anton,Impact,'Arial Narrow',sans-serif;font-weight:400;line-height:1;letter-spacing:-0.005em;text-transform:uppercase}",
  ".hrh-ch{display:inline-block}",
  ".hrh-port{position:absolute;left:0;top:0;overflow:hidden;background:#141414;box-shadow:0 14px 36px rgba(0,0,0,.28)}",
  ".hrh-root:not([data-ready=true]) .hrh-view,.hrh-root:not([data-ready=true]) .hrh-count,.hrh-root:not([data-ready=true]) .hrh-fade{visibility:hidden}",
  ".hrh-root[data-ready=true] .hrh-ch{animation:hrh-rise .7s cubic-bezier(.23,1,.32,1) both}",
  ".hrh-root[data-ready=true] .hrh-port{animation:hrh-port .75s cubic-bezier(.23,1,.32,1) .28s both}",
  ".hrh-port img{width:100%;height:100%;object-fit:cover;filter:contrast(1.06) saturate(0.92)}",
  ".hrh-root[data-ready=true] .hrh-fade{animation:hrh-fade .6s cubic-bezier(.23,1,.32,1) .48s both}",
  ".hrh-nav{position:absolute;left:0;right:0;top:0;z-index:6;display:flex;align-items:center;justify-content:space-between;padding:var(--hrh-g);padding-top:calc(var(--hrh-g) * .7);padding-bottom:calc(var(--hrh-g) * .7);background:var(--hrh-bg);font-size:13px;font-weight:700;letter-spacing:.02em;text-transform:uppercase;line-height:1}",
  ".hrh-nav a{color:inherit;text-decoration:none}",
  ".hrh-nav a:hover{opacity:.7}",
  ".hrh-links{position:absolute;left:50%;transform:translateX(-50%);display:flex;gap:.7em;white-space:nowrap}",
  ".hrh-links span{opacity:.75}",
  ".hrh-foot{position:absolute;left:0;right:0;bottom:0;z-index:4;display:flex;align-items:flex-end;justify-content:space-between;gap:24px;padding:var(--hrh-g)}",
  ".hrh-bio{margin:0;max-width:26em;font-size:clamp(13px,1.2vw,17px);font-weight:600;line-height:1.25;letter-spacing:-0.01em}",
  ".hrh-hint{font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;line-height:1;white-space:nowrap}",
  ".hrh-count{position:absolute;left:0;top:0;z-index:3;font-size:12px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;line-height:1;white-space:nowrap}",
  ".hrh-grid{position:absolute;inset:0;z-index:5;pointer-events:none}",
  ".hrh-card{position:absolute;left:0;top:0;opacity:0;padding:0;border:0;background:transparent;color:inherit;text-align:left}",
  ".hrh-card[data-clickable=true]{cursor:pointer}",
  ".hrh-card-img{position:relative;overflow:hidden;background:#161616;box-shadow:0 18px 42px -18px rgba(0,0,0,.45)}",
  ".hrh-card-img img{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover;filter:contrast(1.06) saturate(0.94);transition:transform 280ms cubic-bezier(.23,1,.32,1)}",
  "@media (hover:hover) and (pointer:fine){.hrh-card[data-clickable=true]:hover .hrh-card-img img{transform:scale(1.04)}}",
  ".hrh-cap{display:flex;justify-content:space-between;align-items:baseline;gap:8px;padding-top:9px;font-size:12px;font-weight:700;letter-spacing:.03em;text-transform:uppercase;line-height:1}",
  ".hrh-cap span:first-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
  "@keyframes hrh-rise{from{transform:translateY(55%);filter:blur(10px);opacity:0}60%{opacity:1}to{transform:none;filter:blur(0);opacity:1}}",
  "@keyframes hrh-port{from{clip-path:inset(0 0 100% 0);filter:blur(6px)}to{clip-path:inset(0 0 0 0);filter:blur(0)}}",
  "@keyframes hrh-fade{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}",
  "@media (max-width:719px){.hrh-links{display:none}.hrh-foot{flex-direction:column;align-items:flex-start;gap:10px}}",
  "@media (prefers-reduced-motion:reduce){.hrh-root[data-ready=true] .hrh-ch,.hrh-root[data-ready=true] .hrh-port,.hrh-root[data-ready=true] .hrh-fade{animation:none}}",
].join("\n");

const px = (v: number) => v.toFixed(2) + "px";

function prefersReduced() {
  return (
    typeof window !== "undefined" &&
    !!window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export default function HelixRibbonHero({
  height = "calc(100svh - 64px)",
  topOffset = "64px",
  screens = 3.2,
  greeting = "Pitch Bold",
  name = "Ventures",
  portrait = "",
  portraitAlt = "VenturePulse featured startup",
  projects = DEFAULT_PROJECTS,
  showNav = false,
  brand = "VenturePulse",
  links = DEFAULT_LINKS,
  cta = { label: "Submit pitch", href: "#showcase-feed" },
  count = "",
  bio = "VenturePulse backs India’s boldest founders with IP-locked vaults, SHA-256 prior-art proofs, and live AI market ratings.",
  scrollHint = "",
  background = "#640C13",
  foreground = "#f7f3ee",
  autoPlay = false,
  fontHref = null,
  onSelectProject,
  className,
}: HelixRibbonHeroProps) {
  const rootRef = React.useRef<HTMLElement | null>(null);
  const stageRef = React.useRef<HTMLDivElement | null>(null);
  const viewRef = React.useRef<HTMLDivElement | null>(null);
  const groupRef = React.useRef<HTMLDivElement | null>(null);
  const screwRef = React.useRef<HTMLDivElement | null>(null);
  const l1Ref = React.useRef<HTMLHeadingElement | null>(null);
  const l2Ref = React.useRef<HTMLDivElement | null>(null);
  const portRef = React.useRef<HTMLDivElement | null>(null);
  const countRef = React.useRef<HTMLDivElement | null>(null);
  const footRef = React.useRef<HTMLDivElement | null>(null);
  const gridRef = React.useRef<HTMLDivElement | null>(null);

  // Pad to 12 items so the helix ribbon wraps seamlessly even with fewer live startups
  const padded = React.useMemo(() => {
    const src = projects.length > 0 ? projects : DEFAULT_PROJECTS;
    const out: HelixProject[] = [];
    for (let i = 0; i < 12; i++) {
      out.push(src[i % src.length]);
    }
    return out;
  }, [projects]);

  const ribbon = React.useMemo(() => padded.slice(0, 12).reverse(), [padded]);
  const tiles = React.useMemo(() => padded.slice(0, 6), [padded]);

  const [ready, setReady] = React.useState(false);
  const [reduced, setReduced] = React.useState(false);

  React.useEffect(() => {
    setReduced(prefersReduced());
    let live = true;
    const go = () => live && setReady(true);
    const fonts = typeof document !== "undefined" ? document.fonts : undefined;
    const t = window.setTimeout(go, 1800);
    if (fonts) {
      Promise.all([fonts.load("400 100px Anton"), fonts.load("700 13px 'Plus Jakarta Sans'")])
        .catch(() => undefined)
        .then(go);
    } else {
      go();
    }
    return () => {
      live = false;
      window.clearTimeout(t);
    };
  }, []);

  React.useEffect(() => {
    const root = rootRef.current;
    const stage = stageRef.current;
    const view = viewRef.current;
    const group = groupRef.current;
    const screw = screwRef.current;
    const l1 = l1Ref.current;
    const l2 = l2Ref.current;
    const port = portRef.current;
    const countEl = countRef.current;
    const foot = footRef.current;
    const grid = gridRef.current;
    if (
      !ready ||
      !root ||
      !stage ||
      !view ||
      !group ||
      !screw ||
      !l1 ||
      !l2 ||
      !foot ||
      !grid
    ) {
      return;
    }

    const slices = Array.from(screw.children) as HTMLDivElement[];
    const cards = Array.from(grid.children) as HTMLElement[];
    const n = ribbon.length;
    const S = HELIX.slices;

    const L = {
      W: 0,
      H: 0,
      R: 0,
      cw: 0,
      ch: 0,
      pitch: 0,
      dTheta: 0,
      persp: 0,
      zHead: 0,
      l1x: 0,
      l2x: 0,
      cols: 3,
      slot: [] as { x: number; y: number }[],
      tw: 0,
      th: 0,
      gridH: 0,
      top: 0,
      g: 0,
    };

    const layout = () => {
      const W = stage.clientWidth;
      const H = stage.clientHeight;
      if (!W || !H) return;
      L.W = W;
      L.H = H;
      const mobile = W < 720;
      const g = parseFloat(getComputedStyle(foot).paddingLeft) || 24;
      L.g = g;

      // Helix geometry
      const U = Math.max(Math.min(W, H * 1.6), H * 0.62);
      L.cw = U * 0.4;
      L.ch = L.cw / 1.5;
      L.dTheta = (Math.PI * 2) / HELIX.perTurn;
      L.R = L.cw / L.dTheta;
      L.pitch = L.ch * HELIX.pitch;
      L.persp = U * 1.05;
      view.style.perspective = px(L.persp);
      const sw = 2 * L.R * Math.sin(L.dTheta / S / 2);
      const dy = (L.pitch * (L.dTheta / S)) / (Math.PI * 2);
      const skew = (Math.atan2(dy, sw) * 180) / Math.PI;

      for (let k = 0; k < slices.length; k++) {
        const back = k % 2;
        const i = Math.floor(k / (2 * S));
        const j = Math.floor(k / 2) % S;
        const a = i * L.dTheta + (j + 0.5) * (L.dTheta / S);
        const y = -(L.pitch * a) / (Math.PI * 2);
        const el = slices[k];
        el.style.width = px(sw + 2);
        el.style.height = px(L.ch);
        el.style.backgroundSize = px(sw * S) + " " + px(L.ch);
        el.style.backgroundPosition = px(1 - (back ? S - 1 - j : j) * sw) + " 0px";
        el.style.transform =
          "rotateY(" +
          ((a * 180) / Math.PI).toFixed(3) +
          "deg) translate3d(" +
          px(-sw / 2 - 1) +
          "," +
          px(y - L.ch / 2 + dy / 2) +
          "," +
          px(L.R) +
          ") skewY(" +
          (-skew).toFixed(3) +
          "deg)" +
          (back ? " translateX(" + px(sw + 2) + ") rotateY(180deg)" : "");
      }

      // Headline fitted to stage
      L.zHead = -L.R * 0.45;
      const s = L.persp / (L.persp - L.zHead);
      l1.style.fontSize = "100px";
      l2.style.fontSize = "100px";
      const w1 = l1.offsetWidth;
      const w2 = l2.offsetWidth;
      const cap = 0.86;
      const base = 0.925;
      const lead1 = l1.querySelector("[data-lead]") as HTMLElement | null;
      const o2 = lead1 ? lead1.offsetWidth / 100 : 0.48;
      const hasPort = Boolean(port);
      const pw = hasPort ? cap * 0.82 : 0;
      const gap = hasPort ? 0.06 : 0;
      const lg = cap * 0.1;
      const bw = Math.max(w1 / 100 + gap + pw, o2 + w2 / 100);
      const bh = cap * 2 + lg;
      const f = Math.min(((mobile ? 0.9 : 0.8) * W) / bw, ((mobile ? 0.36 : 0.48) * H) / bh);
      const capH = cap * f;
      const left = -(bw * f) / 2 + (mobile ? 0 : W * 0.015);
      const topY = H * (mobile ? -0.08 : -0.06) - (bh * f) / 2;
      const place = (el: HTMLElement, x: number, capTop: number) => {
        el.style.fontSize = px(f / s);
        el.dataset.x = String(x / s);
        el.dataset.y = String((capTop - base * f + capH) / s);
      };
      place(l1, left, topY);
      place(l2, left + o2 * f, topY + capH + lg * f);
      L.l1x = left;
      L.l2x = left + o2 * f;
      if (port) {
        port.style.width = px((pw * f) / s);
        port.style.height = px(capH / s);
        port.dataset.x = String((left + (w1 / 100 + gap) * f) / s);
        port.dataset.y = String(topY / s);
      }

      if (countEl) {
        const ch = countEl.offsetHeight;
        const baseline2 = topY + capH * 2 + lg * f;
        if (mobile) {
          countEl.style.left = px(W / 2 + left);
          countEl.style.top = px(H / 2 + baseline2 + 18);
        } else {
          countEl.style.left = px(W / 2 + left);
          countEl.style.top = px(H / 2 + baseline2 - ch);
        }
      }

      // Closing 3x2 (2x3 mobile) grid
      const cols = mobile ? 2 : 3;
      const gx = mobile ? 12 : Math.round(g * 0.9);
      const gy = mobile ? 20 : Math.round(g * 1.15);
      const navEl = stage.querySelector(".hrh-nav") as HTMLElement | null;
      const navH = navEl ? navEl.offsetHeight : 0;
      L.cols = cols;
      L.tw = (W - 2 * g - (cols - 1) * gx) / cols;
      L.th = L.tw / 1.5;
      const capRow = 22;
      const rows = Math.ceil(tiles.length / cols);
      L.gridH = rows * (L.th + capRow) + (rows - 1) * gy;
      L.top = navH + (mobile ? 16 : g * 0.85);
      L.slot = tiles.map((_, i) => ({
        x: g + (i % cols) * (L.tw + gx),
        y: Math.floor(i / cols) * (L.th + capRow + gy),
      }));
      cards.forEach((c) => {
        const img = c.firstElementChild as HTMLElement;
        img.style.width = px(L.tw);
        img.style.height = px(L.th);
        c.style.width = px(L.tw);
      });
      draw(true);
    };

    let cur = 0;
    let goal = 0;
    const shade = new Float32Array(slices.length).fill(-1);

    const draw = (force?: boolean) => {
      const p = cur;
      const { W, H } = L;
      if (!W) return;
      const calm = reduced;

      // Headline + chrome
      const hd = headline(p);
      const out = calm ? 1 - seg(p, PHASE.calmOut[0], PHASE.calmOut[1]) : 1;
      const shift = W * 0.95;
      const z = L.zHead;
      const s = L.persp / (L.persp - z);
      const setHead = (el: HTMLElement, dx: number) => {
        const x = Number(el.dataset.x) + dx / s;
        const y = Number(el.dataset.y);
        el.style.transform = "translate3d(" + px(x) + "," + px(y) + "," + px(z) + ")";
        el.style.opacity = calm ? String(out) : hd.gone ? "0" : "1";
      };
      setHead(l1, calm ? 0 : hd.l1 * shift);
      if (port) setHead(port, calm ? 0 : hd.l1 * shift);
      setHead(l2, calm ? 0 : hd.l2 * shift);

      const bioT = calm ? 1 - out : seg(p, PHASE.bio[0], PHASE.bio[1]);
      foot.style.opacity = String(1 - bioT);
      foot.style.transform = "translateY(" + px(bioT * 36) + ")";

      if (countEl) {
        const cT = calm ? 1 - out : seg(p, PHASE.split[0], PHASE.split[0] + 0.08);
        countEl.style.opacity = String(1 - cT);
        countEl.style.transform = "translateX(" + px(-cT * 28) + ")";
      }

      // Helix ribbon
      const hx = helix(p);
      if (calm || hx.t <= 0 || hx.t >= 1) {
        group.style.visibility = "hidden";
      } else {
        group.style.visibility = "visible";
        const span = (L.pitch * ((n - 1) * L.dTheta)) / (Math.PI * 2);
        const reach = H / 2 + span / 2 + L.ch * 1.6;
        const rise = reach - hx.rise * 2 * reach;
        const phi = hx.spin;
        const screwY = -(L.pitch * phi) / (Math.PI * 2);
        const centre = -(span / 2) + screwY;
        group.style.transform =
          "translate3d(" +
          px(-W * 0.04) +
          "," +
          px(rise - centre) +
          "," +
          px(-L.R) +
          ") rotateZ(" +
          HELIX.tiltZ +
          "deg) rotateX(" +
          HELIX.tiltX +
          "deg)";
        screw.style.transform =
          "rotateY(" + ((phi * 180) / Math.PI).toFixed(3) + "deg) translateY(" + px(screwY) + ")";
        for (let k = 0; k < slices.length; k++) {
          const i = Math.floor(k / (2 * S));
          const j = Math.floor(k / 2) % S;
          const a = i * L.dTheta + (j + 0.5) * (L.dTheta / S) + phi;
          const c = k % 2 ? -Math.cos(a) : Math.cos(a);
          if (c < -0.05) continue;
          const b = 0.68 + 0.32 * Math.max(0, c);
          if (force || Math.abs(b - shade[k]) > 0.015) {
            shade[k] = b;
            slices[k].style.filter = "contrast(1.06) brightness(" + b.toFixed(3) + ")";
          }
        }
      }

      // Closing grid
      const scrollY = gridScroll(p);
      const avail = H - L.top - L.g;
      const landY = H * 0.36;
      const endY = L.gridH <= avail ? L.top + (avail - L.gridH) / 2 : H - L.g - L.gridH;
      const baseY = landY + (endY - landY) * scrollY;
      for (let i = 0; i < cards.length; i++) {
        const el = cards[i];
        const slot = L.slot[i];
        const t = calm ? seg(p, PHASE.calmIn[0], PHASE.calmIn[1]) : gridCard(p, i);
        if (t <= 0) {
          el.style.opacity = "0";
          el.style.pointerEvents = "none";
          continue;
        }
        el.style.pointerEvents = t > 0.65 && onSelectProject ? "auto" : "none";
        const img = el.firstElementChild as HTMLElement;
        const cap = el.lastElementChild as HTMLElement;
        if (calm) {
          el.style.opacity = String(t);
          el.style.transform = "translate(" + px(slot.x) + "," + px(baseY + slot.y) + ")";
          img.style.width = px(L.tw);
          img.style.height = px(L.th);
          cap.style.opacity = "1";
          continue;
        }
        const k = 1 - t;
        const grow = 1 + 0.38 * k;
        const w = L.tw * grow;
        const h = L.th * grow;
        const row = Math.floor(i / L.cols);
        const col = i % L.cols;
        const sx = slot.x - (w - L.tw) / 2;
        const sy = baseY + slot.y;
        let fromX = sx;
        let fromY = sy;
        if (row > 0) fromY = H + h * 0.1;
        else if (col === 0) fromX = -w * 1.05;
        else if (col === L.cols - 1) fromX = W + w * 0.05;
        else fromY = -h * 1.05;
        const x = sx + (fromX - sx) * k;
        const y = sy + (fromY - sy) * k;
        img.style.width = px(w);
        img.style.height = px(h);
        el.style.width = px(w);
        el.style.opacity = String(Math.min(1, t * 3));
        img.style.filter = k > 0.01 ? "blur(" + (k * 6).toFixed(2) + "px)" : "";
        el.style.transform =
          "translate(" +
          px(x) +
          "," +
          px(y) +
          ") perspective(" +
          px(L.persp) +
          ") rotateX(" +
          (k * 15).toFixed(2) +
          "deg)";
        cap.style.opacity = String(seg(t, 0.8, 1));
      }
    };

    const topPx = parseFloat(topOffset) || 0;
    const target = () => {
      const r = root.getBoundingClientRect();
      const run = r.height - stage.offsetHeight;
      return run > 0 ? clamp01((topPx - r.top) / run) : 0;
    };

    let auto = autoPlay && !reduced && target() < 0.002;
    let autoT0 = -1;
    const INTRO = 1400;
    const stop = () => {
      if (!auto) return;
      auto = false;
      goal = target();
    };

    let raf = 0;
    let last = performance.now();
    const start = last;
    let visible = true;

    const tick = (now: number) => {
      const dt = Math.min(64, now - last);
      last = now;
      if (auto) {
        if (now - start > INTRO) {
          if (autoT0 < 0) autoT0 = now;
          goal = autoProgress(now - autoT0);
        } else {
          goal = 0;
        }
      } else {
        goal = target();
      }
      if (reduced) {
        cur = goal;
      } else {
        const k = 1 - Math.exp(-dt / (auto ? 40 : 95));
        cur += (goal - cur) * k;
        if (Math.abs(goal - cur) < 0.00005) cur = goal;
      }
      draw();
      raf = visible ? requestAnimationFrame(tick) : 0;
    };

    const io = new IntersectionObserver((es) => {
      visible = es[es.length - 1].isIntersecting;
      if (visible && !raf) {
        last = performance.now();
        raf = requestAnimationFrame(tick);
      }
    });
    io.observe(root);

    const onUser = () => stop();
    const onScroll = () => {
      if (auto && Math.abs(target()) > 0.002) stop();
    };
    window.addEventListener("wheel", onUser, { passive: true });
    window.addEventListener("touchstart", onUser, { passive: true });
    window.addEventListener("keydown", onUser);
    window.addEventListener("scroll", onScroll, { passive: true });

    const ro = new ResizeObserver(() => layout());
    ro.observe(stage);

    layout();
    cur = auto ? 0 : target();
    draw(true);
    root.setAttribute("data-ready", "true");
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("wheel", onUser);
      window.removeEventListener("touchstart", onUser);
      window.removeEventListener("keydown", onUser);
      window.removeEventListener("scroll", onScroll);
    };
  }, [ready, reduced, autoPlay, greeting, name, ribbon.length, tiles.length, topOffset, onSelectProject]);

  const letters = (text: string, delay0: number) =>
    Array.from(text).map((c, i) => (
      <span key={i} className="hrh-ch" style={{ animationDelay: delay0 + i * 0.04 + "s" }}>
        {c === " " ? <span style={{ display: "inline-block", width: "0.12em" }} /> : c}
      </span>
    ));

  const firstWord = greeting.split(" ")[0];
  const restWords = greeting.slice(firstWord.length);

  return (
    <section
      ref={rootRef}
      className={"hrh-root" + (className ? " " + className : "")}
      style={{
        height: "calc(" + height + " * " + (screens + 1) + ")",
        ["--hrh-bg" as string]: background,
        ["--hrh-fg" as string]: foreground,
      }}
      aria-label={greeting + " " + name}
    >
      {fontHref && <link rel="stylesheet" href={fontHref} />}
      <style>{CSS}</style>
      <div
        ref={stageRef}
        className="hrh-stage"
        style={{ height, top: topOffset, width: "100%" }}
      >
        <div ref={viewRef} className="hrh-view">
          <div className="hrh-scene">
            <h1
              ref={l1Ref}
              className="hrh-line"
              style={{ margin: 0 }}
              aria-label={greeting + " " + name}
            >
              <span data-lead="" style={{ display: "inline-block" }}>
                {letters(firstWord + " ", 0.06)}
              </span>
              {letters(restWords.trimStart(), 0.06 + (firstWord.length + 1) * 0.04)}
            </h1>
            {portrait ? (
              <div ref={portRef} className="hrh-port">
                <img
                  src={portrait}
                  alt={portraitAlt}
                  width={480}
                  height={600}
                  style={{ maxWidth: "none" }}
                  draggable={false}
                />
              </div>
            ) : null}
            <div ref={l2Ref} className="hrh-line" aria-hidden="true">
              {letters(name, 0.26)}
            </div>
            <div
              ref={groupRef}
              className="hrh-group"
              aria-hidden="true"
              style={{ visibility: "hidden" }}
            >
              <div ref={screwRef} className="hrh-screw">
                {ribbon.flatMap((pr, i) =>
                  Array.from({ length: HELIX.slices * 2 }, (_, j) => (
                    <div
                      key={i + "-" + j}
                      className="hrh-slice"
                      style={{ backgroundImage: "url(" + JSON.stringify(pr.src) + ")" }}
                    />
                  ))
                )}
              </div>
            </div>
          </div>
        </div>

        {count ? (
          <div ref={countRef} className="hrh-count">
            <span className="hrh-fade" style={{ display: "block" }}>
              {count}
            </span>
          </div>
        ) : null}

        <div ref={gridRef} className="hrh-grid">
          {tiles.map((pr, i) => (
            <button
              key={`${pr.id ?? pr.title}_${i}`}
              type="button"
              data-clickable={onSelectProject ? "true" : "false"}
              onClick={() => onSelectProject?.(pr)}
              className="hrh-card"
            >
              <div className="hrh-card-img">
                <img
                  src={pr.src}
                  alt={pr.title}
                  width={720}
                  height={480}
                  style={{ maxWidth: "none" }}
                  loading="lazy"
                  draggable={false}
                />
              </div>
              <div className="hrh-cap" style={{ opacity: 0 }}>
                <span>{pr.title}</span>
                <span>
                  {i + 1}/{tiles.length}
                </span>
              </div>
            </button>
          ))}
        </div>

        <div ref={footRef} className="hrh-foot">
          <p className="hrh-bio hrh-fade">{bio}</p>
          {scrollHint ? <span className="hrh-hint hrh-fade">{scrollHint}</span> : null}
        </div>

        {showNav && (
          <nav className="hrh-nav hrh-fade" aria-label="Main">
            <a href="#">{brand}</a>
            <div className="hrh-links">
              {links.map((l, i) => (
                <React.Fragment key={l.label}>
                  {i > 0 && <span aria-hidden="true">/</span>}
                  <a href={l.href}>{l.label}</a>
                </React.Fragment>
              ))}
            </div>
            <a href={cta.href}>{cta.label}</a>
          </nav>
        )}
      </div>
    </section>
  );
}
