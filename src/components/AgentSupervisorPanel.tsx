import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Bot, CheckCircle2, Clock3, ListChecks, RefreshCw, ShieldAlert, Sparkles } from "lucide-react";
import { supabase } from "../lib/supabase";

type Agent = { agent_key:string; display_name:string; mission:string; enabled:boolean; run_interval_minutes:number; last_run_at:string|null; last_status:string; updated_at:string };
type Alert = { id:string; agent_key:string; alert_code:string; severity:string; title:string; description:string; status:string; occurrences:number; first_seen_at:string; last_seen_at:string };
type Note = { id:string; agent_key:string; lesson:string; recommendation:string; status:string; created_at:string };
type Task = { id:string; agent_key:string; task_type:string; status:string; priority:number; attempts:number; max_attempts:number; requires_approval:boolean; last_error:string|null; created_at:string; finished_at:string|null };
type Report = { agents:Agent[]; open_alerts:Alert[]; learning_notes:Note[]; recent_runs:Array<{agent_key:string;status:string;started_at:string;finished_at:string|null}>; recent_tasks?:Task[]; task_counts?:Record<string,number> };
const date=(v:string|null)=>v?new Date(v).toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"}):"Ainda não executou";
const statusLabel=(v:string)=>({healthy:"Operando",warning:"Atenção",failed:"Falha",not_started:"Não iniciado",running:"Executando"}[v]||v);
const agentLabel=(v:string)=>({orchestrator:"Orquestrador",maintenance:"Manutenção",catalog_discovery:"Produtos e preços",establishment_discovery:"Estabelecimentos",supervisor:"Supervisor",food_safety:"Segurança alimentar",content:"Conteúdo",support:"Atendimento",security:"Segurança digital",qa:"Testes e qualidade",growth:"Crescimento",analytics:"Inteligência de dados"}[v]||v);
const taskStatus=(v:string)=>({pending:"Na fila",processing:"Executando",completed:"Concluída",partial:"Parcial",failed:"Falhou",awaiting_approval:"Aguardando aprovação",blocked:"Bloqueada",cancelled:"Cancelada"}[v]||v);
export default function AgentSupervisorPanel(){
 const [report,setReport]=useState<Report|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState("");
 const load=useCallback(async()=>{if(!supabase){setError("Banco de dados indisponível.");setLoading(false);return;}setLoading(true);setError("");const {data,error}=await supabase.rpc("get_agent_supervisor_report");if(error){setError(error.message);setReport(null);}else setReport(data as Report);setLoading(false);},[]);
 useEffect(()=>{void load();},[load]);
 const agents=report?.agents??[],alerts=report?.open_alerts??[],notes=report?.learning_notes??[];
 return <section className="agent-supervisor-panel">
  <div className="agent-supervisor-heading"><div><span className="section-kicker">AUTOMAÇÃO E QUALIDADE</span><h2><Bot size={22}/> Central de agentes GlútenLac</h2><p>Monitoramento automático, falhas detectadas e recomendações de melhoria.</p></div><button type="button" onClick={()=>void load()} disabled={loading}><RefreshCw size={15}/>{loading?"Atualizando…":"Atualizar"}</button></div>
  {error&&<div className="agent-supervisor-error"><AlertTriangle size={16}/>{error}</div>}
  {loading&&!report&&<p className="admin-empty">Carregando status dos agentes…</p>}
  {report&&<>
   <div className="agent-supervisor-grid">{agents.map(agent=><article className="agent-supervisor-card" key={agent.agent_key}>
    <div className="agent-supervisor-card-top"><span className="agent-supervisor-icon"><Bot size={18}/></span><span className={"agent-status agent-status-"+agent.last_status}>{statusLabel(agent.last_status)}</span></div>
    <h3>{agent.display_name}</h3><p>{agent.mission}</p>
    <div className="agent-supervisor-meta"><span><Clock3 size={13}/> Intervalo: {agent.run_interval_minutes} min</span><span>Última execução: {date(agent.last_run_at)}</span></div>
   </article>)}</div>
   <div className="agent-supervisor-section"><div className="agent-supervisor-section-title"><h3><ListChecks size={18}/> Fila central de tarefas</h3><span>{(report.recent_tasks??[]).length} recentes</span></div>
    <div className="agent-supervisor-grid">{Object.entries(report.task_counts??{}).map(([status,count])=><article className="agent-supervisor-card" key={status}><h3>{count}</h3><p>{taskStatus(status)}</p></article>)}</div>
    {(report.recent_tasks??[]).slice(0,15).map(task=><article className="agent-learning-note" key={task.id}><b>{agentLabel(task.agent_key)} · {taskStatus(task.status)}</b><p>{task.task_type} · Prioridade {task.priority} · Tentativa {task.attempts}/{task.max_attempts}{task.requires_approval?" · Exige aprovação":""}</p>{task.last_error&&<small>{task.last_error}</small>}<small>{date(task.created_at)}</small></article>)}
    {!(report.recent_tasks??[]).length&&<p className="admin-empty">Nenhuma tarefa registrada até o momento.</p>}
   </div>
   <div className="agent-supervisor-section"><div className="agent-supervisor-section-title"><h3><ShieldAlert size={18}/> Alertas que exigem atenção</h3><b>{alerts.length} em aberto</b></div>
    {alerts.length?alerts.map(alert=><article className="agent-alert" key={alert.id}><div className="agent-alert-top"><span className={"agent-alert-severity severity-"+alert.severity}>{alert.severity==="critical"?"Crítico":alert.severity==="warning"?"Atenção":"Informativo"}</span><b>{agentLabel(alert.agent_key)}</b><small>{alert.occurrences} ocorrência(s) · {date(alert.last_seen_at)}</small></div><h4>{alert.title}</h4><p>{alert.description}</p></article>):<p className="admin-empty">Nenhum alerta aberto. O supervisor não encontrou problemas pendentes.</p>}
   </div>
   <div className="agent-supervisor-section"><div className="agent-supervisor-section-title"><h3><Sparkles size={18}/> Lições e recomendações do supervisor</h3><span>{notes.length} recentes</span></div>
    {notes.length?notes.map(note=><article className="agent-learning-note" key={note.id}><b>{agentLabel(note.agent_key)} · {note.status==="proposed"?"Proposta":note.status}</b><p>{note.lesson}</p><small>{note.recommendation}</small></article>):<p className="admin-empty">A supervisão por regras já está ativa. Recomendações geradas por IA serão exibidas quando a chave OPENAI_API_KEY estiver configurada nos segredos das Edge Functions do Supabase.</p>}
   </div>
   <p className="agent-supervisor-footnote"><CheckCircle2 size={14}/> Correções operacionais seguras e verificações são automáticas. Alterações de código, publicação de estabelecimentos e confirmação de restrições alimentares exigem validação para evitar mudanças ou informações incorretas.</p>
  </>}
 </section>;
}
