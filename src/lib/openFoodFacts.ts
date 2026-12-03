export type OpenFoodFactsProduct = {
  code: string;
  product_name?: string;
  brands?: string;
  quantity?: string;
  image_front_small_url?: string;
  image_front_url?: string;
  ingredients_text?: string;
  allergens?: string;
  traces?: string;
  labels_tags?: string[];
  ingredients_analysis_tags?: string[];
  last_modified_t?: number;
};

type SearchResponse = { products?: OpenFoodFactsProduct[]; count?: number };

const API = "https://world.openfoodfacts.org";
let lastSearchAt = 0;
let searchQueue: Promise<void> = Promise.resolve();

async function waitForSearchSlot() {
  const previous = searchQueue;
  let release!: () => void;
  searchQueue = new Promise<void>((resolve) => { release = resolve; });
  await previous;
  try {
    const wait = Math.max(0, 6000 - (Date.now() - lastSearchAt));
    if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
    lastSearchAt = Date.now();
  } finally {
    release();
  }
}

export async function searchOpenFoodFacts(term: string, signal?: AbortSignal) {
  const query = term.trim();
  if (query.length < 3) return [];
  await waitForSearchSlot();
  const params = new URLSearchParams({
    search_terms: query,
    search_simple: "1",
    action: "process",
    json: "1",
    page_size: "20",
    fields: "code,product_name,brands,quantity,image_front_url,image_front_small_url,ingredients_text,allergens,traces,labels_tags,ingredients_analysis_tags,last_modified_t",
  });
  const response = await fetch(`${API}/cgi/search.pl?${params}`, {
    signal,
    headers: { "User-Agent": "GlutenZero/0.1 (responsible product discovery)" },
  });
  if (!response.ok) throw new Error("A base de produtos está temporariamente indisponível.");
  const data = await response.json() as SearchResponse;
  return data.products ?? [];
}

export function assessGlutenEvidence(product: OpenFoodFactsProduct) {
  const labels = (product.labels_tags ?? []).join(" ").toLowerCase();
  const ingredients = (product.ingredients_text ?? "").toLowerCase();
  const allergens = (product.allergens ?? "").toLowerCase();
  const explicitGlutenFree = /en:gluten-free|pt:sem-gluten|en:no-gluten/.test(labels);
  const containsGlutenSignal = /wheat|gluten|trigo|cevada|centeio|malte/.test(`${ingredients} ${allergens}`);
  if (containsGlutenSignal) return "needs_review" as const;
  if (explicitGlutenFree) return "label_claim_found" as const;
  return "unknown" as const;
}


export async function lookupOpenFoodFactsBarcode(barcode: string, signal?: AbortSignal) {
  const code = barcode.replace(/\\D/g, "");
  if (!/^\\d{8,14}$/.test(code)) return null;
  const fields = "code,product_name,brands,quantity,image_front_url,image_front_small_url,ingredients_text,allergens,traces,labels_tags,ingredients_analysis_tags,last_modified_t";
  const response = await fetch(`${API}/api/v2/product/${encodeURIComponent(code)}.json?fields=${encodeURIComponent(fields)}`, {
    signal,
    headers: { "User-Agent": "GlutenZero/0.2 (responsible product discovery)" },
  });
  if (!response.ok) return null;
  const data = await response.json() as { status?: number; product?: OpenFoodFactsProduct };
  return data.status === 1 && data.product ? data.product : null;
}
