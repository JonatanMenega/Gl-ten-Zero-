import AccessGate from "./components/AccessGate";
import { searchOpenFoodFacts, type OpenFoodFactsProduct } from "./lib/openFoodFacts";
import { supabase } from "./lib/supabase";
import RecipesPage from "./components/RecipesPage";
import ProductImage from "./components/ProductImage";
import ProductShare, { type ShareProduct } from "./components/ProductShare";
import ShareLanding from "./components/ShareLanding";
import DownloadLanding from "./components/DownloadLanding";
import CommunityPage from "./components/CommunityPage";
import AdminPage from "./components/AdminPage";
import DirectoryPage from "./components/DirectoryPage";
import ReviewsPage from "./components/ReviewsPage";
import CommunityExperiencePage from "./components/CommunityExperiencePage";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  ArrowDownUp, ArrowRight, Bookmark, Camera, Check, CheckCircle2, Download, LogOut, Share2,
  CircleHelp, Clock3, Heart, Info, MapPin, Menu, Plus, Search,
  ShieldAlert, ShieldCheck, Sparkles, Store, X, BookOpen, Users, ShoppingBasket, Star
} from "lucide-react";

type Category = "Todos" | "Padaria e biscoitos" | "Massas e grãos" | "Snacks" | "Laticínios" | "Carnes e frios" | "Hortifruti" | "Enlatados e conservas" | "Congelados" | "Bebidas" | "Mercearia";
type Offer = {
  id: string; name: string; brand: string; category: Exclude<Category,"Todos">;
  price: number; previousPrice?: number; store: string; city: string;
  updatedAt: string; verification: "unverified" | "label_checked" | "manufacturer_confirmed";
  description: string; imageTone: string; initials: string; demo?: boolean;
};

const categories: Category[] = ["Todos","Padaria e biscoitos","Massas e grãos","Snacks","Laticínios","Carnes e frios","Hortifruti","Enlatados e conservas","Congelados","Bebidas","Mercearia"];
const storage = {
  read<T>(key:string,fallback:T):T {
    try { const value=localStorage.getItem(key); return value ? JSON.parse(value) as T : fallback; }
    catch { return fallback; }
  },
  write<T>(key:string,value:T) { try { localStorage.setItem(key,JSON.stringify(value)); } catch { /* storage unavailable */ } }
};
const money=(value:number)=>value.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const verificationLabel=(status:Offer["verification"])=>status==="manufacturer_confirmed"?"Fabricante confirmou":status==="label_checked"?"Rótulo conferido":"Não verificado";
const glutenLabel=(status:string)=>status==="certified_gluten_free"?"Selo/declaração sem glúten conferida":status==="manufacturer_confirmed"?"Fabricante confirmou ausência de glúten":status==="label_claim_found"?"Fonte informa alegação sem glúten — conferir embalagem":status==="ingredients_no_gluten_detected"?"Sem ingrediente com glúten identificado — traços não confirmados":status==="needs_review"?"Precisa verificar ingredientes e traços":"Sem informação suficiente";

function MarketplaceApp({userId}:{userId:string}) {
  const [offers,setOffers]=useState<Offer[]>(()=>storage.read("gz:offers:"+userId,[]));
  const [catalogProducts,setCatalogProducts]=useState<OpenFoodFactsProduct[]>([]);
  const [databaseProducts,setDatabaseProducts]=useState<Array<{id:string;barcode:string|null;name:string;brand:string|null;quantity:string|null;image_url:string|null;source:string;source_url:string|null;gluten_evidence:string;category:string|null;package_amount:number|null;package_unit:string|null;product_description:string|null;label_gluten_claim:string|null;ingredients:string|null;allergens:string|null;traces:string|null}>>([]);
  const [databaseLoading,setDatabaseLoading]=useState(true);
  const [databaseError,setDatabaseError]=useState("");
  const [databasePrices,setDatabasePrices]=useState<Array<{id:string;price:number;observed_at:string;valid_until:string|null;source_url:string|null;price_basis:string;price_condition:string|null;price_per_kg:number|null;price_per_liter:number|null;products:{id:string;name:string;brand:string|null;quantity:string|null;gluten_evidence:string;category:string|null;package_amount:number|null;package_unit:string|null}[];stores:{name:string;chain:string|null;city:string;state:string}[]}>>([]);
  const [priceLoading,setPriceLoading]=useState(true);
  const [catalogLoading,setCatalogLoading]=useState(false);
  const [catalogError,setCatalogError]=useState("");
  const [saved,setSaved]=useState<string[]>(()=>storage.read("gz:saved:"+userId,[]));
  const [search,setSearch]=useState("");
  const [category,setCategory]=useState<Category>("Todos");
  const [company,setCompany]=useState("Todas as empresas");
  const [onlySaved,setOnlySaved]=useState(false);
  const [sort,setSort]=useState("relevance");
  const [selected,setSelected]=useState<Offer|null>(null);
  const [shareProduct,setShareProduct]=useState<ShareProduct|null>(null);
  const [showSubmit,setShowSubmit]=useState(false);
  const [showInfo,setShowInfo]=useState(false);
  const [mobileMenu,setMobileMenu]=useState(false);
  const [page,setPage]=useState(()=>window.location.hash.replace("#","")||"inicio");
  useEffect(()=>{
    const syncPage=()=>{
      const next=window.location.hash.replace("#","")||"inicio";
      setPage(next);
      window.scrollTo({top:0,behavior:"instant"});
    };
    window.addEventListener("hashchange",syncPage);
    return()=>window.removeEventListener("hashchange",syncPage);
  },[]);
  const [isAdmin,setIsAdmin]=useState(false);
  const [notice,setNotice]=useState("");
  const [form,setForm]=useState({name:"",brand:"",store:"",price:"",category:"Padaria e biscoitos"});

  useEffect(()=>storage.write("gz:offers:"+userId,offers),[offers]);
  useEffect(() => {
    const term = search.trim();
    if (term.length < 3) { setCatalogProducts([]); setCatalogError(""); setCatalogLoading(false); return; }
    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      setCatalogLoading(true); setCatalogError("");
      try { setCatalogProducts(await searchOpenFoodFacts(term, controller.signal)); }
      catch (error) { if (!controller.signal.aborted) setCatalogError(error instanceof Error ? error.message : "Falha na consulta ao catálogo público."); }
      finally { if (!controller.signal.aborted) setCatalogLoading(false); }
    }, 650);
    return () => { window.clearTimeout(timeout); controller.abort(); };
  }, [search]);
  useEffect(()=>storage.write("gz:saved:"+userId,saved),[saved]);
  useEffect(()=>{let active=true;(async()=>{const client=supabase;if(!client){if(active){setDatabaseError("Conexão com o banco indisponível.");setDatabaseLoading(false);}return;}const {data,error}=await client.from("products").select("id,barcode,name,brand,quantity,image_url,source,source_url,gluten_evidence,category,package_amount,package_unit,product_description,label_gluten_claim,ingredients,allergens,traces").order("name");if(!active)return;if(error){setDatabaseError("Não foi possível carregar o catálogo do banco: "+error.message);}else{setDatabaseProducts((data||[]) as typeof databaseProducts);}setDatabaseLoading(false);})();return()=>{active=false;};},[]);
  useEffect(()=>{let active=true;(async()=>{const client=supabase;if(!client){if(active)setPriceLoading(false);return;}const today=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());const freshnessCutoff=new Date(Date.now()-7*24*60*60*1000).toISOString();const {data,error}=await client.from("price_observations").select("id,price,observed_at,valid_until,source_url,price_basis,price_condition,price_per_kg,price_per_liter,products(id,name,brand,quantity,gluten_evidence,category,package_amount,package_unit),stores(name,chain,city,state)").in("verification_status",["source_verified","receipt_verified","retailer_confirmed"]).not("valid_until","is",null).gte("valid_until",today).gte("observed_at",freshnessCutoff).order("observed_at",{ascending:false});if(!active)return;if(error){console.warn("Não foi possível carregar preços verificados:",error.message);}else{setDatabasePrices((data||[]) as typeof databasePrices);}setPriceLoading(false);})();return()=>{active=false;};},[]);

  const unitPriceSummary=(row:typeof databasePrices[number])=>{
    const product=row.products?.[0];
    if(row.price_per_kg) return ` · ${money(Number(row.price_per_kg))}/kg`;
    if(row.price_per_liter) return ` · ${money(Number(row.price_per_liter))}/L`;
    const amount=Number(product?.package_amount);
    const unit=(product?.package_unit||"").toLowerCase();
    if(!amount||!Number.isFinite(amount)) return "";
    if(unit==="g") return ` · ${money(Number(row.price)*1000/amount)}/kg`;
    if(unit==="kg") return ` · ${money(Number(row.price)/amount)}/kg`;
    if(unit==="ml") return ` · ${money(Number(row.price)*1000/amount)}/L`;
    if(["l","litro","litros"].includes(unit)) return ` · ${money(Number(row.price)/amount)}/L`;
    return "";
  };

  const productPriceSummary=(productId:string)=>{
    const matches=databasePrices.filter(row=>row.products?.[0]?.id===productId);
    if(!matches.length) return "Preço ainda não localizado";
    const best=[...matches].sort((a,b)=>Number(a.price)-Number(b.price))[0];
    const store=best.stores?.[0]?.name||"rede consultada";
    return `Menor preço encontrado: ${money(Number(best.price))} em ${store} · observado em ${new Date(best.observed_at).toLocaleDateString("pt-BR")}`;
  };

  const visibleOffers=useMemo(()=>{
    const q=search.trim().toLocaleLowerCase("pt-BR");
    const filtered=offers.filter(o=>(category==="Todos"||o.category===category)&&(!onlySaved||saved.includes(o.id))&&(!q||[o.name,o.brand,o.store,o.category].join(" ").toLocaleLowerCase("pt-BR").includes(q)));
    if(sort==="price-asc") filtered.sort((a,b)=>a.price-b.price);
    if(sort==="price-desc") filtered.sort((a,b)=>b.price-a.price);
    if(sort==="discount") filtered.sort((a,b)=>(b.previousPrice?1-b.price/b.previousPrice:0)-(a.previousPrice?1-a.price/a.previousPrice:0));
    return filtered;
  },[offers,search,category,onlySaved,saved,sort]);

  async function shareApp() {
    const url = `${window.location.origin}/?baixar=1`;
    const data = { title: "Glúten Zero", text: "Conheça o Glúten Zero: encontre produtos, consulte informações e descubra como instalar o aplicativo.", url };
    try {
      if (navigator.share) await navigator.share(data);
      else if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(url); setNotice("Link do Glúten Zero copiado. Agora você pode colar em qualquer rede social."); }
      else setNotice(`Compartilhe este link: ${url}`);
    } catch (error) {
      if (error instanceof Error && error.name !== "AbortError") setNotice("Não foi possível abrir o compartilhamento. Copie o link da página de instalação.");
    }
  }

  function toggleSaved(id:string) { setSaved(current=>current.includes(id)?current.filter(x=>x!==id):[...current,id]); }
  function submitOffer(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const price=Number(form.price.replace(",","."));
    if(!form.name.trim()||!form.store.trim()||!Number.isFinite(price)||price<=0) return;
    const item:Offer={id:`local-${Date.now()}`,name:form.name.trim(),brand:form.brand.trim()||"Marca não informada",category:form.category as Offer["category"],price,store:form.store.trim(),city:"Local não informado",updatedAt:new Date().toLocaleDateString("pt-BR"),verification:"unverified",description:"Oferta enviada neste dispositivo. Ainda não foi publicada nem verificada pela equipe.",imageTone:"sage",initials:form.name.trim().slice(0,2).toUpperCase()};
    setOffers(current=>[item,...current]); setForm({name:"",brand:"",store:"",price:"",category:"Padaria e biscoitos"}); setShowSubmit(false); setOnlySaved(false); setCategory("Todos"); setCompany("Todas as empresas"); setSearch(""); setNotice("Oferta salva apenas neste dispositivo e marcada como não verificada.");
    window.setTimeout(()=>setNotice(""),6000);
  }

  return <div className="app-shell">
    <header className="topbar">
      <a className="brand" href="#inicio" aria-label="Glúten Zero início"><img className="brand-image" src="/brand-logo.svg" alt="Glúten Zero" /></a>
      <nav className={mobileMenu?"desktop-nav open":"desktop-nav"} aria-label="Navegação principal">
        <a className={page==="produtos"?"active nav-products":"nav-products"} href="#produtos" onClick={()=>setMobileMenu(false)}>Produtos e ofertas</a>
        <a className={page==="onde-encontrar"?"active nav-places":"nav-places"} href="#onde-encontrar" onClick={()=>setMobileMenu(false)}>Onde encontrar</a><a className={page==="receitas"?"active nav-recipes":"nav-recipes"} href="#receitas" onClick={()=>setMobileMenu(false)}>Receitas</a><a className={page==="contribuicoes"?"active nav-community":"nav-community"} href="#contribuicoes" onClick={()=>setMobileMenu(false)}>Contribuições</a><a className={page==="experiencias"?"active nav-experiences":"nav-experiences"} href="#experiencias" onClick={()=>setMobileMenu(false)}>Experiências</a><a className={page==="avaliacoes"?"active nav-reviews":"nav-reviews"} href="#avaliacoes" onClick={()=>setMobileMenu(false)}>Avaliações</a>{isAdmin&&<a className={page==="admin"?"active":""} href="#admin" onClick={()=>setMobileMenu(false)}>Moderação</a>}<a className={page==="como-funciona"?"active":""} href="#como-funciona" onClick={()=>setMobileMenu(false)}>Como funciona</a>
        <span className="nav-location"><MapPin size={15}/> Sua região autorizada</span>
      </nav>
      <div className="top-actions">
        <button className={onlySaved?"saved-button active":"saved-button"} type="button" onClick={()=>{setOnlySaved(!onlySaved);setCategory("Todos");window.location.hash="#produtos";}} aria-pressed={onlySaved}><Bookmark size={16}/><span>Salvos</span><b>{saved.length}</b></button>
        <button className="account-exit" type="button" onClick={()=>{void supabase?.auth.signOut();}} aria-label="Sair da conta" title="Sair da conta"><LogOut size={16}/></button><button className="mobile-menu" type="button" aria-label="Abrir menu" onClick={()=>setMobileMenu(!mobileMenu)}>{mobileMenu?<X/>:<Menu/>}</button>
      </div>
    </header>

    <main className="page-main">
      {page==="inicio"&&<>
      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow"><Sparkles size={14}/> LIBERDADE PARA ESCOLHER MELHOR</div>
          <h1>Encontrar produtos<br/><em>sem glúten ficou fácil.</em></h1>
          <p>Descubra opções, acompanhe preços e encontre oportunidades em um só lugar.</p>
          <div className="hero-actions">
            <a className="hero-link" href="#produtos">Encontrar ofertas <ArrowRight size={17}/></a>
            <button className="hero-share-button" type="button" onClick={()=>void shareApp()}><Share2 size={17}/> Compartilhar</button>
            <a className="hero-download-button" href="/?baixar=1"><Download size={17}/> Baixar o app</a>
          </div>
          <div className="trust-line"><ShieldCheck size={16}/> Informação transparente para escolhas conscientes.</div>
        </div>
        <div className="hero-art" aria-hidden="true"><div className="art-circle circle-one"/><div className="art-circle circle-two"/><div className="food-card"><span className="food-sun">✳</span><span className="food-bread">🥖</span><span className="food-label">ESCOLHAS<br/>CONSCIENTES</span></div><div className="floating-note"><CheckCircle2 size={17}/> Mais praticidade no dia a dia</div></div>
      </section>

      <nav className="sector-shortcuts" aria-label="Acesso rápido às áreas do Glúten Zero">
        <a className="shortcut-products" href="#produtos"><span><ShoppingBasket size={23}/></span><strong>Produtos e ofertas</strong><small>Catálogo e preços</small></a>
        <a className="shortcut-places" href="#onde-encontrar"><span><MapPin size={23}/></span><strong>Onde encontrar</strong><small>Mercados e restaurantes</small></a>
        <a className="shortcut-recipes" href="#receitas"><span><BookOpen size={23}/></span><strong>Receitas</strong><small>Ideias para cozinhar</small></a>
        <a className="shortcut-community" href="#contribuicoes"><span><Users size={23}/></span><strong>Contribuições</strong><small>Cadastre produtos</small></a>
        <a className="shortcut-experiences" href="#experiencias"><span><Camera size={23}/></span><strong>Experiências</strong><small>Fotos e relatos</small></a>
        <a className="shortcut-reviews" href="#avaliacoes"><span><Star size={23}/></span><strong>Avaliações</strong><small>Opine sobre produtos e locais</small></a>
      </nav>
      </>}

      {page==="produtos"&&<>
      {notice&&<div className="notice" role="status"><Info size={17}/>{notice}<button onClick={()=>setNotice("")} aria-label="Fechar aviso"><X size={16}/></button></div>}

      <section className="search-panel" id="produtos">
        <div className="search-heading"><div><span className="section-kicker">DESCUBRA O QUE ESTÁ PERTO</span><h2>Ofertas e produtos</h2></div><span className="demo-pill"><span className="live-dot"/> Catálogo público + ofertas locais</span></div>
        <label className="search-box"><Search size={20}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Busque produto, marca ou mercado..." aria-label="Buscar produto, marca ou mercado"/>{search&&<button type="button" aria-label="Limpar busca" onClick={()=>setSearch("")}><X size={17}/></button>}</label>
        <div className="toolbar"><div className="category-row" aria-label="Filtrar por categoria">{categories.map(item=><button key={item} type="button" className={category===item?"category-chip selected":"category-chip"} onClick={()=>setCategory(item)}>{item}</button>)}</div><label className="sort-control"><ArrowDownUp size={15}/><span>Ordenar:</span><select value={sort} onChange={e=>setSort(e.target.value)} aria-label="Ordenar ofertas"><option value="relevance">Relevância</option><option value="price-asc">Menor preço</option><option value="price-desc">Maior preço</option><option value="discount">Maior desconto</option></select></label></div>
        <div className="company-filter" aria-label="Filtrar por supermercado ou comércio"><span>Empresas:</span><button type="button" className={company==="Todas as empresas"?"category-chip selected":"category-chip"} onClick={()=>setCompany("Todas as empresas")}>Todas</button>{Array.from(new Set(databasePrices.map(row=>row.stores?.[0]?.chain||row.stores?.[0]?.name).filter(Boolean))).sort().map(name=><button type="button" key={name} className={company===name?"category-chip selected":"category-chip"} onClick={()=>setCompany(name!)}>{name}</button>)}</div>
        <div className="results-heading"><div><h3>{onlySaved?"Sua lista de favoritos":"Explore as oportunidades"}</h3><span>{visibleOffers.length} {visibleOffers.length===1?"item encontrado":"itens encontrados"}</span></div><button className="add-offer" type="button" onClick={()=>setShowSubmit(true)}><Plus size={16}/> Sugerir oferta</button></div>
        {catalogLoading&&<p className="catalog-status" role="status">Consultando catálogo público…</p>}
        {catalogError&&<p className="catalog-error" role="alert">{catalogError}</p>}
        {catalogProducts.length>0&&<section className="catalog-results" aria-label="Resultados do catálogo público"><div className="catalog-heading"><h3>Produtos no catálogo aberto</h3><span>Open Food Facts · dados comunitários, não ofertas verificadas</span></div><div className="catalog-list">{catalogProducts.filter(product=>Boolean(product.image_front_url||product.image_front_small_url)).map(product=><article className="catalog-item" key={product.code}><div className="catalog-thumb">{(product.image_front_url||product.image_front_small_url)?<img src={product.image_front_url||product.image_front_small_url} alt="" loading="lazy"/>:<span>{(product.product_name||"P").slice(0,1).toUpperCase()}</span>}</div><div className="catalog-copy"><strong>{product.product_name||"Produto sem nome"}</strong><span>{product.brands||"Marca não informada"}{product.quantity?" · "+product.quantity:""}</span><small>{product.ingredients_text?"Ingredientes cadastrados na fonte":"Ingredientes não informados na base"} · Situação do glúten não confirmada pelo app</small></div><a href={"https://world.openfoodfacts.org/product/"+encodeURIComponent(product.code)} target="_blank" rel="noreferrer">Ver fonte</a></article>)}</div></section>}
        <section className="catalog-results" aria-label="Catálogo de produtos cadastrados no banco">
          <div className="catalog-heading"><h3>Produtos cadastrados no Glúten Zero</h3><span>Base própria · produtos com foto correspondente e fonte identificada</span></div>
          {databaseLoading&&<p className="catalog-status">Carregando catálogo do banco…</p>}
          {databaseError&&<p className="catalog-error" role="alert">{databaseError}</p>}
          {!databaseLoading&&!databaseError&&databaseProducts.filter(p=>Boolean(p.image_url)).filter(p=>{const q=search.trim().toLocaleLowerCase("pt-BR");return (category==="Todos"||p.category===category)&&(company==="Todas as empresas"||databasePrices.some(row=>row.products?.[0]?.id===p.id&&(row.stores?.[0]?.chain||row.stores?.[0]?.name)===company))&&(!q||[p.name,p.brand||"",p.quantity||"",p.category||"",...databasePrices.filter(row=>row.products?.[0]?.id===p.id).map(row=>row.stores?.[0]?.name||"")].join(" ").toLocaleLowerCase("pt-BR").includes(q));}).map(product=><article className="catalog-item" key={product.id}>
            <ProductImage name={product.name} brand={product.brand} barcode={product.barcode} imageUrl={product.image_url}/>
            <div className="catalog-copy"><strong>{product.name}</strong><span>{product.brand||"Marca não informada"}{product.quantity?" · "+product.quantity:""} · {product.category||"Categoria pendente"}</span><small>Glúten: {glutenLabel(product.gluten_evidence)}{product.product_description?" · "+product.product_description:""} · {productPriceSummary(product.id)}{product.ingredients?" · Ingredientes: "+product.ingredients:""}{product.allergens?" · Alérgenos: "+product.allergens:""}{product.traces?" · Pode conter/traços: "+product.traces:""}</small></div>
            <div className="catalog-item-actions"><a href={product.source_url||"#"} target="_blank" rel="noreferrer">{product.source==="ofertasuper_canoas"?"Ver fonte: OfertaSuper":product.source==="atacadao_folheto_dez2026"?"Ver fonte: Atacadão":"Ver fonte"}</a><button className="product-share-button" type="button" onClick={()=>setShareProduct({id:product.id,name:product.name,brand:product.brand,quantity:product.quantity,image_url:product.image_url,gluten_evidence:product.gluten_evidence})}><Share2 size={15}/> Compartilhar</button></div>
          </article>)}
          {!databaseLoading&&!databaseError&&databaseProducts.length===0&&<p className="community-empty">O catálogo ainda não possui produtos cadastrados.</p>}
        </section>
        <section className="catalog-results" aria-label="Ofertas com preço verificado">
          <div className="catalog-heading"><h3>Preços de encartes e lojas</h3><span>Somente preços com fonte e validade informadas</span></div>
          {priceLoading&&<p className="catalog-status">Consultando preços…</p>}
          {!priceLoading&&databasePrices.filter(row=>{const p=row.products?.[0];const store=row.stores?.[0];const q=search.trim().toLocaleLowerCase("pt-BR");return p&&(category==="Todos"||p.category===category)&&(company==="Todas as empresas"||(store?.chain||store?.name)===company)&&(!q||[p.name,p.brand||"",p.category||"",store?.name||"",store?.chain||""].join(" ").toLocaleLowerCase("pt-BR").includes(q));}).map(row=><article className="catalog-item" key={row.id}>
            <div className="catalog-thumb"><span>R$</span></div>
            <div className="catalog-copy"><strong>{row.products?.[0]?.name||"Produto"}</strong><span>{row.products?.[0]?.brand||"Marca não identificada"} · {row.products?.[0]?.quantity||"Quantidade não informada"} · {row.products?.[0]?.category||"Categoria pendente"} · {row.stores?.[0]?.name||"Loja"} — {row.stores?.[0]?.city||"Região não informada"}/{row.stores?.[0]?.state||"RS"}</span><small>Preço {money(Number(row.price))}{unitPriceSummary(row)} · observado em {new Date(row.observed_at).toLocaleDateString("pt-BR")} · válido até {row.valid_until?new Date(row.valid_until+"T12:00:00").toLocaleDateString("pt-BR"):"não informado"}{row.price_condition?" · "+row.price_condition:""} · glúten: {glutenLabel(row.products?.[0]?.gluten_evidence||"unknown")}</small></div>
            {row.source_url&&<a href={row.source_url} target="_blank" rel="noreferrer">Ver encarte</a>}
          </article>)}
          {!priceLoading&&databasePrices.length===0&&<p className="community-empty">Ainda não há preços verificados e vigentes cadastrados.</p>}
        </section>
        {visibleOffers.length?<div className="offer-grid">{visibleOffers.map(offer=><article className="offer-card" key={offer.id}>
          <button className={saved.includes(offer.id)?"heart-button saved":"heart-button"} type="button" aria-label={saved.includes(offer.id)?"Remover dos favoritos":"Salvar nos favoritos"} aria-pressed={saved.includes(offer.id)} onClick={()=>toggleSaved(offer.id)}><Heart size={18} fill={saved.includes(offer.id)?"currentColor":"none"}/></button>
          <button className="product-visual-button" type="button" onClick={()=>setSelected(offer)} aria-label={`Ver detalhes de ${offer.name}`}><div className={`product-visual ${offer.imageTone}`}><span className="product-initials">{offer.initials}</span>{offer.previousPrice&&<span className="offer-tag">Oferta</span>}</div></button>
          <div className="offer-info"><span className="product-brand">{offer.brand}</span><button className="product-title" type="button" onClick={()=>setSelected(offer)}>{offer.name}</button><div className="price-line"><strong>{money(offer.price)}</strong>{offer.previousPrice&&<del>{money(offer.previousPrice)}</del>}</div><div className="store-line"><Store size={14}/>{offer.store}<span>· {offer.city}</span></div><div className="verification-note"><ShieldAlert size={14}/><span>{verificationLabel(offer.verification)}</span></div><button className="details-link" type="button" onClick={()=>setSelected(offer)}>Ver detalhes <ArrowRight size={14}/></button></div>
        </article>)}</div>:<div className="empty-state"><Search size={26}/><strong>Nenhum produto encontrado</strong><span>Altere a busca ou os filtros para ver outros itens.</span><button type="button" onClick={()=>{setSearch("");setCategory("Todos");setOnlySaved(false);}}>Limpar filtros</button></div>}
      </section>

      </>}
      {page==="onde-encontrar"&&<div className="page-sector sector-places"><DirectoryPage/></div>}
      {page==="receitas"&&<div className="page-sector sector-recipes"><RecipesPage userId={userId}/></div>}
      {page==="contribuicoes"&&<div className="page-sector sector-community"><CommunityPage userId={userId}/></div>}
      {page==="avaliacoes"&&<div className="page-sector sector-reviews"><ReviewsPage userId={userId}/></div>}
      {page==="experiencias"&&<div className="page-sector sector-experiences"><CommunityExperiencePage userId={userId}/></div>}
      {page==="como-funciona"&&<section className="safety-panel page-safety" id="como-funciona"><div className="safety-icon"><ShieldCheck size={24}/></div><div className="safety-copy"><h3>Segurança vem antes do preço</h3><p>Um produto só deve ser considerado adequado após conferir as informações da embalagem e do fabricante. Preços e itens demonstrativos não representam ofertas reais.</p></div><button type="button" onClick={()=>setShowInfo(!showInfo)} aria-expanded={showInfo}><CircleHelp size={17}/> Entenda</button>{showInfo&&<div className="safety-extra">O Glúten Zero não presume que um alimento é livre de glúten pelo nome, categoria ou aparência. Cada informação deverá indicar sua fonte, data e nível de verificação. Em caso de dúvida, não considere o produto seguro apenas com base neste aplicativo.</div>}</section>}
      <div className="admin-route" style={{display:page==="admin"?"block":"none"}}><AdminPage onAdminChange={setIsAdmin}/></div>
    </main>
    <footer><a className="brand footer-brand" href="#inicio"><img className="brand-image" src="/brand-logo.svg" alt="Glúten Zero" /></a><span>Informação clara. Escolhas conscientes.</span><span>© {new Date().getFullYear()} Glúten Zero</span></footer>

    {selected&&<div className="modal-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setSelected(null);}}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="detail-title"><button className="modal-close" type="button" onClick={()=>setSelected(null)} aria-label="Fechar"><X/></button><span className="section-kicker">DETALHES DO PRODUTO</span><h2 id="detail-title">{selected.name}</h2><p className="modal-brand">{selected.brand} · {selected.category}</p><div className="modal-price">{money(selected.price)} {selected.previousPrice&&<del>{money(selected.previousPrice)}</del>}</div><div className="modal-meta"><span><Store size={15}/>{selected.store}</span><span><MapPin size={15}/>{selected.city}</span><span><Clock3 size={15}/>Atualizado em {selected.updatedAt}</span></div><div className="verification-box"><ShieldAlert size={19}/><div><strong>Status: {verificationLabel(selected.verification)}</strong><p>{selected.description} Este cadastro não comprova ausência de glúten.</p></div></div><p className="modal-disclaimer">Antes de consumir, confira a lista de ingredientes, os alertas de alergênicos e a declaração sobre glúten na embalagem. Em caso de dúvida, consulte o fabricante.</p><button className="primary-action" type="button" onClick={()=>toggleSaved(selected.id)}>{saved.includes(selected.id)?<Check size={17}/>:<Bookmark size={17}/>} {saved.includes(selected.id)?"Salvo nos favoritos":"Salvar nos favoritos"}</button></section></div>}

    {shareProduct&&<ProductShare product={shareProduct} onClose={()=>setShareProduct(null)}/>}
    {showSubmit&&<div className="modal-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setShowSubmit(false);}}><section className="modal submit-modal" role="dialog" aria-modal="true" aria-labelledby="submit-title"><button className="modal-close" type="button" onClick={()=>setShowSubmit(false)} aria-label="Fechar"><X/></button><span className="section-kicker">AJUDE A COMUNIDADE</span><h2 id="submit-title">Sugerir uma oferta</h2><p className="modal-brand">O envio ficará salvo somente neste dispositivo. Ainda não será publicado como oferta regional.</p><form onSubmit={submitOffer} className="offer-form"><label>Nome do produto<input required maxLength={90} value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="Ex.: Biscoito de arroz"/></label><label>Marca<input maxLength={60} value={form.brand} onChange={e=>setForm({...form,brand:e.target.value})} placeholder="Nome da marca"/></label><label>Mercado ou loja<input required maxLength={80} value={form.store} onChange={e=>setForm({...form,store:e.target.value})} placeholder="Onde encontrou?"/></label><div className="form-row"><label>Preço (R$)<input required inputMode="decimal" value={form.price} onChange={e=>setForm({...form,price:e.target.value})} placeholder="0,00"/></label><label>Categoria<select value={form.category} onChange={e=>setForm({...form,category:e.target.value})}>{categories.filter(x=>x!=="Todos").map(x=><option key={x}>{x}</option>)}</select></label></div><div className="form-warning"><ShieldAlert size={16}/> A oferta será marcada como não verificada. Não use este cadastro como confirmação de que o produto é seguro para consumo.</div><button className="primary-action" type="submit"><Plus size={17}/> Salvar sugestão neste dispositivo</button></form></section></div>}
  </div>;
}

export default function App() {
  if (new URLSearchParams(window.location.search).has("baixar")) return <DownloadLanding/>;
  if (new URLSearchParams(window.location.search).has("sharedProduct")) return <ShareLanding/>;
  return <AccessGate>{userId=><MarketplaceApp userId={userId}/>}</AccessGate>;
}
