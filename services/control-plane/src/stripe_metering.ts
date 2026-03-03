import pg from "pg";
import Stripe from "stripe";

export async function reportExecutorMinutesToStripe(params: {
  pool: pg.Pool;
  stripe: Stripe;
  tenantId: string;
  day: string; // YYYY-MM-DD
  minutes: number;
}) {
  const { pool, stripe, tenantId, day, minutes } = params;

  // Need subscription id
  const subQ = await pool.query("select stripe_subscription_id from subscriptions where tenant_id=$1", [tenantId]);
  const subId = subQ.rows[0]?.stripe_subscription_id as string | undefined;
  if (!subId) return { ok: false, error: "no_subscription" };

  // Find subscription items
  const sub = await stripe.subscriptions.retrieve(subId, { expand: ["items.data.price"] });
  const item = sub.items.data.find(i => (i.price as any)?.recurring?.usage_type === "metered");
  if (!item) return { ok: false, error: "no_metered_item" };

  // Create a usage record for that day
  const ts = Math.floor(new Date(day + "T00:00:00Z").getTime() / 1000);
  await stripe.subscriptionItems.createUsageRecord(item.id, {
    quantity: minutes,
    timestamp: ts,
    action: "set"
  });

  return { ok: true, subscriptionItemId: item.id, quantity: minutes, day };
}
