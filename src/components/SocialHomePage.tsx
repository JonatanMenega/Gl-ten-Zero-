import { useEffect, useState } from "react";
import { ArrowRight, Camera, ChevronRight, MapPin, MessageCircle, RefreshCw, Share2, ShoppingBasket, Utensils, ScanBarcode } from "lucide-react";
import { supabase } from "../lib/supabase";

type Place={id:string;name:string;city:string|null;state:string|null;establishment_type:string|null;image_url:string|null;gluten_category:string|null};
type Product={id:string;name:string;brand:string|null;image_url:string|null;gluten_evidence:string|null};
type Post={id:string;establishment_name:string|null;city:string|null;state:string|null;caption:string;photo_urls:string[];created_at:string;photos:string[]};

const promoVideoUrl="https://videomagic-chatgpt-mcp-prod-yb5lljjcna-uc.a.run.app";

const promos=[
 {tag:"DESCUBRA",title:"Um mundo de opções sem glúten",text:"Explore produtos, lugares e experiências compartilhadas pela comunidade.",image:"https://images.unsplash.com/photo-1490645935967-10de6ba17061?auto=format&fit=crop&w=1400&q=85",href:"#onde-encontrar",cta:"Explorar lugares"},
 {tag:"NA SUA REGIÃO",title:"Encontre onde comprar e comer",text:"Conheça estabelecimentos, consulte informações públicas e trace sua rota.",image:"https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=1400&q=85",href:"#onde-encontrar",cta:"Ver estabelecimentos"},
 {tag:"COMUNIDADE",title:"Compartilhe sua experiência",text:"Publique fotos dos pratos e ajude outras pessoas a descobrir novos lugares.",image:"https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=1400&q=85",href:"#experiencias",cta:"Publicar experiência"}
];

export default function SocialHomePage({isAdmin=false}:{isAdmin?:boolean}){
 const [places,setPlaces]=useState<Place[]>([]);
 const [products,setProducts]=useState<Product[]>([]);
 const [posts,setPosts]=useState<Post[]>([]);
 const [slide,setSlide]=useState(0);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");
 const [shareChooser,setShareChooser]=useState(false);
 async function load(){
  if(!supabase){setError("Não foi possível conectar ao catálogo.");setLoading(false);return;}
  setLoading(true);setError("");
  const [placeResult,productResult,postResult]=await Promise.all([
   supabase.from("establishments").select("id,name,city,state,establishment_type,image_url,gluten_category").eq("is_published",true).not("image_url","is",null).order("name").limit(12),
   supabase.from("products").select("id,name,brand,image_url,gluten_evidence").not("image_url","is",null).order("name").limit(8),
   supabase.from("community_posts").select("id,establishment_name,city,state,caption,photo_urls,created_at").eq("moderation_status","approved").order("created_at",{ascending:false}).limit(12)
  ]);
  if(placeResult.error||productResult.error||postResult.error)setError("Algumas áreas do mural não puderam ser atualizadas. Tente novamente.");
  setPlaces((placeResult.data||[]) as Place[]);
  setProducts((productResult.data||[]) as Product[]);
  const rows=(postResult.data||[]) as Omit<Post,"photos">[];
  setPosts(rows.map(row=>({...row,photos:(row.photo_urls||[]).map(path=>supabase!.storage.from("community-experiences").getPublicUrl(path).data.publicUrl)})));
  setLoading(false);
 }
 useEffect(()=>{void load();},[]);
 useEffect(()=>{const timer=window.setInterval(()=>setSlide(s=>(s+1)%promos.length),6500);return()=>window.clearInterval(timer);},[]);
 const active=promos[slide];
 async function share(format:"image"|"video"){
  const appUrl=window.location.origin+"/";
  const isVideo=format==="video";
  const shareUrl=isVideo?promoVideoUrl:appUrl;
  const title=isVideo?"Vídeo Glúten Zero":"Conheça o Glúten Zero";
  const text=isVideo
   ? "Assista à apresentação do Glúten Zero: "+shareUrl+"\n\nAcesse o aplicativo: "+appUrl
   : "Conheça o Glúten Zero! Encontre produtos, estabelecimentos, receitas e experiências sem glúten. Acesse: "+appUrl;
  try{
   if(navigator.share) await navigator.share({title,text,url:shareUrl});
   else { await navigator.clipboard.writeText(text); setError(isVideo?"Links do vídeo e do aplicativo copiados.":"Link do aplicativo copiado. Cole a mensagem na rede social desejada."); }
   setShareChooser(false);
  }catch(e){
   if(e instanceof Error&&e.name!=="AbortError"){
    try{await navigator.clipboard.writeText(text);setError("Link copiado. Cole a mensagem na rede social desejada.");}
    catch{setError("Não foi possível compartilhar nem copiar o link. Tente novamente.");}
   }
  }
 }
 return <section className="social-home">
  <div className="social-stories" aria-label="Acesso rápido às áreas do Glúten Zero">
   <a className="story-create" href="#experiencias"><span className="story-plus"><Camera size={22}/></span><strong>Compartilhar</strong><small>Sua experiência</small></a>
   <a href="#contribuicoes" className="story-circle story-orange"><span><ScanBarcode size={24}/></span><strong>Escanear</strong><small>e contribuir</small></a>
   <a href="#produtos" className="story-circle story-orange"><span><ShoppingBasket size={24}/></span><strong>Produtos</strong><small>e ofertas</small></a>
   <a href="#onde-encontrar" className="story-circle story-blue"><span><MapPin size={24}/></span><strong>Restaurantes</strong><small>e mercados</small></a>
   <a href="#receitas" className="story-circle story-yellow"><span><Utensils size={24}/></span><strong>Receitas</strong><small>sem glúten</small></a>
   <a href="#experiencias" className="story-circle story-purple"><span><Camera size={24}/></span><strong>Comunidade</strong><small>e fotos</small></a>
  </div>
  <section className="social-promo" aria-label="Destaques Glúten Zero">
   <img src={active.image} alt="Comida fresca e opções de alimentação" />
   <div className="social-promo-shade"/>
   <div className="social-promo-copy"><span>{active.tag}</span><h1>{active.title}</h1><p>{active.text}</p><a href={active.href}>{active.cta}<ArrowRight size={17}/></a></div>
   <div className="social-promo-controls"><button type="button" onClick={()=>setSlide(s=>(s+promos.length-1)%promos.length)} aria-label="Destaque anterior">‹</button><div>{promos.map((item,i)=><button key={item.tag} type="button" className={i===slide?"active":""} onClick={()=>setSlide(i)} aria-label={"Ver destaque "+(i+1)}/>)}</div><button type="button" onClick={()=>setSlide(s=>(s+1)%promos.length)} aria-label="Próximo destaque">›</button></div>
  </section>
  <a className="barcode-contribution-highlight" href="#contribuicoes"><span className="barcode-highlight-icon"><ScanBarcode size={30}/></span><span className="barcode-highlight-copy"><strong>Escaneie. Contribua. Ajude milhares de pessoas.</strong><small>Aponte a câmera para o código de barras. O Glúten Zero busca os dados do produto e preenche o cadastro para você completar e enviar à comunidade.</small></span><span className="barcode-highlight-action">Escanear agora <ArrowRight size={17}/></span></a>
  <div className="social-welcome"><div><span className="section-kicker">BEM-VINDO À COMUNIDADE</span><h2>Descubra. Compartilhe. Escolha melhor.</h2><p>Informação, lugares e experiências para apoiar suas escolhas sem glúten.</p></div><button type="button" onClick={()=>setShareChooser(true)}><Share2 size={17}/> Compartilhar app</button></div>
  {places.length>0&&<section className="social-section"><div className="social-section-heading"><div><span className="section-kicker">PERTO DE VOCÊ</span><h2>Estabelecimentos em destaque</h2></div><a href="#onde-encontrar">Ver todos <ChevronRight size={16}/></a></div><div className="social-place-grid">{places.slice(0,4).map(place=><a href="#onde-encontrar" className="social-place-card" key={place.id}><img src={place.image_url||""} alt={place.name} loading="lazy"/><div><strong>{place.name}</strong><span><MapPin size={13}/>{place.city||"Localização não informada"}{place.state?"/"+place.state:""}</span></div></a>)}</div></section>}
  <section className="social-section"><div className="social-section-heading"><div><span className="section-kicker">ESCOLHAS COM MAIS INFORMAÇÃO</span><h2>Produtos para descobrir</h2></div><a href="#produtos">Ver catálogo <ChevronRight size={16}/></a></div>
   {products.length>0?<div className="social-product-row">{products.slice(0,6).map(product=><a href="#produtos" className="social-product-card" key={product.id}><img src={product.image_url||""} alt={product.name} loading="lazy"/><strong>{product.name}</strong><small>{product.brand||"Marca não informada"}</small></a>)}</div>:<p className="social-empty">As imagens dos produtos serão exibidas aqui quando estiverem disponíveis no catálogo.</p>}
  </section>
  <section className="social-section social-feed-section"><div className="social-section-heading"><div><span className="section-kicker">HISTÓRIAS DA COMUNIDADE</span><h2>Experiências compartilhadas</h2></div><a href="#experiencias">Abrir mural <ChevronRight size={16}/></a></div>
   {loading&&<p className="social-empty">Carregando novidades…</p>}
   {!loading&&posts.length===0&&<div className="social-empty-card"><Camera size={26}/><strong>O mural está pronto para receber sua primeira história.</strong><span>Compartilhe uma foto do prato ou do estabelecimento que visitou.</span><a href="#experiencias">Publicar experiência <ArrowRight size={16}/></a></div>}
   {posts.map(post=><article className="social-post" key={post.id}><div className="social-post-header"><div className="social-avatar">GZ</div><div><strong>Comunidade Glúten Zero</strong><span>{post.establishment_name||"Experiência compartilhada"} · {post.city?post.city+"/"+post.state:"Local não informado"}</span></div><small>{new Date(post.created_at).toLocaleDateString("pt-BR")}</small></div><p>{post.caption}</p>{post.photos.length>0&&<div className={post.photos.length===1?"social-post-photos single":"social-post-photos"}>{post.photos.slice(0,5).map((url,i)=><img key={url} src={url} alt={"Foto da experiência "+(i+1)} loading="lazy"/>)}</div>}<div className="social-post-footer"><span><Camera size={15}/> Experiência da comunidade</span><a href="#experiencias"><MessageCircle size={15}/> Ver mural</a></div></article>)}
  </section>
  {shareChooser&&<div className="share-choice-backdrop" role="presentation" onClick={()=>setShareChooser(false)}><section className="share-choice-modal" role="dialog" aria-modal="true" aria-labelledby="share-choice-title" onClick={event=>event.stopPropagation()}><button className="share-choice-close" type="button" onClick={()=>setShareChooser(false)} aria-label="Fechar">×</button><span className="section-kicker">DIVULGUE O APLICATIVO</span><h2 id="share-choice-title">Como deseja compartilhar?</h2><p>Compartilhe o aplicativo com a arte oficial da comunidade. O link clicável acompanha a mensagem.</p><div className="share-card-preview"><img src="/gluten-zero-social-card-2026-12-v4.png" alt="Arte oficial de compartilhamento Glúten Zero, com logotipo verde e amarelo" /><div><strong>Glúten Zero</strong><span>Encontre produtos, lugares e experiências sem glúten.</span><small>gl-ten-zero.vercel.app</small></div></div><div className="share-choice-options"><button type="button" onClick={()=>void share("image")}><span className="share-choice-icon"><Share2 size={24}/></span><strong>Compartilhar aplicativo</strong><small>Enviar apresentação e link clicável do Glúten Zero.</small></button>{isAdmin&&<button type="button" onClick={()=>void share("video")}><span className="share-choice-icon"><Camera size={24}/></span><strong>Compartilhar vídeo</strong><small>Opção exclusiva do administrador para divulgar o vídeo promocional.</small></button>}</div></section></div>}
  {error&&<p className="social-error" role="status">{error}</p>}
  <button type="button" className="social-refresh" onClick={()=>void load()}><RefreshCw size={15}/> Atualizar feed</button>
 </section>;
}
