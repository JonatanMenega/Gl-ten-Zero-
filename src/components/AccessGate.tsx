import { useEffect, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { CheckCircle2, LoaderCircle, LockKeyhole, MapPin, ShieldCheck, UserRound } from "lucide-react";
import { isSupabaseConfigured, supabase } from "../lib/supabase";
import { requestUserLocation, resolveUserRegion, type UserLocality } from "../lib/location";
import type { Session } from "@supabase/supabase-js";

type Props = { children: (userId: string, location: UserLocality) => ReactNode };
type CitySuggestion = { label:string; city:string; state:string; latitude:number; longitude:number; neighborhood:string|null };

const SAVED_LOCATION_KEY = "gz:authorized-location";
function readSavedLocation(): UserLocality | null {
  try {
    const raw = localStorage.getItem(SAVED_LOCATION_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<UserLocality>;
    if (typeof value.latitude !== "number" || typeof value.longitude !== "number" ||
        !Number.isFinite(value.latitude) || !Number.isFinite(value.longitude) ||
        value.latitude < -90 || value.latitude > 90 || value.longitude < -180 || value.longitude > 180 ||
        (value.latitude === 0 && value.longitude === 0)) return null;
    return {
      latitude: value.latitude, longitude: value.longitude,
      accuracy: Number.isFinite(value.accuracy) ? Number(value.accuracy) : 0,
      city: typeof value.city === "string" ? value.city : null,
      state: typeof value.state === "string" ? value.state : null,
      neighborhood: typeof value.neighborhood === "string" ? value.neighborhood : null,
    };
  } catch { return null; }
}
function saveLocation(location: UserLocality | null) {
  if (!location || !Number.isFinite(location.latitude) || !Number.isFinite(location.longitude) ||
      (location.latitude === 0 && location.longitude === 0)) return;
  try { localStorage.setItem(SAVED_LOCATION_KEY, JSON.stringify(location)); } catch { /* storage unavailable */ }
}

export default function AccessGate({ children }: Props) {
  const [session, setSession] = useState<Session | null>(null);
  const [visitor, setVisitor] = useState(false);
  const [visitorId] = useState(() => { try { let id=localStorage.getItem("gz:visitor-id"); if(!id){id="visitor-"+crypto.randomUUID();localStorage.setItem("gz:visitor-id",id);} return id; } catch { return "visitor-session"; } });
  const [loading, setLoading] = useState(true);
  const [location, setLocation] = useState<UserLocality | null>(() => readSavedLocation());
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState("");
  const [mode, setMode] = useState<"signup" | "login">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [cityQuery, setCityQuery] = useState("");
  const [citySuggestions, setCitySuggestions] = useState<CitySuggestion[]>([]);
  const [citySearching, setCitySearching] = useState(false);
  const [cityDropdownOpen, setCityDropdownOpen] = useState(false);
  const [manualLocation, setManualLocation] = useState(false);

  useEffect(() => {
    if (!supabase) { const params=new URLSearchParams(window.location.search); const register=params.has("cadastro"); const login=params.has("login"); if(register||login){setMode(login?"login":"signup");setLocation(current=>current||{latitude:0,longitude:0,accuracy:0,city:null,state:null,neighborhood:null});}else{setVisitor(true);setLocation(current=>current||{latitude:0,longitude:0,accuracy:0,city:null,state:null,neighborhood:null});} setLoading(false); return; }
    let active = true;
    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (active) { setSession(nextSession); if(nextSession) { setVisitor(false); setLocation(current=>current||readSavedLocation()); } else if(!new URLSearchParams(window.location.search).has("cadastro")&&!new URLSearchParams(window.location.search).has("login")) { setVisitor(true); setLocation(current=>current||{latitude:0,longitude:0,accuracy:0,city:null,state:null,neighborhood:null}); } }
    });
    supabase.auth.getSession()
      .then(({ data: sessionData, error: sessionError }) => {
        if (sessionError) throw sessionError;
        if (active) { setSession(sessionData.session); const params=new URLSearchParams(window.location.search); const register=params.has("cadastro"); const login=params.has("login"); if(register||login){setMode(login?"login":"signup");setLocation(current=>current||{latitude:0,longitude:0,accuracy:0,city:null,state:null,neighborhood:null});}else if(sessionData.session){setLocation(current=>current||readSavedLocation());}else{setVisitor(true);setLocation(current=>current||{latitude:0,longitude:0,accuracy:0,city:null,state:null,neighborhood:null});} }
      })
      .catch((sessionError: unknown) => {
        if (active) setError(sessionError instanceof Error
          ? "Não foi possível recuperar sua sessão: " + sessionError.message
          : "Não foi possível recuperar sua sessão. Tente novamente.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => { saveLocation(location); }, [location]);

  useEffect(() => {
    if (!supabase || !session || !location || (location.accuracy===0&&!location.city)) return;
    void supabase.from("profiles").upsert({
      id: session.user.id,
      display_name: String(session.user.user_metadata?.full_name ?? ""),
      latitude_approx: Math.round(location.latitude * 100) / 100,
      longitude_approx: Math.round(location.longitude * 100) / 100,
      location_accuracy_m: Math.round(location.accuracy),
      location_consent_at: new Date().toISOString(),
    }).then(({ error: profileError }) => {
      if (profileError) setError("Não foi possível salvar sua região no perfil: " + profileError.message);
    });
  }, [session, location]);

  useEffect(() => {
    if (!location || manualLocation || !("geolocation" in navigator)) return;
    let lastRegionLookup = { latitude: location.latitude, longitude: location.longitude };
    const watchId = navigator.geolocation.watchPosition(({ coords }) => {
      const next = { latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy };
      setLocation(current => current ? ({ ...current, ...next }) : current);
      const rad = (n:number) => n * Math.PI / 180;
      const dLat = rad(coords.latitude - lastRegionLookup.latitude), dLng = rad(coords.longitude - lastRegionLookup.longitude);
      const a = Math.sin(dLat/2)**2 + Math.cos(rad(lastRegionLookup.latitude))*Math.cos(rad(coords.latitude))*Math.sin(dLng/2)**2;
      // Atualiza município/bairro quando houver deslocamento relevante; as coordenadas são atualizadas em cada leitura GPS.
      if (6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a)) > 0.5) {
        lastRegionLookup = { latitude: coords.latitude, longitude: coords.longitude };
        void resolveUserRegion(next).then(region => setLocation(current => current ? ({ ...current, ...region }) : current)).catch(() => {});
      }
    }, () => { /* mantém a última posição autorizada; a tela oferece nova tentativa */ }, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
    return () => navigator.geolocation.clearWatch(watchId);
  }, [Boolean(location), manualLocation]);

  // A localização é opcional: o usuário pode autorizar o GPS ou escolher cidade/UF manualmente.
  useEffect(() => {
    const term = cityQuery.trim();
    if (term.length < 2 || location) { setCitySuggestions([]); setCitySearching(false); return; }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setCitySearching(true);
      try {
        let results:CitySuggestion[] = [];
        try {
          const url = new URL("https://photon.komoot.io/api/");
          url.searchParams.set("q", term); url.searchParams.set("limit", "15");
          url.searchParams.set("lang", "pt"); url.searchParams.set("layer", "city");
          const response = await fetch(url.toString(), {headers:{Accept:"application/json"},signal:controller.signal});
          if (response.ok) {
            const data = await response.json() as {features?:Array<{geometry?:{coordinates?:[number,number]};properties?:Record<string,string>}>};
            results = (data.features||[]).map(feature => {
              const p=feature.properties||{}, coords=feature.geometry?.coordinates||[];
              const kind=(p.type||p.osm_value||"").toLowerCase();
              const city=(p.city||p.town||p.village||p.municipality||(["city","town","village","municipality"].includes(kind)?p.name:"")||"").trim();
              return {label:[city,(p.state||"").trim(),"Brasil"].filter(Boolean).join(", "),city,state:(p.state||"").trim(),latitude:Number(coords[1]),longitude:Number(coords[0]),neighborhood:p.suburb||p.neighbourhood||p.district||null};
            }).filter(x=>x.city&&x.state&&Number.isFinite(x.latitude)&&Number.isFinite(x.longitude));
          }
        } catch { /* fallback below */ }
        if (!results.length && !controller.signal.aborted) {
          const url=new URL("https://nominatim.openstreetmap.org/search");
          url.searchParams.set("q",term); url.searchParams.set("format","jsonv2");
          url.searchParams.set("addressdetails","1"); url.searchParams.set("countrycodes","br"); url.searchParams.set("limit","12");
          const response=await fetch(url.toString(),{headers:{Accept:"application/json"},signal:controller.signal});
          if(!response.ok) throw new Error("Busca de cidades indisponível.");
          const data=await response.json() as Array<{lat:string;lon:string;name?:string;address?:{city?:string;town?:string;village?:string;municipality?:string;state?:string;suburb?:string;neighbourhood?:string}}>;
          results=data.map(row=>{const a=row.address||{},city=(a.city||a.town||a.village||a.municipality||row.name||"").trim(),state=(a.state||"").trim();return {label:[city,state,"Brasil"].filter(Boolean).join(", "),city,state,latitude:Number(row.lat),longitude:Number(row.lon),neighborhood:a.suburb||a.neighbourhood||null};}).filter(x=>x.city&&x.state&&Number.isFinite(x.latitude)&&Number.isFinite(x.longitude));
        }
        const unique=results.filter((x,index,all)=>all.findIndex(y=>y.city.toLowerCase()===x.city.toLowerCase()&&y.state.toLowerCase()===x.state.toLowerCase())===index).slice(0,8);
        if(!controller.signal.aborted){setCitySuggestions(unique);setCityDropdownOpen(true);}
      } catch { if(!controller.signal.aborted)setCitySuggestions([]); }
      finally { if(!controller.signal.aborted)setCitySearching(false); }
    },450);
    return ()=>{window.clearTimeout(timer);controller.abort();};
  },[cityQuery,location]);

  function chooseManualCity(city:CitySuggestion) {
    setLocation({latitude:city.latitude,longitude:city.longitude,accuracy:0,city:city.city,state:city.state,neighborhood:city.neighborhood});
    setManualLocation(true);
    setCityQuery(city.label); setCitySuggestions([]); setCityDropdownOpen(false); setError("");
  }

  async function locate() {
    setError(""); setLocating(true);
    try {
      // Sempre obtém uma posição nova ao abrir ou retomar o aplicativo.
      const current = await requestUserLocation(true);
      setManualLocation(false);
      let region: Pick<UserLocality, "city" | "state" | "neighborhood"> = {};
      try { region = await resolveUserRegion(current); } catch { /* coordenadas GPS continuam permitindo busca por proximidade */ }
      setLocation({ ...current, ...region });
    } catch (e) {
      setError((e instanceof Error ? e.message : "Falha ao obter localização.") + " Você também pode continuar informando sua cidade e estado abaixo.");
    } finally {
      setLocating(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !location) return;
    setBusy(true); setError(""); setMessage("");
    try {
      if (mode === "signup") {
        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim().toLowerCase(), password,
          options: { data: { full_name: name.trim() } },
        });
        if (authError) throw authError;
        if (data.session) {
          setSession(data.session);
          setVisitor(false);
          setMessage("Conta criada e acesso liberado. Bem-vindo ao GlútenLac!");
        } else {
          setMessage("O cadastro foi recebido, mas o Supabase não liberou uma sessão. Confira se a opção de confirmação de e-mail continua desativada no projeto e tente entrar.");
        }
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
        if (authError) throw authError;
      }
    } catch (e) { setError(e instanceof Error ? e.message : "Não foi possível concluir o cadastro."); }
    finally { setBusy(false); }
  }

  if (loading) return <GateShell><LoaderCircle className="gate-spin" />Carregando sua sessão…</GateShell>;
  if (visitor && location) return <>{children(visitorId, location)}</>;
  if (session && location) return <>{children(session.user.id, location)}</>;
  return <GateShell>
    <div className="gate-logo"><img src="/glutenlac-logo.webp" alt="" /><strong>Glúten<span>Lac</span></strong></div>
    <div className="gate-step"><span className="step-number">01</span><span>Localização</span><i/><span className={location ? "step-done" : ""}>02 Conta</span></div>
    {!location ? <>
      <div className="gate-icon"><MapPin size={27}/></div>
      <h1>Encontre opções na sua região.</h1>
      <p className="gate-description">Escolha como informar sua localização. Você pode permitir o GPS ou digitar sua cidade e estado — sem precisar liberar a localização precisa.</p>
      <ul className="gate-points"><li><CheckCircle2/> Comércios, mercados e restaurantes próximos</li><li><ShieldCheck/> Você pode alterar a cidade depois</li><li><LockKeyhole/> Sua localização não aparece publicamente</li></ul>
      <button className="gate-primary" type="button" onClick={locate} disabled={locating}>{locating ? <LoaderCircle className="gate-spin"/> : <MapPin/>}{locating ? "Obtendo localização…" : "Usar minha localização atual"}</button>
      {error && <p className="gate-error" role="alert">{error}</p>}
      <button className="gate-visitor-button" type="button" onClick={()=>{setVisitor(true);setLocation({latitude:0,longitude:0,accuracy:0,city:null,state:null,neighborhood:null});setError("");}}>Entrar como visitante <span>· sem cadastro</span></button>
      <div className="gate-location-divider"><span>ou informe manualmente</span></div>
      <div className="gate-city-field">
        <label htmlFor="gate-city">Cidade e estado</label>
        <input id="gate-city" value={cityQuery} onChange={e=>{setCityQuery(e.target.value);setCityDropdownOpen(true);}} onFocus={()=>setCityDropdownOpen(true)} placeholder="Ex.: Canoas, Rio Grande do Sul" autoComplete="address-level2"/>
        {citySearching&&<small>Buscando cidades…</small>}
        {cityDropdownOpen&&citySuggestions.length>0&&<div className="gate-city-suggestions">{citySuggestions.map((city,index)=><button type="button" key={city.city+"-"+city.state+"-"+index} onClick={()=>chooseManualCity(city)}><MapPin size={15}/><span>{city.city}<small>{city.state}</small></span></button>)}</div>}
        {cityDropdownOpen&&cityQuery.trim().length>=2&&!citySearching&&citySuggestions.length===0&&<small>Nenhuma cidade encontrada. Tente incluir o estado.</small>}
      </div>
      <small className="gate-privacy">Ao escolher uma cidade, a busca será feita pela região informada. A localização por GPS oferece resultados mais precisos, mas é opcional.</small>
    </> : <>
      <div className="gate-icon"><UserRound size={27}/></div>
      <h1>{mode === "signup" ? "Crie sua conta." : "Que bom ter você de volta."}</h1>
      <p className="gate-description">Sua região foi autorizada. Agora crie seu acesso individual para salvar favoritos e consultar ofertas locais.</p>
      {!isSupabaseConfigured ? <div className="gate-config"><LockKeyhole/><div><strong>Conexão segura em configuração</strong><p>O projeto Supabase ainda precisa ser vinculado. A tela de cadastro já está preparada, mas nenhuma conta será simulada ou armazenada localmente.</p></div></div> :
      <form className="gate-form" onSubmit={submit}>
        {mode === "signup" && <label>Seu nome<input required maxLength={80} value={name} onChange={e=>setName(e.target.value)} autoComplete="name" placeholder="Como podemos chamar você?"/></label>}
        <label>E-mail<input required type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email" placeholder="voce@email.com"/></label>
        <label>Senha<input required type="password" minLength={8} value={password} onChange={e=>setPassword(e.target.value)} autoComplete={mode==="signup"?"new-password":"current-password"} placeholder="Mínimo de 8 caracteres"/></label>
        <button className="gate-primary" disabled={busy}>{busy?<LoaderCircle className="gate-spin"/>:<LockKeyhole/>}{busy?"Aguarde…":mode==="signup"?"Criar minha conta":"Entrar"}</button>
      </form>}
      {message && <p className="gate-success" role="status">{message}</p>}
      {error && <p className="gate-error" role="alert">{error}</p>}
      {isSupabaseConfigured && <button className="gate-switch" onClick={()=>{setMode(mode==="signup"?"login":"signup");setError("");setMessage("");}}>{mode==="signup"?"Já tenho uma conta — entrar":"Ainda não tenho conta — cadastrar"}</button>}
      <button className="gate-visitor-button" type="button" onClick={()=>{setVisitor(true);setError("");setLocation(current=>current||{latitude:0,longitude:0,accuracy:0,city:null,state:null,neighborhood:null});}}>Entrar como visitante <span>· sem cadastro</span></button>
      <button className="gate-back" onClick={()=>{setLocation(null);setManualLocation(false);}}>Voltar à etapa de localização</button>
    </>}
  </GateShell>;
}

function GateShell({ children }: { children: ReactNode }) {
  return <main className="gate-page"><section className="gate-card">{children}</section><footer className="gate-footer">GlútenLac · Seu guia sem glúten e sem lactose.</footer></main>;
}
