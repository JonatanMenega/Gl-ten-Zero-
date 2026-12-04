import { useCallback, useEffect, useState } from "react";
import { Check, Clock3, Image as ImageIcon, ShieldCheck, X } from "lucide-react";
import { supabase } from "../lib/supabase";
import "./admin.css";

type QueueItem = {
  submission_id: string;
  barcode: string;
  product_name: string;
  brand: string | null;
  quantity: string | null;
  ingredients_text: string | null;
  allergen_text: string | null;
  gluten_claim: string;
  photo_urls: string[] | null;
  submitted_at: string;
  product_status: "pending" | "approved" | "rejected";
  price_id: string | null;
  price: number | string | null;
  store_name: string | null;
  store_address: string | null;
  city: string | null;
  state: string | null;
  observed_at: string | null;
  price_status: string | null;
  photoUrl?: string;
};

type ExperienceRow = { id:string; establishment_name:string|null; city:string|null; state:string|null; caption:string; photo_urls:string[]; created_at:string; photos:string[] };

type Props = { onAdminChange: (value: boolean) => void };

export default function AdminPage({ onAdminChange }: Props) {
  const [allowed, setAllowed] = useState(false);
  const [checked, setChecked] = useState(false);
  const [rows, setRows] = useState<QueueItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyKey, setBusyKey] = useState("");
  const [message, setMessage] = useState("");
  const [experienceRows, setExperienceRows] = useState<ExperienceRow[]>([]);

  const loadQueue = useCallback(async () => {
    const client = supabase;
    if (!client) return;
    setLoading(true);
    const { data, error } = await client.rpc("get_moderation_queue");
    if (error) {
      setMessage(error.message);
      setRows([]);
      setLoading(false);
      return;
    }
    const base = (data ?? []) as QueueItem[];
    const hydrated = await Promise.all(base.map(async (item) => {
      const path = item.photo_urls?.[0];
      if (!path) return item;
      const { data: signed } = await client.storage.from("community-products").createSignedUrl(path, 900);
      return { ...item, photoUrl: signed?.signedUrl };
    }));
    setRows(hydrated);
    const { data: experienceData, error: experienceError } = await client.from("community_posts")
      .select("id,establishment_name,city,state,caption,photo_urls,created_at")
      .eq("moderation_status","pending").order("created_at",{ascending:false}).limit(50);
    if (!experienceError) {
      setExperienceRows((experienceData || []).map((post:any) => ({
        ...post,
        photos: (post.photo_urls || []).map((path:string) => client.storage.from("community-experiences").getPublicUrl(path).data.publicUrl)
      })) as ExperienceRow[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    async function checkAdmin() {
      if (!supabase) {
        if (active) { setChecked(true); onAdminChange(false); }
        return;
      }
      const { data, error } = await supabase.rpc("is_app_admin");
      const isAdmin = !error && data === true;
      if (active) {
        setAllowed(isAdmin);
        setChecked(true);
        onAdminChange(isAdmin);
        if (isAdmin) void loadQueue();
      }
    }
    void checkAdmin();
    return () => { active = false; };
  }, [loadQueue, onAdminChange]);

  async function moderateProduct(id: string, decision: "approved" | "rejected") {
    if (!supabase) return;
    setBusyKey(id);
    setMessage("");
    const { error } = await supabase.rpc("moderate_community_product", {
      p_submission_id: id,
      p_decision: decision,
    });
    setBusyKey("");
    if (error) { setMessage(error.message); return; }
    setMessage(decision === "approved" ? "Produto aprovado." : "Produto rejeitado.");
    await loadQueue();
  }

  async function moderatePrice(id: string, decision: "verified" | "rejected") {
    if (!supabase) return;
    setBusyKey(id);
    setMessage("");
    const { error } = await supabase.rpc("moderate_community_price", {
      p_price_id: id,
      p_decision: decision,
    });
    setBusyKey("");
    if (error) { setMessage(error.message); return; }
    setMessage(decision === "verified" ? "Preço verificado." : "Preço rejeitado.");
    await loadQueue();
  }

  async function moderateExperience(id:string, decision:"approved"|"rejected") {
    if (!supabase) return;
    setBusyKey(id);
    setMessage("");
    const { error } = await supabase.rpc("moderate_community_post", { p_post_id:id, p_decision:decision });
    setBusyKey("");
    if (error) { setMessage(error.message); return; }
    setMessage(decision === "approved" ? "Experiência publicada no mural." : "Experiência rejeitada.");
    await loadQueue();
  }

  if (!checked || !allowed) return null;

  const grouped = Array.from(new Map(rows.map(row => [row.submission_id, row])).values());

  return (
    <section className="admin-page" id="admin">
      <div className="admin-heading">
        <div>
          <span className="section-kicker">CONTROLE INTERNO</span>
          <h2><ShieldCheck size={23}/> Moderação da comunidade</h2>
          <p>Revise os dados enviados antes de disponibilizá-los para outras pessoas.</p>
        </div>
        <button className="admin-refresh" type="button" onClick={() => void loadQueue()} disabled={loading}>
          <Clock3 size={16}/> {loading ? "Atualizando…" : "Atualizar fila"}
        </button>
      </div>
      {message && <p className="admin-message" role="status">{message}</p>}
      {loading && <p className="admin-empty">Carregando contribuições…</p>}
      {!loading && grouped.length === 0 && <div className="admin-empty">Nenhuma contribuição pendente. A fila está em dia.</div>}
      <div className="admin-list">
        {grouped.map(item => {
          const related = rows.filter(row => row.submission_id === item.submission_id && row.price_id);
          return (
            <article className="admin-card" key={item.submission_id}>
              <div className="admin-card-top">
                <div>
                  <span className="admin-status">{item.product_status === "pending" ? "Produto aguardando revisão" : "Produto aprovado · preço pendente"}</span>
                  <h3>{item.product_name}</h3>
                  <p>{item.brand || "Marca não informada"} · {item.quantity || "Quantidade não informada"} · EAN {item.barcode}</p>
                </div>
                {item.photoUrl ? <a href={item.photoUrl} target="_blank" rel="noreferrer"><img className="admin-photo" src={item.photoUrl} alt={"Rótulo de " + item.product_name}/></a> : <div className="admin-no-photo"><ImageIcon size={22}/><span>Sem foto</span></div>}
              </div>
              <div className="admin-facts">
                <div><b>Informação de glúten enviada</b><span>{item.gluten_claim === "label_says_gluten_free" ? "Rótulo diz NÃO CONTÉM GLÚTEN" : item.gluten_claim === "contains_gluten" ? "Contém glúten" : item.gluten_claim === "may_contain" ? "Pode conter / traços" : "Desconhecida"}</span></div>
                <div><b>Ingredientes</b><span>{item.ingredients_text || "Não informados"}</span></div>
                <div><b>Alérgenos</b><span>{item.allergen_text || "Não informados"}</span></div>
              </div>
              {item.product_status === "pending" && <div className="admin-actions">
                <button type="button" className="admin-approve" disabled={busyKey === item.submission_id} onClick={() => void moderateProduct(item.submission_id, "approved")}><Check size={16}/> Aprovar produto</button>
                <button type="button" className="admin-reject" disabled={busyKey === item.submission_id} onClick={() => void moderateProduct(item.submission_id, "rejected")}><X size={16}/> Rejeitar produto</button>
              </div>}
              {related.map(price => <div className="admin-price" key={price.price_id}>
                <div><b>Preço informado: {Number(price.price).toLocaleString("pt-BR", {style:"currency",currency:"BRL"})}</b><span>{price.store_name} · {price.city}/{price.state}{price.store_address ? " · " + price.store_address : ""}</span><small>Observado em {price.observed_at ? new Date(price.observed_at).toLocaleDateString("pt-BR") : "data não informada"}</small></div>
                {item.product_status === "approved" && price.price_id && <div className="admin-actions">
                  <button type="button" className="admin-approve" disabled={busyKey === price.price_id} onClick={() => void moderatePrice(price.price_id!, "verified")}><Check size={15}/> Verificar preço</button>
                  <button type="button" className="admin-reject" disabled={busyKey === price.price_id} onClick={() => void moderatePrice(price.price_id!, "rejected")}><X size={15}/> Rejeitar preço</button>
                </div>}
                {item.product_status === "pending" && <small>O preço só poderá ser analisado depois da aprovação do produto.</small>}
              </div>)}
            </article>
          );
        })}
      </div>
      <div className="admin-experiences">
        <div className="admin-heading"><div><h2><ImageIcon size={21}/> Experiências com fotos</h2><p>Revise relatos e imagens antes de publicar no mural da comunidade.</p></div><span>{experienceRows.length} pendentes</span></div>
        {experienceRows.length===0 && <div className="admin-empty">Nenhuma experiência aguardando revisão.</div>}
        {experienceRows.map(post=><article className="admin-card" key={post.id}>
          <div className="admin-card-top"><div><span className="admin-status">Experiência aguardando revisão</span><h3>{post.establishment_name||"Local não informado"}</h3><p>{post.city?post.city+"/"+post.state:"Sem localização"} · {new Date(post.created_at).toLocaleDateString("pt-BR")}</p></div></div>
          <div className="admin-experience-photos">{post.photos.map((url,index)=><a href={url} target="_blank" rel="noreferrer" key={url}><img src={url} alt={"Foto enviada "+(index+1)}/></a>)}</div>
          <p className="admin-experience-caption">{post.caption}</p>
          <div className="admin-actions">
            <button type="button" className="admin-approve" disabled={busyKey===post.id} onClick={()=>void moderateExperience(post.id,"approved")}><Check size={16}/> Publicar</button>
            <button type="button" className="admin-reject" disabled={busyKey===post.id} onClick={()=>void moderateExperience(post.id,"rejected")}><X size={16}/> Rejeitar</button>
          </div>
        </article>)}
      </div>
    </section>
  );
}
