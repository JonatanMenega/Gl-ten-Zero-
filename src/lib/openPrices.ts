export type OpenPriceObservation = {
  id: number;
  product_code?: string | null;
  price: number;
  currency?: string;
  date?: string;
  location?: { id: number; name?: string; city?: string; country?: string; osm?: unknown };
  proof_id?: number | null;
};

const API = "https://prices.openfoodfacts.org/api/v1";

export async function searchOpenPrices(options: {
  productCode?: string;
  latitude?: number;
  longitude?: number;
  limit?: number;
}) {
  const params = new URLSearchParams({ page_size: String(options.limit ?? 30) });
  if (options.productCode) params.set("product_code", options.productCode);
  if (options.latitude !== undefined) params.set("latitude", String(options.latitude));
  if (options.longitude !== undefined) params.set("longitude", String(options.longitude));
  const response = await fetch(`${API}/prices?${params}`, {
    headers: { Accept: "application/json" },
  });
  if (!response.ok) throw new Error("A base pública de preços está temporariamente indisponível.");
  const payload = await response.json() as { items?: OpenPriceObservation[]; results?: OpenPriceObservation[] };
  return payload.items ?? payload.results ?? [];
}
