import { useCallback, useEffect, useState } from "react";
import { Activity, BarChart3, Download, Eye, MousePointerClick, RefreshCw, Search, Store, Users, X } from "lucide-react";
import { supabase } from "../lib/supabase";
import AppMetricsOverview from "./AppMetricsOverview";
import "./metrics.css";

type MetricRow={id:string;name:string;address:string|null;city:string;state:string;type:string;searches:number;opens:number;unique_openers:number;clicks:number;phone_clicks:number;map_clicks:number;route_clicks:number;saves:number;click_rate:number;exits:number};
type MetricsData={period_days:number;total_establishments:number;total_searches:number;total_opens:number;unique_openers:number;total_clicks:number;total_exits:number;champion:{id:string;name:string;city:string;state:string;searches:number}|null;states:string[];cities:string[];rows:MetricRow[]};
type DetailData={daily:{day:string;searches:number;opens:number;unique_openers:number;clicks:number;phone:number;map:number;route:number;saves:number}[];terms:{term:string;total:number}[];sources:{source:string;total:number}[];preferred_path:string};
const typeNames:Record<string,string>={restaurant:"Restaurante",market:"Mercado",bakery:"Padaria",health_store:"Loja especializada",food_supplier:"Fornecedor",other:"Outro comércio"};
const number=(v:number)=>Number(v||0).toLocaleString("pt-BR");
const rate=(v:number)=>Number(v||0).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2})+"%";
const csvCell=(v:unknown)=>'"'+String(v??"").replace(/"/g,'""')+'"';
const dateLabel=(v:string)=>new Date(v+"T12:00:00").toLocaleDateString("pt-BR");
const BRAZIL_STATES=["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"];

export default function MetricsPage(){
 const [activeTab,setActiveTab]=useState<"app"|"establishments">("app");
 const [days,setDays]=useState(30),[city,setCity]=useState(""),[state,setState]=useState(""),[kind,setKind]=useState("");
 const [data,setData]=useState<MetricsData|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState("");
 const [selected,setSelected]=useState<MetricRow|null>(null),[detail,setDetail]=useState<DetailData|null>(null),[detailLoading,setDetailLoading]=useState(false),[trendMode,setTrendMode]=useState<"daily"|"weekly"|"monthly">("daily");
 const load=useCallback(async()=>{
  if(!supabase){setError("Banco de dados indisponível.");setLoading(false);return;}
  setLoading(true);setError("");
  const {data:result,error:rpcError}=await supabase.rpc("get_establishment_metrics",{p_days:days,p_city:city||null,p_type:kind||null,p_state:state||null});
  if(rpcError){setError(rpcError.message);setData(null);}else setData(result as MetricsData);
  setLoading(false);
 },[days,city,state,kind]);
 useEffect(()=>{void load();},[load]);
 useEffect(()=>{
  let active=true;
  if(!selected||!supabase){setDetail(null);return()=>{active=false;};}
  setDetailLoading(true);
  void supabase.rpc("get_establishment_metrics_detail",{p_establishment_key:selected.id,p_days:days}).then(({data:result,error:rpcError})=>{
   if(!active)return;
   if(rpcError){setError(rpcError.message);setDetail(null);}else setDetail(result as DetailData);
   setDetailLoading(false);
  });
  return()=>{active=false;};
 },[selected,days]);
 const exportCsv=()=>{
  if(!data)return;
  const headers=["Estabelecimento","Endereço","Cidade","UF","Categoria","Exibições em buscas","Aberturas","Visitantes únicos estimados","Cliques totais","Telefone","Mapa","Rotas","Favoritos","Taxa de clique (%)"];
  const lines=[headers,...data.rows.map(r=>[r.name,r.address,r.city,r.state,typeNames[r.type]||r.type,r.searches,r.opens,r.unique_openers,r.clicks,r.phone_clicks,r.map_clicks,r.route_clicks,r.saves,r.click_rate])].map(row=>row.map(csvCell).join(";")).join("\r\n");
  const blob=new Blob(["\uFEFF",lines],{type:"text/csv;charset=utf-8"}),url=URL.createObjectURL(blob);
  const a=document.createElement("a");a.href=url;a.download="gluten-zero-ranking-nacional-"+days+"-dias.csv";document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);
 };
 return <section className="metrics-page establishment-metrics-page">
  <div className="metrics-tabs"><button type="button" className={activeTab==="app"?"active":""} onClick={()=>setActiveTab("app")}>Métricas do aplicativo</button><button type="button" className={activeTab==="establishments"?"active":""} onClick={()=>setActiveTab("establishments")}>Ranking nacional de estabelecimentos</button></div>
  {activeTab==="app"?<AppMetricsOverview/>:<>
  <div className="metrics-heading"><div><span className="section-kicker">PAINEL EXCLUSIVO DO ADMINISTRADOR</span><h2><BarChart3 size={25}/> Estabelecimentos mais procurados no Brasil</h2><p>Ranking nacional baseado nas exibições de resultados, aberturas e interações reais registradas no aplicativo.</p></div><div className="metrics-controls"><select value={days} onChange={e=>setDays(Number(e.target.value))} aria-label="Período"><option value={7}>Últimos 7 dias</option><option value={30}>Últimos 30 dias</option><option value={90}>Últimos 90 dias</option><option value={180}>Últimos 180 dias</option><option value={365}>Últimos 12 meses</option></select><button type="button" onClick={()=>void load()} disabled={loading}><RefreshCw size={15}/> Atualizar</button></div></div>
  <div className="establishment-metric-filters">
   <label>Estado<select value={state} onChange={e=>{setState(e.target.value);setCity("");}}><option value="">Brasil inteiro</option>{BRAZIL_STATES.map(v=><option key={v} value={v}>{v}</option>)}</select></label>
   <label>Cidade<select value={city} onChange={e=>setCity(e.target.value)}><option value="">Todas as cidades</option>{(data?.cities||[]).map(v=><option key={v} value={v}>{v}</option>)}</select></label>
   <label>Categoria<select value={kind} onChange={e=>setKind(e.target.value)}><option value="">Todas as categorias</option><option value="restaurant">Restaurantes</option><option value="market">Mercados e supermercados</option><option value="bakery">Padarias</option><option value="specialty">Lojas especializadas e fornecedores</option></select></label>
   <button type="button" className="metrics-export" onClick={exportCsv} disabled={!data||!data.rows.length}><Download size={16}/> Exportar CSV</button>
  </div>
  {error&&<div className="metrics-error">Não foi possível carregar as métricas: {error}</div>}
  {loading&&!data&&<div className="metrics-empty">Carregando ranking nacional…</div>}
  {data&&<>
   <div className="metrics-cards establishment-metric-cards">
    <article><Search/><span>Exibições em buscas</span><strong>{number(data.total_searches)}</strong><small>Resultados exibidos aos usuários</small></article>
    <article><Eye/><span>Aberturas de estabelecimentos</span><strong>{number(data.total_opens)}</strong><small>Cliques para abrir os detalhes</small></article>
    <article><Users/><span>Visitantes únicos estimados</span><strong>{number(data.unique_openers)}</strong><small>Sessões distintas que abriram locais</small></article>
    <article><MousePointerClick/><span>Interações totais</span><strong>{number(data.total_clicks)}</strong><small>Aberturas, telefone, mapa e rotas</small></article>
   </div>
   <div className="metrics-panel"><div className="metrics-panel-title"><div><h3><Store size={18}/> Ranking por estabelecimento</h3><p>Brasil inteiro · ordenado por exibições em buscas e aberturas · {days} dias</p></div><span>{data.total_establishments} locais com interação</span></div>
    {data.rows.length===0?<div className="metrics-empty">Ainda não há interações de estabelecimentos registradas neste período. A partir desta versão, os resultados públicos do Google Maps e os locais cadastrados passam a ser contabilizados.</div>:<div className="establishment-metrics-table-wrap"><table className="establishment-metrics-table"><thead><tr><th>Estabelecimento</th><th>Endereço</th><th>Cidade/UF</th><th>Categoria</th><th>Exibições</th><th>Aberturas</th><th>Pessoas*</th><th>Telefone</th><th>Mapa</th><th>Rotas</th><th>Favoritos</th><th>Taxa de clique</th></tr></thead><tbody>{data.rows.map((r,index)=><tr key={r.id}><td><span className="metrics-rank-number">{index+1}</span><button type="button" className="metrics-establishment-link" onClick={()=>setSelected(r)}>{r.name}</button></td><td>{r.address||"Endereço não informado"}</td><td>{r.city}/{r.state}</td><td>{typeNames[r.type]||r.type}</td><td>{number(r.searches)}</td><td>{number(r.opens)}</td><td>{number(r.unique_openers)}</td><td>{number(r.phone_clicks)}</td><td>{number(r.map_clicks)}</td><td>{number(r.route_clicks)}</td><td>{number(r.saves)}</td><td>{rate(r.click_rate)}</td></tr>)}</tbody></table></div>}
   </div>
   <p className="metrics-footnote">* “Pessoas” é uma estimativa por identificador aleatório de sessão do navegador; uma mesma pessoa pode aparecer em mais de uma sessão ou dispositivo. Exibições são resultados apresentados, não pesquisas únicas. Telefone, mapa e rota indicam intenção, não comprovam visita ou compra. O ranking começa a contar após esta atualização; eventos antigos não são inventados nem reconstruídos.</p>
  </>}
  {selected&&<div className="modal-backdrop metrics-detail-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setSelected(null);}}><section className="modal metrics-detail-modal" role="dialog" aria-modal="true" aria-labelledby="metrics-detail-title"><button className="modal-close" type="button" onClick={()=>setSelected(null)} aria-label="Fechar"><X/></button><span className="section-kicker">DETALHAMENTO · {days} DIAS</span><h2 id="metrics-detail-title">{selected.name}</h2><p className="modal-brand">{selected.address||"Endereço não informado"} · {selected.city}/{selected.state} · {typeNames[selected.type]||selected.type}</p>
   {detailLoading&&<div className="metrics-empty">Carregando histórico…</div>}
   {detail&&<>
    <div className="metrics-detail-summary"><div><span>Canal mais usado</span><strong>{detail.preferred_path}</strong></div><div><span>Exibições</span><strong>{number(selected.searches)}</strong></div><div><span>Aberturas</span><strong>{number(selected.opens)}</strong></div><div><span>Sessões distintas</span><strong>{number(selected.unique_openers)}</strong></div></div>
    <div className="metrics-detail-section"><div className="metrics-panel-title"><h3><Activity size={17}/> Evolução do interesse</h3><select aria-label="Agrupamento do histórico" value={trendMode} onChange={e=>setTrendMode(e.target.value as "daily"|"weekly"|"monthly")}><option value="daily">Diária</option><option value="weekly">Semanal</option><option value="monthly">Mensal</option></select></div><div className="establishment-metrics-table-wrap"><table className="establishment-metrics-table metrics-daily-table"><thead><tr><th>Período</th><th>Exibições</th><th>Aberturas</th><th>Sessões</th><th>Telefone</th><th>Mapa</th><th>Rota</th><th>Favoritos</th></tr></thead><tbody>{(()=>{
      const buckets=new Map<string,{searches:number;opens:number;unique_openers:number;phone:number;map:number;route:number;saves:number}>();
      detail.daily.forEach(v=>{
       const date=new Date(v.day+"T12:00:00");
       let key=v.day;
       if(trendMode==="monthly")key=v.day.slice(0,7);
       if(trendMode==="weekly"){const monday=new Date(date);monday.setDate(date.getDate()-((date.getDay()+6)%7));key=monday.toISOString().slice(0,10);}
       const current=buckets.get(key)||{searches:0,opens:0,unique_openers:0,phone:0,map:0,route:0,saves:0};
       (Object.keys(current) as Array<keyof typeof current>).forEach(field=>current[field]+=v[field]);
       buckets.set(key,current);
      });
      return [...buckets.entries()].map(([key,v])=><tr key={key}><td>{trendMode==="monthly"?new Date(key+"-15T12:00:00").toLocaleDateString("pt-BR",{month:"long",year:"numeric"}):dateLabel(key)}</td><td>{number(v.searches)}</td><td>{number(v.opens)}</td><td>{number(v.unique_openers)}</td><td>{number(v.phone)}</td><td>{number(v.map)}</td><td>{number(v.route)}</td><td>{number(v.saves)}</td></tr>);
     })()}</tbody></table></div></div>
    <div className="metrics-detail-section"><h3><Search size={17}/> Termos que exibiram este local</h3>{detail.terms.length?detail.terms.map(v=><div className="metrics-event" key={v.term}><span>{v.term}</span><b>{number(v.total)}</b></div>):<p className="metrics-empty">Ainda não há termos registrados.</p>}</div>
    <div className="metrics-detail-section"><h3>Origem das interações</h3>{detail.sources?.length?detail.sources.map(v=><div className="metrics-event" key={v.source}><span>{({acesso_direto:"Acesso direto",google:"Google",bing:"Bing",linkedin:"LinkedIn",instagram:"Instagram",facebook:"Facebook",whatsapp:"WhatsApp",outro_site:"Outros sites",historico_sem_origem:"Histórico sem origem identificada"} as Record<string,string>)[v.source]||v.source}</span><b>{number(v.total)}</b></div>):<p className="metrics-empty">As origens serão registradas a partir desta atualização.</p>}</div>
   </>}
  </section></div>}
  </>}
 </section>;
}
