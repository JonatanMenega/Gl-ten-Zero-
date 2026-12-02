import { useMemo, useState } from "react";
import {
  ArrowRight,
  Bookmark,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  Heart,
  MapPin,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  WheatOff,
} from "lucide-react";

type Offer = {
  id: number;
  name: string;
  brand: string;
  category: string;
  price: number;
  oldPrice?: number;
  store: string;
  distance: string;
  tag: string;
  color: string;
  initials: string;
};

const offers: Offer[] = [
  { id: 1, name: "Pão de queijo tradicional", brand: "Sabor da Serra", category: "Padaria", price: 12.90, oldPrice: 16.50, store: "Mercado Central", distance: "1,2 km", tag: "Oferta da semana", color: "peach", initials: "PQ" },
  { id: 2, name: "Macarrão de arroz", brand: "Leve Vida", category: "Massas", price: 7.49, oldPrice: 9.90, store: "Super Mais", distance: "2,4 km", tag: "−24%", color: "sage", initials: "MR" },
  { id: 3, name: "Biscoito de polvilho", brand: "Casa Mineira", category: "Snacks", price: 5.99, oldPrice: 7.50, store: "Mercado Central", distance: "1,2 km", tag: "Preço especial", color: "cream", initials: "BP" },
];

const categories = ["Todos", "Padaria", "Massas", "Snacks", "Mercearia"];

function money(value: number) {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export default function App() {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("Todos");
  const [saved, setSaved] = useState<number[]>([]);
  const [showInfo, setShowInfo] = useState(false);

  const visibleOffers = useMemo(() => offers.filter((offer) => {
    const matchesSearch = `${offer.name} ${offer.brand} ${offer.store}`.toLowerCase().includes(search.toLowerCase());
    const matchesCategory = category === "Todos" || offer.category === category;
    return matchesSearch && matchesCategory;
  }), [search, category]);

  function toggleSaved(id: number) {
    setSaved((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" aria-label="Glúten Zero início">
          <span className="brand-mark"><WheatOff size={22} /></span>
          <span>glúten<span className="brand-light">zero</span></span>
        </a>
        <nav className="desktop-nav" aria-label="Navegação principal">
          <a className="active" href="#ofertas">Ofertas</a>
          <a href="#como-funciona">Como funciona</a>
          <button className="nav-location" type="button"><MapPin size={15} /> Canoas, RS <ChevronDown size={14} /></button>
        </nav>
        <button className="saved-button" type="button" onClick={() => setCategory("Todos")}>
          <Bookmark size={17} /> <span>Salvos</span><b>{saved.length}</b>
        </button>
      </header>

      <main>
        <section className="hero">
          <div className="hero-copy">
            <div className="eyebrow"><Sparkles size={14} /> COMER BEM PODE SER MAIS FÁCIL</div>
            <h1>Mais ofertas.<br /><em>Menos preocupação.</em></h1>
            <p>Encontre produtos sem glúten, compare preços e aproveite ofertas perto de você.</p>
            <a className="hero-link" href="#ofertas">Explorar ofertas <ArrowRight size={17} /></a>
            <div className="trust-line"><ShieldCheck size={16} /> Informação clara para escolhas mais conscientes.</div>
          </div>
          <div className="hero-art" aria-hidden="true">
            <div className="art-circle circle-one" />
            <div className="art-circle circle-two" />
            <div className="food-card"><span className="food-sun">✳</span><span className="food-bread">🥖</span><span className="food-label">SEM<br />GLÚTEN</span></div>
            <div className="floating-note"><CheckCircle2 size={17} /> Mais praticidade no dia a dia</div>
          </div>
        </section>

        <section className="search-panel" id="ofertas">
          <div className="search-heading">
            <div><span className="section-kicker">SEU PRÓXIMO ACHADO</span><h2>Ofertas em destaque</h2></div>
            <span className="updated-note"><span className="live-dot" /> Demonstração do aplicativo</span>
          </div>
          <label className="search-box">
            <Search size={20} />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Busque por produto, marca ou mercado..." />
            <button type="button" aria-label="Filtros"><SlidersHorizontal size={18} /></button>
          </label>
          <div className="category-row" aria-label="Filtrar por categoria">
            {categories.map((item) => <button key={item} type="button" className={category === item ? "category-chip selected" : "category-chip"} onClick={() => setCategory(item)}>{item}</button>)}
          </div>

          <div className="results-heading"><h3>Encontramos boas oportunidades</h3><span>{visibleOffers.length} produtos</span></div>
          {visibleOffers.length ? (
            <div className="offer-grid">
              {visibleOffers.map((offer) => (
                <article className="offer-card" key={offer.id}>
                  <div className={`product-visual ${offer.color}`}>
                    <span className="product-initials">{offer.initials}</span>
                    <span className="offer-tag">{offer.tag}</span>
                    <button className={saved.includes(offer.id) ? "heart-button saved" : "heart-button"} type="button" aria-label={saved.includes(offer.id) ? "Remover dos salvos" : "Salvar oferta"} onClick={() => toggleSaved(offer.id)}><Heart size={18} fill={saved.includes(offer.id) ? "currentColor" : "none"} /></button>
                  </div>
                  <div className="offer-info">
                    <span className="product-brand">{offer.brand}</span>
                    <h4>{offer.name}</h4>
                    <div className="price-line"><strong>{money(offer.price)}</strong>{offer.oldPrice && <del>{money(offer.oldPrice)}</del>}</div>
                    <div className="store-line"><MapPin size={14} /> {offer.store} <span>· {offer.distance}</span></div>
                    <div className="gluten-note"><ShieldCheck size={14} /> Cadastro demonstrativo — confirme o rótulo.</div>
                  </div>
                </article>
              ))}
            </div>
          ) : <div className="empty-state"><Search size={24} /><strong>Nenhum produto encontrado</strong><span>Tente outro termo ou selecione outra categoria.</span></div>}
        </section>

        <section className="info-strip" id="como-funciona">
          <div className="info-icon"><ShieldCheck size={23} /></div>
          <div><h3>Informação em primeiro lugar</h3><p>As ofertas desta primeira versão são demonstrativas. A confirmação de que um produto é sem glúten deve ser feita no rótulo e com o fabricante.</p></div>
          <button type="button" onClick={() => setShowInfo(!showInfo)} aria-expanded={showInfo}><CircleHelp size={18} /> Saiba mais</button>
          {showInfo && <p className="extra-info">O aplicativo não substitui a leitura da embalagem nem orientação profissional. Produtos e preços reais serão adicionados quando conectarmos uma fonte de dados confiável.</p>}
        </section>
      </main>

      <footer><a className="brand footer-brand" href="#"><span className="brand-mark"><WheatOff size={18} /></span><span>glúten<span className="brand-light">zero</span></span></a><span>Escolhas mais simples, todos os dias.</span><span>© 2026 Glúten Zero</span></footer>
    </div>
  );
}