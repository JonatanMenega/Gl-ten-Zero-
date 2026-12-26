import { useEffect, useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, Download, ShieldCheck } from "lucide-react";
import { supabase } from "../lib/supabase";

type BeforeInstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome:"accepted"|"dismissed"; platform:string }> };
type Product = { id:string; name:string; brand:string|null; quantity:string|null; image_url:string|null; gluten_evidence:string; source_url:string|null; product_description:string|null; label_gluten_claim:string|null };
const evidenceText = (value:string) => value === "manufacturer_confirmed" ? "Fabricante confirmou" : value === "label_claim_found" ? "Fonte informa alegação sem glúten — confira a embalagem" : value === "needs_review" ? "Informação em revisão" : "Informação ainda não confirmada";

export default function ShareLanding() {
  const id = new URLSearchParams(window.location.search).get("sharedProduct");
  const [product,setProduct] = useState<Product|null>(null);
  const [loading,setLoading] = useState(true);
  const [slide,setSlide] = useState(0);
  const [installPrompt,setInstallPrompt] = useState<BeforeInstallPromptEvent|null>(null);
  const [installMessage,setInstallMessage] = useState("");

  useEffect(() => {
    const captureInstall = (event:Event) => { event.preventDefault(); setInstallPrompt(event as BeforeInstallPromptEvent); };
    window.addEventListener("beforeinstallprompt",captureInstall);
    return () => window.removeEventListener("beforeinstallprompt",captureInstall);
  },[]);

  async function installApp() {
    if (installPrompt) {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      setInstallPrompt(null);
      setInstallMessage(choice.outcome === "accepted" ? "Instalação iniciada. Siga as instruções do Android." : "Você pode instalar depois pelo menu do Chrome.");
    } else {
      setInstallMessage("No Android: abra o menu ⋮ do Chrome e escolha “Instalar app” ou “Adicionar à tela inicial”.");
    }
  }

  useEffect(() => {
    let active=true;
    if (!id || !supabase) { setLoading(false); return; }
    supabase.from("products").select("id,name,brand,quantity,image_url,gluten_evidence,source_url,product_description,label_gluten_claim").eq("id",id).maybeSingle()
      .then(({data}) => { if(active) setProduct(data as Product|null); }, () => { if(active) setProduct(null); })
      .then(() => { if(active) setLoading(false); });
    return () => { active=false; };
  },[id]);

  const slides = [
    { kicker:"PRODUTO COMPARTILHADO", title:product?.name || "Descubra produtos com mais informação", body:product ? `${product.brand || "Marca não informada"}${product.quantity ? " · " + product.quantity : ""}` : "Veja informações, fontes e opções para comparar." },
    { kicker:"INFORMAÇÃO TRANSPARENTE", title:"Escolhas mais conscientes", body:product ? evidenceText(product.gluten_evidence) : "Consulte detalhes dos produtos e confira sempre o rótulo." },
    { kicker:"CONHEÇA O APLICATIVO", title:"GlútenLac", body:"Encontre produtos e estabelecimentos com informações sobre opções sem glúten e sem lactose." }
  ];

  return <main className="share-landing">
    <header className="share-landing-header"><img src="/glutenlac-logo.webp" alt="GlútenLac"/><span>Informação clara. Escolhas conscientes.</span></header>
    <section className="share-landing-card">
      {loading ? <p>Carregando produto…</p> : product ? <div className="share-landing-product">
        <div className="share-landing-image">{product.image_url ? <img src={product.image_url} alt={product.name}/> : <span>{product.name.slice(0,1).toUpperCase()}</span>}</div>
        <span className="section-kicker">{slides[slide].kicker}</span>
        <h1>{slides[slide].title}</h1>
        <p>{slides[slide].body}</p>
        {slide===1&&<div className="share-landing-evidence"><ShieldCheck size={17}/>{evidenceText(product.gluten_evidence)}. Confira sempre a embalagem e as informações do fabricante.</div>}
        {slide===2&&<div className="share-landing-benefits"><span>Produtos e marcas</span><span>Fontes e informações</span><span>Ofertas e preços</span></div>}
        <div className="share-carousel-controls"><button type="button" onClick={()=>setSlide(s=>(s+2)%3)} aria-label="Slide anterior"><ChevronLeft/></button><div>{slides.map((_,i)=><button key={i} className={slide===i?"active":""} type="button" onClick={()=>setSlide(i)} aria-label={`Ir para slide ${i+1}`}/>)}</div><button type="button" onClick={()=>setSlide(s=>(s+1)%3)} aria-label="Próximo slide"><ChevronRight/></button></div>
        <button className="share-install-cta" type="button" onClick={installApp}><Download size={18}/> Instalar o GlútenLac <ArrowRight size={17}/></button>
        {installMessage&&<p className="share-install-message" role="status">{installMessage}</p>}
        {product.source_url&&<a className="share-source-link" href={product.source_url} target="_blank" rel="noreferrer">Consultar fonte do produto</a>}
      </div> : <div className="share-landing-product"><span className="section-kicker">GLÚTENLAC</span><h1>Descubra produtos com mais informação.</h1><p>O link do produto não está disponível, mas você pode conhecer o aplicativo.</p><button className="share-install-cta" type="button" onClick={installApp}><Download size={18}/> Instalar o GlútenLac <ArrowRight size={17}/></button>
      {installMessage&&<p className="share-install-message" role="status">{installMessage}</p>}</div>}
    </section>
    <footer className="share-landing-footer">O GlútenLac não substitui a leitura do rótulo nem a confirmação do fabricante.</footer>
  </main>;
}
