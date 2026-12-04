export type UserLocality = {
  latitude: number;
  longitude: number;
  accuracy: number;
  city?: string | null;
  state?: string | null;
  neighborhood?: string | null;
};

export function requestUserLocation(forceFresh = false): Promise<UserLocality> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) {
      reject(new Error("Este navegador não oferece suporte à localização."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracy: coords.accuracy,
      }),
      (error) => {
        const messages: Record<number, string> = {
          1: "A permissão de localização foi negada. Autorize a localização precisa para identificar sua cidade.",
          2: "Não foi possível determinar sua localização. Verifique o sinal e tente novamente.",
          3: "A localização demorou demais. Tente novamente.",
        };
        reject(new Error(messages[error.code] ?? "Não foi possível obter sua localização."));
      },
      { enableHighAccuracy: forceFresh, timeout: 20000, maximumAge: forceFresh ? 0 : 300000 },
    );
  });
}

type ReverseAddress = {
  city?: string;
  town?: string;
  village?: string;
  municipality?: string;
  suburb?: string;
  neighbourhood?: string;
  district?: string;
  state?: string;
  "ISO3166-2-lvl4"?: string;
};

function clean(value?: string | null): string {
  return (value || "").trim();
}

function stateCode(state?: string, iso?: string): string | null {
  const code = clean(iso).split("-").pop();
  if (code && /^[A-Z]{2}$/i.test(code)) return code.toUpperCase();
  return clean(state) || null;
}

/**
 * Resolve a cidade administrativa no ponto GPS.
 * Não usa "Região Metropolitana" ou county como cidade: isso fazia o app
 * exibir uma região ampla em vez do município onde o usuário está.
 */
export async function resolveUserRegion(location: UserLocality): Promise<Pick<UserLocality, "city" | "state" | "neighborhood">> {
  const photonUrl = new URL("https://photon.komoot.io/reverse");
  photonUrl.searchParams.set("lat", String(location.latitude));
  photonUrl.searchParams.set("lon", String(location.longitude));
  photonUrl.searchParams.set("lang", "pt");
  photonUrl.searchParams.set("limit", "1");

  try {
    const response = await fetch(photonUrl.toString(), {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(7000),
    });
    if (!response.ok) throw new Error("Photon reverse geocoding indisponível");
    const result = await response.json() as { features?: Array<{ properties?: {
      city?: string; town?: string; village?: string; municipality?: string;
      state?: string; district?: string; suburb?: string; neighbourhood?: string;
    } }> };
    const p = result.features?.[0]?.properties;
    const city = clean(p?.city || p?.town || p?.village || p?.municipality);
    if (city) return {
      city,
      state: clean(p?.state) || null,
      neighborhood: clean(p?.suburb || p?.neighbourhood || p?.district) || null,
    };
  } catch {
    // Tenta um segundo serviço de geocodificação reversa abaixo.
  }

  try {
    const url = new URL("https://nominatim.openstreetmap.org/reverse");
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("lat", String(location.latitude));
    url.searchParams.set("lon", String(location.longitude));
    url.searchParams.set("zoom", "10");
    url.searchParams.set("addressdetails", "1");
    const response = await fetch(url.toString(), {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(7000),
    });
    if (!response.ok) throw new Error("Nominatim reverse geocoding indisponível");
    const result = await response.json() as { address?: ReverseAddress };
    const a = result.address || {};
    const city = clean(a.city || a.town || a.village || a.municipality);
    if (city) return {
      city,
      state: stateCode(a.state, a["ISO3166-2-lvl4"]),
      neighborhood: clean(a.suburb || a.neighbourhood || a.district) || null,
    };
  } catch {
    // Não substitui município por região metropolitana; preserva a coordenada GPS.
  }

  return { city: null, state: null, neighborhood: null };
}
