export type UserLocality = {
  latitude: number;
  longitude: number;
  accuracy: number;
  city?: string | null;
  state?: string | null;
  neighborhood?: string | null;
};

export function requestUserLocation(_forceFresh = false): Promise<UserLocality> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) {
      reject(new Error("Este navegador não oferece suporte à localização. Abra o Glúten Zero no Chrome atualizado."));
      return;
    }

    // Solicita uma leitura nova com alta precisão. Não aceita fallback por IP/rede,
    // pois isso pode posicionar o usuário em outro bairro ou município.
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const accuracy = coords.accuracy;
        if (!Number.isFinite(accuracy) || accuracy > 100) {
          reject(new Error(
            `O GPS retornou uma posição aproximada (precisão de ${Math.round(accuracy || 0)} m). Ative "Localização precisa" nas permissões do Android, ligue a localização do aparelho e tente novamente em um local com melhor sinal.`
          ));
          return;
        }
        resolve({
          latitude: coords.latitude,
          longitude: coords.longitude,
          accuracy,
        });
      },
      (error) => {
        const messages: Record<number, string> = {
          1: "A permissão de localização foi negada. No Android, abra Configurações > Aplicativos > Chrome (ou Glúten Zero) > Permissões > Localização, permita durante o uso e ative Localização precisa.",
          2: "O aparelho não conseguiu obter uma posição GPS precisa. Ative a localização do Android e tente novamente em um local com melhor sinal.",
          3: "O GPS demorou para responder. Tente novamente em uma área aberta, com melhor sinal.",
        };
        reject(new Error(messages[error.code] || "Não foi possível obter sua localização GPS precisa."));
      },
      { enableHighAccuracy: true, timeout: 30000, maximumAge: 0 },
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
