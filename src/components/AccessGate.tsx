import { useEffect, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { CheckCircle2, LoaderCircle, LockKeyhole, MapPin, ShieldCheck, UserRound } from "lucide-react";
import { isSupabaseConfigured, supabase } from "../lib/supabase";
import { requestUserLocation, resolveUserRegion, type UserLocality } from "../lib/location";
import type { Session } from "@supabase/supabase-js";

type Props = { children: (userId: string, location: UserLocality) => ReactNode };

export default function AccessGate({ children }: Props) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [location, setLocation] = useState<UserLocality | null>(null);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState("");
  const [mode, setMode] = useState<"signup" | "login">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!supabase) { setLoading(false); return; }
    let active = true;
    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (active) setSession(nextSession);
    });
    supabase.auth.getSession()
      .then(({ data: sessionData, error: sessionError }) => {
        if (sessionError) throw sessionError;
        if (active) setSession(sessionData.session);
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

  useEffect(() => {
    if (!supabase || !session || !location) return;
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
    if (!location || !("geolocation" in navigator)) return;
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
  }, [Boolean(location)]);

  // O primeiro acesso e cada nova abertura solicitam uma leitura GPS atualizada.
  useEffect(() => {
    if (!loading && !location && !locating) void locate();
  }, [loading]);

  async function locate() {
    setError(""); setLocating(true);
    try {
      // Sempre obtém uma posição nova ao abrir ou retomar o aplicativo.
      const current = await requestUserLocation(true);
      let region: Pick<UserLocality, "city" | "state" | "neighborhood"> = {};
      try { region = await resolveUserRegion(current); } catch { /* coordenadas GPS continuam permitindo busca por proximidade */ }
      setLocation({ ...current, ...region });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha ao obter localização.");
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
          setMessage("Conta criada e acesso liberado. Bem-vindo ao Glúten Zero!");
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
  if (session && location) return <>{children(session.user.id, location)}</>;
  return <GateShell>
    <div className="gate-logo"><span>GZ</span><strong>glúten<span>zero</span></strong></div>
    <div className="gate-step"><span className="step-number">01</span><span>Localização</span><i/><span className={location ? "step-done" : ""}>02 Conta</span></div>
    {!location ? <>
      <div className="gate-icon"><MapPin size={27}/></div>
      <h1>Ofertas perto de você.</h1>
      <p className="gate-description">Para continuar, precisamos da permissão de localização precisa. O Glúten Zero atualiza sua posição enquanto estiver aberto para pesquisar automaticamente os estabelecimentos próximos.</p>
      <ul className="gate-points"><li><CheckCircle2/> Busca automática de comércios próximos</li><li><ShieldCheck/> Atualização da posição enquanto o app estiver aberto</li><li><LockKeyhole/> A localização é usada para resultados regionais</li></ul>
      <button className="gate-primary" onClick={locate} disabled={locating}>{locating ? <LoaderCircle className="gate-spin"/> : <MapPin/>}{locating ? "Obtendo localização precisa…" : "Tentar novamente / permitir localização"}</button>
      {error && <p className="gate-error" role="alert">{error}</p>}
      <small className="gate-privacy">O perfil guarda apenas uma posição aproximada. Para filtrar cadastros sem coordenadas, a cidade e, quando disponível, o bairro são identificados por um serviço de geocodificação. O ponto exato não é exibido a outros usuários.</small>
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
      <button className="gate-back" onClick={()=>setLocation(null)}>Voltar à etapa de localização</button>
    </>}
  </GateShell>;
}

function GateShell({ children }: { children: ReactNode }) {
  return <main className="gate-page"><section className="gate-card">{children}</section><footer className="gate-footer">Glúten Zero · Informação clara. Escolhas conscientes.</footer></main>;
}
