import pg from "pg";

export type KpiSummary = {
  repo?: string;
  window: { from?: string; to?: string };
  runs_total: number;
  runs_completed: number;
  runs_failed: number;
  pass_rate: number;
  time_to_first_passing_pr_sec_median: number | null;
  time_to_first_passing_pr_sec_p90: number | null;
  iterations_median: number | null;
  executor_minutes_total: number;
  executor_minutes_per_completed_run_avg: number | null;
  policy_denials_total: number;
  template_mix?: Record<string, number>;
};

function percentile(sorted: number[], p: number) {
  if (!sorted.length) return null;
  const idx = Math.ceil(p * sorted.length) - 1;
  return sorted[Math.max(0, Math.min(idx, sorted.length - 1))];
}

function median(sorted: number[]) {
  if (!sorted.length) return null;
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

export async function computeKpis(params: {
  orchPool: pg.Pool | null;
  policyPool: pg.Pool | null;
  repo?: string;
  from?: string;
  to?: string;
  tenantId?: string;
}): Promise<KpiSummary> {
  const { orchPool, policyPool, repo, from, to } = params;

  if (!orchPool || !policyPool) {
    return {
      repo,
      window: { from, to },
      runs_total: 0,
      runs_completed: 0,
      runs_failed: 0,
      pass_rate: 0,
      time_to_first_passing_pr_sec_median: null,
      time_to_first_passing_pr_sec_p90: null,
      iterations_median: null,
      executor_minutes_total: 0,
      executor_minutes_per_completed_run_avg: null,
      policy_denials_total: 0,
    };
  }

  const where: string[] = [];
  const tenantId = (params as any).tenantId as string | undefined;
  if (tenantId) { vals.push(tenantId); where.push(`r.tenant_id = $${vals.length}`); }
  const vals: any[] = [];
  if (repo) { vals.push(repo); where.push(`i.repo = $${vals.length}`); }
  if (from) { vals.push(from); where.push(`r.created_at >= $${vals.length}::timestamptz`); }
  if (to) { vals.push(to); where.push(`r.created_at <= $${vals.length}::timestamptz`); }
  const w = where.length ? "where " + where.join(" and ") : "";

  const runsQ = await orchPool.query(
    `select r.id, r.status, r.created_at, r.updated_at, r.attempts, r.template_kind
     from runs r join intents i on i.id = r.intent_id
     ${w}
     order by r.created_at asc`, vals
  );

  const runs = runsQ.rows as Array<any>;
  const completed = runs.filter(r => r.status === "completed");
  const failed = runs.filter(r => r.status === "failed");

  const durations = completed.map(r => Math.max(0, Math.round((new Date(r.updated_at).getTime() - new Date(r.created_at).getTime())/1000)));
  durations.sort((a,b)=>a-b);
  const attempts = completed.map(r => Number(r.attempts ?? 0)).sort((a,b)=>a-b);

  const runIds = runs.map(r => r.id);
  let execTotal = 0;
  let denials = 0;

  if (runIds.length) {
    const q1 = await policyPool.query(
      `select coalesce(sum(executor_minutes),0)::int as total from runs where id = any($1::text[])`,
      [runIds]
    );
    execTotal = Number(q1.rows[0]?.total ?? 0);

    const q2 = await policyPool.query(
      `select count(*)::int as c from audit_events where run_id = any($1::text[]) and event_type='tool.denied'`,
      [runIds]
    );
    denials = Number(q2.rows[0]?.c ?? 0);
  }

  const total = runs.length;
  const completedN = completed.length;
  const failedN = failed.length;
  const passRate = (completedN + failedN) ? (completedN / (completedN + failedN)) : 0;

  const mix: Record<string, number> = {};
  for (const r of runs) {
    const k = String(r.template_kind ?? "Intent");
    mix[k] = (mix[k] ?? 0) + 1;
  }

  return {
    repo,
    window: { from, to },
    runs_total: total,
    runs_completed: completedN,
    runs_failed: failedN,
    pass_rate: Math.round(passRate * 1000) / 1000,
    time_to_first_passing_pr_sec_median: median(durations),
    time_to_first_passing_pr_sec_p90: percentile(durations, 0.9),
    iterations_median: median(attempts),
    executor_minutes_total: execTotal,
    executor_minutes_per_completed_run_avg: completedN ? Math.round((execTotal / completedN) * 100) / 100 : null,
    policy_denials_total: denials,
    template_mix: mix,
  };
}

export function pocReportMarkdown(k: KpiSummary) {
  const mixLines = Object.entries(k.template_mix ?? {}).map(([name, count]) => `- ${name}: **${count}**`);
  return [
    `# POC ROI Report (V3.2)`,
    ``,
    `**Repo:** ${k.repo ?? "all"}  `,
    `**Window:** ${k.window.from ?? "n/a"} → ${k.window.to ?? "n/a"}`,
    ``,
    `## Delivery KPIs`,
    `- Runs total: **${k.runs_total}**`,
    `- Completed: **${k.runs_completed}**`,
    `- Failed: **${k.runs_failed}**`,
    `- Pass rate: **${Math.round(k.pass_rate*100)}%**`,
    ``,
    `## Speed`,
    `- Time-to-first-passing-PR (median): **${k.time_to_first_passing_pr_sec_median ?? "n/a"}s**`,
    `- Time-to-first-passing-PR (P90): **${k.time_to_first_passing_pr_sec_p90 ?? "n/a"}s**`,
    `- Iterations (median attempts): **${k.iterations_median ?? "n/a"}**`,
    ``,
    `## Cost / Governance`,
    `- Executor minutes total: **${k.executor_minutes_total}**`,
    `- Executor minutes / completed run (avg): **${k.executor_minutes_per_completed_run_avg ?? "n/a"}**`,
    `- Policy denials: **${k.policy_denials_total}**`,
    ``,
    `## Template mix`,
    ...(mixLines.length ? mixLines : [`- n/a`]),
    ``,
    `## Notes`,
    `- This report uses deterministic executor accounting (policy-gate) and run records (orchestrator).`,
    `- For a full ROI story, attach baseline CI/provider metrics as annex.`,
    ``
  ].join("\n");
}

export function pocReportCsvRows(k: KpiSummary) {
  const header = [
    "repo","from","to","runs_total","runs_completed","runs_failed","pass_rate",
    "t_first_pass_median_sec","t_first_pass_p90_sec","iterations_median",
    "executor_minutes_total","executor_minutes_per_completed_avg","policy_denials_total"
  ].join(",");
  const row = [
    k.repo ?? "all",
    k.window.from ?? "",
    k.window.to ?? "",
    k.runs_total,
    k.runs_completed,
    k.runs_failed,
    k.pass_rate,
    k.time_to_first_passing_pr_sec_median ?? "",
    k.time_to_first_passing_pr_sec_p90 ?? "",
    k.iterations_median ?? "",
    k.executor_minutes_total,
    k.executor_minutes_per_completed_run_avg ?? "",
    k.policy_denials_total
  ].join(",");
  return header + "\n" + row + "\n";
}
