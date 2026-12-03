import { useEffect, useState } from "react";
import { searchOpenFoodFacts } from "../lib/openFoodFacts";

type Props = { name:string; brand:string|null; imageUrl:string|null };
const normalize=(value:string)=>value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR").replace(/[^a-z0-9 ]/g," ").replace(/\s+/g," ").trim();
function relevance(candidate:{product_name?:string;brands?:string},name:string,brand:string|null){
 const product=normalize(candidate.product_name||"");
 const wanted=normalize(name);
 const brandOk=!brand||normalize(candidate.brands||"").includes(normalize(brand));
 const tokens=wanted.split(" ").filter(t=>t.length>2);
 const matched=tokens.filter(t=>product.includes(t)).length;
 return {brandOk,score:tokens.length?matched/tokens.length:0};
}
export default function ProductImage({name,brand,imageUrl}:Props){
 const [resolved,setResolved]=useState<string|null>(imageUrl);
 const [lookupDone,setLookupDone]=useState(false);
 useEffect(()=>{setResolved(imageUrl);setLookupDone(false);},[imageUrl,name,brand]);
 useEffect(()=>{
  if(resolved||lookupDone)return;
  let active=true;
  const controller=new AbortController();
  (async()=>{
   try{
    const results=await searchOpenFoodFacts([brand,name].filter(Boolean).join(" "),controller.signal);
    const match=results.map(item=>({item,...relevance(item,name,brand)}))
      .filter(x=>x.brandOk&&x.score>=0.6&&x.item.image_front_small_url)
      .sort((a,b)=>b.score-a.score)[0];
    if(active&&match?.item.image_front_small_url)setResolved(match.item.image_front_small_url);
    if(active)setLookupDone(true);
   }catch{if(active)setLookupDone(true);}
  })();
  return()=>{active=false;controller.abort();};
 },[resolved,lookupDone,name,brand]);
 return <div className="catalog-thumb">{resolved?<img src={resolved} alt={"Embalagem de " + name} loading="lazy" onError={()=>{setResolved(null);setLookupDone(imageUrl?false:true);}}/>:<span>{(name||"P").slice(0,1).toUpperCase()}</span>}</div>;
}
