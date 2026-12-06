import { useCallback, useEffect, useState } from "react";
import { Activity, BarChart3, Download, MousePointerClick, RefreshCw, Route, Search, Store, Ticket, X } from "lucide-react";
import { supabase } from "../lib/supabase";
import AppMetricsOverview from "./AppMetricsOverview";
import "./metrics.css";

type MetricRow={id:string;name:string;city:string;state:string;type:string;searches:number;clicks:number;phone_clicks:number;map_clicks:number;route_clicks:number;saves:number;coupons:number;click_rate:number;exits:number};
type MetricsData={period_days:number;total_searches:number;total_clicks:number;total_exits:number;champion:{id:string;name:string;city:string;searches:number}|null;cities:string[];rows:MetricRow[]};
type DetailData={daily:{day:string;searches:number;clicks:number;phone:number;map:number;route:number;saves:number}[];terms:{term:string;total:number}[];preferred_path:string;coupons:{code:string;total:number;last_used:string}[]};
const typeNames:Record<string,string>={restaurant:"Restaurante",market:"Mercado",bakery:"Padaria/loja",health_store:"Padaria/loja",food_supplier:"Padaria/loja",other:"Padaria/loja"};
const number=(v:number)=>Number(v||0).toLocaleString("pt-BR");
const rate=(v:number)=>Number(v||0).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2})+"%";
const csvCell=(v:unknown)=>'"'+String(v??"").replace(/"/g,'""')+'"';
const dateLabel=(v:string)=>new Date(v+"T12:00:00").toLocaleDateString("pt-BR");

export default function MetricsPage(){
 const [activeTab,setActiveTab]=useState<"app"|"establishments">("app");
 const [days,setDays]=useState(30),[city,setCity]=useState(""),[kind,setKind]=useState("");
 const [data,setData]=useState<MetricsData|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState("");
 const [selected,setSelected]=useState<MetricRow|null>(null),[detail,setDetail]=useState<DetailData|null>(null),[detailLoading,setDetailLoading]=useState(false);
 const load=useCallback(async()=>{
  if(!supabase){setError("Banco de dados indisponível.");setLoading(false);return;}
  setLoading(true);setError("");
  const {data:result,error:rpcError}=await supabase.rpc("get_establishment_metrics",{p_days:days,p_city:city||null,p_type:kind||null});
  if(rpcError){setError(rpcError.message);setData(null);}else setData(result as MetricsData);
  setLoading(false);
 },[days,city,kind]);
 useEffect(()=>{void load();},[load]);
 useEffect(()=>{
  let active=true;
  if(!selected||!supabase){setDetail(null);return()=>{active=false;};}
  setDetailLoading(true);
  void supabase.rpc("get_establishment_metrics_detail",{p_establishment_id:selected.id,p_days:days}).then(({data:result,error:rpcError})=>{
   if(!active)return;
   if(rpcError){setError(rpcError.message);setDetail(null);}else setDetail(result as DetailData);
   setDetailLoading(false);
  });
  return()=>{active=false;};
 },[selected,days]);
 const exportCsv=()=>{
  if(!data)return;
  const headers=["Estabelecimento","Cidade","Tipo","Pesquisas","Cliques totais","Cliques no telefone","Cliques no mapa","Cliques em rota","Salvamentos","Cupons resgatados","Taxa de clique (%)","Saídas para o local"];
  const lines=[headers,...data.rows.map(r=>[r.name,r.city+" / "+r.state,typeNames[r.type]||r.type,r.searches,r.clicks,r.phone_clicks,r.map_clicks,r.route_clicks,r.saves,r.coupons,r.click_rate,r.exits])].map(row=>row.map(csvCell).join(";")).join("\r\n");
  const blob=new Blob(["\uFEFF",lines],{type:"text/csv;charset=utf-8"}),url=URL.createObjectURL(blob);
  const a=document.createElement("a");a.href=url;a.download="gluten-zero-metricas-"+days+"-dias.csv";document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);
 };
 return <section className="metrics-page establishment-metrics-page">
  <div className="metrics-tabs"><button type="button" className={activeTab==="app"?"active":""} onClick={()=>setActiveTab("app")}>Métricas do aplicativo</button><button type="button" className={activeTab==="establishments"?"active":""} onClick={()=>setActiveTab("establishments")}>Métricas dos estabelecimentos</button></div>
  {activeTab==="app"?<AppMetricsOverview/>:<>
  <div className="metrics-heading"><div><span className="section-kicker">PAINEL EXCLUSIVO DO PROPRIETÁRIO</span><h2><BarChart3 size={25}/> Métricas de estabelecimentos</h2><p>Pesquisas, interesse e intenções de visita aos estabelecimentos cadastrados no Glúten Zero.</p></div><div className="metrics-controls"><select value={days} onChange={e=>setDays(Number(e.target.value))} aria-label="Período"><option value={7}>Últimos 7 dias</option><option value={30}>Últimos 30 dias</option><option value={90}>Últimos 90 dias</option></select><button type="button" onClick={()=>void load()} disabled={loading}><RefreshCw size={15}/> Atualizar</button></div></div>
  <div className="establishment-metric-filters"><label>Cidade<select value={city} onChange={e=>setCity(e.target.value)}><option value="">Todas as cidades</option>{(data?.cities||[]).map(v=><option key={v} value={v}>{v}</option>)}</select></label><label>Tipo<select value={kind} onChange={e=>setKind(e.target.value)}><option value="">Todos os tipos</option><option value="restaurant">Restaurante</option><option value="market">Mercado</option><option value="specialty">Padaria/loja</option></select></label><button type="button" className="metrics-export" onClick={exportCsv} disabled={!data||!data.rows.length}><Download size={16}/> Exportar CSV</button></div>
  {error&&<div className="metrics-error">Não foi possível carregar as métricas: {error}</div>}
  {loading&&!data&&<div className="metrics-empty">Carregando métricas dos estabelecimentos…</div>}
  {data&&<>
   <div className="metrics-cards establishment-metric-cards">
    <article><Search/><span>Total de pesquisas</span><strong>{number(data.total_searches)}</strong><small>Resultados exibidos no período</small></article>
    <article><MousePointerClick/><span>Total de cliques</span><strong>{number(data.total_clicks)}</strong><small>Aberturas, telefone, mapa e rotas</small></article>
    <article><Route/><span>Saídas para o local</span><strong>{number(data.total_exits)}</strong><small>Telefone + mapa + rota</small></article>
    <article><Store/><span>Estabelecimento campeão</span><strong className="metrics-champion">{data.champion?.name||"Sem dados"}</strong><small>{data.champion?number(data.champion.searches)+" pesquisas · "+data.champion.city:"Nenhuma pesquisa registrada"}</small></article>
   </div>
   <div className="metrics-panel"><div className="metrics-panel-title"><div><h3><Store size={18}/> Desempenho por estabelecimento</h3><p>Ordenado do mais procurado para o menos procurado · {days} dias</p></div><span>{data.rows.length} estabelecimentos</span></div>
    {data.rows.length===0?<div className="metrics-empty">Nenhum estabelecimento cadastrado corresponde aos filtros selecionados.</div>:<div className="establishment-metrics-table-wrap"><table className="establishment-metrics-table"><thead><tr><th>Estabelecimento</th><th>Cidade</th><th>Tipo</th><th>Pesquisas</th><th>Cliques totais</th><th>Telefone</th><th>Mapa</th><th>Rotas</th><th>Salvamentos</th><th>Cupons</th><th>Taxa de clique</th><th>Saídas para o local</th></tr></thead><tbody>{data.rows.map(r=><tr key={r.id}><td><button type="button" className="metrics-establishment-link" onClick={()=>setSelected(r)}>{r.name}</button></td><td>{r.city}/{r.state}</td><td>{typeNames[r.type]||r.type}</td><td>{number(r.searches)}</td><td>{number(r.clicks)}</td><td>{number(r.phone_clicks)}</td><td>{number(r.map_clicks)}</td><td>{number(r.route_clicks)}</td><td>{number(r.saves)}</td><td>{number(r.coupons)}</td><td>{rate(r.click_rate)}</td><td>{number(r.exits)}</td></tr>)}</tbody></table></div>}
   </div>
   <p className="metrics-footnote">Privacidade: não são armazenados nome, conta, telefone discado, IP ou localização do visitante. A cidade exibida é a do estabelecimento. Telefone, mapa e rota indicam intenção de deslocamento, não comprovam chegada ou compra. A aba e os dados são protegidos no banco para o administrador principal.</p>
  </>}
  {selected&&<div className="modal-backdrop metrics-detail-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setSelected(null);}}><section className="modal metrics-detail-modal" role="dialog" aria-modal="true" aria-labelledby="metrics-detail-title"><button className="modal-close" type="button" onClick={()=>setSelected(null)} aria-label="Fechar"><X/></button><span className="section-kicker">DETALHAMENTO · {days} DIAS</span><h2 id="metrics-detail-title">{selected.name}</h2><p className="modal-brand">{selected.city}/{selected.state} · {typeNames[selected.type]||selected.type}</p>
   {detailLoading&&<div className="metrics-empty">Carregando histórico…</div>}
   {detail&&<>
    <div className="metrics-detail-summary"><div><span>Caminho mais usado</span><strong>{detail.preferred_path}</strong></div><div><span>Pesquisas</span><strong>{number(selected.searches)}</strong></div><div><span>Cliques</span><strong>{number(selected.clicks)}</strong></div></div>
    <div className="metrics-detail-section"><h3><Activity size={17}/> Histórico diário</h3><div className="establishment-metrics-table-wrap"><table className="establishment-metrics-table metrics-daily-table"><thead><tr><th>Dia</th><th>Pesquisas</th><th>Cliques</th><th>Telefone</th><th>Mapa</th><th>Rota</th><th>Salvamentos</th></tr></thead><tbody>{detail.daily.map(v=><tr key={v.day}><td>{dateLabel(v.day)}</td><td>{v.searches}</td><td>{v.clicks}</td><td>{v.phone}</td><td>{v.map}</td><td>{v.route}</td><td>{v.saves}</td></tr>)}</tbody></table></div></div>
    <div className="metrics-detail-columns"><div className="metrics-detail-section"><h3><Search size={17}/> Termos mais buscados</h3>{detail.terms.length?detail.terms.map(v=><div className="metrics-event" key={v.term}><span>{v.term}</span><b>{v.total}</b></div>):<p className="metrics-empty">Ainda não há termos registrados.</p>}</div><div className="metrics-detail-section"><h3><Ticket size={17}/> Cupons resgatados</h3>{detail.coupons.length?detail.coupons.map(v=><div className="metrics-event" key={v.code}><span><strong>{v.code}</strong><small>Último registro: {new Date(v.last_used).toLocaleString("pt-BR")}</small></span><b>{v.total}</b></div>):<p className="metrics-empty">Nenhum cupom resgatado no período.</p>}</div></div>
   </>}
  </section></div>}
  </>}
 </section>;
}
