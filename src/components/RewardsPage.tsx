import { useCallback, useEffect, useState } from "react";
import { Award, Clock3, Gift, History, LockKeyhole, RefreshCw, Sparkles } from "lucide-react";
import { supabase } from "../lib/supabase";
import "./rewards.css";

type LedgerRow = { id:string; action:string; points:number; description:string; created_at:string };
type RewardSummary = { total_points:number; phase:number; redemption_enabled:boolean };
const message = "Seus pontos estão guardados! 🎁 Você está acumulando pontos por ajudar a crescer a nossa comunidade sem glúten! 🤝 Assim que fecharmos as primeiras parcerias com restaurantes, supermercados e lojas, você vai poder trocar todos esses pontos por cupons de desconto exclusivos! Continue colaborando, pois em breve teremos muitas novidades! 💚";

export default function RewardsPage({ userId }:{userId:string}) {
 const [summary,setSummary]=useState<RewardSummary>({total_points:0,phase:1,redemption_enabled:false});
 const [history,setHistory]=useState<LedgerRow[]>([]);
 const [loading,setLoading]=useState(true); const [error,setError]=useState("");
 const load=useCallback(async()=>{
  if(!supabase||userId.startsWith("visitor-")){setLoading(false);return;}
  setLoading(true);setError("");
  const [s,h]=await Promise.all([supabase.rpc("get_my_rewards"),supabase.from("points_ledger").select("id,action,points,description,created_at").order("created_at",{ascending:false}).limit(100)]);
  if(s.error)setError("Não foi possível carregar seu saldo agora.");else{const row=Array.isArray(s.data)?s.data[0]:s.data;if(row)setSummary(row as RewardSummary);}
  if(h.error)setError("Não foi possível carregar o histórico.");else setHistory((h.data||[]) as LedgerRow[]);
  setLoading(false);
 },[userId]);
 useEffect(()=>{void load();},[load]);
 if(userId.startsWith("visitor-"))return <section className="rewards-page">
  <div className="rewards-hero"><Award size={30}/><h2>Programa de pontos</h2><p>Entre ou crie sua conta para acumular pontos pelas suas contribuições.</p><a href="/?login=1">Entrar ou criar conta</a></div>
  <div className="rewards-status"><div className="rewards-status-title"><LockKeyhole size={19}/><strong>Fase 1 — Pontos guardados; resgates bloqueados</strong></div><p>{message}</p></div>
  <div className="rewards-rules"><h3><Gift size={18}/> Como ganhar pontos</h3><ul><li><span>Cadastrar produto novo (após aprovação)</span><b>+50</b></li><li><span>Confirmar produto correto</span><b>+15</b></li><li><span>Publicar experiência ou avaliação (após aprovação)</span><b>+30</b></li><li><span>Cadastrar estabelecimento novo (após validação)</span><b>+70</b></li><li><span>Corrigir informação (após validação)</span><b>+40</b></li></ul></div>
 </section>;
 return <section className="rewards-page">
  <header className="rewards-heading"><span className="section-kicker">RECONHECIMENTO DA COMUNIDADE</span><h2><Award size={25}/> Meus pontos</h2><p>Suas contribuições ajudam a construir um guia cada vez melhor.</p></header>
  <div className="rewards-balance"><div><span>SEU SALDO</span><strong>{loading?"—":summary.total_points.toLocaleString("pt-BR")}</strong><small>pontos acumulados</small></div><div className="rewards-balance-icon"><Sparkles size={30}/></div></div>
  <div className="rewards-status"><div className="rewards-status-title"><LockKeyhole size={19}/><strong>{summary.redemption_enabled?"Resgates liberados":"Pontos guardados — resgates bloqueados"}</strong></div><p>{summary.redemption_enabled?"Agora você já pode trocar seus pontos por cupons!":message}</p><small>Fase atual: {summary.phase===1?"1 — Acúmulo de pontos":summary.phase===2?"2 — Primeiras parcerias":"3 — Cupons ativos"}</small></div>
  <div className="rewards-rules"><h3><Gift size={18}/> Como ganhar pontos</h3><ul><li><span>Cadastrar produto novo (após aprovação)</span><b>+50</b></li><li><span>Confirmar produto correto</span><b>+15</b></li><li><span>Publicar experiência ou avaliação (após aprovação)</span><b>+30</b></li><li><span>Cadastrar estabelecimento novo (após validação)</span><b>+70</b></li><li><span>Corrigir informação (após validação)</span><b>+40</b></li></ul></div>
  <div className="rewards-history"><div className="rewards-history-heading"><h3><History size={18}/> Histórico de pontos</h3><button type="button" onClick={()=>void load()} disabled={loading} aria-label="Atualizar histórico"><RefreshCw size={16}/></button></div>
   {error&&<p role="alert" className="rewards-error">{error}</p>}
   {loading?<p className="rewards-empty">Carregando seu histórico…</p>:history.length===0?<p className="rewards-empty">Você ainda não possui pontos. Suas contribuições aprovadas aparecerão aqui.</p>:history.map(item=><article className="rewards-entry" key={item.id}><div><strong>{item.description}</strong><time>{new Date(item.created_at).toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"})}</time></div><b>+{item.points}</b></article>)}
  </div>
  <p className="rewards-footnote"><Clock3 size={14}/> Os pontos são creditados após a aprovação da contribuição pela moderação. Cada contribuição aprovada gera pontos uma única vez.</p>
 </section>;
}