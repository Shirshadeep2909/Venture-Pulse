import {
  handleEvaluateStartup,
  handleHealth,
  handleQuota,
} from '../server/ventureApi.ts';

export const maxDuration = 60;

const MAX_BODY_BYTES = 64 * 1024;

function getClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  return request.headers.get('x-real-ip')?.trim() || 'unknown';
}

function resolveApiRoute(url: URL): string {
  const rewritten = url.searchParams.get('__vp_path');
  if (rewritten !== null) {
    return rewritten.replace(/^\/+|\/+$/g, '');
  }
  return url.pathname.replace(/^\/api\/?/, '').replace(/^\/+|\/+$/g, '');
}

async function readJsonBody(request: Request): Promise<{ ok: true; data: unknown } | { ok: false; status: number; error: string }> {
  const contentLength = Number(request.headers.get('content-length') || '0');
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return { ok: false, status: 413, error: 'Request payload exceeds 64 KB limit.' };
  }
  const text = await request.text();
  if (Buffer.byteLength(text, 'utf8') > MAX_BODY_BYTES) {
    return { ok: false, status: 413, error: 'Request payload exceeds 64 KB limit.' };
  }
  if (!text.trim()) {
    return { ok: true, data: {} };
  }
  try {
    return { ok: true, data: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, status: 400, error: 'Invalid JSON request body.' };
  }
}

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const route = resolveApiRoute(url);
    const method = request.method.toUpperCase();

    if (route === 'health' && method === 'GET') {
      const result = handleHealth();
      return Response.json(result.body, { status: result.status });
    }

    if (route.startsWith('quota/') && method === 'GET') {
      const uid = decodeURIComponent(route.slice('quota/'.length));
      const result = handleQuota(uid);
      return Response.json(result.body, { status: result.status });
    }

    if (route === 'evaluate-startup' && method === 'POST') {
      const parsed = await readJsonBody(request);
      if (!parsed.ok) {
        return Response.json(
          { error: parsed.error, code: 'INVALID_REQUEST' },
          { status: parsed.status }
        );
      }
      const result = await handleEvaluateStartup(parsed.data, getClientIp(request));
      return Response.json(result.body, { status: result.status });
    }

    return Response.json({ error: 'API endpoint not found.' }, { status: 404 });
  },
};
