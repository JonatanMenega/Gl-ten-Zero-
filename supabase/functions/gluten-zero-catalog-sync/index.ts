import { createClient } from "npm:@supabase/supabase-js@2";

const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ??
  (() => {
    try {
      const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
      return keys.default ?? keys.service_role ?? Object.values(keys)[0];
    } catch { return undefined; }
  })();
const admin = createClient(supabaseUrl, serviceKey ?? "", { auth: { persistSession: false, autoRefreshToken: false } });

async function sha256(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map(x => x.toString(16).padStart(2, "0")).join("");
}
function arr(value: unknown): any[] { return Array.isArray(value) ? value : []; }
async function fetchWithRetry(url: URL, attempts = 3) {
  let last: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      const response = await fetch(url, {
        headers: { "User-Agent": "GlutenZero/1.0 (https://github.com/JonatanMenega/Gl-ten-Zero-)", "Accept": "application/json" },
        signal: AbortSignal.timeout(25000),
      });
      if (response.ok) return response;
      last = new Error("HTTP " + response.status);
      if (response.status !== 429 && response.status < 500) break;
    } catch (error) { last = error; }
    if (i < attempts - 1) await new Promise(resolve => setTimeout(resolve, 1200 * (i + 1)));
  }
  throw last instanceof Error ? last : new Error(String(last));
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return Response.json({ error: "POST required" }, { status: 405 });
  if (!serviceKey) return Response.json({ error: "Supabase service key unavailable in function environment" }, { status: 500 });

  const token = req.headers.get("x-cron-token") ?? "";
  const { data: config, error: configError } = await admin.from("catalog_sync_config")
    .select("cron_token_hash").eq("id", 1).single();
  if (configError || !config || !token || await sha256(token) !== config.cron_token_hash) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: run, error: runError } = await admin.from("catalog_sync_runs")
    .insert({ status: "running" }).select("id").single();
  if (runError || !run) return Response.json({ error: runError?.message ?? "Could not create run" }, { status: 500 });

  let productsSeen = 0, productsInserted = 0, productsUpdated = 0, offersSeen = 0, offersSaved = 0;
  const errors: string[] = [];

  // Product discovery: collect collaborative label claims for both gluten-free and lactose-free.
  // A label claim is not manufacturer confirmation or a laboratory certification.
  try {
    const fields = "code,product_name,brands,quantity,image_url,ingredients_text,allergens,traces,labels_tags,categories,last_modified_t";
    const byBarcode = new Map<string, any>();
    for (const label of ["gluten-free", "lactose-free"]) {
      try {
        const offUrl = new URL("https://world.openfoodfacts.org/api/v2/search");
        offUrl.searchParams.set("countries_tags_en", "brazil");
        offUrl.searchParams.set("labels_tags_en", label);
        offUrl.searchParams.set("page_size", "100");
        offUrl.searchParams.set("page", "1");
        offUrl.searchParams.set("fields", fields);
        const offResponse = await fetchWithRetry(offUrl);
        const products = arr((await offResponse.json()).products);
        for (const p of products) {
          const barcode = String(p.code ?? "").trim();
          const name = String(p.product_name ?? "").trim();
          const labels = arr(p.labels_tags).map(x => String(x).toLowerCase());
          if (!/^\\d{8,14}$/.test(barcode) || !name || !labels.some(x => x.includes(label))) continue;
          const current = byBarcode.get(barcode) ?? { ...p, __gluten: false, __lactose: false };
          current.__gluten = current.__gluten || labels.some(x => x.includes("gluten-free"));
          current.__lactose = current.__lactose || labels.some(x => x.includes("lactose-free"));
          byBarcode.set(barcode, current);
        }
      } catch (error) {
        errors.push("Open Food Facts (" + label + "): " + (error instanceof Error ? error.message : String(error)));
      }
    }
    const products = [...byBarcode.values()];
    productsSeen = products.length;
    for (const p of products) {
      const barcode = String(p.code ?? "").trim();
      const hasGlutenClaim = p.__gluten === true;
      const hasLactoseClaim = p.__lactose === true;
      const patch: Record<string, unknown> = {
        source: "openfoodfacts", source_product_id: barcode, barcode,
        name: String(p.product_name ?? "").trim(),
        brand: p.brands || null, quantity: p.quantity || null, image_url: p.image_url || null,
        ingredients: p.ingredients_text || null, allergens: p.allergens || null, traces: p.traces || null,
        gluten_evidence: hasGlutenClaim ? "label_claim_found" : "unknown",
        lactose_evidence: hasLactoseClaim ? "label_claim_found" : "unknown",
        source_url: "https://world.openfoodfacts.org/product/" + barcode,
        source_updated_at: p.last_modified_t ? new Date(Number(p.last_modified_t) * 1000).toISOString() : new Date().toISOString(),
        category: p.categories || "Alimentos com alegação de restrição alimentar",
        product_description: "Fonte colaborativa Open Food Facts. Alegações de rótulo precisam ser conferidas na embalagem e com o fabricante.",
        label_gluten_claim: hasGlutenClaim ? "Open Food Facts lista alegação sem glúten; informação colaborativa, conferir embalagem atual." : null,
      };
      const { data: existing, error: lookupError } = await admin.from("products")
        .select("id,image_url,gluten_evidence,lactose_evidence,source").eq("barcode", barcode).limit(1).maybeSingle();
      if (lookupError) throw lookupError;
      if (existing) {
        const safePatch: Record<string, unknown> = {};
        if (!existing.image_url && patch.image_url) safePatch.image_url = patch.image_url;
        if (existing.source === "openfoodfacts") {
          safePatch.source_updated_at = patch.source_updated_at;
          if (patch.ingredients) safePatch.ingredients = patch.ingredients;
          if (patch.allergens) safePatch.allergens = patch.allergens;
          if (patch.traces) safePatch.traces = patch.traces;
        }
        if (hasGlutenClaim && (existing.gluten_evidence === "unknown" || existing.gluten_evidence === "needs_review")) {
          safePatch.gluten_evidence = "label_claim_found";
          safePatch.label_gluten_claim = patch.label_gluten_claim;
        }
        if (hasLactoseClaim && (existing.lactose_evidence === "unknown" || existing.lactose_evidence === "needs_review")) {
          safePatch.lactose_evidence = "label_claim_found";
        }
        if (Object.keys(safePatch).length) {
          const { error } = await admin.from("products").update(safePatch).eq("id", existing.id);
          if (error) throw error;
          productsUpdated++;
        }
      } else {
        const { error } = await admin.from("products").insert(patch);
        if (error) throw error;
        productsInserted++;
      }
    }
  } catch (error) {
    errors.push("Open Food Facts: " + (error instanceof Error ? error.message : String(error)));
  }

  // Public Open Prices observations are collected only as candidates. A human
  // must verify the proof, store, product match and current validity before display.
  try {
    for (let page = 1; page <= 2; page++) {
      const pricesUrl = new URL("https://prices.openfoodfacts.org/api/v1/prices");
      pricesUrl.searchParams.set("page", String(page));
      pricesUrl.searchParams.set("page_size", "100");
      const priceResponse = await fetchWithRetry(pricesUrl, 2);
      const priceJson = await priceResponse.json();
      const prices = arr(priceJson.results ?? priceJson.items ?? priceJson);
      if (!prices.length) break;
      offersSeen += prices.length;
      for (const item of prices) {
        const barcode = String(item.product_code ?? item.product?.code ?? item.product?.barcode ?? "").trim();
        const discounted = item.price_is_discounted === true || item.is_discounted === true ||
          String(item.discount_type ?? "").length > 0 ||
          arr(item.price_tags).some((x: any) => String(x).toLowerCase().includes("discount"));
        if (!barcode || !discounted) continue;
        const { data: product } = await admin.from("products").select("id").eq("barcode", barcode).limit(1).maybeSingle();
        if (!product) continue;
        const externalId = String(item.id ?? "");
        if (!externalId) continue;
        const location = item.location ?? {};
        const proof = item.proof ?? {};
        const record = {
          source: "open_prices", external_id: externalId, barcode, product_id: product.id,
          price: Number(item.price), currency: item.currency || "BRL",
          observed_at: item.date ?? item.created ?? new Date().toISOString(),
          store_name: location.name ?? item.location_name ?? item.store_name ?? null,
          city: location.city ?? item.city ?? null,
          source_url: "https://prices.openfoodfacts.org/prices/" + externalId,
          proof_url: proof.url ?? item.proof_url ?? null, status: "pending_review", raw_data: item,
        };
        if (!Number.isFinite(record.price) || record.price <= 0) continue;
        const { error } = await admin.from("promotion_candidates")
          .upsert(record, { onConflict: "source,external_id", ignoreDuplicates: true });
        if (error) throw error;
        offersSaved++;
      }
      if (prices.length < 100) break;
    }
  } catch (error) {
    errors.push("Open Prices: " + (error instanceof Error ? error.message : String(error)));
  }

  const status = errors.length ? (productsInserted + productsUpdated + offersSaved > 0 ? "partial" : "failed") : "completed";
  await admin.from("catalog_sync_runs").update({
    status, finished_at: new Date().toISOString(), products_seen: productsSeen,
    products_inserted: productsInserted, products_updated: productsUpdated,
    offers_seen: offersSeen, offers_saved: offersSaved,
    error_message: errors.length ? errors.join(" | ").slice(0, 2000) : null,
  }).eq("id", run.id);

  return Response.json({ ok: errors.length === 0, status, run_id: run.id,
    products_seen: productsSeen, products_inserted: productsInserted, products_updated: productsUpdated,
    open_prices_seen: offersSeen, promotion_candidates_saved: offersSaved, errors });
});
