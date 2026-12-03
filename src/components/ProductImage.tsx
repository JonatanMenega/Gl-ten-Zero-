import { useEffect, useState } from "react";
import { lookupOpenFoodFactsBarcode } from "../lib/openFoodFacts";

type Props = { name: string; brand: string | null; barcode: string | null; imageUrl: string | null };

export default function ProductImage({ name, barcode, imageUrl }: Props) {
  const [resolved, setResolved] = useState<string | null>(imageUrl);
  const [lookupDone, setLookupDone] = useState(Boolean(imageUrl));

  useEffect(() => {
    setResolved(imageUrl);
    setLookupDone(Boolean(imageUrl));
  }, [imageUrl, barcode, name]);

  useEffect(() => {
    if (resolved || lookupDone) return;
    if (!barcode) {
      setLookupDone(true);
      return;
    }

    let active = true;
    const controller = new AbortController();
    lookupOpenFoodFactsBarcode(barcode, controller.signal)
      .then((product) => {
        if (!active) return;
        setResolved(product?.image_front_url || product?.image_front_small_url || null);
        setLookupDone(true);
      })
      .catch(() => {
        if (active) setLookupDone(true);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [resolved, lookupDone, barcode]);

  function handleImageError() {
    setResolved(null);
    setLookupDone(true);
  }

  return (
    <div className="catalog-thumb">
      {resolved ? (
        <img src={resolved} alt={`Embalagem de ${name}`} loading="lazy" onError={handleImageError} />
      ) : (
        <span aria-label="Imagem original não localizada">{(name || "P").slice(0, 1).toUpperCase()}</span>
      )}
    </div>
  );
}
