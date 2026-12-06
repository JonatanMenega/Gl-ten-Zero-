import { useEffect, useRef, useState } from "react";
import { Camera, ImagePlus, PackagePlus, ScanBarcode, Search, Store, X } from "lucide-react";
import { supabase } from "../lib/supabase";

type ProductLookup={product_name?:string;brands?:string;quantity?:string;ingredients_text?:string;allergens?:string;image_url?:string};
type CommunityItem={submission_id:string;barcode:string;product_name:string;brand:string|null;quantity:string|null;gluten_claim:string;store_name:string|null;city:string|null;state:string|null;price:number|null;observed_at:string|null;price_status:string|null;photo_urls:string[]|null;photoUrl?:string};
type Detector={detect:(source:HTMLVideoElement)=>Promise<{rawValue:string}[]>};
type Props={userId:string};
const glutenOptions=[{value:"unknown",label:"Não sei / preciso conferir"},{value:"label_says_gluten_free",label:"Rótulo informa NÃO CONTÉM GLÚTEN"},{value:"contains_gluten",label:"Contém glúten"},{value:"may_contain",label:"Pode conter / alerta de traços"}];
export default function CommunityPage({userId}:Props){
 const [barcode,setBarcode]=useState("");const [name,setName]=useState("");const [brand,setBrand]=useState("");const [quantity,setQuantity]=useState("");const [ingredients,setIngredients]=useState("");const [allergens,setAllergens]=useState("");const [gluten,setGluten]=useState("unknown");
 const [store,setStore]=useState("");const [address,setAddress]=useState("");const [city,setCity]=useState("");const [state,setState]=useState("RS");const [price,setPrice]=useState("");
 const [photo,setPhoto]=useState<File|null>(null);const [preview,setPreview]=useState("");const [items,setItems]=useState<CommunityItem[]>([]);
 const [search,setSearch]=useState("");const [busy,setBusy]=useState(false);const [lookupBusy,setLookupBusy]=useState(false);const [message,setMessage]=useState("");const [cameraError,setCameraError]=useState("");const [scanning,setScanning]=useState(false);
 const videoRef=useRef<HTMLVideoElement>(null);const streamRef=useRef<MediaStream|null>(null);const scanTimer=useRef<number|undefined>(undefined);
 const money=(n:number)=>n.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
 async function lookup(code:string){
  const clean=code.replace(/\D/g,"");setBarcode(clean);if(clean.length<8)return;
  setLookupBusy(true);setMessage("");
  try{const response=await fetch("https://world.openfoodfacts.org/api/v2/product/"+encodeURIComponent(clean)+".json?fields=code,product_name,brands,quantity,ingredients_text,allergens,image_url",{headers:{"User-Agent":"GlutenZero/1.0 (community product catalog)"}});if(!response.ok)throw new Error("Consulta indisponível");
   const data=await response.json();if(data.status===1&&data.product){const p=data.product as ProductLookup;setName(p.product_name||"");setBrand(p.brands||"");setQuantity(p.quantity||"");setIngredients(p.ingredients_text||"");setAllergens(p.allergens||"");setMessage("Produto localizado no Open Food Facts. Confira e complemente os dados antes de enviar.");}
   else{setMessage("Produto não encontrado na base pública. Preencha os dados e ajude a comunidade.");}
  }catch{setMessage("Não foi possível consultar a base agora. Você pode preencher os dados manualmente.");}
  finally{setLookupBusy(false);}
 }
 async function stopCamera(){if(scanTimer.current)window.clearInterval(scanTimer.current);scanTimer.current=undefined;streamRef.current?.getTracks().forEach(t=>t.stop());streamRef.current=null;setScanning(false);}
 async function startCamera(){
  setCameraError("");
  if(!window.isSecureContext){
   setCameraError("A câmera só funciona em uma conexão segura (HTTPS). Abra o aplicativo pelo endereço oficial.");
   return;
  }
  if(!navigator.mediaDevices?.getUserMedia){
   setCameraError("Este navegador não liberou acesso à câmera. Abra o app no Chrome atualizado e permita o uso da câmera.");
   return;
  }
  try{
   const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});
   streamRef.current=stream;
   setScanning(true);
  }catch(error){
   const name=error instanceof DOMException?error.name:"";
   if(name==="NotAllowedError"||name==="PermissionDeniedError"){
    setCameraError("Permissão da câmera negada. Nas configurações do navegador, permita a câmera para este site e tente novamente.");
   }else if(name==="NotFoundError"||name==="DevicesNotFoundError"){
    setCameraError("Nenhuma câmera foi encontrada neste aparelho.");
   }else if(name==="NotReadableError"||name==="TrackStartError"){
    setCameraError("A câmera está sendo usada por outro aplicativo. Feche esse aplicativo e tente novamente.");
   }else{
    setCameraError("Não foi possível iniciar a câmera. Confira as permissões do navegador ou digite o código manualmente.");
   }
   setScanning(false);
  }
 }
 useEffect(()=>{
  if(!scanning)return;
  const video=videoRef.current;
  const stream=streamRef.current;
  if(!video||!stream)return;
  let active=true;
  video.srcObject=stream;
  void video.play().then(()=>{
   if(!active)return;
   const DetectorClass=(window as unknown as {BarcodeDetector?:new(options?:{formats:string[]})=>Detector}).BarcodeDetector;
   if(!DetectorClass){
    setCameraError("Câmera aberta. Este navegador não tem leitor automático de código de barras; digite os números abaixo do código para pesquisar.");
    return;
   }
   let detecting=false;
   const detector=new DetectorClass({formats:["ean_13","ean_8","upc_a","upc_e","code_128"]});
   scanTimer.current=window.setInterval(async()=>{
    if(!active||detecting||video.readyState<2)return;
    detecting=true;
    try{
     const found=await detector.detect(video);
     if(active&&found[0]?.rawValue){
      const code=found[0].rawValue;
      await stopCamera();
      await lookup(code);
     }
    }catch{/* frames temporarily unreadable */}
    finally{detecting=false;}
   },350);
  }).catch(()=>{
   if(active)setCameraError("A câmera foi iniciada, mas o vídeo não abriu. Confira a permissão e tente novamente.");
  });
  return()=>{
   active=false;
   if(scanTimer.current)window.clearInterval(scanTimer.current);
   scanTimer.current=undefined;
  };
 },[scanning]);
 useEffect(()=>()=>{if(scanTimer.current)window.clearInterval(scanTimer.current);streamRef.current?.getTracks().forEach(t=>t.stop());},[]);
 useEffect(()=>{if(!photo){setPreview("");return;}const url=URL.createObjectURL(photo);setPreview(url);return()=>URL.revokeObjectURL(url);},[photo]);
 async function loadCommunity(term=search){
  if(!city.trim()){setItems([]);setMessage("Informe sua cidade para consultar apenas contribuições da sua região.");return;}
  const client=supabase;
  if(!client){setMessage("Banco de dados indisponível. Configure o Supabase para consultar a comunidade.");return;}
  const {data,error}=await client.rpc("get_community_products",{p_city:city.trim()||null,p_state:state||"RS",p_search:term.trim()||null});
  if(error){setMessage("Não foi possível carregar os produtos da comunidade: "+error.message);return;}
  const rows=(data||[]) as CommunityItem[];
  const withPhotos=await Promise.all(rows.map(async row=>{
   const path=row.photo_urls?.[0];
   if(!path)return row;
   const {data:photoData}=await client.storage.from("community-products").createSignedUrl(path,3600);
   return {...row,photoUrl:photoData?.signedUrl};
  }));
  setItems(withPhotos);
 }
 useEffect(()=>{if(city.trim())void loadCommunity("");else setItems([]);},[city,state]);
 async function submit(){
  if(!supabase){setMessage("Supabase não configurado. O cadastro não foi enviado.");return;}
  if(barcode.replace(/\D/g,"").length<8||name.trim().length<2){setMessage("Informe um código de barras válido e o nome do produto.");return;}
  if(price&&(!Number.isFinite(Number(price.replace(",",".")))||Number(price.replace(",","."))<=0||!store.trim()||!city.trim())){setMessage("Para cadastrar preço, informe valor, comércio e cidade.");return;}
  setBusy(true);setMessage("");
  try{
   const photoPaths:string[]=[];
   if(photo){if(photo.size>5*1024*1024)throw new Error("A foto deve ter no máximo 5 MB.");if(!["image/jpeg","image/png","image/webp"].includes(photo.type))throw new Error("Use uma imagem JPG, PNG ou WEBP.");
    const ext=photo.type==="image/png"?"png":photo.type==="image/webp"?"webp":"jpg";const path=userId+"/"+crypto.randomUUID()+"."+ext;
    const {error:uploadError}=await supabase.storage.from("community-products").upload(path,photo,{contentType:photo.type,upsert:false});if(uploadError)throw uploadError;photoPaths.push(path);
   }
   const pos=await new Promise<{lat:number|null;lng:number|null}>(resolve=>{if(!navigator.geolocation){resolve({lat:null,lng:null});return;}navigator.geolocation.getCurrentPosition(p=>resolve({lat:p.coords.latitude,lng:p.coords.longitude}),()=>resolve({lat:null,lng:null}),{timeout:5000,maximumAge:300000});});
   const {error}=await supabase.rpc("submit_community_product",{p_barcode:barcode,p_name:name,p_brand:brand||null,p_quantity:quantity||null,p_ingredients:ingredients||null,p_allergens:allergens||null,p_gluten_claim:gluten,p_photo_urls:photoPaths,p_store_name:store||null,p_store_address:address||null,p_city:city||null,p_state:state||"RS",p_lat:pos.lat===null?null:Math.round(pos.lat*100)/100,p_lng:pos.lng===null?null:Math.round(pos.lng*100)/100,p_price:price?Number(price.replace(",",".")):null});
   if(error)throw error;setMessage("Contribuição enviada para revisão. Depois de aprovada, aparecerá para a comunidade.");setBarcode("");setName("");setBrand("");setQuantity("");setIngredients("");setAllergens("");setGluten("unknown");setStore("");setAddress("");setPrice("");setPhoto(null);await loadCommunity("");
  }catch(e){setMessage(e instanceof Error?e.message:"Não foi possível enviar a contribuição.");}
  finally{setBusy(false);}
 }
 return <section className="community-page" id="comunidade">
  <div className="community-hero"><span className="section-kicker">UMA COMUNIDADE QUE COMPARTILHA ECONOMIA</span><h2>Ajude a comunidade</h2><p>Cadastre produtos encontrados nas lojas, compartilhe preços e ajude outras pessoas a localizar opções adequadas à sua alimentação.</p></div>
  <div className="community-layout">
   <div className="community-form-card"><div className="community-card-title"><ScanBarcode size={20}/><div><h3>Encontrar ou cadastrar produto</h3><p>Escaneie o código ou digite os números.</p></div></div>
    <div className="community-scanner">{scanning?<><video ref={videoRef} playsInline muted/><button type="button" onClick={()=>void stopCamera()}><X size={15}/> Fechar câmera</button></>:<button type="button" className="community-scan-button" onClick={()=>void startCamera()}><Camera size={19}/> Abrir scanner de código de barras</button>}</div>
    {cameraError&&<p className="community-hint">{cameraError}</p>}
    <div className="community-field"><label>Código de barras (EAN/UPC)</label><div className="community-code-row"><input value={barcode} onChange={e=>setBarcode(e.target.value.replace(/\D/g,""))} inputMode="numeric" placeholder="Digite os números do código"/><button type="button" disabled={lookupBusy||barcode.length<8} onClick={()=>void lookup(barcode)}>{lookupBusy?"Buscando…":<><Search size={14}/> Pesquisar</>}</button></div></div>
    {message&&<p className="community-message" role="status">{message} {userId.startsWith("visitor-")&&<a href="/?login=1">Entrar ou criar conta</a>}</p>}
    <div className="community-fields-two"><div className="community-field"><label>Nome do produto *</label><input value={name} onChange={e=>setName(e.target.value)} placeholder="Ex.: biscoito de arroz"/></div><div className="community-field"><label>Marca</label><input value={brand} onChange={e=>setBrand(e.target.value)} placeholder="Marca"/></div></div>
    <div className="community-fields-two"><div className="community-field"><label>Quantidade / embalagem</label><input value={quantity} onChange={e=>setQuantity(e.target.value)} placeholder="Ex.: 120 g"/></div><div className="community-field"><label>Informação sobre glúten no rótulo</label><select value={gluten} onChange={e=>setGluten(e.target.value)}>{glutenOptions.map(x=><option value={x.value} key={x.value}>{x.label}</option>)}</select></div></div>
    <div className="community-field"><label>Ingredientes (conforme embalagem)</label><textarea rows={3} value={ingredients} onChange={e=>setIngredients(e.target.value)} placeholder="Transcreva se estiver disponível..."/></div>
    <div className="community-field"><label>Alérgenos / avisos do rótulo</label><input value={allergens} onChange={e=>setAllergens(e.target.value)} placeholder="Ex.: pode conter soja; contém leite"/></div>
    <div className="community-field"><label>Foto do produto ou rótulo</label><label className="community-photo-upload"><ImagePlus size={18}/>{photo?"Trocar foto":"Adicionar foto (até 5 MB)"}<input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" onChange={e=>setPhoto(e.target.files?.[0]||null)}/></label>{preview&&<img className="community-photo-preview" src={preview} alt="Prévia da foto do produto"/>}</div>
    <div className="community-divider"><span>Preço e estabelecimento (opcional)</span></div>
    <div className="community-fields-two"><div className="community-field"><label>Preço observado (R$)</label><input value={price} onChange={e=>setPrice(e.target.value)} inputMode="decimal" placeholder="Ex.: 8,99"/></div><div className="community-field"><label>Comércio / supermercado</label><input value={store} onChange={e=>setStore(e.target.value)} placeholder="Nome da loja"/></div></div>
    <div className="community-field"><label>Endereço ou bairro (opcional)</label><input value={address} onChange={e=>setAddress(e.target.value)} placeholder="Bairro, rua ou unidade"/></div>
    <div className="community-fields-two"><div className="community-field"><label>Cidade</label><input value={city} onChange={e=>setCity(e.target.value)} placeholder="Sua cidade"/></div><div className="community-field"><label>Estado</label><input value={state} onChange={e=>setState(e.target.value.toUpperCase().slice(0,2))} maxLength={2}/></div></div>
    <button className="community-submit" type="button" disabled={busy} onClick={()=>void submit()}>{busy?"Enviando contribuição…":<><PackagePlus size={16}/> Enviar para a comunidade</>}</button>
    <p className="community-privacy">Você pode preencher como visitante. O envio exige login e a contribuição passa por revisão antes da publicação. A localização precisa não será exibida publicamente.</p>
   </div>
   <aside className="community-side"><div className="community-side-title"><Store size={19}/><div><h3>Produtos compartilhados</h3><p>Contribuições aprovadas na comunidade</p></div></div>
    <div className="community-field"><label>Buscar produto ou código</label><div className="community-code-row"><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Nome ou código"/><button type="button" onClick={()=>void loadCommunity()}><Search size={14}/></button></div></div>
    <button className="community-refresh" type="button" onClick={()=>void loadCommunity()}>Atualizar lista da comunidade</button>
    {items.length?items.map(item=><article className="community-item" key={item.submission_id}>{item.photoUrl&&<img className="community-item-photo" src={item.photoUrl} alt={"Foto de "+item.product_name} loading="lazy"/>}<strong>{item.product_name}</strong><span>{item.brand||"Marca não informada"} · {item.barcode}</span>{item.gluten_claim==="label_says_gluten_free"&&<small>Rótulo informado como sem glúten — confira a embalagem</small>}{item.price!==null&&<><b>{money(Number(item.price))}</b><span>{item.store_name} · {item.city}/{item.state}</span><small>Observado em {item.observed_at?new Date(item.observed_at).toLocaleDateString("pt-BR"):"data não informada"} · preço sujeito a alteração</small></>}</article>):<p className="community-empty">Informe sua cidade e pesquise para ver contribuições aprovadas da região. Seja a primeira pessoa a colaborar!</p>}
   </aside>
  </div>
 </section>
}
