import { useEffect, useMemo, useState } from "react";
import { Clock3, ExternalLink, Globe, MapPin, Navigation, Phone, Search, ShieldCheck, Store, Utensils, Wheat } from "lucide-react";
import { supabase } from "../lib/supabase";

type UserLocality = { latitude:number; longitude:number; accuracy:number; city?:string|null; state?:string|null; neighborhood?:string|null };
type Establishment = {
  id: string;
  name: string;
  establishment_type: "restaurant" | "bakery" | "market" | "health_store" | "food_supplier";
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
};

const typeLabel: Record<Establishment["establishment_type"], string> = {
  restaurant: "Restaurante",
  bakery: "Padaria e confeitaria",
  market: "Supermercado e mercado",
  health_store: "Loja de produtos naturais",
  food_supplier: "Fornecedor de alimentos"
};

const glutenLabel: Record<Establishment["gluten_category"], string> = {
  dedicated_gluten_free: "100% sem glúten — declaração pública",
  controlled_cross_contact: "Controle de contaminação informado",
  gluten_free_options: "Oferece opções sem glúten",
  availability_unconfirmed: "Disponibilidade não confirmada",
  shared_kitchen: "Cozinha compartilhada"
};

const addressOf = (place: Establishment) =>
  [place.address, place.neighborhood, place.city, place.state, place.postal_code, "Brasil"].filter(Boolean).join(", ");

const mapSearch = (place: Establishment) =>
  "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(place.name + ", " + addressOf(place));

const mapRoute = (place: Establishment) =>
  "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(addressOf(place)) + "&travelmode=driving";

const wazeRoute = (place: Establishment) =>
  "https://waze.com/ul?q=" + encodeURIComponent(addressOf(place)) + "&navigate=yes";

export default function DirectoryPage({ location }: { location: UserLocality }) {
  const [items, setItems] = useState<Establishment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [kind, setKind] = useState<"all" | "restaurants" | "markets" | "specialty">("all");
  const [search, setSearch] = useState("");
  const [showOtherRegions, setShowOtherRegions] = useState(false);
  const distanceKm = (lat:number,lng:number) => { const rad=(n:number)=>n*Math.PI/180; const dLat=rad(lat-location.latitude),dLng=rad(lng-location.longitude); const a=Math.sin(dLat/2)**2+Math.cos(rad(location.latitude))*Math.cos(rad(lat))*Math.sin(dLng/2)**2; return 6371*2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a)); };

  useEffect(() => {
    let active = true;
    async function load() {
      if (!supabase) {
        if (active) { setError("Não foi possível conectar ao diretório público."); setLoading(false); }
        return;
      }
      const { data, error: queryError } = await supabase
        .from("establishments")
        .select("id,name,establishment_type,address,neighborhood,city,state,postal_code,phone,whatsapp,website,opening_hours,gluten_category,gluten_details,source_name,source_url,source_checked_at,image_url,image_source_url,image_source_name,latitude,longitude")
        .eq("is_published", true)
        .order("city")
        .order("name");
      if (!active) return;
      if (queryError) setError("Não foi possível carregar os estabelecimentos: " + queryError.message);
      else setItems((data || []) as Establishment[]);
      setLoading(false);
    }
    void load();
    return () => { active = false; };
  }, []);

  const visible = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("pt-BR");
    return items.filter(place => {
      const matchesKind = kind === "all" || (kind === "restaurants" ? place.establishment_type === "restaurant" : kind === "markets" ? place.establishment_type === "market" : ["bakery", "health_store", "food_supplier"].includes(place.establishment_type));
      const matchesTerm = !term || [place.name, place.address, place.neighborhood || "", place.city, typeLabel[place.establishment_type], glutenLabel[place.gluten_category]].join(" ").toLocaleLowerCase("pt-BR").includes(term);
      const hasCoordinates = place.latitude !== null && place.longitude !== null;
      const sameCity = Boolean(location.city && location.state && place.city.trim().toLocaleLowerCase("pt-BR") === location.city.trim().toLocaleLowerCase("pt-BR") && place.state.trim().toUpperCase() === location.state.trim().toUpperCase());
      const sameNeighborhood = Boolean(location.neighborhood && place.neighborhood && place.neighborhood.trim().toLocaleLowerCase("pt-BR") === location.neighborhood.trim().toLocaleLowerCase("pt-BR") && sameCity);
      const isNearby = sameNeighborhood || (hasCoordinates && distanceKm(Number(place.latitude),Number(place.longitude)) <= 30) || sameCity;
      return matchesKind && matchesTerm && (showOtherRegions || isNearby);
    });
  }, [items, kind, search, location.latitude, location.longitude, location.city, location.state, location.neighborhood, showOtherRegions]);

  return <section className="directory-section" id="onde-encontrar">
    <div className="directory-heading">
      <div>
        <span className="section-kicker">DESCUBRA LUGARES NA SUA REGIÃO</span>
        <h2>Onde encontrar</h2>
        <p>Restaurantes, padarias, mercados e lojas com opções sem glúten.</p>
      </div>
      <span className="directory-count"><MapPin size={15}/>{visible.length} locais na busca</span>
    </div>
    <div className="directory-location-note"><MapPin size={15}/> Busca baseada na localização atual{location.city ? `: ${location.neighborhood ? location.neighborhood+", " : ""}${location.city}${location.state ? "/"+location.state : ""}` : ""}. Bairro em destaque e demais locais próximos na mesma cidade.</div>
    <button type="button" className="directory-region-toggle" onClick={()=>setShowOtherRegions(value=>!value)}>{showOtherRegions ? "Voltar aos locais próximos" : "Ver estabelecimentos de outras regiões"}</button>
    <label className="directory-search">
      <Search size={19}/>
      <input value={search} onChange={event => setSearch(event.target.value)} placeholder="Buscar por nome, bairro ou cidade" aria-label="Buscar estabelecimentos"/>
    </label>
    <div className="directory-filters" role="group" aria-label="Filtrar estabelecimentos">
      <button type="button" className={kind === "all" ? "selected" : ""} onClick={() => setKind("all")}>Todos</button>
      <button type="button" className={kind === "restaurants" ? "selected" : ""} onClick={() => setKind("restaurants")}><Utensils size={15}/> Restaurantes</button>
      <button type="button" className={kind === "markets" ? "selected" : ""} onClick={() => setKind("markets")}><Store size={15}/> Supermercados</button>
      <button type="button" className={kind === "specialty" ? "selected" : ""} onClick={() => setKind("specialty")}><Wheat size={15}/> Padarias e lojas</button>
    </div>
    {loading && <p className="directory-message">Carregando diretório público…</p>}
    {error && <p className="directory-error" role="alert">{error}</p>}
    {!loading && !error && visible.length === 0 && <p className="directory-message">Nenhum estabelecimento encontrado com esse filtro.</p>}
    <div className="directory-grid">
      {visible.map(place => <article className="directory-card" key={place.id}>
        <div className="directory-photo-wrap">{place.image_url ? <img className="directory-photo" src={place.image_url} alt={"Foto de "+place.name} loading="lazy" onError={event => { event.currentTarget.style.display="none"; }} /> : <div className="directory-photo-placeholder"><Store size={34}/><strong>{place.name}</strong><small>Foto do estabelecimento em atualização</small></div>}</div>
        <div className="directory-card-top">
          <span className="directory-type">{typeLabel[place.establishment_type]}</span>
          <span className="directory-pin"><MapPin size={15}/>{place.neighborhood ? place.neighborhood+" · " : ""}{place.city}/{place.state}</span>
        </div>
        <h3>{place.name}</h3>
        <div className={"gluten-status gluten-" + place.gluten_category}>
          {place.gluten_category === "dedicated_gluten_free" ? <ShieldCheck size={16}/> : <Wheat size={16}/>}
          <span>{glutenLabel[place.gluten_category]}</span>
        </div>
        {place.gluten_details && <p className="directory-details">{place.gluten_details}</p>}
        <div className="directory-meta">
          <span><MapPin size={16}/><span>{addressOf(place)}</span></span>
          {place.phone && <a href={"tel:" + place.phone.replace(/[^+\d]/g, "")}><Phone size={16}/>{place.phone}</a>}
          {place.opening_hours && <span><Clock3 size={16}/><span>{place.opening_hours}</span></span>}
          {place.website && <a href={place.website} target="_blank" rel="noreferrer"><Globe size={16}/>Site oficial</a>}
        </div>
        <div className="directory-actions">
          <a className="directory-primary" href={mapRoute(place)} onClick={()=>{void supabase?.rpc("track_analytics_event",{p_event_name:"store_open",p_page_name:"onde-encontrar",p_entity_type:"store",p_entity_id:place.id});}} target="_blank" rel="noreferrer"><Navigation size={17}/> Como chegar</a>
          <a className="directory-secondary" href={mapSearch(place)} onClick={()=>{void supabase?.rpc("track_analytics_event",{p_event_name:"store_open",p_page_name:"onde-encontrar",p_entity_type:"store",p_entity_id:place.id});}} target="_blank" rel="noreferrer"><MapPin size={16}/> Ver mapa</a>
          <a className="directory-secondary" href={wazeRoute(place)} onClick={()=>{void supabase?.rpc("track_analytics_event",{p_event_name:"store_open",p_page_name:"onde-encontrar",p_entity_type:"store",p_entity_id:place.id});}} target="_blank" rel="noreferrer">Waze</a>
        </div>
        <div className="directory-source">{place.image_source_url && place.image_source_name ? <>Foto: <a href={place.image_source_url} target="_blank" rel="noreferrer">{place.image_source_name} <ExternalLink size={12}/></a> · </> : null}Fonte: <a href={place.source_url} target="_blank" rel="noreferrer">{place.source_name} <ExternalLink size={12}/></a> · Consultado em {new Date(place.source_checked_at + "T12:00:00").toLocaleDateString("pt-BR")}</div>
      </article>)}
    </div>
    <p className="directory-disclaimer">Informações públicas podem mudar. Confirme telefone, horário, estoque e disponibilidade antes de sair. A classificação sem glúten descreve o que a fonte informa; não substitui a confirmação direta dos procedimentos contra contaminação cruzada.</p>
  </section>;
}
