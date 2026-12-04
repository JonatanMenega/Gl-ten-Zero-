export type UserLocality = {
  latitude: number;
  longitude: number;
  accuracy: number;
  city?: string | null;
  state?: string | null;
};

export function requestUserLocation(): Promise<UserLocality> {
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
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 },
    );
  });
}


export async function resolveUserRegion(location: UserLocality): Promise<Pick<UserLocality, "city" | "state">> {
  const endpoint = new URL("https://api.bigdatacloud.net/data/reverse-geocode-client");
  endpoint.searchParams.set("latitude", String(location.latitude));
  endpoint.searchParams.set("longitude", String(location.longitude));
  endpoint.searchParams.set("localityLanguage", "pt");
  const response = await fetch(endpoint.toString(), { headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error("Não foi possível identificar a cidade da localização atual.");
  const data = await response.json() as { city?: string; locality?: string; principalSubdivisionCode?: string; principalSubdivision?: string };
  const city = data.city || data.locality || "";
  const state = data.principalSubdivisionCode?.split("-").pop() || data.principalSubdivision || "";
  return { city: city || null, state: state || null };
}
