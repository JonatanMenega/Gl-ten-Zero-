import { createClient } from "npm:@supabase/supabase-js@2";

const url = Deno.env.get("SUPABASE_URL") ?? "";
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const supabase = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
const site = "https://glutenlac.vercel.app";

type AgentTask = {
  id: string; agent_key: string; task_type: string; payload: Record<string, unknown>;
  attempts: number; max_attempts: number; requires_approval: boolean;
};
type Outcome = { status: "completed" | "partial"; summary: Record<string, unknown>; warning?: string };

async function fetchCheck(path: string) {
  try {
    const response = await fetch(site + path, {
      signal: AbortSignal.timeout(12000),
      headers: { "User-Agent": "GlutenLac-AgentOrchestrator/1.0" },
    });
    return { path, ok: response.ok, status: response.status };
  } catch (error) {
    return { path, ok: false, status: 0, error: error instanceof Error ? error.message : String(error) };
  }
}

async function alert(agent: string, code: string, severity: "info" | "warning" | "critical", title: string, description: string) {
  const { data: old } = await supabase.from("agent_alerts").select("occurrences,first_seen_at")
    .eq("agent_key", agent).eq("alert_code", code).maybeSingle();
  const now = new Date().toISOString();
  const { error } = await supabase.from("agent_alerts").upsert({
    agent_key: agent, alert_code: code, severity, title, description: description.slice(0, 2500),
    status: "open", occurrences: (old?.occurrences ?? 0) + 1,
    first_seen_at: old?.first_seen_at ?? now, last_seen_at: now, resolved_at: null,
  }, { onConflict: "agent_key,alert_code" });
  if (error) throw error;
}

async function resolveAlert(agent: string, code: string) {
  const { error } = await supabase.from("agent_alerts")
    .update({ status: "resolved", resolved_at: new Date().toISOString() })
    .eq("agent_key", agent).eq("alert_code", code).neq("status", "resolved");
  if (error) throw error;
}

async function runAgent(task: AgentTask): Promise<Outcome> {
  switch (task.agent_key) {
    case "maintenance": {
      const checks = await Promise.all([fetchCheck("/"), fetchCheck("/compartilhe.html"), fetchCheck("/glutenlac-social-card.svg")]);
      const failed = checks.filter((check) => !check.ok);
      if (failed.length) {
        await alert("maintenance", "public_surface_unhealthy", "warning", "Falha em uma superfície pública", JSON.stringify(failed));
        return { status: "partial", summary: { checks }, warning: "Uma ou mais rotas públicas falharam." };
      }
      await resolveAlert("maintenance", "public_surface_unhealthy");
      return { status: "completed", summary: { checks } };
    }
    case "catalog_discovery": {
      const [{ data: latest, error }, { count: productCount }] = await Promise.all([
        supabase.from("catalog_sync_runs").select("status,started_at,finished_at,products_seen,products_inserted,products_updated,offers_seen,offers_saved,error_message").order("started_at", { ascending: false }).limit(1).maybeSingle(),
        supabase.from("products").select("id", { count: "exact", head: true }),
      ]);
      if (error) throw error;
      const ageHours = latest?.started_at ? (Date.now() - new Date(latest.started_at).getTime()) / 3600000 : null;
      const stale = ageHours === null || ageHours > 8 || ["failed", "partial"].includes(latest?.status ?? "");
      if (stale) await alert("catalog_discovery", "catalog_sync_stale_or_failed", "warning", "Sincronização do catálogo precisa de atenção", latest ? JSON.stringify({ ageHours, status: latest.status, error: latest.error_message }) : "Nenhuma sincronização registrada.");
      else await resolveAlert("catalog_discovery", "catalog_sync_stale_or_failed");
      return { status: stale ? "partial" : "completed", summary: { latest_sync: latest, age_hours: ageHours, products: productCount ?? 0 }, warning: stale ? "Última sincronização ausente, antiga ou parcial." : undefined };
    }
    case "establishment_discovery": {
      const [{ count: pending }, { count: published }] = await Promise.all([
        supabase.from("agent_discovery_candidates").select("candidate_key", { count: "exact", head: true }).eq("candidate_type", "establishment").eq("status", "pending_review"),
        supabase.from("establishments").select("id", { count: "exact", head: true }).eq("is_published", true),
      ]);
      const providerConfigured = Boolean(Deno.env.get("GEOAPIFY_API_KEY"));
      if (!providerConfigured) await alert("establishment_discovery", "provider_key_missing", "warning", "Busca nacional aguardando chave do provedor", "GEOAPIFY_API_KEY não está configurada. A equipe não fará scraping agressivo nem tentativas repetidas no Overpass; candidatos existentes permanecem aguardando revisão.");
      else await resolveAlert("establishment_discovery", "provider_key_missing");
      return { status: providerConfigured ? "completed" : "partial", summary: { pending_candidates: pending ?? 0, published_establishments: published ?? 0, provider_configured: providerConfigured }, warning: providerConfigured ? undefined : "Provedor de busca ainda não está configurado; descoberta externa permanece pausada." };
    }
    case "food_safety": {
      const [{ count: pendingCandidates }, { count: productsWithoutEvidence }] = await Promise.all([
        supabase.from("agent_discovery_candidates").select("candidate_key", { count: "exact", head: true }).eq("status", "pending_review"),
        supabase.from("products").select("id", { count: "exact", head: true }).or("gluten_evidence.is.null,lactose_evidence.is.null"),
      ]);
      const { data: samples, error } = await supabase.from("products")
        .select("id,name,gluten_evidence,lactose_evidence,label_gluten_claim,allergens,traces")
        .or("gluten_evidence.is.null,lactose_evidence.is.null").limit(25);
      if (error) throw error;
      return { status: "completed", summary: { pending_candidates: pendingCandidates ?? 0, products_missing_one_or_more_evidence: productsWithoutEvidence ?? 0, sampled_records: samples?.length ?? 0, automatic_reclassification: false, rule: "Ausência de evidência nunca é interpretada como alimento seguro." } };
    }
    case "content": {
      const [{ count: pendingPosts }, { count: approvedPosts }] = await Promise.all([
        supabase.from("community_posts").select("id", { count: "exact", head: true }).eq("moderation_status", "pending"),
        supabase.from("community_posts").select("id", { count: "exact", head: true }).eq("moderation_status", "approved"),
      ]);
      return { status: "completed", summary: { posts_waiting_moderation: pendingPosts ?? 0, approved_posts: approvedPosts ?? 0, automated_publication: false } };
    }
    case "support": {
      const { data: tables, error } = await supabase.from("agent_registry").select("agent_key").eq("agent_key", "support").limit(1);
      if (error) throw error;
      await alert("support", "support_inbox_not_integrated", "info", "Canal de atendimento ainda não conectado", "O papel de atendimento está registrado e monitorado, mas o aplicativo ainda não possui uma caixa de entrada/tickets conectada para responder usuários automaticamente.");
      return { status: "partial", summary: { agent_registered: Boolean(tables?.length), ticket_inbox_connected: false }, warning: "Integração de chamados ainda não existe." };
    }
    case "security": {
      const { data, error } = await supabase.rpc("get_agent_security_audit");
      if (error) throw error;
      const missing = Array.isArray(data?.tables_without_rls) ? data.tables_without_rls : [];
      if (missing.length) await alert("security", "sensitive_tables_without_rls", "critical", "Tabelas sensíveis sem RLS", JSON.stringify(missing));
      else await resolveAlert("security", "sensitive_tables_without_rls");
      return { status: missing.length ? "partial" : "completed", summary: data, warning: missing.length ? "Revisão humana necessária antes de alterar políticas." : undefined };
    }
    case "qa": {
      const checks = await Promise.all([fetchCheck("/"), fetchCheck("/compartilhe.html"), fetchCheck("/glutenlac-social-card.svg")]);
      const failed = checks.filter((check) => !check.ok);
      if (failed.length) await alert("qa", "public_smoke_tests_failed", "warning", "Testes públicos falharam", JSON.stringify(failed));
      else await resolveAlert("qa", "public_smoke_tests_failed");
      return { status: failed.length ? "partial" : "completed", summary: { checks }, warning: failed.length ? "Falha em um ou mais testes de fumaça." : undefined };
    }
    case "growth": {
      const since = new Date(Date.now() - 7 * 86400000).toISOString();
      const [{ count: events }, { count: installs }] = await Promise.all([
        supabase.from("analytics_events").select("id", { count: "exact", head: true }).gte("created_at", since),
        supabase.from("app_installations").select("installation_id", { count: "exact", head: true }).gte("installed_at", since),
      ]);
      return { status: "completed", summary: { period_days: 7, tracked_events: events ?? 0, confirmed_installations: installs ?? 0, admin_exclusion: "Usa apenas tabelas/eventos existentes; a regra de exclusão do administrador permanece na camada de registro." } };
    }
    case "analytics": {
      const [{ count: products }, { count: establishments }, { count: candidates }, { count: installs }] = await Promise.all([
        supabase.from("products").select("id", { count: "exact", head: true }),
        supabase.from("establishments").select("id", { count: "exact", head: true }).eq("is_published", true),
        supabase.from("agent_discovery_candidates").select("candidate_key", { count: "exact", head: true }).eq("status", "pending_review"),
        supabase.from("app_installations").select("installation_id", { count: "exact", head: true }),
      ]);
      return { status: "completed", summary: { products: products ?? 0, published_establishments: establishments ?? 0, candidates_pending_review: candidates ?? 0, confirmed_installations: installs ?? 0 } };
    }
    default:
      throw new Error("Agente sem executor registrado: " + task.agent_key);
  }
}

async function finishTask(task: AgentTask, outcome?: Outcome, errorMessage?: string) {
  const now = new Date().toISOString();
  if (outcome) {
    const { error } = await supabase.from("agent_tasks").update({
      status: outcome.status, result: outcome.summary, last_error: outcome.warning ?? null,
      locked_by: null, locked_until: null, updated_at: now, finished_at: now,
    }).eq("id", task.id);
    if (error) throw error;
    await supabase.from("agent_task_events").insert({ task_id: task.id, event_type: outcome.status, detail: outcome.summary });
    await supabase.from("agent_runs").insert({ agent_key: task.agent_key, status: outcome.status, finished_at: now, summary: outcome.summary, error_message: outcome.warning ?? null });
    await supabase.from("agent_registry").update({ last_run_at: now, last_status: outcome.status === "completed" ? "healthy" : "warning", updated_at: now }).eq("agent_key", task.agent_key);
    return;
  }
  const retry = task.attempts < task.max_attempts;
  const delaySeconds = Math.min(900, 60 * (2 ** Math.max(0, task.attempts - 1)));
  const { error } = await supabase.from("agent_tasks").update({
    status: retry ? "pending" : "failed", scheduled_at: new Date(Date.now() + delaySeconds * 1000).toISOString(),
    last_error: (errorMessage ?? "Falha não identificada").slice(0, 2500),
    locked_by: null, locked_until: null, updated_at: now, finished_at: retry ? null : now,
  }).eq("id", task.id);
  if (error) throw error;
  await supabase.from("agent_task_events").insert({ task_id: task.id, event_type: retry ? "retry_scheduled" : "failed", detail: { error: errorMessage, attempt: task.attempts, delay_seconds: delaySeconds } });
  await supabase.from("agent_runs").insert({ agent_key: task.agent_key, status: "failed", finished_at: now, summary: { task_id: task.id, attempt: task.attempts }, error_message: errorMessage ?? "Falha não identificada" });
  await supabase.from("agent_registry").update({ last_run_at: now, last_status: "failed", updated_at: now }).eq("agent_key", task.agent_key);
}

Deno.serve(async (request) => {
  if (request.method !== "POST") return Response.json({ error: "POST required" }, { status: 405 });
  if (!url || !serviceKey) return Response.json({ error: "Supabase service credentials missing" }, { status: 500 });
  const token = request.headers.get("x-agent-token") ?? "";
  const { data: authorized, error: authError } = await supabase.rpc("verify_agent_runtime_token", { p_token: token });
  if (authError || authorized !== true) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const now = Date.now();
  const { data: agents, error: agentsError } = await supabase.from("agent_registry")
    .select("agent_key,run_interval_minutes,enabled").eq("enabled", true);
  if (agentsError) return Response.json({ error: agentsError.message }, { status: 500 });

  let enqueued = 0;
  for (const agent of agents ?? []) {
    if (["orchestrator", "supervisor"].includes(agent.agent_key)) continue;
    const interval = Math.max(5, agent.run_interval_minutes);
    const bucket = Math.floor(now / (interval * 60000));
    const idempotency = "schedule:" + agent.agent_key + ":" + bucket;
    const { error } = await supabase.from("agent_tasks").upsert({
      agent_key: agent.agent_key, task_type: "scheduled_audit", status: "pending",
      priority: agent.agent_key === "security" || agent.agent_key === "food_safety" ? 80 : 50,
      payload: { scheduled_by: "orchestrator", interval_minutes: interval },
      idempotency_key: idempotency, max_attempts: 3, scheduled_at: new Date(now).toISOString(),
    }, { onConflict: "idempotency_key", ignoreDuplicates: true });
    if (error) throw error;
    enqueued++;
  }

  const { data: tasks, error: claimError } = await supabase.rpc("claim_agent_tasks", { p_worker_id: "glutenlac-orchestrator", p_limit: 12 });
  if (claimError) return Response.json({ error: claimError.message, enqueued }, { status: 500 });
  const results: Array<Record<string, unknown>> = [];
  for (const task of (tasks ?? []) as AgentTask[]) {
    if (task.requires_approval) {
      await supabase.from("agent_tasks").update({ status: "awaiting_approval", locked_by: null, locked_until: null }).eq("id", task.id);
      results.push({ id: task.id, agent: task.agent_key, status: "awaiting_approval" });
      continue;
    }
    try {
      const outcome = await runAgent(task);
      await finishTask(task, outcome);
      results.push({ id: task.id, agent: task.agent_key, status: outcome.status, summary: outcome.summary });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await finishTask(task, undefined, message);
      results.push({ id: task.id, agent: task.agent_key, status: "retry_or_failed", error: message });
    }
  }

  const finishedAt = new Date().toISOString();
  await supabase.from("agent_runs").insert({ agent_key: "orchestrator", status: "completed", finished_at: finishedAt, summary: { enqueued, claimed: tasks?.length ?? 0, processed: results.length } });
  await supabase.from("agent_registry").update({ last_run_at: finishedAt, last_status: "healthy", updated_at: finishedAt }).eq("agent_key", "orchestrator");
  return Response.json({ ok: true, enqueued, claimed: tasks?.length ?? 0, results, checked_at: finishedAt });
});
