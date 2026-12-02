export type UserLocality = {
  latitude: number;
  longitude: number;
  accuracy: number;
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
