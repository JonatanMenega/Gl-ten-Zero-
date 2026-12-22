import { useEffect, useState } from "react";
import { ArrowRight, Camera, ChevronRight, MapPin, MessageCircle, RefreshCw, Share2, ShoppingBasket, Utensils, ScanBarcode, Users, Star, ChefHat } from "lucide-react";
import { supabase } from "../lib/supabase";

type Place={id:string;name:string;city:string|null;state:string|null;establishment_type:string|null;image_url:string|null;gluten_category:string|null};
type Product={id:string;name:string;brand:string|null;image_url:string|null;gluten_evidence:string|null};
type Post={id:string;establishment_name:string|null;city:string|null;state:string|null;caption:string;photo_urls:string[];created_at:string;photos:string[]};
const promoVideoUrl="https://videomagic-chatgpt-mcp-prod-yb5lljjcna-uc.a.run.app";

export default function SocialHomePage({isAdmin=false}:{isAdmin?:boolean}){
 const [places,setPlaces]=useState<Place[]>([]);
 const [products,setProducts]=useState<Product[]>([]);
 const [posts,setPosts]=useState<Post[]>([]);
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
 async function share(format:"image"|"video"){
  const appUrl=window.location.origin+"/";
  const isVideo=format==="video";
  const shareUrl=isVideo?promoVideoUrl:appUrl;
  const title=isVideo?"Vídeo GlútenLac":"Conheça o GlútenLac";
  const text=isVideo?"Assista à apresentação do GlútenLac: "+shareUrl+"\n\nAcesse o aplicativo: "+appUrl:"Conheça o GlútenLac! Encontre produtos, estabelecimentos, receitas e experiências sem glúten e sem lactose. Acesse: "+appUrl;
  try{
   if(navigator.share){
    if(!isVideo){
     const bannerResponse=await fetch("/glutenlac-social-card.svg?v=1");
     if(!bannerResponse.ok)throw new Error("Não foi possível carregar o banner de compartilhamento.");
     const bannerBlob=await bannerResponse.blob();
     const bannerFile=new File([bannerBlob],"glutenlac-banner.svg",{type:bannerBlob.type||"image/png"});
     const shareData={files:[bannerFile],title,text,url:appUrl};
     if(navigator.canShare?.({files:[bannerFile]}))await navigator.share(shareData);
     else await navigator.share({title,text,url:appUrl});
    }else await navigator.share({title,text,url:shareUrl});
   }else{
    await navigator.clipboard.writeText(text);
    setError(isVideo?"Links do vídeo e do aplicativo copiados.":"Link do aplicativo copiado. Seu navegador não permite anexar o banner automaticamente.");
   }
   setShareChooser(false);
  }
  catch(e){
   if(e instanceof Error&&e.name!=="AbortError"){
    try{await navigator.clipboard.writeText(text);setError("Não foi possível anexar o banner automaticamente. O link do aplicativo foi copiado.");}
    catch{setError("Não foi possível compartilhar nem copiar o link. Tente novamente.");}
   }
  }
 }
 return <section className="social-home">
  <section className="gz-reference-hero" aria-label="Encontre seu mundo sem glúten e sem lactose">
   <div className="gz-hero-brand"><img src="/brand-logo.svg" alt="GlútenLac"/><p>Sem glúten. Sem lactose. Mais possibilidades.</p></div>
   <div className="gz-hero-message"><span>ENCONTRE SEU</span><h1>MUNDO</h1><strong>SEM GLÚTEN E SEM LACTOSE</strong><i aria-hidden="true"/></div>
   <div className="gz-hero-food" role="img" aria-label="Pães, massas, frutas e alimentos sem glúten"/>
   <div className="gz-hero-actions">
    <a className="gz-action-products" href="#produtos"><ShoppingBasket/><span><b>Produtos</b><small>Compare preços e ofertas</small></span></a>
    <a className="gz-action-places" href="#onde-encontrar"><MapPin/><span><b>Restaurantes</b><small>Descubra onde comer</small></span></a>
    <a className="gz-action-recipes" href="#receitas"><ChefHat/><span><b>Receitas</b><small>Inspire-se na cozinha</small></span></a>
    <a className="gz-action-community" href="#experiencias"><Users/><span><b>Comunidade</b><small>Compartilhe experiências</small></span></a>
   </div>
   <div className="gz-phone" aria-label="Prévia do aplicativo GlútenLac">
    <div className="gz-phone-notch"/>
    <div className="gz-phone-head"><img src="/brand-logo.svg" alt="GlútenLac"/><span>☰</span></div>
    <a className="gz-phone-search" href="#produtos">⌕　Buscar produtos, restaurantes...</a>
    <div className="gz-phone-tiles">
     <a href="#produtos" className="orange"><ShoppingBasket/><small>Produtos<br/>Ofertas</small></a>
     <a href="#onde-encontrar" className="blue"><MapPin/><small>Onde<br/>Encontrar</small></a>
     <a href="#onde-encontrar" className="red"><Utensils/><small>Restaurantes</small></a>
     <a href="#receitas" className="purple"><ChefHat/><small>Receitas</small></a>
     <a href="#experiencias" className="green"><Users/><small>Comunidade</small></a>
     <a href="#avaliacoes" className="cyan"><Star/><small>Avaliações</small></a>
    </div>
    <a href="#onde-encontrar" className="gz-phone-place"><img src={places[0]?.image_url||"https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=500&q=80"} alt="Restaurante em destaque"/><b>Restaurantes perto de você</b><small>Descubra opções na sua região</small></a>
    <div className="gz-phone-foods"><img src="https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=180&q=75" alt="Prato colorido"/><img src="https://images.unsplash.com/photo-1574894709920-11b28e7367e3?auto=format&fit=crop&w=180&q=75" alt="Massa"/><img src="https://images.unsplash.com/photo-1488477181946-6428a0291777?auto=format&fit=crop&w=180&q=75" alt="Sobremesa"/></div>
   </div>
   <div className="gz-hero-bottom">Descubra o <b>GlútenLac</b></div>
  </section>
  <a className="barcode-contribution-highlight" href="#contribuicoes"><span className="barcode-highlight-icon"><ScanBarcode size={30}/></span><span className="barcode-highlight-copy"><strong>Escaneie. Contribua. Ajude milhares de pessoas.</strong><small>Aponte a câmera para o código de barras. O GlútenLac busca os dados do produto e preenche o cadastro para você completar e enviar à comunidade.</small></span><span className="barcode-highlight-action">Escanear agora <ArrowRight size={17}/></span></a>
  <div className="social-welcome"><div><span className="section-kicker">BEM-VINDO À COMUNIDADE</span><h2>Descubra. Compartilhe. Escolha melhor.</h2><p>Informação, lugares e experiências para apoiar suas escolhas sem glúten e sem lactose.</p></div><button type="button" onClick={()=>setShareChooser(true)}><Share2 size={17}/> Compartilhar app</button></div>
  {places.length>0&&<section className="social-section"><div className="social-section-heading"><div><span className="section-kicker">PERTO DE VOCÊ</span><h2>Estabelecimentos em destaque</h2></div><a href="#onde-encontrar">Ver todos <ChevronRight size={16}/></a></div><div className="social-place-grid">{places.slice(0,4).map(place=><a href="#onde-encontrar" className="social-place-card" key={place.id}><img src={place.image_url||""} alt={place.name} loading="lazy"/><div><strong>{place.name}</strong><span><MapPin size={13}/>{place.city||"Localização não informada"}{place.state?"/"+place.state:""}</span></div></a>)}</div></section>}
  <section className="social-section"><div className="social-section-heading"><div><span className="section-kicker">ESCOLHAS COM MAIS INFORMAÇÃO</span><h2>Produtos para descobrir</h2></div><a href="#produtos">Ver catálogo <ChevronRight size={16}/></a></div>{products.length>0?<div className="social-product-row">{products.slice(0,6).map(product=><a href="#produtos" className="social-product-card" key={product.id}><img src={product.image_url||""} alt={product.name} loading="lazy"/><strong>{product.name}</strong><small>{product.brand||"Marca não informada"}</small></a>)}</div>:<p className="social-empty">As imagens dos produtos serão exibidas aqui quando estiverem disponíveis no catálogo.</p>}</section>
  <section className="social-section social-feed-section"><div className="social-section-heading"><div><span className="section-kicker">HISTÓRIAS DA COMUNIDADE</span><h2>Experiências compartilhadas</h2></div><a href="#experiencias">Abrir mural <ChevronRight size={16}/></a></div>{loading&&<p className="social-empty">Carregando novidades…</p>}{!loading&&posts.length===0&&<div className="social-empty-card"><Camera size={26}/><strong>O mural está pronto para receber sua primeira história.</strong><span>Compartilhe uma foto do prato ou do estabelecimento que visitou.</span><a href="#experiencias">Publicar experiência <ArrowRight size={16}/></a></div>}{posts.map(post=><article className="social-post" key={post.id}><div className="social-post-header"><div className="social-avatar">GZ</div><div><strong>Comunidade GlútenLac</strong><span>{post.establishment_name||"Experiência compartilhada"} · {post.city?post.city+"/"+post.state:"Local não informado"}</span></div><small>{new Date(post.created_at).toLocaleDateString("pt-BR")}</small></div><p>{post.caption}</p>{post.photos.length>0&&<div className={post.photos.length===1?"social-post-photos single":"social-post-photos"}>{post.photos.slice(0,5).map((url,i)=><img key={url} src={url} alt={"Foto da experiência "+(i+1)} loading="lazy"/>)}</div>}<div className="social-post-footer"><span><Camera size={15}/> Experiência da comunidade</span><a href="#experiencias"><MessageCircle size={15}/> Ver mural</a></div></article>)}</section>
  {shareChooser&&<div className="share-choice-backdrop" role="presentation" onClick={()=>setShareChooser(false)}><section className="share-choice-modal" role="dialog" aria-modal="true" aria-labelledby="share-choice-title" onClick={event=>event.stopPropagation()}><button className="share-choice-close" type="button" onClick={()=>setShareChooser(false)} aria-label="Fechar">×</button><span className="section-kicker">DIVULGUE O APLICATIVO</span><h2 id="share-choice-title">Como deseja compartilhar?</h2><p>Compartilhe o aplicativo com a arte oficial da comunidade. O link clicável acompanha a mensagem.</p><div className="share-card-preview"><a className="share-card-banner-link" href={window.location.origin+"/"} aria-label="Abrir o aplicativo GlútenLac"><img src="/gluten-zero-social-card-2026-12-v4.png" alt="Abrir o aplicativo GlútenLac"/></a><div><strong>GlútenLac</strong><span>Encontre produtos, lugares e experiências sem glúten e sem lactose.</span><small>gl-ten-zero.vercel.app</small></div></div><div className="share-choice-options"><button type="button" onClick={()=>void share("image")}><span className="share-choice-icon"><Share2 size={24}/></span><strong>Compartilhar aplicativo</strong><small>Enviar apresentação e link clicável do GlútenLac.</small></button>{isAdmin&&<button type="button" onClick={()=>void share("video")}><span className="share-choice-icon"><Camera size={24}/></span><strong>Compartilhar vídeo</strong><small>Opção exclusiva do administrador para divulgar o vídeo promocional.</small></button>}</div></section></div>}
  {error&&<p className="social-error" role="status">{error}</p>}<button type="button" className="social-refresh" onClick={()=>void load()}><RefreshCw size={15}/> Atualizar feed</button>
 </section>;
}