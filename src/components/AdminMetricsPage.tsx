import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Activity, BarChart3, Clock3, Eye, RefreshCw, Search, ShieldCheck, Store, Users } from "lucide-react";
import { supabase } from "../lib/supabase";
import "./admin.css";

type Rank = { id: string; name: string; total: number };
type Day = { day: string; total: number };
type Metrics = {
  total_users: number;
  new_users_30d: number;
  active_users_7d: number;
  active_users_30d: number;
  total_events: number;
  page_views: number;
  interactions: number;
  events_14d: Day[];
  top_pages: Rank[];
  top_products: Rank[];
  top_stores: Rank[];
};

const empty: Metrics = {
  total_users: 0, new_users_30d: 0, active_users_7d: 0, active_users_30d: 0,
  total_events: 0, page_views: 0, interactions: 0,
  events_14d: [], top_pages: [], top_products: [], top_stores: [],
};
const number = (value: number) => new Intl.NumberFormat("pt-BR").format(value || 0);

export default function AdminMetricsPage() {
  const [allowed, setAllowed] = useState(false);
  const [checked, setChecked] = useState(false);
  const [metrics, setMetrics] = useState<Metrics>(empty);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const load = useCallback(async () => {
    if (!supabase) {
      setError("Conexão com o banco indisponível. Verifique a conexão e tente novamente.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const { data: permission, error: permissionError } = await supabase.rpc("is_app_admin");
      if (permissionError) throw new Error("Não foi possível validar seu acesso: " + permissionError.message);
      if (permission !== true) {
        setAllowed(false);
        setChecked(true);
        throw new Error("Acesso restrito. Esta área é exclusiva do administrador.");
      }
      setAllowed(true);
      setChecked(true);
      const { data, error: metricsError } = await supabase.rpc("get_admin_analytics");
      if (metricsError) throw new Error("Falha ao consultar métricas: " + metricsError.message);
      if (!data || typeof data !== "object") throw new Error("O banco retornou uma resposta inválida para as métricas.");
      setMetrics({ ...empty, ...(data as Partial<Metrics>) });
      setLastUpdated(new Date());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Erro inesperado ao atualizar as métricas.");
    } finally {
      setChecked(true);
      setLoading(false);
    }
  }, []); useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Activity, BarChart3, Clock3, Eye, RefreshCw, Search, ShieldCheck, Store, Users } from "lucide-react";
import { supabase } from "../lib/supabase";
import "./admin.css";

type Rank = { id: string; name: string; total: number };
type Day = { day: string; total: number };
type Metrics = {
  total_users: number;
  new_users_30d: number;
  active_users_7d: number;
  active_users_30d: number;
  total_events: number;
  page_views: number;
  interactions: number;
  events_14d: Day[];
  top_pages: Rank[];
  top_products: Rank[];
  top_stores: Rank[];
};

const empty: Metrics = {
  total_users: 0, new_users_30d: 0, active_users_7d: 0, active_users_30d: 0,
  total_events: 0, page_views: 0, interactions: 0,
  events_14d: [], top_pages: [], top_products: [], top_stores: [],
};
const number = (value: number) => new Intl.NumberFormat("pt-BR").format(value || 0);

export default function AdminMetricsPage() {
  const [allowed, setAllowed] = useState(false);
  const [checked, setChecked] = useState(false);
  const [metrics, setMetrics] = useState<Metrics>(empty);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const load = useCallback(async () => {
    if (!supabase) { setError("Conexão com o banco indisponível."); setLoading(false); return; }
    setLoading(true); setError("");
    const { data: permission, error: permissionError } = await supabase.rpc("is_app_admin");
    if (permissionError || permission !== true) {
      setAllowed(false); setChecked(true); setLoading(false);
      setError("Acesso restrito. Esta área é exclusiva do administrador.");
      return;
    }
    setAllowed(true); setChecked(true);
    const { data, error: metricsError } = await supabase.rpc("get_admin_analytics");
    if (metricsError) setError(metricsError.message);
    else setMetrics({ ...empty, ...(data as Partial<Metrics>) });
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const maxDay = Math.max(1, ...metrics.events_14d.map(day => Number(day.total)));
  const rankings = [
    { title: "Páginas mais acessadas", icon: <Eye size={18}/>, items: metrics.top_pages },
    { title: "Produtos campeões", icon: <BarChart3 size={18}/>, items: metrics.top_products },
    { title: "Comércios em destaque", icon: <Store size={18}/>, items: metrics.top_stores },
  ];

  return <section className="admin-page admin-metrics" id="admin-metrics">
    <div className="admin-heading">
      <div><span className="section-kicker">PAINEL PRIVADO</span><h2><ShieldCheck size={24}/> Métricas do Glúten Zero</h2><p>Indicadores calculados a partir dos cadastros e eventos registrados no aplicativo.</p></div>
      <div><button className="admin-refresh" onClick={() => void load()} disabled={loading}><RefreshCw size={16}/> {loading ? "Atualizando…" : "Atualizar métricas"}</button>{lastUpdated && <small className="metrics-updated">Atualizado às {lastUpdated.toLocaleTimeString("pt-BR")}</small>}</div>
    </div>
    {!checked || loading ? <div className="admin-empty">Carregando indicadores…</div> : !allowed ? <div className="admin-message" role="alert">{error}</div> : <>
      {error && <div className="admin-message" role="alert">{error} <button type="button" onClick={() => void load()}>Tentar novamente</button></div>}
      <div className="metrics-grid">
        <Metric icon={<Users/>} label="Usuários cadastrados" value={number(metrics.total_users)} detail="Contas existentes no Supabase"/>
        <Metric icon={<Users/>} label="Novos usuários (30 dias)" value={number(metrics.new_users_30d)} detail="Contas criadas nos últimos 30 dias"/>
        <Metric icon={<Activity/>} label="Ativos nos últimos 7 dias" value={number(metrics.active_users_7d)} detail="Usuários com atividade registrada"/>
        <Metric icon={<Users/>} label="Ativos nos últimos 30 dias" value={number(metrics.active_users_30d)} detail="Usuários com atividade registrada"/>
        <Metric icon={<Eye/>} label="Visualizações de páginas" value={number(metrics.page_views)} detail="Eventos de navegação registrados"/>
        <Metric icon={<Search/>} label="Interações" value={number(metrics.interactions)} detail="Buscas, visualizações e ações registradas"/>
        <Metric icon={<BarChart3/>} label="Eventos totais" value={number(metrics.total_events)} detail="Registros de uso desde a ativação"/>
      </div>
      <article className="metrics-panel">
        <div className="metrics-panel-title"><div><h3>Fluxo de utilização</h3><p>Eventos por dia · últimos 14 dias</p></div><Clock3 size={19}/></div>
        {metrics.events_14d.length ? <div className="metrics-bars">{metrics.events_14d.map(day=><div className="metrics-bar-column" key={day.day}><strong>{number(Number(day.total))}</strong><div className="metrics-bar-track"><i style={{height: Math.max(4, Number(day.total) / maxDay * 100) + "%"}}/></div><span>{new Date(day.day + "T12:00:00").toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit"})}</span></div>)}</div> : <p className="metrics-empty">Ainda não há eventos registrados. O gráfico começará a ser preenchido conforme as pessoas utilizarem o app.</p>}
      </article>
      <div className="metrics-rankings">{rankings.map(group=><article className="metrics-panel" key={group.title}><div className="metrics-panel-title"><h3>{group.icon}{group.title}</h3></div>{group.items.length ? <ol className="metrics-ranking">{group.items.map((item,index)=><li key={item.id || item.name}><span className="metrics-rank-number">{index+1}</span><span className="metrics-rank-name">{item.name}</span><b>{number(Number(item.total))}</b></li>)}</ol> : <p className="metrics-empty">Sem dados suficientes ainda. O ranking aparecerá após os primeiros registros.</p>}</article>)}</div>
      <p className="metrics-footnote">Privacidade: o painel mostra totais e rankings, não expõe e-mails, nomes ou dados pessoais dos usuários. Eventos antigos não são recriados retroativamente.</p>
    </>}
  </section>;
}

function Metric({ icon, label, value, detail }: { icon: ReactNode; label: string; value: string; detail: string }) {
  return <article className="metric-card"><span className="metric-icon">{icon}</span><span className="metric-label">{label}</span><strong>{value}</strong><small>{detail}</small></article>;
}
