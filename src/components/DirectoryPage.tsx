import { useEffect, useMemo, useState } from "react";
import { Clock3, ExternalLink, Globe, LoaderCircle, LocateFixed, MapPin, Navigation, Phone, Search, ShieldCheck, Store, Utensils, Wheat } from "lucide-react";
import { requestUserLocation, resolveUserRegion } from "../lib/location";
import { supabase } from "../lib/supabase";

type UserLocality = { latitude:number; longitude:number; accuracy:number; city?:string|null; state?:string|null; neighborhood?:string|null };
type Establishment = {
  id: string;
  name: string;
  establishment_type: "restaurant" | "bakery" | "market" | "health_store" | "food_supplier" | "other";
  address: string;
  neighborhood: string | null;
  city: string;
  state: string;
  postal_code: string | null;
  phone: string | null;
  whatsapp: string | null;
  website: string | null;
  opening_hours: string | null;
  gluten_category: "dedicated_gluten_free" | "controlled_cross_contact" | "gluten_free_options" | "availability_unconfirmed" | "shared_kitchen";
  gluten_details: string | null;
  source_name: string;
  source_url: string;
  source_checked_at: string;
  latitude: number | null;
  longitude: number | null;
  image_url: string | null;
  image_source_url: string | null;
  image_source_name: string | null;
  public_details?: string | null;
  distance_km?: number | null;
  external?: boolean;
};

type OSMElement = { type:string; id:number; lat?:number; lon?:number; center?:{lat:number;lon:number}; tags?:Record<string,string> };
const typeLabel: Record<Establishment["establishment_type"], string> = {
  restaurant: "Restaurante", bakery: "Padaria e confeitaria", market: "Supermercado e mercado",
  health_store: "Loja de produtos naturais", food_supplier: "Fornecedor de alimentos", other: "Comércio e serviços"
};
const glutenLabel: Record<Establishment["gluten_category"], string> = {
  dedicated_gluten_free: "100% sem glúten — declaração pública",
  controlled_cross_contact: "Controle de contaminação informado",
  gluten_free_options: "Oferece opções sem glúten",
  availability_unconfirmed: "Opções sem glúten não confirmadas",
  shared_kitchen: "Cozinha compartilhada"
};
const distanceBetween = (a:number,b:number,c:number,d:number) => {
  const rad=(n:number)=>n*Math.PI/180, dl=rad(c-a), dn=rad(d-b);
  const h=Math.sin(dl/2)**2+Math.cos(rad(a))*Math.cos(rad(c))*Math.sin(dn/2)**2;
  return 6371*2*Math.atan2(Math.sqrt(h),Math.sqrt(1-h));
};
const addressOf = (p:Establishment) => [p.address,p.neighborhood,p.city,p.state,p.postal_code,"Brasil"].filter(Boolean).join(", ");
const mapSearch = (p:Establishment) => "https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(p.latitude!=null&&p.longitude!=null ? p.latitude+","+p.longitude : p.name+", "+addressOf(p));
const mapRoute = (p:Establishment) => "https://www.google.com/maps/dir/?api=1&destination="+encodeURIComponent(p.latitude!=null&&p.longitude!=null ? p.latitude+","+p.longitude : addressOf(p))+"&travelmode=driving";
const wazeRoute = (p:Establishment) => "https://waze.com/ul?"+(p.latitude!=null&&p.longitude!=null ? "ll="+p.latitude+"%2C"+p.longitude+"&navigate=yes" : "q="+encodeURIComponent(addressOf(p))+"&navigate=yes");
const first = (...values:(string|null|undefined)[]) => values.find(v=>v && v.trim())?.trim() || "";
function osmToPlace(el:OSMElement, location:UserLocality):Establishment|null {
  const t=el.tags||{}, lat=el.lat??el.center?.lat, lon=el.lon??el.center?.lon;
  if(lat==null || lon==null) return null;
  const amenity=t.amenity||"", shop=t.shop||"";
  // Reutiliza as tags já extraídas; evita redeclarar amenity e shop no mesmo escopo.
  const genericType=shop==="supermarket"?"Supermercado sem nome":shop==="convenience"?"Mercado/loja de conveniência sem nome":shop==="bakery"||amenity==="bakery"?"Padaria sem nome":["restaurant","fast_food","cafe","food_court","ice_cream"].includes(amenity)?"Estabelecimento de alimentação sem nome":shop==="health_food"||shop==="organic"?"Loja de produtos naturais sem nome":shop?"Comércio ("+shop+") sem nome":"Estabelecimento ("+amenity+") sem nome";
  const name=first(t.name,t["name:pt"],t.brand,t.operator,genericType);
  const type:Establishment["establishment_type"] =
    ["restaurant","fast_food","cafe","food_court","ice_cream"].includes(amenity) ? "restaurant" :
    shop==="bakery"||amenity==="bakery" ? "bakery" :
    ["supermarket","convenience","grocery","greengrocer"].includes(shop) ? "market" :
    ["health_food","organic"].includes(shop) ? "health_store" :
    ["wholesale","food","deli","butcher","cheese","seafood","farm"].includes(shop) ? "food_supplier" : "other";
  const city=first(t["addr:city"],location.city,"");
  const state=first(t["addr:state"],location.state,"");
  const street=[first(t["addr:street"]),first(t["addr:housenumber"])].filter(Boolean).join(", ") || first(t["addr:place"],t["addr:suburb"],"Endereço não informado no mapa");
  const neighborhood=first(t["addr:suburb"],t["addr:neighbourhood"],t["addr:district"])||null;
  const commons=first(t.wikimedia_commons);
  const image=first(t.image,commons ? "https://commons.wikimedia.org/wiki/Special:FilePath/"+encodeURIComponent(commons.replace(/^File:/,"")) : "");
  const glutenTag=first(t["diet:gluten_free"],t["diet:gluten_free:only"],t["gluten_free"]).toLowerCase();
  const dedicated=glutenTag==="only"||t["diet:gluten_free:only"]==="yes";
  const glutenCategory:Establishment["gluten_category"]=dedicated?"dedicated_gluten_free":(["yes","designated","available"].includes(glutenTag)?"gluten_free_options":"availability_unconfirmed");
  const details=[
    t.cuisine ? "Tipo de comida: "+t.cuisine : "",
    t.brand ? "Bandeira: "+t.brand : "",
    t.description ? t.description : "",
    glutenTag ? "Informação de dieta sem glúten cadastrada no OpenStreetMap: "+glutenTag : ""
  ].filter(Boolean).join(" · ");
  return {
    id:"osm-"+el.type+"-"+el.id,name,establishment_type:type,address:street,neighborhood,city,state,
    postal_code:first(t["addr:postcode"])||null,phone:first(t.phone,t["contact:phone"])||null,
    whatsapp:first(t["contact:whatsapp"])||null,website:first(t.website,t["contact:website"])||null,
    opening_hours:first(t.opening_hours)||null,gluten_category:glutenCategory,
    gluten_details:glutenCategory==="dedicated_gluten_free"?"A fonte pública indica atendimento exclusivamente sem glúten; confirme diretamente os procedimentos e a informação atual.":glutenCategory==="gluten_free_options"?"A fonte pública informa opção sem glúten; confirme ingredientes e prevenção de contaminação cruzada.":"Estabelecimento encontrado por localização. A fonte não confirma opções sem glúten; consulte antes de ir.",
    source_name:"OpenStreetMap",source_url:"https://www.openstreetmap.org/"+el.type+"/"+el.id,
    source_checked_at:new Date().toISOString().slice(0,10),latitude:lat,longitude:lon,
    image_url:image||null,image_source_url:image||null,image_source_name:image?"OpenStreetMap / Wikimedia Commons":null,
    public_details:details||null,distance_km:distanceBetween(location.latitude,location.longitude,lat,lon),external:true
  };
}
async function searchNearbyOSM(location:UserLocality,radiusKm:number):Promise<Establishment[]> {
  const around=Math.round(radiusKm*1000), lat=location.latitude, lon=location.longitude;
  // Busca apenas comércio alimentar e locais de alimentação; lojas sem relação com comida são excluídas.
  // A presença no mapa não comprova que o local tenha opções sem glúten: isso permanece sinalizado no cartão.
  const query='[out:json][timeout:60];(nwr(around:'+around+','+lat+','+lon+')["shop"~"supermarket|convenience|grocery|greengrocer|bakery|health_food|organic|deli|butcher|cheese|food|farm|beverages|confectionery|chocolate|frozen_food|pastry|tea|coffee"];nwr(around:'+around+','+lat+','+lon+')["amenity"~"restaurant|fast_food|cafe|food_court|bakery|ice_cream|marketplace"];);out center tags;';
  const endpoints=[
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
  ];
  let lastError:unknown;
  for(const endpoint of endpoints){
    try{
      // GET evita falhas de preflight/CORS que ocorrem com POST em alguns navegadores móveis.
      const url=endpoint+"?data="+encodeURIComponent(query);
      const response=await fetch(url,{
        method:"GET",
        headers:{"Accept":"application/json"},
        signal:AbortSignal.timeout(12000)
      });
      if(!response.ok) throw new Error("Servidor de mapas respondeu "+response.status);
      const json=await response.json() as {elements?:OSMElement[];remark?:string};
      if(json.remark) throw new Error("A base pública limitou esta consulta.");
      return (json.elements||[])
        .map(el=>osmToPlace(el,location))
        .filter((p):p is Establishment=>Boolean(p))
        .sort((a,b)=>(a.distance_km??999)-(b.distance_km??999));
    }catch(error){lastError=error;}
  }
  throw lastError instanceof Error ? lastError : new Error("Os servidores públicos de mapas não responderam.");
}

type CitySuggestion = { label:string; city:string; state:string; country:string; latitude:number; longitude:number; neighborhood?:string|null };

export default function DirectoryPage({ location, onLocationChange }: { location: UserLocality; onLocationChange?: (location:UserLocality)=>void }) {
  const [currentLocation,setCurrentLocation]=useState<UserLocality>(location);
  const [refreshingLocation,setRefreshingLocation]=useState(false);
  const [locationReady,setLocationReady]=useState(false);
  const [locationMessage,setLocationMessage]=useState("");
  const [items,setItems]=useState<Establishment[]>([]);
  const [radiusKm,setRadiusKm]=useState(10);
  const [searchTrigger,setSearchTrigger]=useState(0);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [kind,setKind]=useState<"all"|"restaurants"|"markets"|"specialty">("all");
  const [search,setSearch]=useState("");
  const [cityQuery,setCityQuery]=useState(location.city ? `${location.city}${location.state ? ", "+location.state : ""}` : "");
  const [citySuggestions,setCitySuggestions]=useState<CitySuggestion[]>([]);
  const [citySearching,setCitySearching]=useState(false);
  const [cityDropdownOpen,setCityDropdownOpen]=useState(false);
  const [showOtherRegions,setShowOtherRegions]=useState(false);
  const [nearbyStatus,setNearbyStatus]=useState("Buscando locais próximos pela sua localização…");
  const [nearbyProducts,setNearbyProducts]=useState<Array<{id:string;name:string;brand:string|null;quantity:string|null;gluten_evidence:string;category:string|null;price:number|null;observed_at:string|null;valid_until:string|null;source_url:string|null;store_name:string|null;store_city:string|null;store_state:string|null}>>([]);
  const [productsStatus,setProductsStatus]=useState("Localizando produtos com preço informado nas lojas próximas…");

  useEffect(()=>{setCurrentLocation(location);setCityQuery(location.city ? `${location.city}${location.state ? ", "+location.state : ""}` : "");},[location.latitude,location.longitude,location.city,location.state,location.neighborhood]);

  useEffect(()=>{
    const term=cityQuery.trim();
    if(term.length<2 || (currentLocation.city && term.toLocaleLowerCase("pt-BR")===`${currentLocation.city}${currentLocation.state?", "+currentLocation.state:""}`.toLocaleLowerCase("pt-BR"))){setCitySuggestions([]);setCitySearching(false);return;}
    const controller=new AbortController();
    const timer=window.setTimeout(async()=>{
      setCitySearching(true);
      try{
        const url=new URL("https://photon.komoot.io/api/");
        url.searchParams.set("q",term);url.searchParams.set("limit","7");url.searchParams.set("lang","pt");
        const response=await fetch(url.toString(),{headers:{Accept:"application/json"},signal:controller.signal});
        if(!response.ok)throw new Error("Busca de cidades indisponível");
        const data=await response.json() as {features?:Array<{geometry:{coordinates:[number,number]};properties:Record<string,string>}>};
        const suggestions=(data.features||[]).map(feature=>{
          const p=feature.properties;
          // Não usar county/district como cidade: isso selecionava a Região Metropolitana.
          const featureType=(p.type||p.osm_value||"").toLocaleLowerCase("pt-BR");
          const city=p.city||p.town||p.village||p.municipality||
            (["city","town","village","municipality"].includes(featureType)?p.name:"")||"";
          const state=p.state||"", country=p.country||"";
          return {label:[city,state,country].filter(Boolean).join(", "),city,state,country,latitude:feature.geometry.coordinates[1],longitude:feature.geometry.coordinates[0],neighborhood:p.district||p.suburb||p.neighbourhood||null};
        }).filter(item=>item.city&&["brasil","brazil"].includes(item.country.toLocaleLowerCase("pt-BR"))&&Number.isFinite(item.latitude)&&Number.isFinite(item.longitude));
        const unique=suggestions.filter((item,index)=>suggestions.findIndex(other=>other.city===item.city&&other.state===item.state)===index);
        if(!controller.signal.aborted){setCitySuggestions(unique);setCityDropdownOpen(true);}
      }catch(error){if(!controller.signal.aborted){setCitySuggestions([]);}}
      finally{if(!controller.signal.aborted)setCitySearching(false);}
    },700);
    return()=>{window.clearTimeout(timer);controller.abort();};
  },[cityQuery]);

  function chooseCity(city:CitySuggestion){
    const next:UserLocality={latitude:city.latitude,longitude:city.longitude,accuracy:0,city:city.city,state:city.state||null,neighborhood:city.neighborhood||null};
    setCurrentLocation(next);setLocationReady(true);setCityQuery(city.label);setCitySuggestions([]);setCityDropdownOpen(false);setShowOtherRegions(false);
    setLocationMessage("Região selecionada. Atualizando comércios e produtos disponíveis nessa cidade.");
    onLocationChange?.(next);
  }

  // A localização do cadastro é apenas um ponto de partida. Ao abrir o diretório,
  // solicita uma posição GPS nova e só então inicia a busca automática de comércios.
  useEffect(()=>{
    let active=true;
    setRefreshingLocation(true);
    void (async()=>{
      try{
        const fresh=await requestUserLocation(true);
        let region:Pick<UserLocality,"city"|"state"|"neighborhood">={};
        try{region=await resolveUserRegion(fresh);}catch{/* busca por coordenadas segue disponível */}
        if(active){const next={...fresh,...region};setCurrentLocation(next);setCityQuery(next.city ? `${next.city}${next.state ? ", "+next.state : ""}` : "");onLocationChange?.(next);setLocationMessage("GPS atualizado para sua posição atual.");}
      }catch(e){
        if(active)setLocationMessage(e instanceof Error?e.message:"Não foi possível atualizar o GPS. A busca usará a última localização autorizada.");
      }finally{
        if(active){setRefreshingLocation(false);setLocationReady(true);}
      }
    })();
    return()=>{active=false;};
  },[]);

  async function refreshCurrentLocation(){
    setRefreshingLocation(true);setLocationMessage("");setError("");
    try{
      const fresh=await requestUserLocation(true);
      let region:Pick<UserLocality,"city"|"state"|"neighborhood">={};
      try{region=await resolveUserRegion(fresh);}catch{/* coordenadas atuais ainda permitem busca por raio */}
      const next={...fresh,...region};
      setCurrentLocation(next);
      setCityQuery(next.city ? `${next.city}${next.state ? ", "+next.state : ""}` : "");
      setLocationReady(true);
      onLocationChange?.(next);
      setLocationMessage("Localização atualizada. Buscando estabelecimentos ao seu redor.");
    }catch(e){setLocationReady(true);setLocationMessage(e instanceof Error?e.message:"Não foi possível atualizar sua localização.");}
    finally{setRefreshingLocation(false);}
  }

  useEffect(()=>{
    if(!locationReady)return;
    let active=true;
    async function load(){
      setLoading(true);setError("");setNearbyStatus("Buscando supermercados, restaurantes, padarias e lojas próximos…");
      const dbPromise=(async()=>{
        if(!supabase) throw new Error("Banco de dados indisponível");
        const {data,error}=await supabase.from("establishments")
          .select("id,name,establishment_type,address,neighborhood,city,state,postal_code,phone,whatsapp,website,opening_hours,gluten_category,gluten_details,source_name,source_url,source_checked_at,image_url,image_source_url,image_source_name,latitude,longitude")
          .eq("is_published",true).order("city").order("name");
        if(error) throw error;
        return (data||[]) as Establishment[];
      })();
      const osmPromise=searchNearbyOSM(currentLocation,radiusKm);
      const [dbResult,osmResult]=await Promise.allSettled([dbPromise,osmPromise]);
      if(!active)return;
      const saved=dbResult.status==="fulfilled"?dbResult.value:[];
      const nearby=osmResult.status==="fulfilled"?osmResult.value:[];
      const deduped=nearby.filter(ext=>!saved.some(p=>
        (p.latitude!=null&&p.longitude!=null&&Math.abs(Number(p.latitude)-Number(ext.latitude))<0.00015&&Math.abs(Number(p.longitude)-Number(ext.longitude))<0.00015) ||
        (p.name.trim().toLocaleLowerCase("pt-BR")===ext.name.trim().toLocaleLowerCase("pt-BR") && p.city.trim().toLocaleLowerCase("pt-BR")===ext.city.trim().toLocaleLowerCase("pt-BR"))
      ));
      const combined=[...saved,...deduped];
      setItems(combined);
      if(osmResult.status==="fulfilled") setNearbyStatus(nearby.length+" locais encontrados em até "+radiusKm+" km pela base pública de mapas.");
      else setNearbyStatus("Não foi possível consultar o mapa público agora. Exibindo os estabelecimentos já cadastrados.");
      if(dbResult.status==="rejected"&&osmResult.status==="rejected")setError("Não foi possível carregar o diretório nem consultar os mapas. Verifique sua conexão e tente novamente.");
      else if(osmResult.status==="rejected")setError("A busca automática no mapa falhou: "+(osmResult.reason instanceof Error?osmResult.reason.message:"serviço público de mapas indisponível")+". Os locais cadastrados continuam disponíveis.");
      setLoading(false);
    }
    void load();
    return()=>{active=false;};
  },[locationReady,currentLocation.latitude,currentLocation.longitude,currentLocation.city,currentLocation.state,currentLocation.neighborhood,radiusKm,searchTrigger]);

  useEffect(()=>{
    if(!locationReady||!supabase)return;
    let active=true;
    void (async()=>{
      setProductsStatus("Buscando produtos sem glúten cadastrados e ofertas nas lojas próximas…");
      const evidence=["manufacturer_confirmed","label_claim_found"];
      const {data:products,error:productsError}=await supabase.from("products")
        .select("id,name,brand,quantity,gluten_evidence,category")
        .in("gluten_evidence",evidence).order("name").limit(200);
      if(!active)return;
      if(productsError){setNearbyProducts([]);setProductsStatus("Não foi possível carregar o catálogo de produtos sem glúten.");return;}
      const catalog=(products||[]) as Array<{id:string;name:string;brand:string|null;quantity:string|null;gluten_evidence:string;category:string|null}>;
      if(!catalog.length){setNearbyProducts([]);setProductsStatus("Ainda não há produtos com informação de glúten cadastrados no catálogo.");return;}

      const today=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
      const freshness=new Date(Date.now()-30*86400000).toISOString();
      let priceRows:Array<{id:string;price:number;observed_at:string;valid_until:string|null;source_url:string|null;products:{id:string}[];stores:{name:string;city:string;state:string}[]}>=[];
      const {data:ids}=await supabase.rpc("nearby_store_ids",{p_lat:currentLocation.latitude,p_lng:currentLocation.longitude,p_radius_m:radiusKm*1000,p_city:null,p_state:null,p_neighborhood:currentLocation.neighborhood||null});
      if(active){
        const storeIds=(ids||[]).map((row:{store_id:string})=>row.store_id);
        if(storeIds.length){
          const {data}=await supabase.from("price_observations")
            .select("id,price,observed_at,valid_until,source_url,products!inner(id),stores!inner(name,city,state)")
            .in("store_id",storeIds)
            .in("verification_status",["source_verified","receipt_verified","retailer_confirmed"])
            .gte("observed_at",freshness).order("observed_at",{ascending:false});
          if(data) priceRows=data as typeof priceRows;
        }
      }
      if(!active)return;
      const productsWithPrices=catalog.map(product=>{
        const matching=priceRows.filter(row=>row.products?.[0]?.id===product.id&&(!row.valid_until||row.valid_until>=today));
        const best=matching.sort((a,b)=>Number(a.price)-Number(b.price))[0];
        return {
          ...product,
          price:best?Number(best.price):null,
          observed_at:best?.observed_at||null,
          valid_until:best?.valid_until||null,
          source_url:best?.source_url||null,
          store_name:best?.stores?.[0]?.name||null,
          store_city:best?.stores?.[0]?.city||null,
          store_state:best?.stores?.[0]?.state||null
        };
      });
      setNearbyProducts(productsWithPrices);
      const withPrice=productsWithPrices.filter(product=>product.price!=null).length;
      setProductsStatus(catalog.length+" produtos no catálogo; "+withPrice+" com preço verificado registrado em lojas próximas. Os demais aparecem para consulta, mesmo sem preço.");
    })();
    return()=>{active=false;};
  },[locationReady,currentLocation.latitude,currentLocation.longitude,currentLocation.city,currentLocation.state,currentLocation.neighborhood,radiusKm]);

  const visible=useMemo(()=>{
    const term=search.trim().toLocaleLowerCase("pt-BR");
    return items.filter(place=>{
      const matchesKind=kind==="all"||(kind==="restaurants"?place.establishment_type==="restaurant":kind==="markets"?place.establishment_type==="market":["bakery","health_store","food_supplier","other"].includes(place.establishment_type));
      const matchesTerm=!term||[place.name,place.address,place.neighborhood||"",place.city,typeLabel[place.establishment_type],glutenLabel[place.gluten_category],place.public_details||""].join(" ").toLocaleLowerCase("pt-BR").includes(term);
      const distance=place.latitude!=null&&place.longitude!=null?distanceBetween(currentLocation.latitude,currentLocation.longitude,Number(place.latitude),Number(place.longitude)):null;
      const nearby=distance!=null&&distance<=radiusKm;
      return matchesKind&&matchesTerm&&(showOtherRegions||nearby);
    }).sort((a,b)=>{
      const aN=a.neighborhood&&currentLocation.neighborhood&&a.neighborhood.toLocaleLowerCase("pt-BR")===currentLocation.neighborhood.toLocaleLowerCase("pt-BR")?0:1;
      const bN=b.neighborhood&&currentLocation.neighborhood&&b.neighborhood.toLocaleLowerCase("pt-BR")===currentLocation.neighborhood.toLocaleLowerCase("pt-BR")?0:1;
      return aN-bN||(a.distance_km??999)-(b.distance_km??999);
    });
  },[items,kind,search,currentLocation.latitude,currentLocation.longitude,currentLocation.city,currentLocation.state,currentLocation.neighborhood,showOtherRegions,radiusKm]);

  const track=(place:Establishment)=>{if(!place.external&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(place.id))void supabase?.rpc("track_analytics_event",{p_event_name:"store_open",p_page_name:"onde-encontrar",p_entity_type:"store",p_entity_id:place.id});};

  return <section className="directory-section" id="onde-encontrar">
    <div className="directory-heading"><div><span className="section-kicker">DESCUBRA LUGARES NA SUA REGIÃO</span><h2>Onde encontrar</h2><p>Estabelecimentos próximos encontrados automaticamente pela sua localização.</p></div><span className="directory-count"><MapPin size={15}/>{visible.length} locais na busca</span></div>
    <div className="directory-location-note"><MapPin size={15}/> {currentLocation.neighborhood?currentLocation.neighborhood+", ":""}{currentLocation.city||"Sua posição GPS"}{currentLocation.state?"/"+currentLocation.state:""} · Precisão GPS: ±{Math.round(currentLocation.accuracy)} m · {nearbyStatus}</div>
    <div className="directory-radius-control"><div><label htmlFor="directory-radius">Raio de busca</label><strong>{radiusKm} km</strong></div><input id="directory-radius" type="range" min="1" max="50" step="1" value={radiusKm} onChange={event=>setRadiusKm(Number(event.target.value))} aria-label="Raio de busca em quilômetros"/><div className="directory-radius-scale"><span>1 km</span><span>50 km</span></div><small>Escolha a distância e toque em buscar para atualizar os resultados.</small><button type="button" className="directory-search-button" onClick={()=>void (async()=>{if(!locationReady)await refreshCurrentLocation();setSearchTrigger(value=>value+1);})()} disabled={refreshingLocation||(loading&&locationReady)}>{(refreshingLocation||(loading&&locationReady))?<LoaderCircle className="directory-spin" size={17}/>:<Search size={17}/>} {refreshingLocation?"Localizando…":(loading&&locationReady)?"Buscando…":"Buscar nesta região"}</button></div>
    <div className="directory-location-controls"><div className="directory-city-autocomplete"><label className="directory-city-search"><Search size={18}/><input value={cityQuery} onFocus={()=>{if(citySuggestions.length)setCityDropdownOpen(true);}} onChange={event=>{setCityQuery(event.target.value);setCityDropdownOpen(true);}} placeholder="Digite sua cidade ou bairro…" aria-label="Pesquisar cidade ou bairro"/><span>{citySearching?"Buscando…":"Cidade"}</span></label>{cityDropdownOpen&&citySuggestions.length>0&&<div className="directory-city-suggestions" role="listbox" aria-label="Sugestões de cidades">{citySuggestions.map((city,index)=><button type="button" role="option" key={`${city.city}-${city.state}-${index}`} onClick={()=>chooseCity(city)}><MapPin size={16}/><span><strong>{city.city}</strong><small>{[city.state, "Brasil"].filter(Boolean).join(" · ")}</small></span></button>)}</div>}{cityDropdownOpen&&cityQuery.trim().length>=2&&!citySearching&&citySuggestions.length===0&&<div className="directory-city-empty">Nenhuma cidade sugerida. Tente incluir o estado.</div>}</div><button type="button" className="directory-refresh-location" onClick={()=>void refreshCurrentLocation()} disabled={refreshingLocation} aria-label="Usar minha localização atual" title="Usar minha localização atual">{refreshingLocation?<LoaderCircle className="directory-spin"/>:<LocateFixed size={19}/>}<span>{refreshingLocation?"Localizando…":"Minha localização"}</span></button></div>
    {locationMessage&&<p className="directory-message" role="status">{locationMessage}</p>}
    <button type="button" className="directory-region-toggle" onClick={()=>setShowOtherRegions(v=>!v)}>{showOtherRegions?"Voltar aos locais próximos":"Ver estabelecimentos de outras regiões"}</button>
    <label className="directory-search"><Search size={19}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar por nome, bairro, cidade ou tipo" aria-label="Buscar estabelecimentos"/></label>
    <div className="directory-filters" role="group" aria-label="Filtrar estabelecimentos">
      <button type="button" className={kind==="all"?"selected":""} onClick={()=>setKind("all")}>Todos</button>
      <button type="button" className={kind==="restaurants"?"selected":""} onClick={()=>setKind("restaurants")}><Utensils size={15}/> Restaurantes</button>
      <button type="button" className={kind==="markets"?"selected":""} onClick={()=>setKind("markets")}><Store size={15}/> Supermercados</button>
      <button type="button" className={kind==="specialty"?"selected":""} onClick={()=>setKind("specialty")}><Wheat size={15}/> Padarias e lojas</button>
    </div>
    {loading&&<p className="directory-message">{nearbyStatus}</p>}
    {error&&<p className="directory-error" role="status">{error}</p>}
    {!loading&&!error&&visible.length===0&&<p className="directory-message">Nenhum estabelecimento encontrado nessa região. Tente ampliar a busca para outras regiões.</p>}
    <div className="directory-grid">
      {visible.map(place=><article className="directory-card" key={place.id}>
        <div className="directory-photo-wrap">{place.image_url?<img className="directory-photo" src={place.image_url} alt={"Foto de "+place.name} loading="lazy" onError={e=>{e.currentTarget.style.display="none";}}/>:<div className="directory-photo-placeholder"><Store size={34}/><strong>{place.name}</strong><small>Foto pública não cadastrada</small></div>}</div>
        <div className="directory-card-top"><span className="directory-type">{typeLabel[place.establishment_type]}</span><span className="directory-pin"><MapPin size={15}/>{place.neighborhood?place.neighborhood+" · ":""}{place.city}/{place.state}</span></div>
        <h3>{place.name}</h3>
        <div className={"gluten-status gluten-"+place.gluten_category}>{place.gluten_category==="dedicated_gluten_free"?<ShieldCheck size={16}/>:<Wheat size={16}/>}<span>{glutenLabel[place.gluten_category]}</span></div>
        {place.gluten_details&&<p className="directory-details">{place.gluten_details}</p>}
        {place.public_details&&<p className="directory-details">{place.public_details}</p>}
        <div className="directory-meta">
          <span><MapPin size={16}/><span>{addressOf(place)}</span></span>
          {place.distance_km!=null&&<span><Navigation size={16}/><span>{place.distance_km.toFixed(1).replace(".",",")} km em linha reta</span></span>}
          {place.phone&&<a href={"tel:"+place.phone.replace(/[^+\d]/g,"")}><Phone size={16}/>{place.phone}</a>}
          {place.opening_hours&&<span><Clock3 size={16}/><span>{place.opening_hours}</span></span>}
          {place.website&&<a href={place.website} target="_blank" rel="noreferrer"><Globe size={16}/>Site oficial</a>}
          {place.whatsapp&&<a href={"https://wa.me/"+place.whatsapp.replace(/\D/g,"")} target="_blank" rel="noreferrer">WhatsApp</a>}
        </div>
        <div className="directory-actions"><a className="directory-primary" href={mapRoute(place)} onClick={()=>track(place)} target="_blank" rel="noreferrer"><Navigation size={17}/> Como chegar</a><a className="directory-secondary" href={mapSearch(place)} onClick={()=>track(place)} target="_blank" rel="noreferrer"><MapPin size={16}/> Ver mapa</a><a className="directory-secondary" href={wazeRoute(place)} onClick={()=>track(place)} target="_blank" rel="noreferrer">Waze</a></div>
        <div className="directory-source">{place.image_source_url&&place.image_source_name?<>Foto: <a href={place.image_source_url} target="_blank" rel="noreferrer">{place.image_source_name} <ExternalLink size={12}/></a> · </>:null}Fonte: <a href={place.source_url} target="_blank" rel="noreferrer">{place.source_name} <ExternalLink size={12}/></a> · Consultado em {new Date(place.source_checked_at+"T12:00:00").toLocaleDateString("pt-BR")}</div>
      </article>)}
    </div>
<section className="nearby-gluten-products" aria-label="Produtos sem glúten disponíveis em lojas próximas">
      <div className="directory-heading"><div><span className="section-kicker">DISPONIBILIDADE NA REGIÃO</span><h2>Produtos sem glúten para consultar na região</h2><p>O catálogo não depende de preço ou foto; ofertas locais aparecem quando há registro verificado.</p></div></div>
      <p className="directory-message">{productsStatus}</p>
      {nearbyProducts.length>0&&<div className="directory-grid">{nearbyProducts.map(row=><article className="directory-card nearby-product-card" key={row.id}>
        <span className="directory-type">{row.category||"Produto"}</span><h3>{row.name||"Produto sem nome"}</h3>
        <p className="directory-details">{row.brand||"Marca não informada"}{row.quantity?" · "+row.quantity:""}</p>
        <div className="gluten-status gluten-gluten_free_options"><ShieldCheck size={16}/><span>{row.gluten_evidence==="certified_gluten_free"?"Sem glúten — evidência cadastrada":row.gluten_evidence==="manufacturer_confirmed"?"Fabricante confirmou":"Fonte informa alegação sem glúten; confira o rótulo"}</span></div>
        <strong className="nearby-product-price">{row.price!=null?Number(row.price).toLocaleString("pt-BR",{style:"currency",currency:"BRL"}):"Conferir preços"}</strong>
        <p className="directory-details">{row.store_name?row.store_name+" · "+[row.store_city,row.store_state].filter(Boolean).join("/"):"Conferir disponibilidade nas lojas próximas"}</p>
        {row.observed_at&&<p className="directory-source">Preço observado em {new Date(row.observed_at).toLocaleDateString("pt-BR")}{row.valid_until?" · válido até "+new Date(row.valid_until+"T12:00:00").toLocaleDateString("pt-BR"):""}</p>}
        {row.source_url&&<a className="directory-secondary" href={row.source_url} target="_blank" rel="noreferrer">Consultar fonte</a>}
      </article>)}</div>}
    </section>
    <p className="directory-disclaimer">Os dados são informações públicas do OpenStreetMap e do cadastro do Glúten Zero. Fotos, telefone, horários e outros campos só aparecem quando foram publicados pela fonte; não é possível garantir que todos os estabelecimentos tenham esses dados. A presença no mapa não confirma opções sem glúten: ligue antes e confirme ingredientes e prevenção de contaminação cruzada. A rota abre no Google Maps com o destino do estabelecimento.</p>
  </section>;
}
