import { useEffect, useMemo, useRef, useState } from "react";
import { Bookmark, Clock3, ExternalLink, Globe, LoaderCircle, LocateFixed, MapPin, Navigation, Phone, Search, ShieldCheck, Store, Utensils, Wheat } from "lucide-react";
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
  lactose_category?: "not_confirmed" | "no_lactose_options" | "lactose_free_options" | "both_confirmed";
  gluten_cross_contact_control?: "unknown" | "controlled" | "not_controlled";
  lactose_cross_contact_control?: "unknown" | "controlled" | "not_controlled";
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
const mapSearch = (p:Establishment) => p.latitude!=null&&p.longitude!=null ? "https://www.openstreetmap.org/?mlat="+p.latitude+"&mlon="+p.longitude+"#map=18/"+p.latitude+"/"+p.longitude : "https://www.openstreetmap.org/search?query="+encodeURIComponent(p.name+", "+addressOf(p));
const mapRoute = (p:Establishment, origin?:Pick<UserLocality,"latitude"|"longitude">) => {
  // Google Maps Directions aceita endereço textual como destino; não depende
  // de geocodificação prévia nem de chave da API para abrir a navegação.
  const destination=p.latitude!=null&&p.longitude!=null
    ? `${p.latitude},${p.longitude}`
    : addressOf(p)||p.name;
  const params=new URLSearchParams({api:"1",destination,travelmode:"driving"});
  if(origin)params.set("origin",`${origin.latitude},${origin.longitude}`);
  return "https://www.google.com/maps/dir/?"+params.toString();
};
const wazeRoute = (p:Establishment) => "https://waze.com/ul?"+(p.latitude!=null&&p.longitude!=null ? "ll="+p.latitude+"%2C"+p.longitude+"&navigate=yes" : "q="+encodeURIComponent(addressOf(p))+"&navigate=yes");
function trafficAttribution() {
  const params=new URLSearchParams(window.location.search);
  const referrerHost=(()=>{try{return document.referrer?new URL(document.referrer).hostname.replace(/^www\\./,"").slice(0,120):null;}catch{return null;}})();
  const raw=params.get("utm_source");
  const host=(referrerHost||"").toLowerCase();
  const source=raw?raw.toLowerCase().replace(/[^a-z0-9_-]/g,"").slice(0,40)
    :/google\\./.test(host)?"google":/bing\\./.test(host)?"bing":/linkedin\\./.test(host)?"linkedin"
    :/instagram\\./.test(host)?"instagram":/facebook\\.|fb\\./.test(host)?"facebook"
    :/whatsapp\\./.test(host)?"whatsapp":referrerHost?"outro_site":"acesso_direto";
  return {source,referrerHost};
}
type GooglePlace = {id:string;sourceName?:string;imageUrl?:string|null;imageSourceName?:string|null;imageSourceUrl?:string|null;displayName?:{text?:string};formattedAddress?:string;addressComponents?:Array<{longText?:string;shortText?:string;types?:string[]}>;location?:{latitude:number;longitude:number};types?:string[];nationalPhoneNumber?:string;websiteUri?:string;regularOpeningHours?:{weekdayDescriptions?:string[]};googleMapsUri?:string;photos?:Array<{name:string;authorAttributions?:Array<{displayName?:string;uri?:string}>}>;glutenSearchTerms?:string[];lactoseSearchTerms?:string[]};
const first = (...values:(string|null|undefined)[]) => values.find(v=>v && v.trim())?.trim() || "";
function externalToPlace(place:GooglePlace, location:UserLocality):Establishment|null {
  const lat=place.location?.latitude,lon=place.location?.longitude;if(lat==null||lon==null)return null;
  const components=place.addressComponents||[];
  const component=(type:string)=>components.find(item=>item.types?.includes(type));
  // Nunca preencher o endereço de um estabelecimento com a cidade/bairro
  // de quem está pesquisando: isso misturava localidades em cartões diferentes.
  const city=first(component("locality")?.longText,component("administrative_area_level_2")?.longText);
  const state=first(component("administrative_area_level_1")?.shortText);
  const neighborhood=first(component("sublocality")?.longText,component("sublocality_level_1")?.longText,component("neighborhood")?.longText)||null;
  const types=place.types||[];
  const type:Establishment["establishment_type"]=types.some(t=>["restaurant","cafe","meal_takeaway","meal_delivery"].includes(t))?"restaurant":types.includes("bakery")?"bakery":types.some(t=>["supermarket","grocery_store","convenience_store"].includes(t))?"market":types.includes("food_store")?"food_supplier":"other";
  const name=first(place.displayName?.text,"Estabelecimento sem nome"),address=first(place.formattedAddress,"Endereço não informado");
  const mapUrl=first(place.googleMapsUri,"https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(name+" "+address));
  const glutenTerms=place.glutenSearchTerms||[];
  const glutenDetails=glutenTerms.length
    ?"Este local apareceu em uma busca pública por termos relacionados a opções sem glúten. Isso não confirma ingredientes ou controle de contaminação cruzada. Entre em contato antes de consumir."
     :"Local encontrado no OpenStreetMap. Consulte o estabelecimento sobre ingredientes e prevenção de contaminação cruzada.";
  return {id:(place.id.startsWith("geoapify-")?"geoapify-":"osm-")+place.id.replace(/^(geoapify-|osm-)/,""),name,establishment_type:type,address,neighborhood,city,state,postal_code:component("postal_code")?.longText||null,phone:place.nationalPhoneNumber||null,whatsapp:null,website:place.websiteUri||null,opening_hours:place.regularOpeningHours?.weekdayDescriptions?.join(" · ")||null,gluten_category:"availability_unconfirmed",gluten_details:glutenDetails,source_name:first(place.sourceName,"OpenStreetMap"),source_url:mapUrl,source_checked_at:new Date().toISOString().slice(0,10),latitude:lat,longitude:lon,image_url:place.imageUrl||null,image_source_url:place.imageSourceUrl||null,image_source_name:place.imageSourceName||null,public_details:(glutenTerms.length?"Busca sem glúten: "+glutenTerms.join(", ")+". ":"")+(place.lactoseSearchTerms?.length?"Busca sem lactose: "+place.lactoseSearchTerms.join(", ")+". ":"")+(types.length?"Categorias públicas: "+types.join(", "):null),distance_km:distanceBetween(location.latitude,location.longitude,lat,lon),external:true};
}
async function searchNearbyOpenStreetMap(location:UserLocality,radiusKm:number):Promise<{places:Establishment[];glutenSearchStatus:string}> {
  const params=new URLSearchParams({latitude:String(location.latitude),longitude:String(location.longitude),radiusKm:String(radiusKm)});const response=await fetch(`/api/places?${params.toString()}`,{method:"GET",headers:{Accept:"application/json"},signal:AbortSignal.timeout(30000)});
  const raw=await response.text();let data:{places?:GooglePlace[];glutenMatches?:Array<{placeId:string;searchTerms:string[]}>;glutenSearchDiagnostics?:Array<{query:string;ok:boolean;count:number;error?:string|null}>;lactoseMatches?:Array<{placeId:string;searchTerms:string[]}>;source?:string;notice?:string;error?:string};try{data=JSON.parse(raw) as typeof data;}catch{throw new Error("O serviço de mapas retornou uma resposta inválida. Tente novamente em instantes.");}if(!response.ok)throw new Error(data.error||"O OpenStreetMap não conseguiu concluir a busca.");
  const matches=new Map((data.glutenMatches||[]).map(match=>[match.placeId,match.searchTerms]));const lactoseMatches=new Map((data.lactoseMatches||[]).map(match=>[match.placeId,match.searchTerms]));
  const places=(data.places||[]).map(place=>externalToPlace({...place,glutenSearchTerms:matches.get(place.id)||[],lactoseSearchTerms:lactoseMatches.get(place.id)||[]},location)).filter((place):place is Establishment=>Boolean(place)).sort((a,b)=>{
    const aMatch=a.public_details?.startsWith("Busca sem glúten:")?0:1;
    const bMatch=b.public_details?.startsWith("Busca sem glúten:")?0:1;
    return aMatch-bMatch||(a.distance_km??999)-(b.distance_km??999);
  });
  if(data.source==="OpenStreetMap") {
    return {places,glutenSearchStatus:data.notice||"Busca comunitária de estabelecimentos. Confirme diretamente com cada local a disponibilidade de produtos sem glúten e sem lactose."};
  }
  const diagnostics=data.glutenSearchDiagnostics||[];
  const successful=diagnostics.filter(item=>item.ok).length;
  const matchCount=(data.glutenMatches||[]).length;
  const glutenSearchStatus=matchCount
    ? `${matchCount} locais encontrados por buscas específicas de opções sem glúten; ${successful}/${diagnostics.length} consultas concluídas.`
    : successful===diagnostics.length
      ? "Nenhum local foi identificado por buscas específicas de opções sem glúten e/ou sem lactose. Confirme diretamente com cada estabelecimento."
      : `A busca especializada falhou parcialmente (${successful}/${diagnostics.length} consultas concluídas); os resultados podem estar incompletos.`;
  return {places,glutenSearchStatus};
}

type CitySuggestion = { label:string; city:string; state:string; country:string; latitude:number; longitude:number; neighborhood?:string|null };

export default function DirectoryPage({ location, onLocationChange, dietPreferences = [] }: { location: UserLocality; onLocationChange?: (location:UserLocality)=>void; dietPreferences?: ("gluten"|"lactose")[] }) {
  const [currentLocation,setCurrentLocation]=useState<UserLocality>(location);
  const [refreshingLocation,setRefreshingLocation]=useState(false);
  const [locationReady,setLocationReady]=useState(false);
  const [locationMessage,setLocationMessage]=useState("");
  const [items,setItems]=useState<Establishment[]>([]);
  const [radiusKm,setRadiusKm]=useState(10);
  const [searchTrigger,setSearchTrigger]=useState(0);
  const [loading,setLoading]=useState(true);
  const [nearbyLoading,setNearbyLoading]=useState(false);
  const [error,setError]=useState("");
  const [kind,setKind]=useState<"all"|"restaurants"|"markets"|"specialty">("all");
  const [search,setSearch]=useState("");
  const [savedPlaces,setSavedPlaces]=useState<string[]>(()=>{try{return JSON.parse(localStorage.getItem("gz:establishment-saved")||"[]") as string[];}catch{return [];}});
  const [selectedPlace,setSelectedPlace]=useState<Establishment|null>(null);
  const lastSearchKey=useRef("");
  const [cityQuery,setCityQuery]=useState(location.city ? `${location.city}${location.state ? ", "+location.state : ""}` : "");
  const [citySuggestions,setCitySuggestions]=useState<CitySuggestion[]>([]);
  const [pendingCity,setPendingCity]=useState<CitySuggestion|null>(null);
  const [citySearching,setCitySearching]=useState(false);
  const [citySubmitLoading,setCitySubmitLoading]=useState(false);
  const cityFieldEditing=useRef(false);
  const [cityDropdownOpen,setCityDropdownOpen]=useState(false);
  const [showOtherRegions,setShowOtherRegions]=useState(false);
  const [nearbyStatus,setNearbyStatus]=useState("Buscando locais próximos pela sua localização…");

  useEffect(()=>{setCurrentLocation(location);if(!cityFieldEditing.current)setCityQuery(location.city ? `${location.city}${location.state ? ", "+location.state : ""}` : "");},[location.latitude,location.longitude,location.city,location.state,location.neighborhood]);

  useEffect(()=>{
    const term=cityQuery.trim();
    if(term.length<2){
      setCitySuggestions([]);
      setCitySearching(false);
      return;
    }
    const controller=new AbortController();
    let active=true;
    const timer=window.setTimeout(async()=>{
      setCitySearching(true);
      const normalize=(items:CitySuggestion[])=>{
        const unique=items
          .filter(item=>item.city&&Number.isFinite(item.latitude)&&Number.isFinite(item.longitude))
          .filter(item=>!item.country||["brasil","brazil"].includes(item.country.toLocaleLowerCase("pt-BR")))
          .filter((item,index,all)=>all.findIndex(other=>other.city.toLocaleLowerCase("pt-BR")===item.city.toLocaleLowerCase("pt-BR")&&String(other.state||"").toLocaleLowerCase("pt-BR")===String(item.state||"").toLocaleLowerCase("pt-BR"))===index);
        return unique.slice(0,8);
      };
      try{
        let suggestions:CitySuggestion[]=[];
        // Primeiro usa Photon, que responde bem a buscas enquanto a pessoa digita.
        try{
          const url=new URL("https://photon.komoot.io/api/");
          url.searchParams.set("q",term);
          url.searchParams.set("limit","12");
          url.searchParams.set("lang","pt");
          url.searchParams.set("layer","city");
          const response=await fetch(url.toString(),{headers:{Accept:"application/json"},signal:controller.signal});
          if(response.ok){
            const data=await response.json() as {features?:Array<{geometry?:{coordinates?:[number,number]};properties?:Record<string,string>}>};
            suggestions=(data.features||[]).map(feature=>{
              const p=feature.properties||{};
              const coords=feature.geometry?.coordinates||[];
              const featureType=(p.type||p.osm_value||"").toLocaleLowerCase("pt-BR");
              const city=(p.city||p.town||p.village||p.municipality||(["city","town","village","municipality"].includes(featureType)?p.name:"")||"").trim();
              const state=(p.state||"").trim();
              return {label:[city,state,"Brasil"].filter(Boolean).join(", "),city,state,country:(p.country||"").trim(),latitude:Number(coords[1]),longitude:Number(coords[0]),neighborhood:p.district||p.suburb||p.neighbourhood||null};
            });
          }
        }catch(error){
          if(controller.signal.aborted)throw error;
        }
        // Se Photon não trouxer estado/coordenadas suficientes, consulta a fonte alternativa.
        const needsFallback=!normalize(suggestions).length||normalize(suggestions).some(item=>!item.state);
        if(needsFallback&&!controller.signal.aborted){
          const url=new URL("https://nominatim.openstreetmap.org/search");
          url.searchParams.set("q",term+", Brasil");
          url.searchParams.set("format","jsonv2");
          url.searchParams.set("addressdetails","1");
          url.searchParams.set("countrycodes","br");
          url.searchParams.set("accept-language","pt-BR");
          url.searchParams.set("limit","10");
          const response=await fetch(url.toString(),{headers:{Accept:"application/json"},signal:controller.signal});
          if(response.ok){
            const data=await response.json() as Array<{lat:string;lon:string;name?:string;type?:string;address?:{city?:string;town?:string;village?:string;municipality?:string;state?:string;suburb?:string;neighbourhood?:string;country?:string}}>;
            const fallback=data.map(result=>{
              const a=result.address||{};
              const city=(a.city||a.town||a.village||a.municipality||result.name||"").trim();
              const state=(a.state||"").trim();
              return {label:[city,state,"Brasil"].filter(Boolean).join(", "),city,state,country:"Brasil",latitude:Number(result.lat),longitude:Number(result.lon),neighborhood:a.suburb||a.neighbourhood||null};
            });
            suggestions=[...suggestions,...fallback];
          }
        }
        const results=normalize(suggestions);
        if(active&&!controller.signal.aborted){
          setCitySuggestions(results);
          setCityDropdownOpen(true);
        }
      }catch{
        if(active&&!controller.signal.aborted){
          setCitySuggestions([]);
          setCityDropdownOpen(true);
        }
      }finally{
        if(active&&!controller.signal.aborted)setCitySearching(false);
      }
    },350);
    return()=>{active=false;window.clearTimeout(timer);controller.abort();};
  },[cityQuery]);

  function chooseCity(city:CitySuggestion){
    setPendingCity(city);
    setCityQuery(city.label);
    setCitySuggestions([]);
    setCityDropdownOpen(false);
    setLocationMessage("Cidade selecionada. Toque em Pesquisar para carregar os estabelecimentos dessa região.");
  }

  async function searchSelectedCity(){
    if(citySubmitLoading)return;
    setCitySubmitLoading(true);
    setError("");
    try{
      let selected=pendingCity;
      if(!selected){
        const term=cityQuery.trim();
        if(term.length<2){setLocationMessage("Digite o nome de uma cidade para pesquisar.");return;}
        const url=new URL("https://nominatim.openstreetmap.org/search");
        url.searchParams.set("q",term+", Brasil");
        url.searchParams.set("format","jsonv2");
        url.searchParams.set("addressdetails","1");
        url.searchParams.set("countrycodes","br");
        url.searchParams.set("accept-language","pt-BR");
        url.searchParams.set("limit","1");
        const response=await fetch(url.toString(),{headers:{Accept:"application/json"},signal:AbortSignal.timeout(10000)});
        if(!response.ok)throw new Error("Não foi possível localizar essa cidade. Confira o nome e tente novamente.");
        const results=await response.json() as Array<{lat:string;lon:string;name?:string;address?:{city?:string;town?:string;village?:string;municipality?:string;state?:string;suburb?:string;neighbourhood?:string}}>;
        const result=results[0];
        if(!result)throw new Error("Cidade não encontrada. Digite também a sigla do estado, por exemplo: Canoas, RS.");
        const a=result.address||{};
        const city=(a.city||a.town||a.village||a.municipality||result.name||"").trim();
        const latitude=Number(result.lat),longitude=Number(result.lon);
        if(!city||!Number.isFinite(latitude)||!Number.isFinite(longitude))throw new Error("Não consegui identificar as coordenadas dessa cidade. Tente informar cidade e estado.");
        selected={label:[city,a.state||"","Brasil"].filter(Boolean).join(", "),city,state:a.state||"",country:"Brasil",latitude,longitude,neighborhood:a.suburb||a.neighbourhood||null};
      }
      const next:UserLocality={latitude:selected.latitude,longitude:selected.longitude,accuracy:0,city:selected.city,state:selected.state||null,neighborhood:selected.neighborhood||null};
      // Pesquisa por cidade precisa cobrir a área urbana e não apenas o centro.
      setRadiusKm(30);
      setCurrentLocation(next);
      cityFieldEditing.current=false;
      setCityQuery(selected.label);
      setCitySuggestions([]);
      setCityDropdownOpen(false);
      setLocationReady(true);
      setShowOtherRegions(false);
      setLocationMessage("Pesquisando estabelecimentos em "+selected.city+(selected.state?", "+selected.state:"")+".");
      onLocationChange?.(next);
      setSearchTrigger(value=>value+1);
      setPendingCity(null);
    }catch(e){
      setLocationMessage(e instanceof Error?e.message:"Não foi possível pesquisar essa cidade. Tente novamente.");
    }finally{setCitySubmitLoading(false);}
  }

  // GPS não é solicitado automaticamente: pesquisar outra cidade não deve esperar o aparelho.
  // A localização atual fica disponível apenas pelo botão explícito do usuário.
  useEffect(()=>{
    setRefreshingLocation(false);
    setLocationReady(true);
    setLocationMessage("Digite uma cidade e estado para pesquisar outra região, ou use Minha localização se preferir.");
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
    let saved:Establishment[]=[];
    let dbDone=false;
    let mapsDone=false;
    let dbFailed=false;
    let mapsFailed=false;
    let mapsErrorDetail="";
    const mergePlaces=(nearby:Establishment[])=>{
      // Registros antigos/incompletos podem conter nome ou cidade nulos.
      // A comparação precisa ser tolerante para não derrubar a tela ao mesclar resultados.
      const normalized=(value:unknown)=>String(value??"").trim().toLocaleLowerCase("pt-BR");
      const deduped=nearby.filter(ext=>!saved.some(p=>
        (p.latitude!=null&&p.longitude!=null&&ext.latitude!=null&&ext.longitude!=null&&Math.abs(Number(p.latitude)-Number(ext.latitude))<0.00015&&Math.abs(Number(p.longitude)-Number(ext.longitude))<0.00015) ||
        (normalized(p.name)===normalized(ext.name) && normalized(p.city)===normalized(ext.city))
      ));
      return [...saved,...deduped];
    };
    setLoading(true);
    setNearbyLoading(true);
    setError("");
    setNearbyStatus("Carregando estabelecimentos cadastrados e consultando comércios próximos…");
    const finish=()=>{
      if(!active)return;
      if(dbDone&&mapsDone){
        setLoading(false);
        setNearbyLoading(false);
        if(dbFailed&&mapsFailed)setError("Não foi possível carregar o diretório. Verifique sua conexão e tente novamente.");
        else if(mapsFailed)setError("A busca automática no OpenStreetMap falhou: "+(mapsErrorDetail||"motivo não informado")+". Os locais cadastrados continuam disponíveis.");
      }
    };
    const dbPromise=(async()=>{
      if(!supabase)throw new Error("Banco de dados indisponível");
      // Seleciona os registros completos para não quebrar o diretório quando
      // uma coluna opcional tiver sido adicionada em versões diferentes do banco.
      const {data,error}=await supabase.from("establishments")
        .select("*")
        .eq("is_published",true).order("city").order("name").limit(1000);
      if(error)throw error;
      return (data||[]) as Establishment[];
    })().then(result=>{
      if(!active)return;
      saved=result;
      dbDone=true;
      setItems(mergePlaces([]));
      setLoading(false);
      setNearbyStatus("Estabelecimentos cadastrados carregados. Atualizando resultados de comércios próximos…");
      finish();
    }).catch((cause:unknown)=>{
      if(!active)return;
      dbFailed=true;
      dbDone=true;
      const detail=cause instanceof Error?cause.message:"erro desconhecido";
      console.error("Falha ao carregar estabelecimentos cadastrados:",cause);
      setError("Não foi possível carregar os estabelecimentos cadastrados: "+detail);
      setItems(mergePlaces([]));
      setLoading(false);
      finish();
    });
    const hasCoordinates=Number.isFinite(currentLocation.latitude)&&Number.isFinite(currentLocation.longitude)&&(currentLocation.latitude!==0||currentLocation.longitude!==0);
    const mapsPromise=hasCoordinates?searchNearbyOpenStreetMap(currentLocation,radiusKm).then(result=>{
      if(!active)return;
      mapsDone=true;
      setItems(mergePlaces(result.places));
      setNearbyStatus(result.places.length+" locais encontrados pelo OpenStreetMap em até "+radiusKm+" km. "+result.glutenSearchStatus);
      finish();
    }).catch((cause:unknown)=>{
      if(!active)return;
      mapsFailed=true;
      mapsDone=true;
      const detail=cause instanceof Error?cause.message:String(cause);
      mapsErrorDetail=detail;
      console.error("Falha na busca externa do OpenStreetMap:",cause);
      setItems(mergePlaces([]));
      setNearbyStatus("Busca OpenStreetMap indisponível ("+detail+"). Os estabelecimentos cadastrados continuam sendo exibidos.");
      finish();
    }):Promise.resolve().then(()=>{
      if(!active)return;
      mapsDone=true;
      setNearbyStatus("Informe uma cidade e estado ou permita a localização para buscar estabelecimentos próximos.");
      finish();
    });
    void Promise.allSettled([dbPromise,mapsPromise]);
    return()=>{active=false;};
  },[locationReady,currentLocation.latitude,currentLocation.longitude,currentLocation.city,currentLocation.state,currentLocation.neighborhood,radiusKm,searchTrigger]);


  const visible=useMemo(()=>{
    const term=search.trim().toLocaleLowerCase("pt-BR");
    return items.filter(place=>{
      const matchesKind=kind==="all"||(kind==="restaurants"?place.establishment_type==="restaurant":kind==="markets"?place.establishment_type==="market":["bakery","health_store","food_supplier","other"].includes(place.establishment_type));
      const matchesTerm=!term||[place.name,place.address,place.neighborhood||"",place.city,typeLabel[place.establishment_type],glutenLabel[place.gluten_category],place.public_details||""].join(" ").toLocaleLowerCase("pt-BR").includes(term);
      // A busca externa pode devolver estabelecimentos genéricos.
      // Para locais externos, só mostrar na lista principal quando o próprio nome
      // declarar explicitamente uma especialidade sem glúten. Os demais ficam
      // acessíveis apenas no botão opcional de comércios comuns.
      // Exibir somente locais com indício específico de oferta sem glúten:
      // cadastro com categoria relevante ou retorno de busca especializada externa.
      // A busca especializada é uma pista pública, não confirmação de ingredientes.
      const explicitGlutenName = /sem[\s-]*gl[uú]ten|gluten[\s-]*free|glutenfrei/i.test(place.name);
      const googleGlutenSearchMatch = place.external && (place.public_details||"").startsWith("Busca sem glúten:");
      // Cadastros próprios do GlútenLac devem aparecer mesmo quando a
      // disponibilidade de opções sem glúten ainda não foi confirmada.
      // Essa informação é exibida como status no cartão, sem ocultar o local.
      const commercialFoodStore=["market","bakery","health_store","food_supplier"].includes(place.establishment_type);
      // O diretório também precisa mostrar restaurantes comuns encontrados no mapa.
      // A presença no mapa não significa que ofereçam comida sem glúten; o cartão
      // mantém o aviso para o usuário confirmar ingredientes e contaminação cruzada.
      const commercialRestaurant=place.establishment_type==="restaurant";
      const hasGlutenSignal=!place.external || explicitGlutenName || googleGlutenSearchMatch || commercialFoodStore || commercialRestaurant;
      return matchesKind&&matchesTerm&&hasGlutenSignal;
    }).map(place=>{
      // Recalcular a distância sempre com a localização atual; não confiar no valor
      // salvo no cadastro, que pode ter sido calculado a partir de outra cidade.
      const distance=place.latitude!=null&&place.longitude!=null
        ? distanceBetween(currentLocation.latitude,currentLocation.longitude,Number(place.latitude),Number(place.longitude))
        : null;
      return {...place,distance_km:distance};
    }).filter(place=>{
      const distance=place.distance_km;
      const directNameSearch=term.length>=2&&place.name.toLocaleLowerCase("pt-BR").includes(term);
      const sameCityWithoutCoordinates=distance==null
        &&place.city.trim().toLocaleLowerCase("pt-BR")===String(currentLocation.city||"").trim().toLocaleLowerCase("pt-BR")
        &&String(place.state||"").trim().toLocaleLowerCase("pt-BR")===String(currentLocation.state||"").trim().toLocaleLowerCase("pt-BR");
      const nearby=(distance!=null&&distance<=radiusKm)||sameCityWithoutCoordinates||directNameSearch;
      // Busca direta pelo nome prevalece sobre o raio; isso permite localizar
      // estabelecimentos conhecidos mesmo quando faltam coordenadas no cadastro.
      const withinOtherRegions=(distance!=null&&distance>radiusKm&&distance<=250)||directNameSearch;
      return showOtherRegions?withinOtherRegions:nearby;
    }).sort((a,b)=>(a.distance_km??999)-(b.distance_km??999));
  },[items,kind,search,currentLocation.latitude,currentLocation.longitude,currentLocation.city,currentLocation.state,currentLocation.neighborhood,showOtherRegions,radiusKm]);

  useEffect(()=>{try{localStorage.setItem("gz:establishment-saved",JSON.stringify(savedPlaces));}catch{/* armazenamento local indisponível */}},[savedPlaces]);
  const isLinked=(place:Establishment)=>!place.external&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(place.id);
  const visitorSessionId=()=>{
    try{
      const key="gz:establishment-analytics-session";
      const current=sessionStorage.getItem(key);
      if(current)return current;
      const next=crypto.randomUUID();
      sessionStorage.setItem(key,next);
      return next;
    }catch{return crypto.randomUUID();}
  };
  const track=(place:Establishment,eventName:"search_result"|"establishment_click"|"phone_click"|"map_click"|"route_click"|"favorite_add"|"favorite_remove",channel?: "google_maps"|"waze")=>{
    if(!supabase)return;
    const linked=isLinked(place);
    const attribution=trafficAttribution();
    void supabase.rpc("track_establishment_interaction",{
      p_establishment_id:linked?place.id:null,
      p_external_place_id:linked?null:place.id.replace(/^google-/,""),
      p_event_name:eventName,
      p_search_term:eventName==="search_result"?(search.trim()||"nearby"):(search.trim()||null),
      p_channel:channel||null,
      p_establishment_name:place.name,
      p_establishment_type:place.establishment_type,
      p_address:place.address,
      p_city:place.city,
      p_state:place.state,
      p_visitor_session_id:visitorSessionId(),
      p_source:attribution.source,
      p_referrer_host:attribution.referrerHost
    }).then(({error})=>{if(error)console.warn("Falha ao registrar interação com estabelecimento:",error.message);});
  };
  const toggleSavedPlace=(place:Establishment)=>{
    if(!isLinked(place))return;
    const wasSaved=savedPlaces.includes(place.id);
    setSavedPlaces(current=>wasSaved?current.filter(id=>id!==place.id):[...current,place.id]);
    track(place,wasSaved?"favorite_remove":"favorite_add");
  };
  useEffect(()=>{
    if(loading)return;
    const term=search.trim();
    const matches=visible;
    const ids=matches.map(place=>place.id).sort();
    if(!ids.length)return;
    const queryKey=(term.length>=2?term.toLocaleLowerCase("pt-BR"):"nearby");
    const key=queryKey+"|"+ids.join(",");
    if(lastSearchKey.current===key)return;
    const timer=window.setTimeout(()=>{
      matches.forEach(place=>track(place,"search_result"));
      lastSearchKey.current=key;
    },500);
    return()=>window.clearTimeout(timer);
  },[search,visible,loading]);

  return <section className="directory-section" id="onde-encontrar">
    <div className="directory-heading"><div><span className="section-kicker">DESCUBRA LUGARES NA SUA REGIÃO</span><h2>Estabelecimentos comerciais</h2><p>Mercados, supermercados, lojas e outros estabelecimentos próximos. A busca consulta bases públicas de estabelecimentos e prioriza locais identificados com opções sem glúten e/ou sem lactose. Confirme diretamente com o estabelecimento a disponibilidade e o risco de contaminação cruzada.</p></div><span className="directory-count"><MapPin size={15}/>{visible.length} locais na busca</span></div>
    <div className="directory-location-note"><MapPin size={15}/> {currentLocation.neighborhood?currentLocation.neighborhood+", ":""}{currentLocation.city||"Sua posição GPS"}{currentLocation.state?"/"+currentLocation.state:""} · Precisão GPS: ±{Math.round(currentLocation.accuracy)} m · {showOtherRegions?`Outras regiões: somente locais entre ${radiusKm} e 250 km, ordenados pela distância`:nearbyStatus}</div>
    <div className="directory-radius-control"><div><label htmlFor="directory-radius">Raio de busca</label><strong>{radiusKm} km</strong></div><input id="directory-radius" type="range" min="1" max="50" step="1" value={radiusKm} onChange={event=>setRadiusKm(Number(event.target.value))} aria-label="Raio de busca em quilômetros"/><div className="directory-radius-scale"><span>1 km</span><span>50 km</span></div><small>Escolha a distância e toque em buscar para atualizar os resultados.</small><button type="button" className="directory-search-button" onClick={()=>setSearchTrigger(value=>value+1)} disabled={refreshingLocation}>{(refreshingLocation||loading||nearbyLoading)?<LoaderCircle className="directory-spin" size={17}/>:<Search size={17}/>} {refreshingLocation?"Localizando…":(loading||nearbyLoading)?"Buscando…":"Buscar nesta região"}</button></div>
    <div className="directory-location-controls"><div className="directory-city-autocomplete"><label className="directory-city-search"><Search size={18}/><input value={cityQuery} onFocus={()=>{if(citySuggestions.length)setCityDropdownOpen(true);}} onChange={event=>{cityFieldEditing.current=true;setCityQuery(event.target.value);setPendingCity(null);setCityDropdownOpen(true);}} placeholder="Digite cidade e estado…" aria-label="Pesquisar cidade e estado"/><span>{citySearching?"Buscando…":"Cidade / UF"}</span></label>{cityDropdownOpen&&citySuggestions.length>0&&<div className="directory-city-suggestions" role="listbox" aria-label="Sugestões de cidades">{citySuggestions.map((city,index)=><button type="button" role="option" key={`${city.city}-${city.state}-${index}`} onClick={()=>chooseCity(city)}><MapPin size={16}/><span><strong>{city.city}</strong><small>{[city.state, "Brasil"].filter(Boolean).join(" · ")}</small></span></button>)}</div>}{cityDropdownOpen&&cityQuery.trim().length>=2&&!citySearching&&citySuggestions.length===0&&<div className="directory-city-empty">Nenhuma sugestão apareceu. Tente informar cidade e UF (ex.: Canoas, RS) ou confira sua conexão.</div>}</div><button type="button" className="directory-city-submit" onClick={()=>void searchSelectedCity()} disabled={citySubmitLoading} aria-label="Pesquisar na cidade informada">{citySubmitLoading?<LoaderCircle className="directory-spin" size={17}/>:<Search size={17}/>}<span>{citySubmitLoading?"Pesquisando…":"Pesquisar"}</span></button><button type="button" className="directory-refresh-location" onClick={()=>void refreshCurrentLocation()} disabled={refreshingLocation} aria-label="Usar minha localização atual" title="Usar minha localização atual">{refreshingLocation?<LoaderCircle className="directory-spin"/>:<LocateFixed size={19}/>}<span>{refreshingLocation?"Localizando…":"Minha localização"}</span></button></div>
    {locationMessage&&<p className="directory-message" role="status">{locationMessage}</p>}
    <button type="button" className="directory-region-toggle" onClick={()=>setShowOtherRegions(v=>!v)}>{showOtherRegions?"Voltar aos locais próximos":`Ver outras regiões (fora de ${radiusKm} km, até 250 km)`}</button>
    <label className="directory-search"><Search size={19}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar por nome, bairro, cidade ou tipo" aria-label="Buscar estabelecimentos"/></label>
    <div className="directory-filters" role="group" aria-label="Filtrar estabelecimentos">
      <button type="button" className={kind==="all"?"selected":""} onClick={()=>setKind("all")}>Todos</button>
      <button type="button" className={kind==="restaurants"?"selected":""} onClick={()=>setKind("restaurants")}><Utensils size={15}/> Restaurantes</button>
      <button type="button" className={kind==="markets"?"selected":""} onClick={()=>setKind("markets")}><Store size={15}/> Supermercados</button>
      <button type="button" className={kind==="specialty"?"selected":""} onClick={()=>setKind("specialty")}><Wheat size={15}/> Padarias e lojas</button>
    </div>
    {(loading||nearbyLoading)&&<p className="directory-message">{nearbyStatus}</p>}
    {error&&<p className="directory-error" role="status">{error}</p>}
    {!loading&&!nearbyLoading&&!error&&visible.length===0&&<p className="directory-message">Nenhum estabelecimento comercial foi encontrado nesta região. Amplie o raio ou tente outra cidade.</p>}
    <div className="directory-grid">
      {visible.map(place=><article className="directory-card" key={place.id}>
        <div className="directory-photo-wrap">{place.image_url?<img className="directory-photo" src={place.image_url} alt={"Foto de "+place.name} loading="lazy" onError={e=>{e.currentTarget.style.display="none";}}/>:<div className="directory-photo-placeholder"><Store size={34}/><strong>{place.name}</strong><small>Foto pública não cadastrada</small></div>}</div>
        <div className="directory-card-top"><span className="directory-type">{typeLabel[place.establishment_type]}</span><span className="directory-pin"><MapPin size={15}/>{place.neighborhood?place.neighborhood+" · ":""}{place.city}/{place.state}</span></div>
        <h3><button type="button" className="directory-title-button" onClick={()=>{track(place,"establishment_click");setSelectedPlace(place);}}>{place.name}</button></h3>
        <div className={"gluten-status gluten-"+place.gluten_category}>{place.gluten_category==="dedicated_gluten_free"?<ShieldCheck size={16}/>:<Wheat size={16}/>}<span>{glutenLabel[place.gluten_category]}</span></div>
        {place.gluten_details&&<p className="directory-details">{place.gluten_details}</p>}<div className="dietary-establishment-status">{dietPreferences.includes("gluten")&&<span>Glúten: {place.gluten_category==="dedicated_gluten_free"||place.gluten_category==="controlled_cross_contact"?"Informação cadastrada — confirme os controles":"Não confirmado"}</span>}{dietPreferences.includes("lactose")&&<span>Lactose: {place.lactose_category==="lactose_free_options"||place.lactose_category==="both_confirmed"?"Opções cadastradas — confirme com o local":"Não confirmado"}</span>}</div>
        {place.public_details&&<p className="directory-details">{place.public_details}</p>}
        <div className="directory-meta">
          <a href={mapSearch(place)} onClick={()=>track(place,"map_click")} target="_blank" rel="noreferrer"><MapPin size={16}/><span>{addressOf(place)}</span></a>
          {place.distance_km!=null?<span><Navigation size={16}/><span>{place.distance_km.toFixed(1).replace(".",",")} km em linha reta</span></span>:<span><Navigation size={16}/><span>Distância não informada no cadastro</span></span>}
          {place.phone&&<a href={"tel:"+place.phone.replace(/[^+\d]/g,"")} onClick={()=>track(place,"phone_click")}><Phone size={16}/>{place.phone}</a>}
          {place.opening_hours&&<span><Clock3 size={16}/><span>{place.opening_hours}</span></span>}
          {place.website&&<a href={place.website} target="_blank" rel="noreferrer"><Globe size={16}/>Site oficial</a>}
          {place.whatsapp&&<a href={"https://wa.me/"+place.whatsapp.replace(/\D/g,"")} target="_blank" rel="noreferrer">WhatsApp</a>}
        </div>
        <div className="directory-actions"><a className="directory-primary" href={mapRoute(place,currentLocation)} onClick={()=>track(place,"route_click","google_maps")} target="_blank" rel="noreferrer"><Navigation size={17}/> Como chegar</a><a className="directory-secondary" href={mapSearch(place)} onClick={()=>track(place,"map_click")} target="_blank" rel="noreferrer"><MapPin size={16}/> Ver mapa</a><a className="directory-secondary" href={wazeRoute(place)} onClick={()=>track(place,"route_click","waze")} target="_blank" rel="noreferrer">Waze</a><button type="button" className="directory-secondary" aria-pressed={savedPlaces.includes(place.id)} onClick={()=>toggleSavedPlace(place)}><Bookmark size={16}/>{savedPlaces.includes(place.id)?"Salvo":"Salvar local"}</button></div>
        <div className="directory-source">{place.image_source_name?<>Foto: {place.image_source_url?<a href={place.image_source_url} target="_blank" rel="noreferrer">{place.image_source_name} <ExternalLink size={12}/></a>:place.image_source_name} · </>:null}Fonte: <a href={place.source_url} target="_blank" rel="noreferrer">{place.source_name} <ExternalLink size={12}/></a> · Consultado em {new Date(place.source_checked_at+"T12:00:00").toLocaleDateString("pt-BR")}</div>
      </article>)}
    </div>
{selectedPlace&&<div className="modal-backdrop" role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget)setSelectedPlace(null);}}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="establishment-detail-title"><button className="modal-close" type="button" onClick={()=>setSelectedPlace(null)} aria-label="Fechar">×</button><span className="section-kicker">DETALHES DO ESTABELECIMENTO</span><h2 id="establishment-detail-title">{selectedPlace.name}</h2><p className="modal-brand">{typeLabel[selectedPlace.establishment_type]} · {selectedPlace.city}/{selectedPlace.state}</p><p>{addressOf(selectedPlace)}</p>{selectedPlace.phone&&<a className="directory-primary" href={"tel:"+selectedPlace.phone.replace(/[^+\\d]/g,"")} onClick={()=>track(selectedPlace,"phone_click")}><Phone size={16}/> Ligar</a>}<div className="directory-actions"><a className="directory-primary" href={mapRoute(selectedPlace,currentLocation)} onClick={()=>track(selectedPlace,"route_click","google_maps")} target="_blank" rel="noreferrer"><Navigation size={16}/> Abrir rota</a><a className="directory-secondary" href={mapSearch(selectedPlace)} onClick={()=>track(selectedPlace,"map_click")} target="_blank" rel="noreferrer"><MapPin size={16}/> Ver no mapa</a></div></section></div>}
    <p className="directory-source directory-attribution">Dados de localização: <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> · <a href="https://www.geoapify.com/" target="_blank" rel="noreferrer">Powered by Geoapify</a></p>
    <p className="directory-disclaimer">Os dados vêm do cadastro do GlútenLac e de bases públicas do OpenStreetMap/Geoapify. A busca especializada depende da configuração da chave gratuita Geoapify. Fotos, telefone, horários e outros campos só aparecem quando foram publicados pela fonte; não é possível garantir que todos os estabelecimentos tenham esses dados. A presença no mapa não confirma opções sem glúten ou sem lactose: ligue antes e confirme ingredientes, alergênicos e procedimentos de preparo. A rota abre no Google Maps ou Waze; a fonte de cada registro aparece no cartão. Dados externos podem estar incompletos ou desatualizados.</p>
  </section>;
}
