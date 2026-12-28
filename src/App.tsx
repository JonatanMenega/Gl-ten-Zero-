import AccessGate from "./components/AccessGate";
import { searchOpenFoodFacts, type OpenFoodFactsProduct } from "./lib/openFoodFacts";
import { supabase } from "./lib/supabase";
import ProductImage from "./components/ProductImage";
import type { ShareProduct } from "./components/ProductShare";
import { lazy, Suspense, useEffect, useMemo, useState, type FormEvent } from "react";

const RecipesPage = lazy(() => import("./components/RecipesPage"));
const ProductShare = lazy(() => import("./components/ProductShare"));
const ShareLanding = lazy(() => import("./components/ShareLanding"));
const CommunityPage = lazy(() => import("./components/CommunityPage"));
const RewardsPage = lazy(() => import("./components/RewardsPage"));
const AdminPage = lazy(() => import("./components/AdminPage"));
const MetricsPage = lazy(() => import("./components/MetricsPage"));
const DirectoryPage = lazy(() => import("./components/DirectoryPage"));
const ReviewsPage = lazy(() => import("./components/ReviewsPage"));
const CommunityExperiencePage = lazy(() => import("./components/CommunityExperiencePage"));
const SocialHomePage = lazy(() => import("./components/SocialHomePage"));
const Tutorial = lazy(() => import("./components/Tutorial"));
import type { UserLocality } from "./lib/location";
import {
  ArrowDownUp, ArrowRight, Bookmark, Check, LogOut, Share2,
  CircleHelp, Clock3, Heart, Info, MapPin, Menu, Plus, Search,
  ShieldAlert, ShieldCheck, Store, X, Download, CheckCircle2
} from "lucide-react";

type Category = "Todos" | "Padaria e biscoitos" | "Massas e grãos" | "Snacks" | "Laticínios" | "Carnes e frios" | "Hortifruti" | "Enlatados e conservas" | "Congelados" | "Bebidas" | "Mercearia";
type Offer = {
  id: string; name: string; brand: string; category: Exclude<Category,"Todos">;
  price: number; previousPrice?: number; store: string; city: string;
  updatedAt: string; verification: "unverified" | "label_checked" | "manufacturer_confirmed";
  description: string; imageTone: string; initials: string; demo?: boolean;
};

const categories: Category[] = ["Todos","Padaria e biscoitos","Massas e grãos","Snacks","Laticínios","Carnes e frios","Hortifruti","Enlatados e conservas","Congelados","Bebidas","Mercearia"];
function analyticsSessionId() {
  try {
    const key = "gz:analytics-session";
    const existing = sessionStorage.getItem(key);
    if (existing) return existing;
    const created = crypto.randomUUID();
    sessionStorage.setItem(key, created);
    return created;
  } catch { return crypto.randomUUID(); }
}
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

function MarketplaceApp({userId,location}:{userId:string;location:UserLocality}) {
  type DietPreference = "gluten" | "lactose";
  const preferenceKey = "glutenlac:dietary-preferences";
  const [dietPreferences,setDietPreferences] = useState<DietPreference[]>(()=>storage.read<DietPreference[]>(preferenceKey,[]));
  const [preferencesOpen,setPreferencesOpen] = useState(()=>!storage.read<boolean>("glutenlac:dietary-onboarding-complete",false));
  useEffect(()=>{if(!supabase||userId.startsWith("visitor-")||storage.read<boolean>("glutenlac:dietary-onboarding-complete",false))return;let active=true;void supabase.from("profiles").select("dietary_preferences").eq("id",userId).maybeSingle().then(({data})=>{if(!active||!data?.dietary_preferences?.length)return;const saved=(data.dietary_preferences as string[]).filter((x):x is DietPreference=>x==="gluten"||x==="lactose");if(saved.length){setDietPreferences(saved);storage.write(preferenceKey,saved);storage.write("glutenlac:dietary-onboarding-complete",true);setPreferencesOpen(false);}});return()=>{active=false;};},[userId]);
  const [activeLocation,setActiveLocation]=useState<UserLocality>(location);
  const saveDietPreferences = (next:DietPreference[]) => {
    const clean = Array.from(new Set(next)).filter(value=>value==="gluten"||value==="lactose");
    setDietPreferences(clean);
    storage.write(preferenceKey,clean);
    storage.write("glutenlac:dietary-onboarding-complete",true);
    setPreferencesOpen(false);
    if (supabase && !userId.startsWith("visitor-")) void supabase.from("profiles").upsert({id:userId,dietary_preferences:clean},{onConflict:"id"});
  };
  const productMatchesDiet = (product:{gluten_evidence:string;lactose_evidence:string}) => {
    if (dietPreferences.includes("gluten") && product.gluten_evidence!=="manufacturer_confirmed") return false;
    if (dietPreferences.includes("lactose") && product.lactose_evidence!=="manufacturer_confirmed") return false;
    return true;
  };
  const [offers,setOffers]=useState<Offer[]>(()=>storage.read("gz:offers:"+userId,[]));
  const [catalogProducts,setCatalogProducts]=useState<OpenFoodFactsProduct[]>([]);
  const [databaseProducts,setDatabaseProducts]=useState<Array<{id:string;barcode:string|null;name:string;brand:string|null;quantity:string|null;image_url:string|null;source:string;source_url:string|null;gluten_evidence:string;lactose_evidence:string;category:string|null;package_amount:number|null;package_unit:string|null;product_description:string|null;label_gluten_claim:string|null;ingredients:string|null;allergens:string|null;traces:string|null}>>([]);
  const [databaseLoading,setDatabaseLoading]=useState(true);
  const [databaseError,setDatabaseError]=useState("");
  const [databasePrices,setDatabasePrices]=useState<Array<{id:string;price:number;observed_at:string;valid_until:string|null;source_url:string|null;price_basis:string;price_condition:string|null;price_per_kg:number|null;price_per_liter:number|null;products:{id:string;name:string;brand:string|null;quantity:string|null;gluten_evidence:string;category:string|null;package_amount:number|null;package_unit:string|null}[];stores:{name:string;chain:string|null;city:string;state:string}[]}>>([]);
  const [priceLoading,setPriceLoading]=useState(true);
  const [catalogLoading,setCatalogLoading]=useState(false);
  const [catalogError,setCatalogError]=useState("");
  const [saved,setSaved]=useState<string[]>(()=>storage.read("gz:saved:"+userId,[]));
  const [savedRecipes,setSavedRecipes]=useState<string[]>(()=>storage.read("gz:recipes:"+userId,[]));
  const [search,setSearch]=useState("");
  const [category,setCategory]=useState<Category>("Todos");
  const [company,setCompany]=useState("Todas as empresas");
  const [onlySaved,setOnlySaved]=useState(false);
  const [sort,setSort]=useState("relevance");
  const [selected,setSelected]=useState<Offer|null>(null);
  const [selectedCatalogProduct,setSelectedCatalogProduct]=useState<(typeof databaseProducts)[number]|null>(null);
  const [confirmingProduct,setConfirmingProduct]=useState(false);
  const [productConfirmMessage,setProductConfirmMessage]=useState("");
  const [shareProduct,setShareProduct]=useState<ShareProduct|null>(null);
  const [showSubmit,setShowSubmit]=useState(false);
  const [mobileMenu,setMobileMenu]=useState(false);
  const [tutorialOpen,setTutorialOpen]=useState(false);
  useEffect(()=>{
    try {
      if(localStorage.getItem("gz:tutorial-completed:"+userId)!=="1") setTutorialOpen(true);
    } catch { setTutorialOpen(true); }
  },[userId]);
  const [page,setPage]=useState(()=>window.location.hash.replace("#","")||"inicio");
  const navigate=(next:string)=>{setPage(next);window.history.pushState(null,"","#"+next);setMobileMenu(false);window.scrollTo({top:0,behavior:"smooth"});};
  useEffect(()=>{
    const syncPage=()=>{
      const next=window.location.hash.replace("#","")||"inicio";
      setPage(next);
      window.scrollTo({top:0,behavior:"auto"});
    };
    window.addEventListener("hashchange",syncPage);
    window.addEventListener("popstate",syncPage);
    return()=>{window.removeEventListener("hashchange",syncPage);window.removeEventListener("popstate",syncPage);};
  },[]);
  const [isAdmin,setIsAdmin]=useState(false);
  const [isMetricsAdmin,setIsMetricsAdmin]=useState(false);
  useEffect(()=>{
    let active=true;
    if(!supabase){setIsAdmin(false);return ()=>{active=false;};}
    void (async()=>{
      try {
        const {data,error}=await supabase.rpc("is_app_admin");
        if(active)setIsAdmin(!error&&data===true);
      } catch {
        if(active)setIsAdmin(false);
      }
    })();
    return ()=>{active=false;};
  },[userId]);
  useEffect(()=>{let active=true;setIsMetricsAdmin(false);if(userId.startsWith("visitor-")||!supabase){return()=>{active=false;};}void (async()=>{try{const {data,error}=await supabase.rpc("is_primary_metrics_admin");if(active)setIsMetricsAdmin(!error&&data===true&&!userId.startsWith("visitor-"));}catch{if(active)setIsMetricsAdmin(false);}})();return()=>{active=false;};},[userId]);
  const canViewMetrics=!userId.startsWith("visitor-")&&isMetricsAdmin;
  const [notice,setNotice]=useState("");
  const [form,setForm]=useState({name:"",brand:"",store:"",price:"",category:"Padaria e biscoitos"});

  useEffect(()=>storage.write("gz:offers:"+userId,offers),[offers]);

  useEffect(()=>{const term=search.trim();const client=supabase;if(term.length<2||!client)return;const timer=window.setTimeout(()=>{void client.rpc("track_analytics_event",{p_event_name:"search",p_page_name:page,p_session_id:analyticsSessionId()});},900);return()=>window.clearTimeout(timer);},[search,page,userId]);
  useEffect(() => {
    const term = search.trim();
    if (term.length < 3) { setCatalogProducts([]); setCatalogError(""); setCatalogLoading(false); return; }
    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      setCatalogLoading(true); setCatalogError("");
      if (supabase) void supabase.rpc("track_analytics_event",{p_event_name:"search",p_page_name:page,p_entity_type:null,p_entity_id:null,p_session_id:analyticsSessionId()});
      try { setCatalogProducts(await searchOpenFoodFacts(term, controller.signal)); }
      catch (error) { if (!controller.signal.aborted) setCatalogError(error instanceof Error ? error.message : "Falha na consulta ao catálogo público."); }
      finally { if (!controller.signal.aborted) setCatalogLoading(false); }
    }, 650);
    return () => { window.clearTimeout(timeout); controller.abort(); };
  }, [search]);
  useEffect(()=>storage.write("gz:saved:"+userId,saved),[saved]);
  useEffect(()=>storage.write("gz:recipes:"+userId,savedRecipes),[savedRecipes]);
  useEffect(()=>{let active=true;(async()=>{const client=supabase;if(!client){if(active){setDatabaseError("Conexão com o banco indisponível.");setDatabaseLoading(false);}return;}const {data,error}=await client.from("products").select("id,barcode,name,brand,quantity,image_url,source,source_url,gluten_evidence,category,package_amount,package_unit,product_description,label_gluten_claim,ingredients,allergens,traces,lactose_evidence").order("name");if(!active)return;if(error){setDatabaseError("Não foi possível carregar o catálogo do banco: "+error.message);}else{setDatabaseProducts((data||[]) as typeof databaseProducts);}setDatabaseLoading(false);})();return()=>{active=false;};},[]);
  useEffect(()=>{let active=true;(async()=>{const client=supabase;if(!client){if(active)setPriceLoading(false);return;}const today=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());const freshnessCutoff=new Date(Date.now()-7*24*60*60*1000).toISOString();const {data:nearbyIds,error:nearbyError}=await client.rpc("nearby_store_ids",{p_lat:activeLocation.latitude,p_lng:activeLocation.longitude,p_radius_m:30000,p_city:activeLocation.city||null,p_state:activeLocation.state||null,p_neighborhood:activeLocation.neighborhood||null});if(!active)return;if(nearbyError){console.warn("Não foi possível localizar lojas próximas:",nearbyError.message);setDatabasePrices([]);setPriceLoading(false);return;}const storeIds=(nearbyIds||[]).map((row:{store_id:string})=>row.store_id);if(!storeIds.length){setDatabasePrices([]);setPriceLoading(false);return;}const {data,error}=await client.from("price_observations").select("id,price,observed_at,valid_until,source_url,price_basis,price_condition,price_per_kg,price_per_liter,products(id,name,brand,quantity,gluten_evidence,category,package_amount,package_unit),stores!inner(id,name,chain,city,state)").in("store_id",storeIds).in("verification_status",["source_verified","receipt_verified","retailer_confirmed"]).not("valid_until","is",null).gte("valid_until",today).gte("observed_at",freshnessCutoff).order("observed_at",{ascending:false});if(!active)return;if(error){console.warn("Não foi possível carregar preços verificados:",error.message);}else{setDatabasePrices((data||[]) as typeof databasePrices);}setPriceLoading(false);})();return()=>{active=false;};},[activeLocation.latitude,activeLocation.longitude,activeLocation.city,activeLocation.state,activeLocation.neighborhood]);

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
    if(!matches.length) return "Conferir preços na sua região";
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
      <a className="brand" href="#inicio" aria-label="GlútenLac início"><img className="brand-image" src="/glutenlac-logo.webp" alt="GlútenLac" /></a>
      <nav className={mobileMenu?"desktop-nav open":"desktop-nav"} aria-label="Navegação principal">
        <a className={page==="produtos"?"active nav-products":"nav-products"} href="#produtos" onClick={event=>{event.preventDefault();setOnlySaved(false);navigate("produtos");}}>Produtos</a>
        <a className={page==="onde-encontrar"?"active nav-places":"nav-places"} href="#onde-encontrar" onClick={event=>{event.preventDefault();navigate("onde-encontrar");}}>Estabelecimentos</a><a className={page==="receitas"?"active nav-recipes":"nav-recipes"} href="#receitas" onClick={event=>{event.preventDefault();navigate("receitas");}}>Receitas</a><a className={page==="contribuicoes"?"active nav-community":"nav-community"} href="#contribuicoes" onClick={event=>{event.preventDefault();navigate("contribuicoes");}}>Contribuições</a><a className={page==="experiencias"?"active nav-experiences":"nav-experiences"} href="#experiencias" onClick={event=>{event.preventDefault();navigate("experiencias");}}>Experiências</a><a className={page==="avaliacoes"?"active nav-reviews":"nav-reviews"} href="#avaliacoes" onClick={event=>{event.preventDefault();navigate("avaliacoes");}}>Avaliações</a><a className={page==="pontos"?"active nav-community":"nav-community"} href="#pontos" onClick={event=>{event.preventDefault();navigate("pontos");}}>Meus pontos</a>{isAdmin&&<a className={page==="admin"?"active":""} href="#admin" onClick={event=>{event.preventDefault();navigate("admin");}}>Moderação</a>}<a className={page==="metricas"?"active":""} href="#metricas" onClick={event=>{event.preventDefault();navigate("metricas");}}>Métricas</a><a className={page==="como-funciona"?"active":""} href="#como-funciona" onClick={event=>{event.preventDefault();navigate("como-funciona");}}>Como funciona</a>
        <button className="gz-tutorial-menu-link" type="button" onClick={()=>{setTutorialOpen(true);setMobileMenu(false);}}><CircleHelp size={16}/> Ajuda / Tutorial</button>
        <span className="nav-location"><MapPin size={15}/> Sua região autorizada</span>
      </nav>
      <div className="top-actions">
        <a className="download-app-nav" href="/?baixar=1" aria-label="Baixar aplicativo"><Download size={16}/><span>Baixar app</span></a>
        <button className={onlySaved?"saved-button active":"saved-button"} type="button" onClick={()=>{setOnlySaved(true);setCategory("Todos");navigate("salvos");}} aria-pressed={page==="salvos"}><Bookmark size={16}/><span>Salvos</span><b>{saved.length+savedRecipes.length}</b></button>
        <button className="account-exit" type="button" onClick={()=>{void supabase?.auth.signOut();}} aria-label="Sair da conta" title="Sair da conta"><LogOut size={16}/></button><button className="diet-preferences-trigger" type="button" onClick={()=>setPreferencesOpen(true)}>Restrições</button><button className="mobile-menu" type="button" aria-label={mobileMenu?"Fechar menu":"Abrir menu"} aria-expanded={mobileMenu} onClick={()=>setMobileMenu(!mobileMenu)}>{mobileMenu?<X size={18}/>:<Menu size={18}/>}<span>MENU</span></button>
      </div>
    </header>

    <main className="page-main">
      {userId.startsWith("visitor-")&&<aside className="visitor-prompt" role="status"><div><strong>Você está no modo visitante.</strong><span>Explore o GlútenLac sem cadastro. Crie sua conta para ter uma experiência personalizada.</span></div><a href="/?cadastro=1">Criar minha conta <ArrowRight size={15}/></a></aside>}
      {page==="inicio"&&<SocialHomePage isAdmin={isAdmin}/>}

      {(page==="produtos"||page==="salvos")&&<>
      {notice&&<div className="notice" role="status"><Info size={17}/>{notice}<button onClick={()=>setNotice("")} aria-label="Fechar aviso"><X size={16}/></button></div>}

      <section className="search-panel" id="produtos">
        <div className="search-heading"><div><span className="section-kicker">DESCUBRA O QUE ESTÁ PERTO</span><h2>Ofertas e produtos</h2></div><span className="demo-pill"><span className="live-dot"/> Catálogo público + ofertas locais</span></div>
        <label className="search-box"><Search size={20}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Busque produto, marca ou mercado..." aria-label="Buscar produto, marca ou mercado"/>{search&&<button type="button" aria-label="Limpar busca" onClick={()=>setSearch("")}><X size={17}/></button>}</label>
        <div className="toolbar"><div className="category-row" aria-label="Filtrar por categoria">{categories.map(item=><button key={item} type="button" className={category===item?"category-chip selected":"category-chip"} onClick={()=>setCategory(item)}>{item}</button>)}</div><label className="sort-control"><ArrowDownUp size={15}/><span>Ordenar:</span><select value={sort} onChange={e=>setSort(e.target.value)} aria-label="Ordenar ofertas"><option value="relevance">Relevância</option><option value="price-asc">Menor preço</option><option value="price-desc">Maior preço</option><option value="discount">Maior desconto</option></select></label></div>
        <div className="company-filter" aria-label="Filtrar por supermercado ou comércio"><span>Empresas:</span><button type="button" className={company==="Todas as empresas"?"category-chip selected":"category-chip"} onClick={()=>setCompany("Todas as empresas")}>Todas</button>{Array.from(new Set(databasePrices.map(row=>row.stores?.[0]?.chain||row.stores?.[0]?.name).filter(Boolean))).sort().map(name=><button type="button" key={name} className={company===name?"category-chip selected":"category-chip"} onClick={()=>setCompany(name!)}>{name}</button>)}</div>
        <div className="results-heading"><div><h3>{page==="salvos"?"Sua lista de Salvos":onlySaved?"Sua lista de favoritos":"Explore as oportunidades"}</h3><span>{page==="salvos"?visibleOffers.length+savedRecipes.length:visibleOffers.length} {(page==="salvos"?visibleOffers.length+savedRecipes.length:visibleOffers.length)===1?"item encontrado":"itens encontrados"}</span></div><button className="add-offer" type="button" onClick={()=>setShowSubmit(true)}><Plus size={16}/> Sugerir oferta</button></div>
        {catalogLoading&&<p className="catalog-status" role="status">Consultando catálogo público…</p>}
        {catalogError&&<p className="catalog-error" role="alert">{catalogError}</p>}
        {catalogProducts.length>0&&<section className="catalog-results" aria-label="Resultados do catálogo público"><div className="catalog-heading"><h3>Produtos no catálogo aberto</h3><span>Open Food Facts · dados comunitários, não ofertas verificadas</span></div><div className="catalog-list">{catalogProducts.map(product=><article className="catalog-item" key={product.code}><div className="catalog-thumb">{(product.image_front_url||product.image_front_small_url)?<img src={product.image_front_url||product.image_front_small_url} alt="" loading="lazy"/>:<span>{(product.product_name||"P").slice(0,1).toUpperCase()}</span>}</div><div className="catalog-copy"><strong>{product.product_name||"Produto sem nome"}</strong><span>{product.brands||"Marca não informada"}{product.quantity?" · "+product.quantity:""}</span><small>{product.ingredients_text?"Ingredientes cadastrados na fonte":"Ingredientes não informados na base"} · Situação do glúten não confirmada pelo app</small></div><a href={"https://world.openfoodfacts.org/product/"+encodeURIComponent(product.code)} target="_blank" rel="noreferrer">Ver fonte</a></article>)}</div></section>}
        <section className="catalog-results" aria-label="Catálogo de produtos cadastrados no banco">
          <div className="catalog-heading"><h3>Catálogo de produtos compatíveis com suas restrições</h3><span>Produtos cadastrados; disponibilidade local e preço dependem de confirmação nas lojas próximas</span></div>
          {databaseLoading&&<p className="catalog-status">Carregando catálogo do banco…</p>}
          {databaseError&&<p className="catalog-error" role="alert">{databaseError}</p>}
          {!databaseLoading&&!databaseError&&databaseProducts.filter(p=>{if(!productMatchesDiet(p))return false;const q=search.trim().toLocaleLowerCase("pt-BR");return (category==="Todos"||p.category===category)&&(company==="Todas as empresas"||databasePrices.some(row=>row.products?.[0]?.id===p.id&&(row.stores?.[0]?.chain||row.stores?.[0]?.name)===company))&&(!q||[p.name,p.brand||"",p.quantity||"",p.category||"",...databasePrices.filter(row=>row.products?.[0]?.id===p.id).map(row=>row.stores?.[0]?.name||"")].join(" ").toLocaleLowerCase("pt-BR").includes(q));}).map(product=><article className="catalog-item catalog-product-card" key={product.id} onClick={()=>{setSelectedCatalogProduct(product);setProductConfirmMessage("");void supabase?.rpc("track_analytics_event",{p_event_name:"product_view",p_page_name:"produtos",p_entity_type:"product",p_entity_id:product.id});}} role="button" tabIndex={0} onKeyDown={event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();setSelectedCatalogProduct(product);}}}>
            <ProductImage name={product.name} brand={product.brand} barcode={product.barcode} imageUrl={product.image_url}/>
            <div className="catalog-copy"><strong>{product.name}</strong><span>{product.brand||"Marca não informada"}{product.quantity?" · "+product.quantity:""} · {product.category||"Categoria pendente"}</span><small>Glúten: {glutenLabel(product.gluten_evidence)} · Lactose: {product.lactose_evidence==="manufacturer_confirmed"?"Fabricante confirmou ausência":"Não confirmado"}</small><span className="catalog-card-price">{productPriceSummary(product.id)}</span><button className="catalog-detail-button" type="button" onClick={event=>{event.stopPropagation();setSelectedCatalogProduct(product);setProductConfirmMessage("");}}>Ver informações do produto <ArrowRight size={14}/></button></div>
            <div className="catalog-item-actions"><a href={product.source_url||"#"} target="_blank" rel="noreferrer">{product.source==="ofertasuper_canoas"?"Ver fonte: OfertaSuper":product.source==="atacadao_folheto_dez2026"?"Ver fonte: Atacadão":"Ver fonte"}</a><button className="product-share-button" type="button" onClick={()=>{void supabase?.rpc("track_analytics_event",{p_event_name:"product_share",p_page_name:"produtos",p_entity_type:"product",p_entity_id:product.id});setShareProduct({id:product.id,name:product.name,brand:product.brand,quantity:product.quantity,image_url:product.image_url,gluten_evidence:product.gluten_evidence});}}><Share2 size={15}/> Compartilhar</button></div>
          </article>)}
          {!databaseLoading&&!databaseError&&databaseProducts.length===0&&<p className="community-empty">Ainda não há produtos cadastrados com essa classificação. Você pode consultar o catálogo público ou sugerir um produto.</p>}
        </section>
        <section className="catalog-results" aria-label="Ofertas com preço verificado">
          <div className="catalog-heading"><h3>Preços de encartes e lojas</h3><span>Somente preços com fonte e validade informadas</span></div>
          {priceLoading&&<p className="catalog-status">Consultando preços…</p>}
          {!priceLoading&&databasePrices.filter(row=>{const p=row.products?.[0];const store=row.stores?.[0];const q=search.trim().toLocaleLowerCase("pt-BR");return p&&(category==="Todos"||p.category===category)&&(company==="Todas as empresas"||(store?.chain||store?.name)===company)&&(!q||[p.name,p.brand||"",p.category||"",store?.name||"",store?.chain||""].join(" ").toLocaleLowerCase("pt-BR").includes(q));}).map(row=><article className="catalog-item" key={row.id}>
            <div className="catalog-thumb"><span>R$</span></div>
            <div className="catalog-copy"><strong>{row.products?.[0]?.name||"Produto"}</strong><span>{row.products?.[0]?.brand||"Marca não identificada"} · {row.products?.[0]?.quantity||"Quantidade não informada"} · {row.products?.[0]?.category||"Categoria pendente"} · {row.stores?.[0]?.name||"Loja"} — {row.stores?.[0]?.city||"Região não informada"}/{row.stores?.[0]?.state||"RS"}</span><small>Preço {money(Number(row.price))}{unitPriceSummary(row)} · observado em {new Date(row.observed_at).toLocaleDateString("pt-BR")} · válido até {row.valid_until?new Date(row.valid_until+"T12:00:00").toLocaleDateString("pt-BR"):"não informado"}{row.price_condition?" · "+row.price_condition:""} · glúten: {glutenLabel(row.products?.[0]?.gluten_evidence||"unknown")}</small></div>
            {row.source_url&&<a href={row.source_url} target="_blank" rel="noreferrer">Ver encarte</a>}
          </article>)}
          {!priceLoading&&databasePrices.length===0&&<div className="community-empty"><p>Ainda não encontramos ofertas ou preços verificados e atualizados nesta região.</p><button type="button" className="add-offer" onClick={()=>{setShowSubmit(true);navigate("produtos");}}><Plus size={16}/> Contribuir com uma oferta</button></div>}
        </section>
        {visibleOffers.length>0?<div className="offer-grid">{visibleOffers.map(offer=><article className="offer-card" key={offer.id}>
          <button className={saved.includes(offer.id)?"heart-button saved":"heart-button"} type="button" aria-label={saved.includes(offer.id)?"Remover dos favoritos":"Salvar nos favoritos"} aria-pressed={saved.includes(offer.id)} onClick={()=>toggleSaved(offer.id)}><Heart size={18} fill={saved.includes(offer.id)?"currentColor":"none"}/></button>
          <button className="product-visual-button" type="button" onClick={()=>setSelected(offer)} aria-label={`Ver detalhes de ${offer.name}`}><div className={`product-visual ${offer.imageTone}`}><span className="product-initials">{offer.initials}</span>{offer.previousPrice&&<span className="offer-tag">Oferta</span>}</div></button>
          <div className="offer-info"><span className="product-brand">{offer.brand}</span><button className="product-title" type="button" onClick={()=>setSelected(offer)}>{offer.name}</button><div className="price-line"><strong>{money(offer.price)}</strong>{offer.previousPrice&&<del>{money(offer.previousPrice)}</del>}</div><div className="store-line"><Store size={14}/>{offer.store}<span>· {offer.city}</span></div><div className="verification-note"><ShieldAlert size={14}/><span>{verificationLabel(offer.verification)}</span></div><button className="details-link" type="button" onClick={()=>setSelected(offer)}>Ver detalhes <ArrowRight size={14}/></button></div>
        </article>)}</div>:page==="salvos"&&savedRecipes.length>0?null:<div className="empty-state"><Search size={26}/><strong>{page==="salvos"?"Nenhum item salvo":"Nenhuma oferta cadastrada nesta região"}</strong><span>{page==="salvos"?"Salve uma receita ou produto para encontrá-lo aqui.":"Ainda não há ofertas com preço verificado. Você pode sugerir uma oferta para revisão da comunidade."}</span><button type="button" onClick={()=>{if(page==="salvos"){setSearch("");setCategory("Todos");setOnlySaved(false);navigate("produtos");}else setShowSubmit(true);}}>{page==="salvos"?"Explorar produtos":"Contribuir com uma oferta"}</button></div>}
      </section>

      </>}
      {page==="onde-encontrar"&&<div className="page-sector sector-places"><DirectoryPage location={activeLocation} onLocationChange={setActiveLocation} dietPreferences={dietPreferences}/></div>}
      {(page==="receitas"||page==="salvos")&&<div className="page-sector sector-recipes"><RecipesPage userId={userId} savedIds={savedRecipes} onlySaved={page==="salvos"} onSavedChange={setSavedRecipes}/></div>}
      {page==="contribuicoes"&&<div className="page-sector sector-community"><CommunityPage userId={userId}/></div>}
      {page==="avaliacoes"&&<div className="page-sector sector-reviews"><ReviewsPage userId={userId}/></div>}
      {page==="pontos"&&<div className="page-sector"><RewardsPage userId={userId}/></div>}
      {page==="experiencias"&&<div className="page-sector sector-experiences"><CommunityExperiencePage userId={userId}/></div>}
      {page==="metricas"&&canViewMetrics&&<MetricsPage/>}{page==="metricas"&&!canViewMetrics&&<section className="safety-panel"><h2>Acesso restrito</h2><p>O painel de métricas é exclusivo da sessão autenticada do e-mail administrador principal.</p><button type="button" onClick={()=>navigate("inicio")}>Voltar ao início</button></section>}
      {page==="como-funciona"&&<section className="safety-panel page-safety" id="como-funciona"><div className="safety-icon"><ShieldCheck size={24}/></div><div className="safety-copy"><h3>Como funciona o GlútenLac</h3><p>Encontre produtos, estabelecimentos e receitas com informações para alimentação sem glúten e sem lactose. Confira sempre a origem dos dados, ingredientes e alertas de alergênicos.</p><ol><li><strong>Informe sua região:</strong> use o GPS ou escolha cidade e estado.</li><li><strong>Pesquise:</strong> encontre produtos, comércios e restaurantes com indicação de opções sem glúten e/ou sem lactose.</li><li><strong>Compare:</strong> consulte preços quando houver registros verificados e vigentes.</li><li><strong>Salve:</strong> reúna produtos e receitas na lista Salvos.</li><li><strong>Contribua:</strong> envie produtos, ofertas, experiências e avaliações para revisão antes da publicação.</li><li><strong>Confirme:</strong> verifique rótulos, ingredientes, traços e procedimentos com o fabricante ou estabelecimento para as duas restrições.</li></ol></div></section>}
      {page==="admin"&&isAdmin&&<div className="admin-route"><AdminPage onAdminChange={setIsAdmin}/></div>}
    </main>
    <footer><a className="brand footer-brand" href="#inicio"><img className="brand-image" src="/glutenlac-logo.webp" alt="GlútenLac" /></a><span>Informação clara. Escolhas conscientes.</span><span>© {new Date().getFullYear()} GlútenLac</span></footer>

    {selectedCatalogProduct&&<div className="modal-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setSelectedCatalogProduct(null);}}><section className="modal catalog-product-modal" role="dialog" aria-modal="true" aria-labelledby="catalog-product-title"><button className="modal-close" type="button" onClick={()=>setSelectedCatalogProduct(null)} aria-label="Fechar"><X/></button><ProductImage name={selectedCatalogProduct.name} brand={selectedCatalogProduct.brand} barcode={selectedCatalogProduct.barcode} imageUrl={selectedCatalogProduct.image_url}/><span className="section-kicker">INFORMAÇÕES DO PRODUTO</span><h2 id="catalog-product-title">{selectedCatalogProduct.name}</h2><p className="modal-brand">{selectedCatalogProduct.brand||"Marca não informada"} · {selectedCatalogProduct.quantity||"Quantidade não informada"} · {selectedCatalogProduct.category||"Categoria não informada"}</p><div className="verification-box"><ShieldAlert size={19}/><div><strong>Informação sobre glúten</strong><p>{glutenLabel(selectedCatalogProduct.gluten_evidence)}. Confira sempre o rótulo e as informações do fabricante.</p></div></div><div className="product-confirm-points"><button type="button" className="add-offer" disabled={confirmingProduct||userId.startsWith("visitor-")} onClick={async()=>{if(!supabase)return;setConfirmingProduct(true);setProductConfirmMessage("");const {data,error}=await supabase.rpc("confirm_product_information",{p_product_id:selectedCatalogProduct.id});if(error)setProductConfirmMessage(error.message.includes("Entre na sua conta")?"Entre na sua conta para acumular pontos.":"Não foi possível registrar sua confirmação. Tente novamente.");else setProductConfirmMessage(data===15?"Confirmação registrada: +15 pontos!": "Você já confirmou este produto anteriormente.");setConfirmingProduct(false);}}><CheckCircle2 size={16}/>{confirmingProduct?"Registrando…": "Confirmar informações corretas · +15 pontos"}</button>{productConfirmMessage&&<p role="status">{productConfirmMessage}</p>}{userId.startsWith("visitor-")&&<small>Entre na sua conta para ganhar pontos.</small>}</div><div className="modal-meta"><span><Store size={15}/> {productPriceSummary(selectedCatalogProduct.id)}</span>{selectedCatalogProduct.product_description&&<span><Info size={15}/> {selectedCatalogProduct.product_description}</span>}{selectedCatalogProduct.ingredients&&<span><Info size={15}/> Ingredientes: {selectedCatalogProduct.ingredients}</span>}{selectedCatalogProduct.allergens&&<span><ShieldAlert size={15}/> Alérgenos: {selectedCatalogProduct.allergens}</span>}{selectedCatalogProduct.traces&&<span><ShieldAlert size={15}/> Pode conter/traços: {selectedCatalogProduct.traces}</span>}{selectedCatalogProduct.source_url&&<span><ArrowRight size={15}/><a href={selectedCatalogProduct.source_url} target="_blank" rel="noreferrer">Consultar fonte original</a></span>}</div><p className="modal-disclaimer">A disponibilidade, o preço e a empresa vendedora dependem dos registros de ofertas e lojas existentes para este produto e da região pesquisada. Dados não disponíveis não serão inventados.</p></section></div>}
    {selected&&<div className="modal-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setSelected(null);}}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="detail-title"><button className="modal-close" type="button" onClick={()=>setSelected(null)} aria-label="Fechar"><X/></button><span className="section-kicker">DETALHES DO PRODUTO</span><h2 id="detail-title">{selected.name}</h2><p className="modal-brand">{selected.brand} · {selected.category}</p><div className="modal-price">{money(selected.price)} {selected.previousPrice&&<del>{money(selected.previousPrice)}</del>}</div><div className="modal-meta"><span><Store size={15}/>{selected.store}</span><span><MapPin size={15}/>{selected.city}</span><span><Clock3 size={15}/>Atualizado em {selected.updatedAt}</span></div><div className="verification-box"><ShieldAlert size={19}/><div><strong>Status: {verificationLabel(selected.verification)}</strong><p>{selected.description} Este cadastro não comprova ausência de glúten.</p></div></div><p className="modal-disclaimer">Antes de consumir, confira a lista de ingredientes, os alertas de alergênicos e a declaração sobre glúten na embalagem. Em caso de dúvida, consulte o fabricante.</p><button className="primary-action" type="button" onClick={()=>toggleSaved(selected.id)}>{saved.includes(selected.id)?<Check size={17}/>:<Bookmark size={17}/>} {saved.includes(selected.id)?"Salvo nos favoritos":"Salvar nos favoritos"}</button></section></div>}

    {preferencesOpen&&<div className="modal-backdrop dietary-backdrop"><section className="modal dietary-modal" role="dialog" aria-modal="true" aria-labelledby="dietary-title"><span className="section-kicker">PERSONALIZE SUA EXPERIÊNCIA</span><h2 id="dietary-title">Você possui alguma restrição alimentar?</h2><p className="modal-brand">Selecione uma ou as duas opções. O GlútenLac priorizará informações confirmadas para suas escolhas.</p><div className="dietary-options"><label><input type="checkbox" checked={dietPreferences.includes("gluten")} onChange={e=>setDietPreferences(current=>e.target.checked?[...current,"gluten"]:current.filter(x=>x!=="gluten"))}/><span><strong>Glúten</strong><small>Produtos e locais com opções sem glúten.</small></span></label><label><input type="checkbox" checked={dietPreferences.includes("lactose")} onChange={e=>setDietPreferences(current=>e.target.checked?[...current,"lactose"]:current.filter(x=>x!=="lactose"))}/><span><strong>Lactose</strong><small>Produtos e locais com opções sem lactose.</small></span></label></div><p className="dietary-safety-note">Informações não confirmadas não serão tratadas como seguras. A ausência de lactose não significa ausência de proteína do leite.</p><button className="primary-action" type="button" onClick={()=>saveDietPreferences(dietPreferences)}>Salvar minhas preferências</button><button className="gate-back" type="button" onClick={()=>saveDietPreferences([])}>Continuar sem selecionar</button></section></div>}
    {tutorialOpen&&<Tutorial userId={userId} onClose={()=>setTutorialOpen(false)}/>}
    {shareProduct&&<ProductShare product={shareProduct} onClose={()=>setShareProduct(null)}/>}
    {showSubmit&&<div className="modal-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setShowSubmit(false);}}><section className="modal submit-modal" role="dialog" aria-modal="true" aria-labelledby="submit-title"><button className="modal-close" type="button" onClick={()=>setShowSubmit(false)} aria-label="Fechar"><X/></button><span className="section-kicker">AJUDE A COMUNIDADE</span><h2 id="submit-title">Sugerir uma oferta</h2><p className="modal-brand">O envio ficará salvo somente neste dispositivo. Ainda não será publicado como oferta regional.</p><form onSubmit={submitOffer} className="offer-form"><label>Nome do produto<input required maxLength={90} value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="Ex.: Biscoito de arroz"/></label><label>Marca<input maxLength={60} value={form.brand} onChange={e=>setForm({...form,brand:e.target.value})} placeholder="Nome da marca"/></label><label>Mercado ou loja<input required maxLength={80} value={form.store} onChange={e=>setForm({...form,store:e.target.value})} placeholder="Onde encontrou?"/></label><div className="form-row"><label>Preço (R$)<input required inputMode="decimal" value={form.price} onChange={e=>setForm({...form,price:e.target.value})} placeholder="0,00"/></label><label>Categoria<select value={form.category} onChange={e=>setForm({...form,category:e.target.value})}>{categories.filter(x=>x!=="Todos").map(x=><option key={x}>{x}</option>)}</select></label></div><div className="form-warning"><ShieldAlert size={16}/> A oferta será marcada como não verificada. Não use este cadastro como confirmação de que o produto é seguro para consumo.</div><button className="primary-action" type="submit"><Plus size={17}/> Salvar sugestão neste dispositivo</button></form></section></div>}
  </div>;
}

export default function App() {
  useEffect(() => {
    const client = supabase;
    if (!client) return;
    let sessionId = "";
    try {
      sessionId = sessionStorage.getItem("gz:analytics-session") || crypto.randomUUID();
      sessionStorage.setItem("gz:analytics-session", sessionId);
    } catch {
      sessionId = crypto.randomUUID();
    }
    const recordPageView = async () => {
      const params = new URLSearchParams(window.location.search);
      const pageName = params.has("baixar") ? "download" : params.has("sharedProduct") ? "compartilhamento" : (window.location.hash.replace(/^#/, "") || "inicio").slice(0, 80);
      const referrerHost = (() => { try { return document.referrer ? new URL(document.referrer).hostname.replace(/^www\\./, "").slice(0, 120) : null; } catch { return null; } })();
      const rawUtm = params.get("utm_source");
      const host = (referrerHost || "").toLowerCase();
      const inferredSource = rawUtm ? rawUtm.toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 40)
        : /google\\./.test(host) ? "google" : /bing\\./.test(host) ? "bing" : /linkedin\\./.test(host) ? "linkedin"
        : /instagram\\./.test(host) ? "instagram" : /facebook\\.|fb\\./.test(host) ? "facebook"
        : /whatsapp\\./.test(host) ? "whatsapp" : referrerHost ? "outro_site" : "acesso_direto";
      try {
        const { error } = await client.rpc("track_analytics_event", {
          p_event_name: "page_view", p_page_name: pageName, p_session_id: sessionId,
          p_source: inferredSource, p_referrer_host: referrerHost, p_user_agent: navigator.userAgent,
        });
        if (error) console.warn("Falha ao registrar visualização:", error.message);
      } catch (error) { console.warn("Não foi possível registrar a visita:", error); }
    };
    void recordPageView();
    window.addEventListener("hashchange", recordPageView);
    return () => window.removeEventListener("hashchange", recordPageView);
  }, []);
  const params = new URLSearchParams(window.location.search);
  return <Suspense fallback={<main role="status" style={{minHeight:"100vh",display:"grid",placeItems:"center",padding:24,color:"#24543b",fontWeight:700}}>Carregando GlútenLac…</main>}>
    {params.has("sharedProduct")
      ? <ShareLanding/>
      : <AccessGate>{(userId,location)=><MarketplaceApp userId={userId} location={location}/>}</AccessGate>}
  </Suspense>;
}
