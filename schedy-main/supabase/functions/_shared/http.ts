/* Shared HTTP helpers: strict CORS allowlist and consistent JSON responses. */

const LOCAL_ORIGINS = [
  'http://localhost:5179',
  'http://127.0.0.1:5179',
  'http://localhost:5180',
  'http://127.0.0.1:5180',
  'http://localhost:8787',
  'http://127.0.0.1:8787',
  'http://localhost:5173',
  'http://127.0.0.1:5173'
];

function configuredOrigins(): string[] {
  return (Deno.env.get('ALLOWED_ORIGINS') || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function matches(pattern: string, origin: string): boolean {
  if (pattern === origin) return true;
  if (pattern.indexOf('*.') === -1) return false;
  const [prefix, suffix] = pattern.split('*'); // "https://*.github.io"
  return origin.startsWith(prefix) && origin.endsWith(suffix) &&
    origin.slice(prefix.length, origin.length - suffix.length).indexOf('/') === -1;
}

/** The request's Origin if it is on the allowlist, otherwise null. */
export function allowedOrigin(req: Request): string | null {
  const origin = req.headers.get('origin') || '';
  if (!origin) return null;
  const list = [...LOCAL_ORIGINS, ...configuredOrigins()];
  for (const pattern of list) {
    if (matches(pattern, origin)) return origin;
  }
  return null;
}

function baseHeaders(req: Request): Headers {
  const headers = new Headers();
  headers.set('Cache-Control', 'private, no-store');
  headers.set('X-Content-Type-Options', 'nosniff');
  const origin = allowedOrigin(req);
  if (origin) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Vary', 'Origin');
  }
  return headers;
}

export function preflight(req: Request): Response {
  const headers = baseHeaders(req);
  headers.set('Access-Control-Allow-Headers', 'authorization, x-client-info, apikey, content-type');
  headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
  headers.set('Access-Control-Max-Age', '600');
  return new Response(null, { status: 204, headers });
}

export function json(req: Request, status: number, body: unknown): Response {
  const headers = baseHeaders(req);
  headers.set('Content-Type', 'application/json; charset=utf-8');
  return new Response(JSON.stringify(body), { status, headers });
}

export function fail(req: Request, status: number, message: string, field?: string): Response {
  return json(req, status, field ? { error: message, field } : { error: message });
}

/** A browser request from an origin we do not serve: refuse before doing work. */
export function crossOriginRefused(req: Request): boolean {
  const origin = req.headers.get('origin');
  return !!origin && !allowedOrigin(req);
}

export function clientIp(req: Request): string {
  const header = req.headers.get('x-forwarded-for') || req.headers.get('cf-connecting-ip') || '';
  return header.split(',')[0].trim() || 'unknown';
}

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  try {
    const body = await req.json();
    return body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export function str(value: unknown, max = 500): string {
  return typeof value === 'string' ? value.slice(0, max) : '';
}
