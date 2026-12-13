import { doc, setDoc } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { auth, db } from './firebase';
import { getUtcToday } from './utils';
import type { AnalyticsEventType, AppView } from '../types';

export const ADMIN_EMAIL = 'sujatabasab73@gmail.com';

export function isAdminEmail(email: string | null | undefined): boolean {
  return Boolean(email && email.trim().toLowerCase() === ADMIN_EMAIL);
}

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

const GA_ID_PATTERN = /^G-[A-Z0-9]{6,16}$/;
const SESSION_KEY = 'vp_analytics_sid';
const MAX_EVENTS_PER_SESSION = 60;

let gaInitialized = false;
let activeMeasurementId: string | null = null;
let sessionEventCount = 0;
let lastEventSig = '';
let lastEventAt = 0;

function readMeasurementId(): string | null {
  const fromEnv =
    typeof import.meta !== 'undefined' && import.meta.env?.VITE_GA_MEASUREMENT_ID
      ? String(import.meta.env.VITE_GA_MEASUREMENT_ID).trim().toUpperCase()
      : '';
  if (GA_ID_PATTERN.test(fromEnv)) return fromEnv;

  const fromFirebase = firebaseConfig.measurementId
    ? String(firebaseConfig.measurementId).trim().toUpperCase()
    : '';
  if (GA_ID_PATTERN.test(fromFirebase)) return fromFirebase;

  return null;
}

export function getGaMeasurementId(): string | null {
  return activeMeasurementId ?? readMeasurementId();
}

export function initAnalytics(): string | null {
  if (typeof window === 'undefined') return null;
  if (gaInitialized) return activeMeasurementId;

  const id = readMeasurementId();
  if (!id) {
    gaInitialized = true;
    activeMeasurementId = null;
    return null;
  }

  activeMeasurementId = id;
  gaInitialized = true;

  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag(...args: unknown[]) {
    window.dataLayer?.push(args);
  };
  window.gtag('js', new Date());
  window.gtag('config', id, {
    send_page_view: false,
    anonymize_ip: true,
  });

  if (!document.querySelector(`script[data-vp-ga="${id}"]`)) {
    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
    script.dataset.vpGa = id;
    document.head.appendChild(script);
  }

  return id;
}

function getSessionId(): string {
  if (typeof window === 'undefined') return 'server_session';
  try {
    const existing = window.sessionStorage.getItem(SESSION_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) return existing;
    const bytes = new Uint8Array(9);
    window.crypto.getRandomValues(bytes);
    const created = `s_${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}`;
    window.sessionStorage.setItem(SESSION_KEY, created);
    return created;
  } catch {
    return `s_${Date.now().toString(36)}`;
  }
}

function detectDevice(): 'mobile' | 'tablet' | 'desktop' {
  if (typeof window === 'undefined') return 'desktop';
  const w = window.innerWidth;
  if (w < 640) return 'mobile';
  if (w < 1024) return 'tablet';
  return 'desktop';
}

function getSanitizedReferrer(): string {
  if (typeof document === 'undefined' || !document.referrer) return 'direct';
  try {
    const u = new URL(document.referrer);
    if (u.hostname === window.location.hostname) return 'internal';
    return u.hostname.slice(0, 96);
  } catch {
    return 'direct';
  }
}

function buildEventId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `ev_${Date.now().toString(36)}_${rand}`;
}

export interface TrackEventInput {
  eventType: AnalyticsEventType;
  view: AppView;
  label?: string;
  targetId?: string;
}

export function trackEvent({ eventType, view, label, targetId }: TrackEventInput): void {
  if (typeof window === 'undefined') return;
  // Never pollute visitor analytics with admin console hits
  if (view === 'admin') return;

  const cleanLabel = (label || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  const cleanTargetId = (targetId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);

  // Deduplicate rapid duplicate events within 3 seconds
  const sig = `${eventType}|${view}|${cleanLabel}|${cleanTargetId}`;
  const nowMs = Date.now();
  if (sig === lastEventSig && nowMs - lastEventAt < 3000) return;
  lastEventSig = sig;
  lastEventAt = nowMs;

  // 1. Forward to Google Analytics 4 if configured
  if (activeMeasurementId && typeof window.gtag === 'function') {
    if (eventType === 'page_view') {
      const pagePath =
        view === 'dossier' && cleanTargetId
          ? `/startup/${cleanTargetId}`
          : view === 'showcase'
            ? '/'
            : `/${view}`;
      window.gtag('event', 'page_view', {
        page_title: `VenturePulse · ${view}`,
        page_path: pagePath,
      });
    } else {
      window.gtag('event', eventType, {
        event_category: view,
        event_label: cleanLabel || undefined,
        item_id: cleanTargetId || undefined,
      });
    }
  }

  // 2. Persist compact aggregate event to Firestore (strictly quota-capped per session)
  if (sessionEventCount >= MAX_EVENTS_PER_SESSION) return;
  sessionEventCount += 1;

  const eventId = buildEventId();
  const nowIso = new Date().toISOString();
  const payload: Record<string, string> = {
    eventType,
    sessionId: getSessionId(),
    view,
    device: detectDevice(),
    referrer: getSanitizedReferrer(),
    dateKey: getUtcToday(),
    createdAt: nowIso,
  };

  if (cleanLabel) payload.label = cleanLabel;
  if (cleanTargetId) payload.targetId = cleanTargetId;
  if (auth.currentUser?.uid) payload.uid = auth.currentUser.uid;

  void setDoc(doc(db, 'analyticsEvents', eventId), payload).catch(() => {
    // Analytics must never interrupt the user experience
  });
}
