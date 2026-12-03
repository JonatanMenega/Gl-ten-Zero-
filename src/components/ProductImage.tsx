import { useEffect, useState } from "react";
import { lookupOpenFoodFactsBarcode, searchOpenFoodFacts } from "../lib/openFoodFacts";

type Props = { name: string; brand: string | null; barcode: string | null; imageUrl: string | null };

const normalize = (value: string) =>
  value.normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

function relevance(candidate: { product_name?: string; brands?: string }, name: string, brand: string | null) {
  const product = normalize(candidate.product_name || "");
  const tokens = normalize(name).split(" ").filter((token) => token.length > 2);
  const matched = tokens.filter((token) => product.includes(token)).length;
  const brandOk = !brand || normalize(candidate.brands || "").includes(normalize(brand));
  return { brandOk, score: tokens.length ? matched / tokens.length : 0 };
}

export default function ProductImage({ name, brand, barcode, imageUrl }: Props) {
  const [resolved, setResolved] = useState<string | null>(imageUrl);
  const [lookupDone, setLookupDone] = useState(false);

  useEffect(() => {
    setResolved(imageUrl);
    setLookupDone(false);
  }, [imageUrl, name, brand, barcode]);

  useEffect(() => {
    if (resolved || lookupDone) return;
    let active = true;
    const controller = new AbortController();

    (async () => {
      try {
        // Exact EAN match always takes priority over fuzzy name search.
        const exact = barcode ? await lookupOpenFoodFactsBarcode(barcode, controller.signal) : null;
        const exactImage = exact?.image_front_url || exact?.image_front_small_url;
        if (active && exactImage) {
          setResolved(exactImage);
          setLookupDone(true);
          return;
        }

        const results = await searchOpenFoodFacts([brand, name].filter(Boolean).join(" "), controller.signal);
        const match = results
          .map((item) => ({ item, ...relevance(item, name, brand) }))
          .filter((entry) => entry.brandOk && entry.score >= 0.6 && (entry.item.image_front_url || entry.item.image_front_small_url))
          .sort((a, b) => b.score - a.score)[0];

        if (active && match) {
          setResolved(match.item.image_front_url || match.item.image_front_small_url || null);
        }
        if (active) setLookupDone(true);
      } catch {
        if (active) setLookupDone(true);
      }
    })();

    return () => {
      active = false;
      controller.abort();
    };
  }, [resolved, lookupDone, name, brand, barcode]);

  function handleImageError() {
    setResolved(null);
    setLookupDone(false);
  }

  return (
    <div className="catalog-thumb">
      {resolved ? (
        <img src={resolved} alt={`Embalagem de ${name}`} loading="lazy" onError={handleImageError} />
      ) : (
        <span>{(name || "P").slice(0, 1).toUpperCase()}</span>
      )}
    </div>
  );
}
