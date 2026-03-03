import Redis from "ioredis";

/**
 * Redis token-bucket limiter.
 * Keyed by tenant + route.
 */
export function redisRateLimit(opts: { redisUrl: string; perMinute: number }) {
  const r = new Redis(opts.redisUrl);
  const cap = opts.perMinute;
  const refillPerMs = cap / 60_000;

  return async (req: any, res: any, next: any) => {
    const tenantId = req.tenantId ?? "anon";
    const route = req.path ?? "";
    const key = `rl:${tenantId}:${route}`;

    const now = Date.now();
    const lua = `
local key = KEYS[1]
local cap = tonumber(ARGV[1])
local refillPerMs = tonumber(ARGV[2])
local now = tonumber(ARGV[3])

local data = redis.call("HMGET", key, "tokens", "last")
local tokens = tonumber(data[1])
local last = tonumber(data[2])

if tokens == nil then
  tokens = cap
  last = now
else
  local elapsed = now - last
  tokens = math.min(cap, tokens + elapsed * refillPerMs)
  last = now
end

if tokens < 1 then
  redis.call("HMSET", key, "tokens", tokens, "last", last)
  redis.call("PEXPIRE", key, 120000)
  return {0, tokens}
end

tokens = tokens - 1
redis.call("HMSET", key, "tokens", tokens, "last", last)
redis.call("PEXPIRE", key, 120000)
return {1, tokens}
`;
    const out: any = await r.eval(lua, 1, key, String(cap), String(refillPerMs), String(now));
    const ok = Number(out[0]) === 1;
    if (!ok) return res.status(429).json({ ok: false, error: "rate_limited" });
    next();
  };
}
