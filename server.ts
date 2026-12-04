import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const DAILY_USER_LIMIT = 2;
const IP_WINDOW_MS = 10 * 60 * 1000;
const IP_MAX_REQUESTS = 6;
const GLOBAL_WINDOW_MS = 60 * 1000;
const GLOBAL_MAX_REQUESTS = 12;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const CACHE_MAX_ENTRIES = 200;

interface CachedEvaluation {
  createdAt: number;
  payload: unknown;
}

const evalCache = new Map<string, CachedEvaluation>();
const userDailyUsage = new Map<string, { date: string; count: number }>();
const ipTimestamps = new Map<string, number[]>();
const globalTimestamps: number[] = [];

function getUtcDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function getNextUtcMidnightIso(): string {
  const now = new Date();
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0));
  return next.toISOString();
}

function getUserUsage(uid: string): { date: string; count: number } {
  const today = getUtcDateKey();
  const current = userDailyUsage.get(uid);
  if (!current || current.date !== today) {
    return { date: today, count: 0 };
  }
  return current;
}

function incrementUserUsage(uid: string): number {
  const today = getUtcDateKey();
  const current = getUserUsage(uid);
  const nextCount = current.count + 1;
  userDailyUsage.set(uid, { date: today, count: nextCount });
  return nextCount;
}

function checkSlidingWindow(arr: number[], windowMs: number, max: number): boolean {
  const cutoff = Date.now() - windowMs;
  while (arr.length > 0 && arr[0] < cutoff) {
    arr.shift();
  }
  if (arr.length >= max) {
    return false;
  }
  arr.push(Date.now());
  return true;
}

function sanitizeText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function clampScore(val: unknown, fallback = 65): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(10, Math.min(99, Math.round(num)));
}

function extractJsonObject(raw: string): Record<string, unknown> {
  const cleaned = raw
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```\s*$/i, '')
    .trim();
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new Error('Model response did not contain a valid JSON object.');
  }
  return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as Record<string, unknown>;
}

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('MISSING_GEMINI_API_KEY');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', region: 'India', model: 'gemini-4-hydrogen' });
  });

  app.get('/api/quota/:uid', (req, res) => {
    const uid = sanitizeText(req.params.uid, 128);
    if (!uid || !/^[a-zA-Z0-9_-]+$/.test(uid)) {
      res.status(400).json({ error: 'Invalid user identifier.' });
      return;
    }
    const usage = getUserUsage(uid);
    res.json({
      dailyLimit: DAILY_USER_LIMIT,
      usedToday: usage.count,
      remainingToday: Math.max(0, DAILY_USER_LIMIT - usage.count),
      resetsAt: getNextUtcMidnightIso(),
      windowDate: usage.date,
    });
  });

  app.post('/api/evaluate-startup', async (req, res) => {
    const body = req.body ?? {};
    const uid = sanitizeText(body.uid, 128);
    if (!uid || !/^[a-zA-Z0-9_-]+$/.test(uid)) {
      res.status(401).json({
        error: 'Please sign in before running an AI market evaluation.',
        code: 'AUTH_REQUIRED',
      });
      return;
    }

    const title = sanitizeText(body.title, 90);
    const tagline = sanitizeText(body.tagline, 160);
    const sector = sanitizeText(body.sector, 50);
    const stage = sanitizeText(body.stage, 30);
    const city = sanitizeText(body.city, 60);
    const problemTeaser = sanitizeText(body.problemTeaser, 600);
    const solutionDetails = sanitizeText(body.solutionDetails, 1200);
    const uniqueMoat = sanitizeText(body.uniqueMoat, 800);
    const businessModel = sanitizeText(body.businessModel, 800);
    const tractionMetrics = sanitizeText(body.tractionMetrics, 600);
    const fundingGoalInr = Math.max(0, Math.min(50_000_000_000, Number(body.fundingGoalInr) || 0));

    if (title.length < 2 || problemTeaser.length < 10 || solutionDetails.length < 10) {
      res.status(400).json({
        error: 'Provide a title, problem statement, and solution overview (min 10 chars) for evaluation.',
        code: 'INVALID_INPUT',
      });
      return;
    }

    // 1. Check SHA-256 content cache first (0 Gemini API calls!)
    const cacheKey = crypto
      .createHash('sha256')
      .update(
        JSON.stringify({
          title: title.toLowerCase(),
          sector,
          stage,
          city,
          problemTeaser: problemTeaser.toLowerCase(),
          solutionDetails: solutionDetails.toLowerCase(),
          businessModel: businessModel.toLowerCase(),
          tractionMetrics: tractionMetrics.toLowerCase(),
          fundingGoalInr,
        })
      )
      .digest('hex');

    const cached = evalCache.get(cacheKey);
    if (cached && Date.now() - cached.createdAt < CACHE_TTL_MS) {
      const usage = getUserUsage(uid);
      res.json({
        ...(cached.payload as Record<string, unknown>),
        cached: true,
        pitchHash: cacheKey,
        quota: {
          dailyLimit: DAILY_USER_LIMIT,
          usedToday: usage.count,
          remainingToday: Math.max(0, DAILY_USER_LIMIT - usage.count),
          resetsAt: getNextUtcMidnightIso(),
        },
      });
      return;
    }

    // 2. Enforce per-user daily free-tier cap
    const currentUsage = getUserUsage(uid);
    if (currentUsage.count >= DAILY_USER_LIMIT) {
      res.status(429).json({
        error: `Daily free-tier limit reached (${DAILY_USER_LIMIT} AI evaluations per day). You can still publish your pitch now as "Pending AI Evaluation" and run scoring tomorrow.`,
        code: 'USER_DAILY_LIMIT',
        quotaExhausted: true,
        quota: {
          dailyLimit: DAILY_USER_LIMIT,
          usedToday: currentUsage.count,
          remainingToday: 0,
          resetsAt: getNextUtcMidnightIso(),
        },
      });
      return;
    }

    // 3. Enforce per-IP burst & global circuit breaker
    const ip = req.ip || 'unknown';
    const ipArr = ipTimestamps.get(ip) || [];
    if (!checkSlidingWindow(ipArr, IP_WINDOW_MS, IP_MAX_REQUESTS)) {
      res.status(429).json({
        error: 'Too many evaluation requests from this connection. Please wait a few minutes or publish as Pending AI Evaluation.',
        code: 'IP_RATE_LIMIT',
        quotaExhausted: true,
      });
      return;
    }
    ipTimestamps.set(ip, ipArr);

    if (!checkSlidingWindow(globalTimestamps, GLOBAL_WINDOW_MS, GLOBAL_MAX_REQUESTS)) {
      res.status(429).json({
        error: 'VenturePulse AI evaluation queue is momentarily busy on the free tier. Try again in 60 seconds or save your pitch as Pending.',
        code: 'GLOBAL_RATE_LIMIT',
        quotaExhausted: true,
      });
      return;
    }

    try {
      const ai = createGeminiClient();

      const prompt = `Evaluate this early-stage Indian startup pitch using live market research for the India sector (${sector} in ${city || 'India'}).
IMPORTANT PRIVACY RULE: When issuing web search queries, ONLY search generic sector/market size, Indian regulatory context, and public incumbent names—do NOT include the startup's proprietary implementation text in search queries.

STARTUP INPUT:
- Title/Codename: ${title}
- Tagline: ${tagline || 'N/A'}
- Sector: ${sector}
- Hub / City: ${city}, India
- Stage: ${stage}
- Funding Ask (INR): ₹${fundingGoalInr.toLocaleString('en-IN')}
- Public Problem: ${problemTeaser}
- Confidential Solution: ${solutionDetails}
- Unique Moat / IP: ${uniqueMoat || 'Not specified'}
- Business Model: ${businessModel || 'Not specified'}
- Current Traction: ${tractionMetrics || 'Pre-traction / Idea stage'}

Return ONLY a valid JSON object (no surrounding markdown prose) matching this exact schema:
{
  "overallScore": <integer 10-99>,
  "verdict": <"High Conviction" | "Strong Potential" | "Promising — Needs Proof" | "Early Concept">,
  "indiaMarketSnapshot": <string max 240 chars citing India TAM/SAM or growth tailwinds like UPI/ONDC/DPI where relevant>,
  "regulatoryNote": <string max 180 chars noting RBI/SEBI/DPDP/IN-SPACe/DGCA/CDSCO or compliance considerations>,
  "factors": [
    { "name": "Market Opportunity", "score": <integer 10-99>, "rationale": <string max 140 chars> },
    { "name": "Innovation & Moat", "score": <integer 10-99>, "rationale": <string max 140 chars> },
    { "name": "Execution Feasibility", "score": <integer 10-99>, "rationale": <string max 140 chars> },
    { "name": "Timing & Demand", "score": <integer 10-99>, "rationale": <string max 140 chars> },
    { "name": "Monetization Clarity", "score": <integer 10-99>, "rationale": <string max 140 chars> }
  ],
  "privateMemo": {
    "executiveThesis": <string max 320 chars concise investor memo>,
    "strengths": [<string max 120 chars>, <string max 120 chars>, <string max 120 chars>],
    "keyRisks": [<string max 120 chars>, <string max 120 chars>, <string max 120 chars>],
    "competitors": [<string max 70 chars>, <string max 70 chars>, <string max 70 chars>],
    "suggestedMilestones": [<string max 95 chars>, <string max 95 chars>, <string max 95 chars>]
  }
}

Be realistic, balanced, and calibrated—do not inflate scores blindly. Keep idea-stage pitches with no traction mostly between 52 and 78 unless moat/market demand is exceptional.`;

      // Single-pass free-tier grounded call (uses gemini-4-hydrogen)
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are a sharp, candid early-stage Indian venture analyst (Bengaluru/Mumbai pre-seed lens). Ground market sizing and comparable companies in live web search, and output strictly valid JSON only.',
          tools: [{ googleSearch: {} }],
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const rawText = response.text ?? '';
      const parsed = extractJsonObject(rawText);

      // Extract deduplicated grounding web citations
      const rawChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const seenUris = new Set<string>();
      const sources: Array<{ title: string; uri: string }> = [];
      for (const chunk of rawChunks) {
        const web = (chunk as { web?: { uri?: string; title?: string } })?.web;
        if (web?.uri && !seenUris.has(web.uri)) {
          seenUris.add(web.uri);
          sources.push({
            title: sanitizeText(web.title || web.uri, 100),
            uri: web.uri.slice(0, 400),
          });
          if (sources.length >= 6) break;
        }
      }

      const defaultFactorNames = [
        'Market Opportunity',
        'Innovation & Moat',
        'Execution Feasibility',
        'Timing & Demand',
        'Monetization Clarity',
      ];
      const rawFactors = Array.isArray(parsed.factors) ? parsed.factors : [];
      const factors = defaultFactorNames.map((name, idx) => {
        const match =
          (rawFactors.find(
            (f) => typeof f === 'object' && f !== null && String((f as { name?: string }).name).toLowerCase().includes(name.split(' ')[0].toLowerCase())
          ) as { score?: number; rationale?: string } | undefined) ||
          (rawFactors[idx] as { score?: number; rationale?: string } | undefined);
        return {
          name,
          score: clampScore(match?.score, 66),
          rationale: sanitizeText(match?.rationale, 160) || 'Evaluated against current India sector benchmarks.',
        };
      });

      const avgFactor = Math.round(factors.reduce((sum, f) => sum + f.score, 0) / factors.length);
      const overallScore = clampScore(parsed.overallScore ?? avgFactor, avgFactor);

      const allowedVerdicts = [
        'High Conviction',
        'Strong Potential',
        'Promising — Needs Proof',
        'Early Concept',
      ];
      const verdictRaw = sanitizeText(parsed.verdict, 40);
      const verdict = allowedVerdicts.includes(verdictRaw)
        ? verdictRaw
        : overallScore >= 82
          ? 'High Conviction'
          : overallScore >= 72
            ? 'Strong Potential'
            : overallScore >= 60
              ? 'Promising — Needs Proof'
              : 'Early Concept';

      const rawPrivate = (parsed.privateMemo ?? {}) as Record<string, unknown>;
      const toStrList = (val: unknown, maxItems: number, maxLen: number): string[] =>
        Array.isArray(val)
          ? val
              .map((v) => sanitizeText(v, maxLen))
              .filter(Boolean)
              .slice(0, maxItems)
          : [];

      const evaluatedAt = new Date().toISOString();
      const resultPayload = {
        aiEvaluation: {
          overallScore,
          verdict,
          indiaMarketSnapshot:
            sanitizeText(parsed.indiaMarketSnapshot, 280) ||
            'Evaluated against active Indian early-stage sector demand.',
          regulatoryNote:
            sanitizeText(parsed.regulatoryNote, 200) ||
            'Standard Indian corporate & DPDP Act compliance applies.',
          factors,
          sources,
          evaluatedAt,
          modelUsed: 'gemini-4-hydrogen',
        },
        aiPrivateMemo: {
          executiveThesis:
            sanitizeText(rawPrivate.executiveThesis, 360) ||
            'Early-stage venture targeting a meaningful India market gap; milestone execution will determine seed readiness.',
          strengths: toStrList(rawPrivate.strengths, 4, 140),
          keyRisks: toStrList(rawPrivate.keyRisks, 4, 140),
          competitors: toStrList(rawPrivate.competitors, 5, 80),
          suggestedMilestones: toStrList(rawPrivate.suggestedMilestones, 4, 110),
        },
      };

      // Cache result (evict oldest if full)
      if (evalCache.size >= CACHE_MAX_ENTRIES) {
        const oldestKey = evalCache.keys().next().value;
        if (oldestKey) evalCache.delete(oldestKey);
      }
      evalCache.set(cacheKey, { createdAt: Date.now(), payload: resultPayload });

      const newCount = incrementUserUsage(uid);
      res.json({
        ...resultPayload,
        cached: false,
        pitchHash: cacheKey,
        quota: {
          dailyLimit: DAILY_USER_LIMIT,
          usedToday: newCount,
          remainingToday: Math.max(0, DAILY_USER_LIMIT - newCount),
          resetsAt: getNextUtcMidnightIso(),
        },
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[evaluate-startup] Gemini error:', msg);

      if (msg === 'MISSING_GEMINI_API_KEY') {
        res.status(503).json({
          error: 'GEMINI_API_KEY is not configured in Settings > Secrets. You can still save your startup as Pending AI Evaluation.',
          code: 'MISSING_API_KEY',
          quotaExhausted: true,
        });
        return;
      }

      if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || msg.toLowerCase().includes('quota')) {
        res.status(429).json({
          error: 'Free-tier Gemini API quota is temporarily exhausted. Save your startup now as Pending AI Evaluation and run scoring once quota resets.',
          code: 'GEMINI_QUOTA_EXHAUSTED',
          quotaExhausted: true,
        });
        return;
      }

      if (msg.includes('403') || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
        res.status(403).json({
          error: 'Gemini API key permission error. Please check your key in Settings > Secrets.',
          code: 'API_KEY_ERROR',
        });
        return;
      }

      res.status(500).json({
        error: 'AI evaluation could not be completed right now. You can retry or publish as Pending AI Evaluation.',
        code: 'EVALUATION_FAILED',
      });
    }
  });

  // Dev Vite middleware or Prod static assets
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VenturePulse server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start VenturePulse server:', err);
  process.exit(1);
});
