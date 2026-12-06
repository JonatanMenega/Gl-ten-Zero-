import { useCallback, useEffect, useState } from "react";
import { Activity, BarChart3, Clock3, RefreshCw, Search, ShoppingBag, Store, Users } from "lucide-react";
import { supabase } from "../lib/supabase";
import "./metrics.css";

type Analytics = {
  period_days:number; total_users:number; new_users_period:number; active_users_period:number;
  total_events_period:number; page_views_period:number; searches_period:number;
  daily_activity:{day:string;events:number;users:number}[];
  top_products:{id:string;name:string;brand:string|null;interactions:number}[];
  top_stores:{id:string;name:string;interactions:number}[];
  event_breakdown:{event:string;total:number}[];
};
const labels:Record<string,string>={page_view:"Visualizações de página",search:"Pesquisas",product_open:"Aberturas de produtos",product_share:"Compartilhamentos",store_open:"Acessos a comércios",favorite_add:"Favoritos",review_submit:"Avaliações enviadas",offer_submit:"Ofertas enviadas"};
export default function MetricsPage(){
 const [days,setDays]=useState(30),[data,setData]=useState<Analytics|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState("");
 const load=useCallback(async()=>{if(!supabase){setError("Banco de dados indisponível.");setLoading(false);return;}setLoading(true);setError("");const {data:result,error:rpcError}=await supabase.rpc("get_admin_analytics",{p_days:days});if(rpcError){setError(rpcError.message);setData(null);}else setData(result as Analytics);setLoading(false);},[days]);
 useEffect(()=>{void load();},[load]);
 const maxEvents=Math.max(1,...(data?.daily_activity||[]).map(x=>x.events));
 return <section className="metrics-page">
  <div className="metrics-heading"><div><span className="section-kicker">VISÃO ESTRATÉGICA</span><h2><BarChart3 size={25}/> Métricas do Glúten Zero</h2><p>Indicadores reais de utilização e desempenho da plataforma.</p></div><div className="metrics-controls"><select value={days} onChange={e=>setDays(Number(e.target.value))} aria-label="Período das métricas"><option value={7}>Últimos 7 dias</option><option value={30}>Últimos 30 dias</option><option value={90}>Últimos 90 dias</option><option value={365}>Últimos 12 meses</option></select><button type="button" onClick={()=>void load()} disabled={loading}><RefreshCw size={15}/> Atualizar</button></div></div>
  {error&&<div className="metrics-error">Não foi possível carregar as métricas: {error}</div>}
  {loading&&!data&&<div className="metrics-empty">Carregando indicadores…</div>}
  {data&&<>
   <div className="metrics-cards">
    <article><Users/><span>Usuários cadastrados</span><strong>{data.total_users.toLocaleString("pt-BR")}</strong><small>+{data.new_users_period} no período</small></article>
    <article><Activity/><span>Visitantes ativos</span><strong>{data.active_users_period.toLocaleString("pt-BR")}</strong><small>Contas e sessões anônimas com interação</small></article>
    <article><BarChart3/><span>Interações</span><strong>{data.total_events_period.toLocaleString("pt-BR")}</strong><small>{data.page_views_period} visualizações de página</small></article>
    <article><Search/><span>Pesquisas</span><strong>{data.searches_period.toLocaleString("pt-BR")}</strong><small>Buscas realizadas no app</small></article>
   </div>
   <div className="metrics-panel"><div className="metrics-panel-title"><div><h3><Clock3 size={18}/> Fluxo de utilização</h3><p>Atividade diária · {days} dias</p></div><b>{data.total_events_period} eventos</b></div>
    {data.daily_activity.length===0?<div className="metrics-empty">Ainda não há interações registradas neste período. Os dados começam a ser coletados após esta atualização.</div>:<div className="metrics-chart">{data.daily_activity.map(item=><div className="metrics-bar-col" key={item.day} title={item.day+": "+item.events+" interações"}><span>{item.events}</span><div className="metrics-bar" style={{height:Math.max(4,item.events/maxEvents*120)}}/><small>{new Date(item.day+"T12:00:00").toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit"})}</small></div>)}</div>}
   </div>
   <div className="metrics-ranking-grid">
    <div className="metrics-panel"><div className="metrics-panel-title"><h3><ShoppingBag size={18}/> Produtos campeões</h3></div>{data.top_products.length?data.top_products.map((p,i)=><div className="metrics-rank" key={p.id}><b>{i+1}</b><div><strong>{p.name}</strong><small>{p.brand||"Marca não informada"}</small></div><span>{p.interactions} interações</span></div>):<div className="metrics-empty">Os produtos mais acessados aparecerão conforme os usuários interagirem com o catálogo.</div>}</div>
    <div className="metrics-panel"><div className="metrics-panel-title"><h3><Store size={18}/> Comércios campeões</h3></div>{data.top_stores.length?data.top_stores.map((s,i)=><div className="metrics-rank" key={s.id}><b>{i+1}</b><div><strong>{s.name}</strong></div><span>{s.interactions} acessos</span></div>):<div className="metrics-empty">Os comércios mais acessados aparecerão conforme os usuários abrirem os estabelecimentos no diretório.</div>}</div>
   </div>
   <div className="metrics-panel"><div className="metrics-panel-title"><h3>Tipos de interação</h3></div>{data.event_breakdown.map(e=><div className="metrics-event" key={e.event}><span>{labels[e.event]||e.event}</span><b>{e.total}</b></div>)}</div>
   <p className="metrics-footnote">Privacidade: o painel apresenta totais e rankings. Não exibe senhas, e-mails ou conteúdo pessoal dos usuários. As visitas anônimas são contadas por sessão do navegador; não representam identificação pessoal. O histórico começa após esta correção.</p>
  </>}
 </section>;
}
