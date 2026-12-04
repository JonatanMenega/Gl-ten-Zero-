import { Facebook, MessageCircle, Send, Share2, X } from "lucide-react";

export type ShareProduct = {
  id: string;
  name: string;
  brand: string | null;
  quantity: string | null;
  image_url: string | null;
  gluten_evidence: string;
};

type Props = { product: ShareProduct; onClose: () => void };

export default function ProductShare({ product, onClose }: Props) {
  const shareUrl = `${window.location.origin}/?sharedProduct=${encodeURIComponent(product.id)}&v=2`;
  const message = `Olha este produto no Glúten Zero: ${product.name}${product.brand ? " — " + product.brand : ""}${product.quantity ? " (" + product.quantity + ")" : ""}. Confira as informações e conheça o aplicativo: ${shareUrl}`;

  async function nativeShare() {
    if (navigator.share) {
      try { await navigator.share({ title: `${product.name} | Glúten Zero`, text: message, url: shareUrl }); }
      catch (error) { if (error instanceof Error && error.name !== "AbortError") console.error("Falha ao compartilhar:", error); }
      return;
    }
    try { await navigator.clipboard.writeText(message); alert("Link e texto copiados. Cole na rede social desejada."); }
    catch { window.prompt("Copie o link para compartilhar:", shareUrl); }
  }

  const openShare = (url: string) => window.open(url, "_blank", "noopener,noreferrer");

  return <div className="modal-backdrop share-backdrop" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <section className="modal share-modal" role="dialog" aria-modal="true" aria-labelledby="share-title">
      <button className="modal-close" type="button" onClick={onClose} aria-label="Fechar"><X/></button>
      <span className="section-kicker">DIVULGUE UMA ESCOLHA</span>
      <h2 id="share-title">Compartilhar produto</h2>
      <div className="share-product-preview">
        <div className="share-product-image">{product.image_url ? <img src={product.image_url} alt={product.name}/> : <span>{product.name.slice(0,1).toUpperCase()}</span>}</div>
        <div><strong>{product.name}</strong><span>{product.brand || "Marca não informada"}{product.quantity ? " · " + product.quantity : ""}</span><small>Consulte a página do produto para conferir a fonte e as informações sobre glúten.</small></div>
      </div>
      <div className="share-promo-strip"><strong>Mais informação na hora de escolher.</strong><span>Compartilhe o produto e convide outras pessoas a conhecer o Glúten Zero.</span></div>
      <div className="share-channel-grid">
        <button type="button" onClick={() => openShare(`https://wa.me/?text=${encodeURIComponent(message)}`)}><MessageCircle/>WhatsApp</button>
        <button type="button" onClick={() => openShare(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`)}><Facebook/>Facebook</button>
        <button type="button" onClick={() => openShare(`https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(message)}`)}><Send/>Telegram</button>
        <button type="button" onClick={nativeShare}><Share2/>Instagram e outras</button>
      </div>
      <p className="share-footnote">A opção “Instagram e outras” abre o compartilhamento do Android quando disponível. A rede escolhida controla a publicação; a página do link mostra a apresentação do produto e o convite para instalar o app.</p>
    </section>
  </div>;
}
