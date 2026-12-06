import { useEffect, useMemo, useState } from "react";
import { MessageSquareText, Send, Star, Store, Utensils, Package } from "lucide-react";
import { supabase } from "../lib/supabase";

type Product = { id:string; name:string; brand:string|null; image_url:string|null };
type Establishment = { id:string; name:string; address:string; city:string; state:string; establishment_type:string };
type ProductReview = { id:string; product_id:string; rating:number; comment:string|null; moderation_status:string; created_at:string; products?:{name:string;brand:string|null;image_url:string|null}[]|null };
type PlaceReview = { id:string; establishment_name:string; city:string; overall_rating:number; comment:string|null; gluten_safety_category:string; moderation_status:string; created_at:string };

const stars=[1,2,3,4,5];
const safetyOptions=[
 {value:"dedicated_gluten_free",label:"O local declara ser 100% sem glúten"},
 {value:"cross_contact_controls",label:"Relata controles contra contaminação cruzada"},
 {value:"gluten_free_options",label:"Tem algumas opções sem glúten"},
 {value:"unknown",label:"Não consegui confirmar"}
];

export default function ReviewsPage({userId}:{userId:string}){
 const [tab,setTab]=useState<"places"|"products">("places");
 const [places,setPlaces]=useState<Establishment[]>([]);
 const [products,setProducts]=useState<Product[]>([]);
 const [placeReviews,setPlaceReviews]=useState<PlaceReview[]>([]);
 const [productReviews,setProductReviews]=useState<ProductReview[]>([]);
 const [placeId,setPlaceId]=useState("");
 const [productId,setProductId]=useState("");
 const [rating,setRating]=useState(5);
 const [safety,setSafety]=useState("unknown");
 const [crossContact,setCrossContact]=useState("unknown");
 const [comment,setComment]=useState("");
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 const [error,setError]=useState("");

 useEffect(()=>{
  let active=true;
  async function load(){
   if(!supabase){if(active)setError("Conexão com o banco indisponível.");return;}
   const [p,e,pr,er]=await Promise.all([
    supabase.from("products").select("id,name,brand,image_url").not("image_url","is",null).order("name"),
    supabase.from("establishments").select("id,name,address,city,state,establishment_type").eq("is_published",true).order("name"),
    supabase.from("product_reviews").select("id,product_id,rating,comment,moderation_status,created_at,products(name,brand,image_url)").order("created_at",{ascending:false}).limit(40),
    supabase.from("establishment_reviews").select("id,establishment_name,city,overall_rating,comment,gluten_safety_category,moderation_status,created_at").order("created_at",{ascending:false}).limit(40)
   ]);
   if(!active)return;
   if(p.error||e.error||pr.error||er.error){setError("Não foi possível carregar todas as avaliações. Tente atualizar a página.");return;}
   setProducts((p.data||[]) as Product[]);setPlaces((e.data||[]) as Establishment[]);
   setProductReviews((pr.data||[]) as ProductReview[]);setPlaceReviews((er.data||[]) as PlaceReview[]);
  }
  void load();return()=>{active=false};
 },[]);

 const myPlaceReviews=useMemo(()=>placeReviews.filter(r=>r.moderation_status==="pending"),[placeReviews]);
 const myProductReviews=useMemo(()=>productReviews.filter(r=>r.moderation_status==="pending"),[productReviews]);

 async function submit(){
  if(userId.startsWith("visitor-")){setMessage("Você pode preencher a avaliação como visitante. Para enviar e acompanhar a moderação, entre ou crie uma conta.");return;}
  if(!supabase){setError("Banco de dados indisponível.");return;}
  if(tab==="places"&&!placeId){setError("Escolha o estabelecimento que deseja avaliar.");return;}
  if(tab==="products"&&!productId){setError("Escolha o produto que deseja avaliar.");return;}
  setBusy(true);setError("");setMessage("");
  try{
   if(tab==="places"){
    const place=places.find(x=>x.id===placeId);if(!place)throw new Error("Estabelecimento não encontrado.");
    const {error:insertError}=await supabase.from("establishment_reviews").insert({
     establishment_name:place.name,establishment_address:place.address,city:place.city,state:place.state,
     establishment_type:place.establishment_type,user_id:userId,overall_rating:rating,
     gluten_safety_category:safety,cross_contact_experience:crossContact,comment:comment.trim()||null,
     moderation_status:"pending"
    });
    if(insertError)throw insertError;
   }else{
    const {error:insertError}=await supabase.from("product_reviews").insert({
     product_id:productId,user_id:userId,rating,comment:comment.trim()||null,moderation_status:"pending"
    });
    if(insertError)throw insertError;
   }
   setMessage("Avaliação enviada para moderação. Ela será exibida publicamente após aprovação.");
   setComment("");setRating(5);setSafety("unknown");setCrossContact("unknown");
   const [pr,er]=await Promise.all([
    supabase.from("product_reviews").select("id,product_id,rating,comment,moderation_status,created_at,products(name,brand,image_url)").order("created_at",{ascending:false}).limit(40),
    supabase.from("establishment_reviews").select("id,establishment_name,city,overall_rating,comment,gluten_safety_category,moderation_status,created_at").order("created_at",{ascending:false}).limit(40)
   ]);
   if(!pr.error)setProductReviews((pr.data||[]) as ProductReview[]);
   if(!er.error)setPlaceReviews((er.data||[]) as PlaceReview[]);
  }catch(e){setError(e instanceof Error?e.message:"Não foi possível enviar a avaliação.");}
  finally{setBusy(false);}
 }

 return <section className="reviews-page" id="avaliacoes">
  <div className="reviews-hero">
   <div className="reviews-hero-icon"><MessageSquareText size={24}/></div>
   <span className="section-kicker">EXPERIÊNCIAS QUE AJUDAM A COMUNIDADE</span>
   <h2>Avaliações de verdade</h2>
   <p>Compartilhe sua experiência com produtos e estabelecimentos. As avaliações passam por moderação antes de aparecer para todos.</p>
  </div>
  <div className="reviews-tabs">
   <button type="button" className={tab==="places"?"active":""} onClick={()=>setTab("places")}><Store size={17}/> Avaliar estabelecimento</button>
   <button type="button" className={tab==="products"?"active":""} onClick={()=>setTab("products")}><Package size={17}/> Avaliar produto</button>
  </div>
  <div className="reviews-layout">
   <div className="reviews-form">
    <h3>{tab==="places"?"Como foi sua experiência no local?":"O que achou deste produto?"}</h3>
    {tab==="places"?<label>Estabelecimento
     <select value={placeId} onChange={e=>setPlaceId(e.target.value)}>
      <option value="">Selecione um local</option>
      {places.map(p=><option value={p.id} key={p.id}>{p.name} — {p.city}/{p.state}</option>)}
     </select>
    </label>:<label>Produto
     <select value={productId} onChange={e=>setProductId(e.target.value)}>
      <option value="">Selecione um produto com foto</option>
      {products.map(p=><option value={p.id} key={p.id}>{p.name}{p.brand?" — "+p.brand:""}</option>)}
     </select>
    </label>}
    {tab==="products"&&productId&&products.find(p=>p.id===productId)?.image_url&&<img className="review-product-photo" src={products.find(p=>p.id===productId)!.image_url!} alt={"Imagem do produto "+products.find(p=>p.id===productId)!.name}/>} 
    <div className="reviews-rating"><span>Nota geral</span><div role="radiogroup" aria-label="Nota de 1 a 5 estrelas">{stars.map(n=><button key={n} type="button" role="radio" aria-checked={rating===n} aria-label={n+" estrelas"} onClick={()=>setRating(n)} className={n<=rating?"chosen":""}><Star size={25} fill={n<=rating?"currentColor":"none"}/></button>)}</div><strong>{rating}/5</strong></div>
    {tab==="places"&&<>
     <label>Informação sobre opções sem glúten
      <select value={safety} onChange={e=>setSafety(e.target.value)}>{safetyOptions.map(o=><option value={o.value} key={o.value}>{o.label}</option>)}</select>
     </label>
     <label>O que você observou sobre a cozinha?
      <select value={crossContact} onChange={e=>setCrossContact(e.target.value)}>
       <option value="unknown">Não sei / não perguntei</option>
       <option value="reported_controls">O estabelecimento informou medidas de controle</option>
       <option value="shared_kitchen">Observei cozinha ou equipamentos compartilhados</option>
       <option value="not_asked">Não conversei sobre contaminação cruzada</option>
      </select>
     </label>
    </>}
    <label>Comentário (opcional)
     <textarea value={comment} onChange={e=>setComment(e.target.value)} maxLength={tab==="places"?2000:1500} rows={4} placeholder="Conte sua experiência de forma respeitosa e objetiva…"/>
    </label>
    {error&&<p className="reviews-error" role="alert">{error}</p>}
    {message&&<p className="reviews-message" role="status">{message} {userId.startsWith("visitor-")&&<a href="/?login=1">Entrar ou criar conta</a>}</p>}
    <button className="reviews-submit" type="button" disabled={busy} onClick={()=>void submit()}>{busy?"Enviando…":<><Send size={16}/> Enviar para moderação</>}</button>
    <p className="reviews-note">Não publique dados pessoais. Relatos sobre segurança alimentar são experiências individuais e não substituem a confirmação dos procedimentos diretamente com o estabelecimento ou fabricante.</p>
   </div>
   <aside className="reviews-summary">
    <div><strong>{placeReviews.filter(r=>r.moderation_status==="approved").length}</strong><span>Avaliações públicas de locais</span></div>
    <div><strong>{productReviews.filter(r=>r.moderation_status==="approved").length}</strong><span>Avaliações públicas de produtos</span></div>
    <div><strong>{myPlaceReviews.length+myProductReviews.length}</strong><span>Envios aguardando moderação nesta lista</span></div>
   </aside>
  </div>
  <div className="reviews-public">
   <h3><Utensils size={18}/> Avaliações recentes de estabelecimentos</h3>
   {placeReviews.filter(r=>r.moderation_status==="approved").length?placeReviews.filter(r=>r.moderation_status==="approved").map(r=><article key={r.id}><div><strong>{r.establishment_name}</strong><span>{r.city} · {"★".repeat(r.overall_rating)}{"☆".repeat(5-r.overall_rating)}</span></div>{r.comment&&<p>{r.comment}</p>}</article>):<p className="reviews-empty">Ainda não há avaliações públicas de estabelecimentos.</p>}
   <h3><Package size={18}/> Avaliações recentes de produtos</h3>
   {productReviews.filter(r=>r.moderation_status==="approved").length?productReviews.filter(r=>r.moderation_status==="approved").map(r=><article key={r.id}><div><strong>{r.products?.[0]?.name||"Produto"}</strong><span>{"★".repeat(r.rating)}{"☆".repeat(5-r.rating)}</span></div>{r.products?.[0]?.image_url&&<img className="review-public-product-photo" src={r.products[0].image_url} alt={"Foto de "+(r.products[0].name||"produto")}/>}{r.comment&&<p>{r.comment}</p>}</article>):<p className="reviews-empty">Ainda não há avaliações públicas de produtos.</p>}
  </div>
 </section>;
}
