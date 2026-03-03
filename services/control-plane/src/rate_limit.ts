/**
 * Lightweight in-memory rate limiter (V4.0).
 * Replace with Redis-based limiter in production.
 */
type Bucket = { tokens: number; last: number };

const buckets = new Map<string, Bucket>();

export function rateLimit(opts: { perMinute: number }) {
  return (req: any, res: any, next: any) => {
    const tenantId = req.tenantId ?? "anon";
    const key = tenantId + ":" + (req.path ?? "");
    const now = Date.now();
    const refillPerMs = opts.perMinute / 60_000;

    let b = buckets.get(key);
    if (!b) b = { tokens: opts.perMinute, last: now };

    const elapsed = now - b.last;
    b.tokens = Math.min(opts.perMinute, b.tokens + elapsed * refillPerMs);
    b.last = now;

    if (b.tokens < 1) {
      res.status(429).json({ ok: false, error: "rate_limited" });
      return;
    }
    b.tokens -= 1;
    buckets.set(key, b);
    next();
  };
}
