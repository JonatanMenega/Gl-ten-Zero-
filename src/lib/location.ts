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
          1: "A permissão de localização foi negada. Ela é necessária para mostrar ofertas próximas.",
          2: "Não foi possível determinar sua localização. Verifique o sinal e tente novamente.",
          3: "A localização demorou demais. Tente novamente.",
        };
        reject(new Error(messages[error.code] ?? "Não foi possível obter sua localização."));
      },
      { enableHighAccuracy: forceFresh, timeout: 20000, maximumAge: forceFresh ? 0 : 300000 },
    );
  });
}


export async function resolveUserRegion(location: UserLocality): Promise<Pick<UserLocality, "city" | "state" | "neighborhood">> {
  const endpoint = new URL("https://api.bigdatacloud.net/data/reverse-geocode-client");
  endpoint.searchParams.set("latitude", String(location.latitude));
  endpoint.searchParams.set("longitude", String(location.longitude));
  endpoint.searchParams.set("localityLanguage", "pt");
  const response = await fetch(endpoint.toString(), {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error("Não foi possível identificar a cidade da localização atual.");
  const data = await response.json() as { city?: string; locality?: string; localityInfo?: { administrative?: Array<{ name?: string; adminLevel?: number }> }; principalSubdivisionCode?: string; principalSubdivision?: string };
  const city = data.city || data.locality || "";
  const state = data.principalSubdivisionCode?.split("-").pop() || data.principalSubdivision || "";
  const administrative = data.localityInfo?.administrative || [];
  const neighborhood = data.locality && data.city && data.locality.toLocaleLowerCase("pt-BR") !== data.city.toLocaleLowerCase("pt-BR")
    ? data.locality
    : administrative.find(item => item.adminLevel === 5 || item.adminLevel === 6)?.name || null;
  return { city: city || null, state: state || null, neighborhood: neighborhood || null };
}
