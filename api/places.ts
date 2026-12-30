declare const process: { env: Record<string, string | undefined> };

type VercelRequest = { method?: string; body?: unknown; query?: Record<string,string|string[]|undefined>; };
type VercelResponse = { status(code:number): VercelResponse; json(body:unknown): void; setHeader(name:string,value:string): void };
type Place = {
  id:string; sourceName:string; displayName:{text:string}; formattedAddress:string;
  location:{latitude:number;longitude:number}; types:string[]; googleMapsUri:string;
  addressComponents:Array<{longText:string;shortText?:string;types:string[]}>;
  nationalPhoneNumber?:string; websiteUri?:string;
  regularOpeningHours?:{weekdayDescriptions:string[]}; glutenSearchTerms?:string[]; lactoseSearchTerms?:string[];
};
type OverpassPayload = {elements?:Array<{type:string;id:number;lat?:number;lon?:number;center?:{lat:number;lon:number};tags?:Record<string,string>}>};

function toPlace(element:NonNullable<OverpassPayload["elements"]>[number]):Place|null {
  const tags=element.tags||{},lat=element.lat??element.center?.lat,lon=element.lon??element.center?.lon;
  if(lat==null||lon==null)return null;
  const name=tags.name||tags.brand||tags.operator;
  if(!name)return null;
  const types:string[]=[];
  if(tags.amenity==="restaurant")types.push("restaurant");
  else if(tags.amenity==="cafe")types.push("cafe");
  else if(tags.amenity==="fast_food")types.push("meal_takeaway");
  else if(tags.shop==="bakery")types.push("bakery");
  else if(tags.shop==="supermarket")types.push("supermarket");
  else if(tags.shop==="convenience")types.push("convenience_store");
  else if(tags.shop==="grocery")types.push("grocery_store");
  else if(tags.shop==="health_food")types.push("food_store");
  const osmType=element.type==="node"?"node":element.type==="way"?"way":"relation";
  const street=[tags["addr:street"],tags["addr:housenumber"]].filter(Boolean).join(", ");
  const address=[street,tags["addr:suburb"],tags["addr:city"],tags["addr:state"]].filter(Boolean).join(", ");
  const acceptedDietValues=["yes","only","limited","designated"];
  const glutenValue=(tags["diet:gluten_free"]||tags.gluten_free||"").toLowerCase();
  const lactoseValue=(tags["diet:lactose_free"]||tags.lactose_free||"").toLowerCase();
  const glutenClaim=/(sem[ -]?gl[uú]ten|gluten[ -]?free|glutenfrei)/i.test([name,tags.description,tags.note,tags.brand,tags.operator].filter(Boolean).join(" "));
  const lactoseClaim=/(sem lactose|zero lactose|lactose[ -]?free|sem l[áa]cteos|sem latic[ií]nios)/i.test([name,tags.description,tags.note,tags.brand,tags.operator].filter(Boolean).join(" "));
  const glutenSearchTerms=acceptedDietValues.includes(glutenValue)?["OpenStreetMap: "+(tags["diet:gluten_free"]?"diet:gluten_free":"gluten_free")+"="+glutenValue]:glutenClaim?["OpenStreetMap: anúncio público no nome/descrição"]:undefined;
  const lactoseSearchTerms=acceptedDietValues.includes(lactoseValue)?["OpenStreetMap: "+(tags["diet:lactose_free"]?"diet:lactose_free":"lactose_free")+"="+lactoseValue]:lactoseClaim?["OpenStreetMap: anúncio público no nome/descrição"]:undefined;
  if(!glutenSearchTerms?.length&&!lactoseSearchTerms?.length)return null;
  return {
    id:"osm-"+element.type+"-"+element.id,sourceName:"OpenStreetMap",displayName:{text:name},
    formattedAddress:address||[tags["addr:city"],tags["addr:state"]].filter(Boolean).join(", ")||"Endereço não informado",
    location:{latitude:lat,longitude:lon},types,
    googleMapsUri:"https://www.openstreetmap.org/"+osmType+"/"+element.id,
    addressComponents:[
      ...(tags["addr:city"]?[{longText:tags["addr:city"],types:["locality"]}]:[]),
      ...(tags["addr:state"]?[{longText:tags["addr:state"],shortText:tags["addr:state"],types:["administrative_area_level_1"]}]:[]),
      ...(tags["addr:suburb"]?[{longText:tags["addr:suburb"],types:["sublocality"]}]:[])
    ],
    nationalPhoneNumber:tags.phone||tags["contact:phone"]||undefined,
    websiteUri:tags.website||tags["contact:website"]||undefined,
    regularOpeningHours:tags.opening_hours?{weekdayDescriptions:[tags.opening_hours]}:undefined,
    glutenSearchTerms,lactoseSearchTerms
  };
}

async function searchOpenStreetMap(latitude:number,longitude:number,radiusKm:number):Promise<Place[]> {
  const radius=Math.min(radiusKm*1000,50000);
  const query=[
    "[out:json][timeout:25];(",
    `nwr(around:${radius},${latitude},${longitude})["diet:gluten_free"~"^(yes|only|limited|designated)$"][name];`,
    `nwr(around:${radius},${latitude},${longitude})["gluten_free"~"^(yes|only|limited|designated)$"][name];`,
    `nwr(around:${radius},${latitude},${longitude})["diet:lactose_free"~"^(yes|only|limited|designated)$"][name];`,
    `nwr(around:${radius},${latitude},${longitude})["lactose_free"~"^(yes|only|limited|designated)$"][name];`,
    `nwr(around:${radius},${latitude},${longitude})[name~"(?i)(sem[ -]?gluten|gluten[ -]?free|glutenfrei|sem lactose|zero lactose|lactose[ -]?free|sem l[áa]cteos)"];`,
    `nwr(around:${radius},${latitude},${longitude})[description~"(?i)(sem[ -]?gluten|gluten[ -]?free|glutenfrei|sem lactose|zero lactose|lactose[ -]?free|sem l[áa]cteos)"];`,
    `nwr(around:${radius},${latitude},${longitude})[note~"(?i)(sem[ -]?gluten|gluten[ -]?free|glutenfrei|sem lactose|zero lactose|lactose[ -]?free|sem l[áa]cteos)"];`,
    `nwr(around:${radius},${latitude},${longitude})[brand~"(?i)(sem[ -]?gluten|gluten[ -]?free|glutenfrei|sem lactose|zero lactose|lactose[ -]?free)"];`,
    `nwr(around:${radius},${latitude},${longitude})[operator~"(?i)(sem[ -]?gluten|gluten[ -]?free|glutenfrei|sem lactose|zero lactose|lactose[ -]?free)"];`,
    ");out center;"
  ].join("\n");
  const endpoints=[
    "https://overpass-api.de/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass.nchc.org.tw/api/interpreter",
    "https://overpass.osm.ch/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter"
  ];
  const attempts=endpoints.map(async endpoint=>{
    const host=endpoint.split("/")[2];
    const response=await fetch(endpoint+"?data="+encodeURIComponent(query),{
      method:"GET",headers:{"Accept":"application/json","User-Agent":"GlutenLac/1.0 (public directory search)"},
      signal:AbortSignal.timeout(20000)
    });
    if(!response.ok)throw new Error(host+" HTTP "+response.status);
    const raw=await response.text();
    if(!raw.trim().startsWith("{"))throw new Error(host+" respondeu em formato não JSON.");
    const payload=JSON.parse(raw) as OverpassPayload;
    if(!Array.isArray(payload.elements)||payload.elements.length===0)throw new Error(host+" respondeu sem resultados.");
    const places=payload.elements.map(toPlace).filter((p):p is Place=>Boolean(p));
    if(!places.length)throw new Error(host+" respondeu sem estabelecimentos nomeados.");
    return places;
  });
  return await Promise.any(attempts);
}

async function searchGeoapify(latitude:number,longitude:number,radiusKm:number,key:string):Promise<Place[]> {
  const url=new URL("https://api.geoapify.com/v2/places");
  // Buscar o diretório geral; filtrar por gluten_free aqui ocultava restaurantes
  // sem essa tag, mesmo quando o usuário queria apenas descobrir estabelecimentos.
  url.searchParams.set("categories","catering,commercial");
  url.searchParams.set("filter",`circle:${longitude},${latitude},${Math.min(radiusKm*1000,50000)}`);
  url.searchParams.set("bias",`proximity:${longitude},${latitude}`);
  url.searchParams.set("limit","200");
  url.searchParams.set("lang","pt");
  url.searchParams.set("apiKey",key);
  const response=await fetch(url.toString(),{headers:{Accept:"application/json"},signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw new Error("Geoapify HTTP "+response.status);
  const data=await response.json() as {features?:Array<{properties?:Record<string,unknown>}>};
  const features=data.features||[];
  return features.map(feature=>{
    const p=feature.properties||{};
    const lat=Number(p.lat),lon=Number(p.lon);
    if(!Number.isFinite(lat)||!Number.isFinite(lon))return null;
    const categories=Array.isArray(p.categories)?p.categories.filter((v):v is string=>typeof v==="string"):[];
    const raw=(p.datasource&&typeof p.datasource==="object"?(p.datasource as {raw?:Record<string,string>}).raw||{}:{});
    const name=String(p.name||raw.name||"Estabelecimento sem nome");
    const id="geoapify-"+String(p.place_id||raw["@id"]||name+"-"+lat+"-"+lon);
    const types:string[]=[];
    if(categories.some(c=>c.includes("restaurant")))types.push("restaurant");
    if(categories.some(c=>c.includes("cafe")))types.push("cafe");
    if(categories.some(c=>c.includes("fast_food")))types.push("meal_takeaway");
    if(categories.some(c=>c.includes("bakery")))types.push("bakery");
    if(categories.some(c=>c.includes("supermarket")))types.push("supermarket");
    if(categories.some(c=>c.includes("grocery")||c.includes("food")))types.push("grocery_store");
    const datasource=p.datasource as {url?:string;raw?:Record<string,string>}|undefined;
    const osmType=raw.osm_type==="way"?"way":raw.osm_type==="relation"?"relation":"node";
    const osmId=raw.osm_id||raw.id;
    const sourceUrl=datasource?.url||(osmId?"https://www.openstreetmap.org/"+osmType+"/"+osmId:"https://www.openstreetmap.org/search?query="+encodeURIComponent(name));
    const contact=(p.contact&&typeof p.contact==="object"?p.contact as Record<string,string>:{});
    const acceptedDietValues=["yes","only","limited","designated"];
    const glutenValue=String(raw["diet:gluten_free"]||raw.gluten_free||"").toLowerCase();
    const lactoseValue=String(raw["diet:lactose_free"]||raw.lactose_free||"").toLowerCase();
    const glutenClaim=/(sem[ -]?gl[uú]ten|gluten[ -]?free|glutenfrei)/i.test([name,raw.description,raw.note,raw.brand,raw.operator].filter(Boolean).join(" "));
    const lactoseClaim=/(sem lactose|zero lactose|lactose[ -]?free|sem l[áa]cteos|sem latic[ií]nios)/i.test([name,raw.description,raw.note,raw.brand,raw.operator].filter(Boolean).join(" "));
    const glutenSearchTerms=acceptedDietValues.includes(glutenValue)?["Geoapify/OpenStreetMap: "+(raw["diet:gluten_free"]?"diet:gluten_free":"gluten_free")+"="+glutenValue]:glutenClaim?["Geoapify/OpenStreetMap: anúncio público no nome/descrição"]:undefined;
    const lactoseSearchTerms=acceptedDietValues.includes(lactoseValue)?["Geoapify/OpenStreetMap: "+(raw["diet:lactose_free"]?"diet:lactose_free":"lactose_free")+"="+lactoseValue]:lactoseClaim?["Geoapify/OpenStreetMap: anúncio público no nome/descrição"]:undefined;
    if(!glutenSearchTerms?.length&&!lactoseSearchTerms?.length)return null;
    return {
      id,sourceName:"Geoapify / OpenStreetMap",displayName:{text:name},
      formattedAddress:String(p.formatted||p.address_line1||"Endereço não informado"),
      location:{latitude:lat,longitude:lon},types,googleMapsUri:sourceUrl,
      addressComponents:[],
      nationalPhoneNumber:String(p.phone||contact.phone||raw.phone||"")||undefined,
      websiteUri:String(p.website||contact.website||raw.website||"")||undefined,
      regularOpeningHours:p.opening_hours?{weekdayDescriptions:[String(p.opening_hours)]}:undefined,
      glutenSearchTerms,lactoseSearchTerms
    } as Place;
  }).filter((p):p is Place=>Boolean(p));
}

export default async function handler(req:VercelRequest,res:VercelResponse) {
  if(req.method!=="GET"&&req.method!=="POST"){
    res.setHeader("Allow","GET, POST");
    return res.status(405).json({error:"Método não permitido."});
  }
  const body=(req.method==="GET"?req.query:(req.body||{})) as {latitude?:number|string;longitude?:number|string;radiusKm?:number|string};
  const latitude=Number(body.latitude),longitude=Number(body.longitude),radiusKm=Number(body.radiusKm);
  if(!Number.isFinite(latitude)||!Number.isFinite(longitude)||!Number.isFinite(radiusKm)||latitude < -90||latitude > 90||longitude < -180||longitude > 180||radiusKm<=0||radiusKm>50){
    return res.status(400).json({error:"Localização ou raio de busca inválido."});
  }
  const geoKey=process.env.GEOAPIFY_API_KEY;
  const diagnostics:Array<{query:string;ok:boolean;count:number;error?:string|null}>=[];
  let geoPlaces:Place[]=[];
  let osmPlaces:Place[]=[];
  if(geoKey){
    try{geoPlaces=await searchGeoapify(latitude,longitude,radiusKm,geoKey);diagnostics.push({query:"Geoapify — estabelecimentos com marcação sem glúten",ok:true,count:geoPlaces.length});}
    catch(error){diagnostics.push({query:"Geoapify — estabelecimentos com marcação sem glúten",ok:false,count:0,error:error instanceof Error?error.message:String(error)});}
  }else{
    diagnostics.push({query:"Geoapify — chave ainda não configurada",ok:false,count:0,error:"Configure GEOAPIFY_API_KEY nas variáveis de ambiente da Vercel para ativar a busca especializada."});
  }
  try{osmPlaces=await searchOpenStreetMap(latitude,longitude,radiusKm);diagnostics.push({query:"OpenStreetMap — diretório geral e tags sem glúten e sem lactose",ok:true,count:osmPlaces.length});}
  catch(error){diagnostics.push({query:"OpenStreetMap — diretório geral e tags sem glúten",ok:false,count:0,error:error instanceof Error?error.message:String(error)});}
  const merged=[...geoPlaces,...osmPlaces];
  const seen=new Set<string>();
  const places=merged.filter(place=>{
    // Preserva estabelecimentos diferentes no mesmo shopping ou prédio.
    const normalizedName=place.displayName.text.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR").replace(/[^a-z0-9]+/g," ").trim();
    const key=normalizedName+"|"+place.location.latitude.toFixed(4)+","+place.location.longitude.toFixed(4);
    if(seen.has(key))return false;
    seen.add(key);return true;
  }).slice(0,200);
  if(!places.length&&diagnostics.every(item=>!item.ok)){
    const detail=diagnostics.map(item=>item.error).filter(Boolean).join("; ");
    res.setHeader("Cache-Control","private, no-store");
    return res.status(502).json({error:"Não foi possível consultar as fontes públicas nesta região. "+detail,places:[],glutenMatches:[],lactoseMatches:[],glutenSearchDiagnostics:diagnostics});
  }
  const glutenMatches=places.filter(place=>place.glutenSearchTerms?.length).map(place=>({placeId:place.id,searchTerms:place.glutenSearchTerms||[]}));
  res.setHeader("Cache-Control","private, no-store");
  return res.status(200).json({
    places,glutenMatches,lactoseMatches:places.filter(place=>place.lactoseSearchTerms?.length).map(place=>({placeId:place.id,searchTerms:place.lactoseSearchTerms||[]})),glutenSearchDiagnostics:diagnostics,
    source:geoKey?"Geoapify + OpenStreetMap":"OpenStreetMap",
    notice:geoKey
      ?"Busca combinada em dados públicos do Geoapify/OpenStreetMap, priorizando locais com marcações gluten_free/lactose_free. A marcação não garante preparo seguro contra contaminação cruzada."
      :"Busca no OpenStreetMap. A busca especializada Geoapify será ativada quando GEOAPIFY_API_KEY for configurada. Confirme diretamente ingredientes e prevenção de contaminação cruzada."
  });
}
