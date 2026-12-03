import { useEffect, useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, Download, ShieldCheck } from "lucide-react";
import { supabase } from "../lib/supabase";

type Product = { id:string; name:string; brand:string|null; quantity:string|null; image_url:string|null; gluten_evidence:string; source_url:string|null; product_description:string|null; label_gluten_claim:string|null };
const evidenceText = (value:string) => value === "manufacturer_confirmed" ? "Fabricante confirmou" : value === "label_claim_found" ? "Fonte informa alegação sem glúten — confira a embalagem" : value === "needs_review" ? "Informação em revisão" : "Informação ainda não confirmada";

export default function ShareLanding() {
  const id = new URLSearchParams(window.location.search).get("sharedProduct");
  const [product,setProduct] = useState<Product|null>(null);
  const [loading,setLoading] = useState(true);
  const [slide,setSlide] = useState(0);

  useEffect(() => {
    let active=true;
    if (!id || !supabase) { setLoading(false); return; }
    supabase.from("products").select("id,name,brand,quantity,image_url,gluten_evidence,source_url,product_description,label_gluten_claim").eq("id",id).maybeSingle()
      .then(({data}) => { if(active) setProduct(data as Product|null); })
      .finally(() => { if(active) setLoading(false); });
    return () => { active=false; };
  },[id]);

  const slides = [
    { kicker:"PRODUTO COMPARTILHADO", title:product?.name || "Descubra produtos com mais informação", body:product ? `${product.brand || "Marca não informada"}${product.quantity ? " · " + product.quantity : ""}` : "Veja informações, fontes e opções para comparar." },
    { kicker:"INFORMAÇÃO TRANSPARENTE", title:"Escolhas mais conscientes", body:product ? evidenceText(product.gluten_evidence) : "Consulte detalhes dos produtos e confira sempre o rótulo." },
    { kicker:"CONHEÇA O APLICATIVO", title:"Glúten Zero", body:"Encontre produtos, acompanhe preços e compartilhe descobertas com a comunidade." }
  ];

  return <main className="share-landing">
    <header className="share-landing-header"><img src="/brand-logo.svg" alt="Glúten Zero"/><span>Informação clara. Escolhas conscientes.</span></header>
    <section className="share-landing-card">
      {loading ? <p>Carregando produto…</p> : product ? <div className="share-landing-product">
        <div className="share-landing-image">{product.image_url ? <img src={product.image_url} alt={product.name}/> : <span>{product.name.slice(0,1).toUpperCase()}</span>}</div>
        <span className="section-kicker">{slides[slide].kicker}</span>
        <h1>{slides[slide].title}</h1>
        <p>{slides[slide].body}</p>
        {slide===1&&<div className="share-landing-evidence"><ShieldCheck size={17}/>{evidenceText(product.gluten_evidence)}. Confira sempre a embalagem e as informações do fabricante.</div>}
        {slide===2&&<div className="share-landing-benefits"><span>Produtos e marcas</span><span>Fontes e informações</span><span>Ofertas e preços</span></div>}
        <div className="share-carousel-controls"><button type="button" onClick={()=>setSlide(s=>(s+2)%3)} aria-label="Slide anterior"><ChevronLeft/></button><div>{slides.map((_,i)=><button key={i} className={slide===i?"active":""} type="button" onClick={()=>setSlide(i)} aria-label={`Ir para slide ${i+1}`}/>)}</div><button type="button" onClick={()=>setSlide(s=>(s+1)%3)} aria-label="Próximo slide"><ChevronRight/></button></div>
        <a className="share-install-cta" href="/"><Download size={18}/> Conhecer e instalar o Glúten Zero <ArrowRight size={17}/></a>
        {product.source_url&&<a className="share-source-link" href={product.source_url} target="_blank" rel="noreferrer">Consultar fonte do produto</a>}
      </div> : <div className="share-landing-product"><span className="section-kicker">GLÚTEN ZERO</span><h1>Descubra produtos com mais informação.</h1><p>O link do produto não está disponível, mas você pode conhecer o aplicativo.</p><a className="share-install-cta" href="/"><Download size={18}/> Conhecer o Glúten Zero <ArrowRight size={17}/></a></div>}
    </section>
    <footer className="share-landing-footer">O Glúten Zero não substitui a leitura do rótulo nem a confirmação do fabricante.</footer>
  </main>;
}
