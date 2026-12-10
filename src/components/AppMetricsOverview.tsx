import { useCallback,useEffect,useState } from "react";
import { Activity, Eye, Users, UserRoundCheck, Search, Package, Share2, RefreshCw, BarChart3, Download, Smartphone } from "lucide-react";
import { supabase } from "../lib/supabase";

type Daily={day:string;page_views:number;visitors:number;searches:number;product_views:number;shares:number};
type Ranking={page:string;total:number};
type EventRow={event:string;total:number};
type Data={period_days:number;page_views:number;unique_visitors:number;registered_users:number;sessions:number;searches:number;product_views:number;shares:number;daily:Daily[];pages:Ranking[];events:EventRow[];sources:{source:string;total:number;sessions:number}[]};
type InstallRecord={installed_at:string;platform:string;source:string};
type InstallMetrics={total_installations:number;period_installations:number;platforms:{platform:string;total:number}[];daily:{day:string;total:number}[];recent:InstallRecord[]};
const n=(v:number)=>Number(v||0).toLocaleString("pt-BR");
const day=(v:string)=>new Date(v+"T12:00:00").toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit"});
const labels:Record<string,string>={page_view:"Visualização de página",search:"Pesquisa",product_view:"Visualização de produto",product_open:"Abertura de produto",product_share:"Compartilhamento",store_open:"Abertura de loja",favorite_toggle:"Favorito",favorite_add:"Produto salvo",review_submit:"Avaliação enviada",offer_submit:"Oferta enviada"};
export default function AppMetricsOverview(){
 const [days,setDays]=useState(30),[data,setData]=useState<Data|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState("");
 const [installData,setInstallData]=useState<InstallMetrics|null>(null),[installError,setInstallError]=useState("");
 const load=useCallback(async()=>{if(!supabase){setError("Banco de dados indisponível.");setLoading(false);return;}setLoading(true);setError("");setInstallError("");const [appResult,installResult]=await Promise.all([supabase.rpc("get_app_metrics",{p_days:days}),supabase.rpc("get_app_install_metrics",{p_days:days})]);if(appResult.error){setError(appResult.error.message);setData(null);}else setData(appResult.data as Data);if(installResult.error){setInstallError(installResult.error.message);setInstallData(null);}else setInstallData(installResult.data as InstallMetrics);setLoading(false);},[days]);
 useEffect(()=>{void load();},[load]);
 const max=Math.max(1,...(data?.daily||[]).map(x=>x.page_views));
 return <div className="app-metrics-overview">
  <div className="metrics-heading app-metrics-heading"><div><span className="section-kicker">VISÃO GERAL DO PRODUTO</span><h2><Activity size={24}/> Métricas do aplicativo</h2><p>Uso geral do Glúten Zero, visitas e interação com as funcionalidades.</p></div><div className="metrics-controls"><select value={days} onChange={e=>setDays(Number(e.target.value))} aria-label="Período"><option value={7}>Últimos 7 dias</option><option value={30}>Últimos 30 dias</option><option value={90}>Últimos 90 dias</option></select><button type="button" onClick={()=>void load()} disabled={loading}><RefreshCw size={15}/> Atualizar</button></div></div>
  {error&&<div className="metrics-error">Não foi possível carregar as métricas: {error}</div>}
  {loading&&!data&&<div className="metrics-empty">Carregando métricas do aplicativo…</div>}
  {installError&&<div className="metrics-error">Não foi possível carregar as instalações confirmadas: {installError}</div>}
  {installData&&<section className="metrics-panel confirmed-installations-panel">
   <div className="metrics-panel-title"><div><h3><Download size={19}/> Instalações confirmadas do Glúten Zero</h3><p>Somente instalações reconhecidas pelo navegador ou abertura em modo aplicativo instalado. Cliques e visitas não entram nesta contagem.</p></div><Smartphone size={20}/></div>
   <div className="metrics-cards app-metric-cards">
    <article><Download/><span>Total de instalações confirmadas</span><strong>{n(installData.total_installations)}</strong><small>Dispositivos registrados desde a ativação desta medição</small></article>
    <article><Activity/><span>Instalações nos últimos {days} dias</span><strong>{n(installData.period_installations)}</strong><small>Novos registros no período selecionado</small></article>
   </div>
   <div className="metrics-ranking-grid">
    <div className="metrics-panel"><div className="metrics-panel-title"><h3>Por plataforma</h3></div>{installData.platforms.length?installData.platforms.map(v=><div className="metrics-event" key={v.platform}><span>{{android:"Android",ios:"iPhone / iPad",windows:"Windows",macos:"macOS",linux:"Linux",other:"Outros"}[v.platform]||v.platform}</span><b>{n(v.total)}</b></div>):<p className="metrics-empty">Nenhuma instalação confirmada registrada ainda.</p>}</div>
    <div className="metrics-panel"><div className="metrics-panel-title"><h3>Instalações recentes</h3><span>{n(installData.recent.length)} registros exibidos</span></div>{installData.recent.length?<div className="establishment-metrics-table-wrap"><table className="establishment-metrics-table" style={{minWidth:0}}><thead><tr><th>Data e hora</th><th>Dispositivo</th><th>Confirmação</th></tr></thead><tbody>{installData.recent.map((v,i)=><tr key={v.installed_at+"-"+i}><td>{new Date(v.installed_at).toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"})}</td><td>{{android:"Android",ios:"iPhone / iPad",windows:"Windows",macos:"macOS",linux:"Linux",other:"Outro"}[v.platform]||v.platform}</td><td>{{appinstalled_event:"Evento de instalação confirmado",standalone_launch:"Aplicativo aberto instalado",ios_standalone:"Aplicativo iOS aberto instalado"}[v.source]||"Instalação confirmada"}</td></tr>)}</tbody></table></div>:<p className="metrics-empty">Ainda não há instalações confirmadas. Os próximos registros aparecerão aqui.</p>}</div>
   </div>
   <p className="metrics-footnote">A contagem começa nesta atualização e não recupera instalações antigas. Cada registro representa uma instalação identificada neste dispositivo; reinstalações ou limpeza dos dados do navegador podem gerar um novo registro. Nenhum nome, e-mail ou IP é coletado nesta métrica.</p>
  </section>}
  {data&&<>
   <div className="metrics-cards app-metric-cards">
    <article><Eye/><span>Visualizações de páginas</span><strong>{n(data.page_views)}</strong><small>Carregamentos registrados no período</small></article>
    <article><Users/><span>Visitantes identificados por sessão</span><strong>{n(data.unique_visitors)}</strong><small>Estimativa por sessão anônima ou conta</small></article>
    <article><UserRoundCheck/><span>Contas que utilizaram o app</span><strong>{n(data.registered_users)}</strong><small>Contas distintas com eventos registrados</small></article>
    <article><Activity/><span>Sessões anônimas</span><strong>{n(data.sessions)}</strong><small>Identificador temporário do navegador</small></article>
    <article><Search/><span>Pesquisas</span><strong>{n(data.searches)}</strong><small>Eventos de pesquisa registrados</small></article>
    <article><Package/><span>Interações com produtos</span><strong>{n(data.product_views)}</strong><small>Aberturas/visualizações registradas</small></article>
    <article><Share2/><span>Compartilhamentos</span><strong>{n(data.shares)}</strong><small>Compartilhamentos registrados</small></article>
    <article><BarChart3/><span>Eventos totais</span><strong>{n(data.events.reduce((a,x)=>a+x.total,0))}</strong><small>Todos os eventos registrados</small></article>
   </div>
   <div className="metrics-panel"><div className="metrics-panel-title"><div><h3>Visitas por dia</h3><p>Visualizações de página · últimos {days} dias</p></div></div><div className="app-metrics-chart">{data.daily.map(v=><div className="app-metrics-day" key={v.day} title={day(v.day)+": "+n(v.page_views)+" visualizações"}><b>{v.page_views? n(v.page_views):""}</b><span style={{height:Math.max(3,(v.page_views/max)*128)+"px"}}/><small>{day(v.day)}</small></div>)}</div></div>
   <div className="metrics-panel"><div className="metrics-panel-title"><div><h3>Origem dos acessos</h3><p>Visitas registradas por canal de origem</p></div></div>{data.sources?.length?data.sources.map(v=><div className="metrics-event" key={v.source}><span>{({acesso_direto:"Acesso direto",google:"Google",bing:"Bing",linkedin:"LinkedIn",instagram:"Instagram",facebook:"Facebook",whatsapp:"WhatsApp",outro_site:"Outros sites",historico_sem_origem:"Histórico sem origem identificada"} as Record<string,string>)[v.source]||v.source}</span><b>{n(v.total)} visitas · {n(v.sessions)} sessões</b></div>):<p className="metrics-empty">As origens serão exibidas conforme os novos acessos forem registrados.</p>}</div>
   <div className="metrics-ranking-grid"><div className="metrics-panel"><div className="metrics-panel-title"><div><h3>Páginas mais acessadas</h3><p>Distribuição das visualizações</p></div></div>{data.pages.length?data.pages.map((v,i)=><div className="metrics-rank" key={v.page}><b>{i+1}</b><div><strong>{v.page}</strong><small>Visualizações</small></div><span>{n(v.total)}</span></div>):<p className="metrics-empty">Sem páginas registradas.</p>}</div><div className="metrics-panel"><div className="metrics-panel-title"><div><h3>Eventos por funcionalidade</h3><p>Ações registradas no período</p></div></div>{data.events.length?data.events.map(v=><div className="metrics-event" key={v.event}><span>{labels[v.event]||v.event}</span><b>{n(v.total)}</b></div>):<p className="metrics-empty">Sem eventos registrados.</p>}</div></div>
   <p className="metrics-footnote">Privacidade e interpretação: visitantes são estimados por identificador temporário de sessão ou conta, sem exibir nomes, e-mail, IP ou localização precisa. Uma pessoa pode gerar mais de uma sessão. Métricas refletem somente eventos efetivamente registrados; funcionalidades sem instrumentação ainda não aparecem como uso contabilizado.</p>
  </>}
 </div>;
}
