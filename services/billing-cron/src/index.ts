import pg from "pg";
import pino from "pino";
import Stripe from "stripe";

const log = pino({ transport: { target: "pino-pretty" } });

const DB = process.env.PRF_DB_URL;
const stripeKey = process.env.STRIPE_SECRET_KEY;
const ENABLED = (process.env.PRF_BILLING_CRON_ENABLED ?? "false").toLowerCase() === "true";
const HOUR_UTC = Number(process.env.PRF_BILLING_CRON_HOUR_UTC ?? 2);

if (!DB) throw new Error("Missing PRF_DB_URL");
if (!stripeKey) throw new Error("Missing STRIPE_SECRET_KEY for billing-cron");

const pool = new pg.Pool({ connectionString: DB });
const stripe = new Stripe(stripeKey, { apiVersion: "2024-06-20" as any });

function yday(): string {
  const d = new Date(Date.now() - 24*60*60*1000);
  return d.toISOString().slice(0,10);
}

async function reportDay(day: string) {
  // For each tenant with active subscription
  const tenants = await pool.query("select tenant_id from subscriptions where status='active' and stripe_subscription_id is not null");
  for (const row of tenants.rows) {
    const tenantId = row.tenant_id as string;

    // aggregate executor minutes for the day
    const start = day + "T00:00:00Z";
    const end = day + "T23:59:59Z";
    const q = await pool.query(
      "select coalesce(sum(quantity),0)::int as total from usage_events where tenant_id=$1 and event_type='executor_minute' and occurred_at >= $2::timestamptz and occurred_at <= $3::timestamptz",
      [tenantId, start, end]
    );
    const minutes = Number(q.rows[0]?.total ?? 0);
    if (minutes <= 0) continue;

    const subQ = await pool.query("select stripe_subscription_id from subscriptions where tenant_id=$1", [tenantId]);
    const subId = subQ.rows[0]?.stripe_subscription_id as string;

    const sub = await stripe.subscriptions.retrieve(subId, { expand: ["items.data.price"] });
    const item = sub.items.data.find(i => (i.price as any)?.recurring?.usage_type === "metered");
    if (!item) { log.warn({ tenantId }, "no metered item"); continue; }

    const ts = Math.floor(new Date(day + "T00:00:00Z").getTime() / 1000);
    await stripe.subscriptionItems.createUsageRecord(item.id, { quantity: minutes, timestamp: ts, action: "set" });
    log.info({ tenantId, day, minutes }, "reported usage");
  }
}

async function loop() {
  while (true) {
    const now = new Date();
    const shouldRun = now.getUTCHours() === HOUR_UTC && now.getUTCMinutes() < 5;
    if (ENABLED && shouldRun) {
      const day = yday();
      try { await reportDay(day); } catch (e:any) { log.error(e, "reportDay failed"); }
    }
    await new Promise(r => setTimeout(r, 60_000));
  }
}

loop().catch(e => { log.error(e, "billing-cron crashed"); process.exit(1); });
