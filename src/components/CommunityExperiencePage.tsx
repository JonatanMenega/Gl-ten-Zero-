import { useEffect, useMemo, useState } from "react";
import { Camera, ImagePlus, MapPin, Send, Store, RefreshCw, ExternalLink } from "lucide-react";
import { supabase } from "../lib/supabase";

type Place = { id:string; name:string; city:string; state:string; establishment_type:string };
type Post = { id:string; user_id:string; establishment_id:string|null; establishment_name:string|null; city:string|null; state:string|null; caption:string; photo_urls:string[]; visit_date:string|null; moderation_status:string; created_at:string };
type FeedPost = Post & { photos:string[] };
type FeaturedPlace={name:string;city:string;state:string;address:string;category:string;description:string;mapUrl:string;siteUrl?:string;sourceLabel:string};
const featuredPlaces:FeaturedPlace[]=[
{name:"Sem Restrição Armazém",city:"Cachoeirinha",state:"RS",address:"Rua Amapá, 250 · Vila Ponta Porã",category:"Loja de produtos sem glúten",description:"A loja divulga produtos sem glúten e opções para diferentes restrições alimentares. Consulte marcas e disponibilidade diretamente.",mapUrl:"https://www.google.com/maps/search/?api=1&query="+encodeURIComponent("Sem Restrição Armazém, Rua Amapá 250, Cachoeirinha RS"),siteUrl:"https://semrestricaoarmazem.com.br/",sourceLabel:"Site oficial"},
{name:"Companhia Sem Glúten",city:"Gravataí",state:"RS",address:"Rua Antônio Bom, 246 · Cohab C",category:"Fornecedor de alimentos",description:"Estabelecimento identificado publicamente como fornecedor de alimentos com foco em produtos sem glúten. Consulte catálogo, atendimento e disponibilidade.",mapUrl:"https://www.google.com/maps/search/?api=1&query="+encodeURIComponent("Companhia Sem Glúten, Rua Antônio Bom 246, Gravataí RS"),sourceLabel:"Localização pública"},
{name:"Pólen sem Glúten",city:"Porto Alegre",state:"RS",address:"Rua Peri Melo, 65 · Nonoai",category:"Padaria e confeitaria",description:"Padaria com divulgação pública de produtos sem glúten. Confirme cardápio, ingredientes e cuidados de preparo antes de consumir.",mapUrl:"https://www.google.com/maps/search/?api=1&query="+encodeURIComponent("Pólen sem Glúten, Rua Peri Melo 65, Porto Alegre RS"),sourceLabel:"Localização pública"},
{name:"Senza Pizzeria Zero Glúten",city:"Porto Alegre",state:"RS",address:"Rua Vasco da Gama, 279 · Bom Fim",category:"Pizzaria",description:"Pizzaria que se apresenta publicamente como Zero Glúten. Confirme diretamente as condições atuais de preparo e atendimento.",mapUrl:"https://www.google.com/maps/search/?api=1&query="+encodeURIComponent("Senza Pizzeria Zero Glúten, Rua Vasco da Gama 279, Porto Alegre RS"),sourceLabel:"Localização pública"}
];

export default function CommunityExperiencePage({userId}:{userId:string}) {
  const [places,setPlaces]=useState<Place[]>([]);
  const [posts,setPosts]=useState<FeedPost[]>([]);
  const [placeId,setPlaceId]=useState("");
  const [caption,setCaption]=useState("");
  const [visitDate,setVisitDate]=useState("");
  const [files,setFiles]=useState<File[]>([]);
  const [previews,setPreviews]=useState<string[]>([]);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");

  useEffect(()=>{
    const urls=files.map(file=>URL.createObjectURL(file));
    setPreviews(urls);
    return()=>urls.forEach(url=>URL.revokeObjectURL(url));
  },[files]);

  async function load(){
    if(!supabase){setError("Conexão com o banco indisponível.");setLoading(false);return;}
    setLoading(true);setError("");
    const [placeResult,postResult]=await Promise.all([
      supabase.from("establishments").select("id,name,city,state,establishment_type").eq("is_published",true).order("name"),
      supabase.from("community_posts").select("id,user_id,establishment_id,establishment_name,city,state,caption,photo_urls,visit_date,moderation_status,created_at").order("created_at",{ascending:false}).limit(60)
    ]);
    if(placeResult.error)setError("Não foi possível carregar os estabelecimentos.");
    else setPlaces((placeResult.data||[]) as Place[]);
    if(postResult.error)setError("Não foi possível carregar o mural de experiências.");
    else {
      const rows=(postResult.data||[]) as Post[];
      const mapped=rows.map(row=>({...row,photos:(row.photo_urls||[]).map(path=>supabase!.storage.from("community-experiences").getPublicUrl(path).data.publicUrl)}));
      setPosts(mapped);
    }
    setLoading(false);
  }
  useEffect(()=>{void load();},[]);

  const selectedPlace=useMemo(()=>places.find(place=>place.id===placeId),[places,placeId]);
  const visiblePosts=posts.filter(post=>post.moderation_status==="approved"||post.user_id===userId);

  async function submit(){
    if(userId.startsWith("visitor-")){setMessage("Você pode preencher o relato como visitante. Para publicar e acompanhar a moderação, entre ou crie uma conta.");return;}
    if(!supabase){setError("Banco de dados indisponível.");return;}
    if(!caption.trim()){setError("Escreva um relato curto sobre sua experiência.");return;}
    if(files.length<1||files.length>5){setError("Adicione de 1 a 5 fotos da experiência.");return;}
    const allowed=["image/jpeg","image/png","image/webp"];
    if(files.some(file=>!allowed.includes(file.type))){setError("Use fotos JPG, PNG ou WEBP.");return;}
    if(files.some(file=>file.size>10*1024*1024)){setError("Cada foto deve ter no máximo 10 MB.");return;}
    setBusy(true);setError("");setMessage("");
    const uploaded:string[]=[];
    try{
      for(const file of files){
        const ext=file.type==="image/png"?"png":file.type==="image/webp"?"webp":"jpg";
        const path=userId+"/"+crypto.randomUUID()+"."+ext;
        const {error:uploadError}=await supabase.storage.from("community-experiences").upload(path,file,{contentType:file.type,upsert:false});
        if(uploadError)throw uploadError;
        uploaded.push(path);
      }
      const {error:insertError}=await supabase.from("community_posts").insert({
        user_id:userId,
        establishment_id:selectedPlace?.id||null,
        establishment_name:selectedPlace?.name||null,
        city:selectedPlace?.city||null,
        state:selectedPlace?.state||null,
        caption:caption.trim(),
        photo_urls:uploaded,
        visit_date:visitDate||null,
        moderation_status:"pending"
      });
      if(insertError)throw insertError;
      setCaption("");setVisitDate("");setFiles([]);setPlaceId("");
      setMessage("Experiência enviada! Ela ficará visível publicamente após a moderação.");
      await load();
    }catch(e){
      setError(e instanceof Error?e.message:"Não foi possível publicar sua experiência.");
    }finally{setBusy(false);}
  }

  return <section className="experience-page" id="experiencias">
    <div className="experience-hero">
      <div className="experience-hero-icon"><Camera size={23}/></div>
      <span className="section-kicker">FOTOS E RELATOS DA COMUNIDADE</span>
      <h2>Experiências reais, compartilhadas</h2>
      <p>Veja pratos, visitas e relatos de outras pessoas. Compartilhe sua experiência para ajudar a comunidade a escolher onde ir.</p>
    </div>
    <div className="experience-layout">
      <div className="experience-compose">
        <h3><ImagePlus size={19}/> Compartilhe sua experiência</h3>
        <label className="experience-field">Estabelecimento visitado
          <select value={placeId} onChange={event=>setPlaceId(event.target.value)}>
            <option value="">Não quero associar a um local</option>
            {places.map(place=><option key={place.id} value={place.id}>{place.name} · {place.city}/{place.state}</option>)}
          </select>
        </label>
        <label className="experience-field">Seu relato
          <textarea value={caption} onChange={event=>setCaption(event.target.value)} maxLength={2000} rows={4} placeholder="Como foi sua experiência? Conte sobre o prato, atendimento e opções disponíveis..."/>
        </label>
        <label className="experience-field">Data da visita
          <input type="date" value={visitDate} onChange={event=>setVisitDate(event.target.value)} max={new Date().toISOString().slice(0,10)}/>
        </label>
        <label className="experience-upload"><ImagePlus size={20}/><span>Adicionar fotos (1 a 5, até 10 MB cada)</span><input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={event=>setFiles(Array.from(event.target.files||[]).slice(0,5))}/></label>
        {previews.length>0&&<div className="experience-preview">{previews.map((url,index)=><img key={url} src={url} alt={"Prévia da foto "+(index+1)}/>)}</div>}
        {error&&<p className="experience-error" role="alert">{error}</p>}
        {message&&<p className="experience-message" role="status">{message} {userId.startsWith("visitor-")&&<a href="/?login=1">Entrar ou criar conta</a>}</p>}
        <button className="experience-submit" type="button" disabled={busy} onClick={()=>void submit()}>{busy?"Enviando fotos…":<><Send size={16}/> Publicar experiência</>}</button>
        <p className="experience-note">As publicações passam por moderação antes de aparecer no mural. Não inclua rostos de outras pessoas sem autorização, dados pessoais ou informações privadas. Relatos sobre segurança alimentar são experiências individuais, não garantias de ausência de contaminação cruzada.</p>
      </div>
      <div className="experience-feed">
        <div className="experience-feed-heading"><div><h3><Store size={19}/> Mural da comunidade</h3><p>Fotos e experiências compartilhadas</p></div><button type="button" onClick={()=>void load()} aria-label="Atualizar mural"><RefreshCw size={16}/></button></div>
        {loading&&<p className="experience-empty">Carregando experiências…</p>}
        {!loading&&visiblePosts.length===0&&<p className="experience-empty">Ainda não há relatos de usuários publicados. Enquanto isso, conheça estes estabelecimentos reais encontrados em fontes públicas.</p>}
        {visiblePosts.map(post=><article className="experience-post" key={post.id}>
          <div className="experience-post-meta"><strong>{post.establishment_name||"Experiência da comunidade"}</strong><span>{post.city?<><MapPin size={13}/>{post.city}/{post.state}</>: "Local não informado"}</span></div>
          <div className="experience-post-photos">{post.photos.map((url,index)=><img key={url} src={url} alt={"Foto compartilhada "+(index+1)} loading="lazy"/>)}</div>
          <p>{post.caption}</p>
          <small>{post.visit_date?"Visita em "+new Date(post.visit_date+"T12:00:00").toLocaleDateString("pt-BR")+" · ":""}Publicado em {new Date(post.created_at).toLocaleDateString("pt-BR")}{post.moderation_status==="pending"?" · Aguardando moderação":""}</small>
        </article>)}
        <section className="experience-featured" aria-label="Estabelecimentos reais com informações públicas">
          <div className="experience-featured-heading"><span className="section-kicker">GUIA DA COMUNIDADE</span><h3>Estabelecimentos reais para conhecer</h3><p>Exemplos incluídos com base em informações públicas — não são avaliações nem relatos de visitas de usuários do Glúten Zero.</p></div>
          <div className="experience-featured-grid">{featuredPlaces.map(place=><article className="experience-featured-card" key={place.name}>
            <div className="experience-featured-card-top"><span>{place.category}</span><small>{place.city}/{place.state}</small></div>
            <h4>{place.name}</h4><p className="experience-featured-address"><MapPin size={13}/>{place.address} · {place.city}</p><p className="experience-featured-description">{place.description}</p>
            <div className="experience-featured-links"><a href={place.mapUrl} target="_blank" rel="noreferrer"><MapPin size={14}/> Ver no mapa <ExternalLink size={12}/></a>{place.siteUrl&&<a href={place.siteUrl} target="_blank" rel="noreferrer">Site oficial <ExternalLink size={12}/></a>}</div>
            <small className="experience-featured-source">Fonte: {place.sourceLabel}. Confirme informações diretamente com o local.</small>
          </article>)}</div>
        </section>
      </div>
    </div>
  </section>;
}
