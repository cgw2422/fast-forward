import 'server-only';

/**
 * In-memory fixed-window rate limiting.
 *
 * Deliberately not Redis: this runs as a single Railway service for a handful
 * of family members, and an extra paid dependency would cost more than it
 * protects. If the app is ever scaled to multiple instances, each instance
 * enforces its own window — still useful, just less strict.
 */
type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();
let lastSweep = Date.now();

function sweep(now: number) {
  if (now - lastSweep < 60_000) return;
  lastSweep = now;
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt < now) buckets.delete(key);
  }
}

export type RateLimitResult = { allowed: boolean; retryAfterSeconds: number };

/**
 * Test escape hatch. The end-to-end authorization suite signs up a dozen
 * accounts in a few seconds from one address, which is exactly what the
 * limiter exists to stop.
 *
 * `next start` always sets NODE_ENV=production, so that alone cannot tell a
 * local test run from the real service. The database can: a deployed instance
 * points at a managed host, never at localhost. Both conditions must hold, so
 * setting the variable on Railway by accident changes nothing.
 */
function disabled(): boolean {
  if (process.env.RATE_LIMIT_DISABLED !== '1') return false;
  const url = process.env.DATABASE_URL ?? '';
  return /@(localhost|127\.0\.0\.1)[:/]/.test(url);
}

export function rateLimit(key: string, limit: number, windowSeconds: number): RateLimitResult {
  if (disabled()) return { allowed: true, retryAfterSeconds: 0 };
  const now = Date.now();
  sweep(now);

  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + windowSeconds * 1000 });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  bucket.count += 1;
  if (bucket.count > limit) {
    return { allowed: false, retryAfterSeconds: Math.ceil((bucket.resetAt - now) / 1000) };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

/** Best-effort client identity behind Railway's proxy. */
export function clientKey(request: Request, scope: string): string {
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  const ip = forwarded || request.headers.get('x-real-ip') || 'unknown';
  return `${scope}:${ip}`;
}
