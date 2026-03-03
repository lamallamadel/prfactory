import Redis from "ioredis";

export async function withTenantSemaphore<T>(redis: Redis, tenantId: string, limit: number, fn: () => Promise<T>): Promise<T> {
  const key = `sem:${tenantId}`;
  const ttlMs = 15 * 60_000;

  for (let i=0; i<300; i++) {
    const n = await redis.incr(key);
    if (n === 1) await redis.pexpire(key, ttlMs);
    if (n <= limit) {
      try {
        return await fn();
      } finally {
        await redis.decr(key);
      }
    }
    await redis.decr(key);
    await new Promise(r => setTimeout(r, 200 + Math.min(800, i*10)));
  }
  throw new Error("tenant_concurrency_timeout");
}
