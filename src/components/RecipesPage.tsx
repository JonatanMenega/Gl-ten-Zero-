import { useMemo, useState } from "react";
import { Bookmark, Check, Clock3, Search, ShoppingBasket, Utensils, WheatOff } from "lucide-react";

type Recipe = {
  id:string; title:string; category:"Café da manhã"|"Almoço"|"Jantar"|"Lanches";
  time:number; servings:number; cost:"Econômica"|"Moderada"; description:string; image:string;
  ingredients:{name:string;quantity:string}[]; steps:string[]; tags:string[];
};
const recipes:Recipe[]=[
 {id:"omelete-legumes",title:"Omelete colorida com legumes",category:"Café da manhã",time:15,servings:1,cost:"Econômica",description:"Uma refeição rápida com ovos, tomate e legumes que estiverem disponíveis.",image:"https://snapcalorie-webflow-website.s3.us-east-2.amazonaws.com/media/food_pics_v2/omelette_with_vegetables.jpg",ingredients:[{name:"Ovos",quantity:"2 unidades"},{name:"Tomate",quantity:"1 pequeno"},{name:"Cenoura ralada",quantity:"2 colheres de sopa"},{name:"Queijo",quantity:"2 colheres de sopa"},{name:"Sal e ervas",quantity:"a gosto"}],steps:["Bata os ovos com sal e ervas.","Misture o tomate picado, a cenoura e o queijo.","Cozinhe em frigideira untada, em fogo baixo, até firmar dos dois lados."],tags:["Ovos","Rápida","Sem farinha"]},
 {id:"tapioca-queijo",title:"Tapioca recheada com queijo e tomate",category:"Café da manhã",time:10,servings:1,cost:"Econômica",description:"Uma opção simples com goma de tapioca, queijo e tomate.",image:"https://gastronomiaconectada.com.br/imagens/receitas/crepioca-queijo-rapida-receitas.jpg",ingredients:[{name:"Goma de tapioca",quantity:"3 colheres de sopa"},{name:"Queijo",quantity:"2 fatias"},{name:"Tomate",quantity:"½ unidade"},{name:"Orégano",quantity:"a gosto"}],steps:["Aqueça uma frigideira antiaderente.","Espalhe a goma e espere unir.","Adicione queijo, tomate e orégano; dobre e aqueça até o queijo derreter."],tags:["Tapioca","Rápida","Poucos ingredientes"]},
 {id:"arroz-frango",title:"Bowl de arroz, frango e legumes",category:"Almoço",time:30,servings:2,cost:"Econômica",description:"Uma combinação completa que aproveita arroz e legumes do dia a dia.",image:"https://kitchenmasteryrecipes.com/wp-content/uploads/2024/07/A-vibrant-close-up-shot-of-a-chicken-and-veggie-rice-bowl.-The-bowl-includes-grilled-chicken-slices.jpg",ingredients:[{name:"Arroz",quantity:"1 xícara cru"},{name:"Frango",quantity:"250 g"},{name:"Abobrinha",quantity:"1 unidade pequena"},{name:"Cenoura",quantity:"1 unidade"},{name:"Alho e temperos",quantity:"a gosto"}],steps:["Cozinhe o arroz normalmente.","Corte o frango em cubos e cozinhe bem com alho e temperos.","Refogue a abobrinha e a cenoura até ficarem macias.","Monte as tigelas com arroz, frango e legumes."],tags:["Frango","Marmita","Refeição completa"]},
 {id:"polenta-carne",title:"Polenta cremosa com molho de carne",category:"Almoço",time:40,servings:3,cost:"Moderada",description:"Prato caseiro feito com fubá e molho preparado em casa.",image:"https://cdn.oceanserver.com.br/lojas/mawifoods/uploads_produto/kits-mawi-1000-x-670-px-78-68813311a28dc.png",ingredients:[{name:"Fubá",quantity:"1 xícara"},{name:"Água",quantity:"4 xícaras"},{name:"Carne moída",quantity:"250 g"},{name:"Tomate",quantity:"2 unidades"},{name:"Cebola",quantity:"½ unidade"}],steps:["Dissolva o fubá em parte da água fria.","Leve o restante da água ao fogo e acrescente o fubá, mexendo até cozinhar e engrossar.","Refogue a carne com cebola e tomate até ficar bem cozida.","Sirva o molho sobre a polenta."],tags:["Fubá","Caseira","Sem trigo"]},
 {id:"sopa-mandioca",title:"Sopa de mandioca com legumes",category:"Jantar",time:35,servings:3,cost:"Econômica",description:"Sopa reconfortante com mandioca, cenoura e temperos naturais.",image:"https://www.receiteria.com.br/wp-content/uploads/sopa-de-mandioca-capa.png",ingredients:[{name:"Mandioca",quantity:"400 g"},{name:"Cenoura",quantity:"1 unidade"},{name:"Cebola",quantity:"½ unidade"},{name:"Alho",quantity:"2 dentes"},{name:"Cheiro-verde",quantity:"a gosto"}],steps:["Cozinhe a mandioca até ficar macia e retire os fiapos centrais.","Refogue cebola e alho; acrescente cenoura e água.","Junte a mandioca e cozinhe até os legumes ficarem macios.","Amasse parte da mandioca para engrossar e finalize com cheiro-verde."],tags:["Mandioca","Vegetais","Sem farinha"]},
 {id:"crepioca",title:"Crepioca de queijo",category:"Lanches",time:10,servings:1,cost:"Econômica",description:"Lanche de preparo rápido com ovo e goma de tapioca.",image:"https://gastronomiaconectada.com.br/imagens/receitas/crepioca-queijo-rapida-receitas.jpg",ingredients:[{name:"Ovo",quantity:"1 unidade"},{name:"Goma de tapioca",quantity:"2 colheres de sopa"},{name:"Queijo",quantity:"1 fatia"},{name:"Sal",quantity:"uma pitada"}],steps:["Misture o ovo, a goma e o sal.","Despeje em frigideira antiaderente aquecida.","Vire quando firmar, coloque o queijo e dobre."],tags:["Lanche","Tapioca","Rápida"]}
];
const categories=["Todas","Café da manhã","Almoço","Jantar","Lanches"] as const;
type Props={userId:string};
export default function RecipesPage({userId, onSavedChange, onlySaved=false}:Props & {onSavedChange?:(ids:string[])=>void; onlySaved?:boolean}){
 const [category,setCategory]=useState<(typeof categories)[number]>("Todas");
 const [query,setQuery]=useState("");
 const [expanded,setExpanded]=useState<string|null>(null);
 const [saved,setSaved]=useState<string[]>(()=>{try{return JSON.parse(localStorage.getItem("gz:recipes:"+userId)||"[]")}catch{return[]}});
 const [added,setAdded]=useState<string[]>([]);
 const [notice,setNotice]=useState("");
 const filtered=useMemo(()=>recipes.filter(r=>(!onlySaved||saved.includes(r.id))&&(category==="Todas"||r.category===category)&&(!query||[r.title,r.description,...r.ingredients.map(i=>i.name),...r.tags].join(" ").toLocaleLowerCase("pt-BR").includes(query.toLocaleLowerCase("pt-BR")))),[category,query,onlySaved,saved]);
 function toggleSaved(id:string){setSaved(current=>{const next=current.includes(id)?current.filter(x=>x!==id):[...current,id];try{localStorage.setItem("gz:recipes:"+userId,JSON.stringify(next))}catch{}onSavedChange?.(next);return next})}
 function addIngredients(recipe:Recipe){
   const key="gz:shopping:"+userId;let current:{name:string;quantity:string;source:string;checked:boolean}[]=[];
   try{current=JSON.parse(localStorage.getItem(key)||"[]")}catch{}
   const names=new Set(current.map(x=>x.name.toLocaleLowerCase("pt-BR")));
   const fresh=recipe.ingredients.filter(x=>!names.has(x.name.toLocaleLowerCase("pt-BR"))).map(x=>({...x,source:recipe.title,checked:false}));
   try{localStorage.setItem(key,JSON.stringify([...current,...fresh]));setAdded(ids=>ids.includes(recipe.id)?ids:[...ids,recipe.id]);setNotice(fresh.length?fresh.length+" ingrediente(s) adicionado(s) à sua lista de compras.":"Os ingredientes desta receita já estão na sua lista.");}catch{setNotice("Não foi possível salvar a lista neste dispositivo.")}
 }
 return <section className="recipes-page" id="receitas">
  <div className="recipes-hero"><div className="recipes-icon"><Utensils size={25}/></div><span className="section-kicker">COZINHE BEM, GASTE COM INTELIGÊNCIA</span><h2>Receitas sem glúten</h2><p>Ideias práticas com ingredientes simples. Encontre um prato, confira os ingredientes e envie o que falta para sua lista de compras.</p></div>
  <label className="recipes-search"><Search size={18}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Buscar prato ou ingrediente..." aria-label="Buscar receitas por prato ou ingrediente"/></label>
  <div className="recipes-filters">{categories.map(c=><button type="button" key={c} className={category===c?"selected":""} onClick={()=>setCategory(c)}>{c}</button>)}</div>
  {notice&&<p className="recipes-notice" role="status">{notice}</p>}
  <div className="recipes-grid">{filtered.map(recipe=><article className="recipe-card" key={recipe.id}>
    <div className="recipe-card-top"><span>{recipe.category}</span><button type="button" aria-label={saved.includes(recipe.id)?"Remover dos favoritos":"Salvar receita"} onClick={()=>toggleSaved(recipe.id)}><Bookmark size={17} fill={saved.includes(recipe.id)?"currentColor":"none"}/></button></div>
    <div className="recipe-illustration"><img src={recipe.image} alt={recipe.title} loading="lazy" onError={e=>{e.currentTarget.style.display="none";}}/><span>{recipe.tags[0]}</span></div>
    <div className="recipe-body"><h3>{recipe.title}</h3><p>{recipe.description}</p><div className="recipe-meta"><span><Clock3 size={13}/>{recipe.time} min</span><span>{recipe.servings} porção(ões)</span><span>{recipe.cost}</span></div>
    <button className="recipe-details-button" type="button" onClick={()=>setExpanded(expanded===recipe.id?null:recipe.id)}>{expanded===recipe.id?"Fechar receita":"Ver ingredientes e preparo"}</button>
    {expanded===recipe.id&&<div className="recipe-detail"><h4>Ingredientes</h4><ul>{recipe.ingredients.map(i=><li key={i.name}><span>{i.name}</span><strong>{i.quantity}</strong></li>)}</ul><h4>Modo de preparo</h4><ol>{recipe.steps.map(step=><li key={step}>{step}</li>)}</ol><button className="recipe-add-button" type="button" onClick={()=>addIngredients(recipe)}>{added.includes(recipe.id)?<Check size={15}/>:<ShoppingBasket size={15}/>} {added.includes(recipe.id)?"Ingredientes adicionados":"Adicionar ingredientes à lista"}</button></div>}
    </div>
  </article>)}</div>
  {filtered.length===0&&<div className="recipes-empty">Nenhuma receita encontrada. Experimente outro ingrediente ou categoria.</div>}
  <p className="recipes-safety"><WheatOff size={15}/> As receitas usam ingredientes que naturalmente não contêm trigo, mas isso não garante ausência de glúten no produto comprado. Confira rótulos, alertas de alergênicos, contaminação cruzada e a orientação do fabricante, especialmente para fubá, goma de tapioca, temperos e produtos embalados.</p>
 </section>
}
