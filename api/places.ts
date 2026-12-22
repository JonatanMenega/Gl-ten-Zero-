declare const process: { env: Record<string, string | undefined> };

type VercelRequest = { method?: string; body?: unknown; query?: Record<string,string|string[]|undefined>; };
type VercelResponse = { status(code:number): VercelResponse; json(body:unknown): void; setHeader(name:string,value:string): void };


async function searchOpenStreetMap(latitude:number,longitude:number,radiusKm:number,res:VercelResponse) {
  const radius=Math.min(radiusKm*1000,50000);
  const query=`[out:json][timeout:20];(node(around:${radius},${latitude},${longitude})[shop~"^(supermarket|convenience|grocery|health_food|bakery)$"];way(around:${radius},${latitude},${longitude})[shop~"^(supermarket|convenience|grocery|health_food|bakery)$"];relation(around:${radius},${latitude},${longitude})[shop~"^(supermarket|convenience|grocery|health_food|bakery)$"];node(around:${radius},${latitude},${longitude})[amenity~"^(restaurant|cafe|fast_food)$"];way(around:${radius},${latitude},${longitude})[amenity~"^(restaurant|cafe|fast_food)$"];relation(around:${radius},${latitude},${longitude})[amenity~"^(restaurant|cafe|fast_food)$"];);out center;`;
  const endpoints=[
    "https://overpass-api.de/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass.nchc.org.tw/api/interpreter",
    "https://overpass.osm.ch/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter"
  ];
  let data:{elements?:Array<{type:string;id:number;lat?:number;lon?:number;center?:{lat:number;lon:number};tags?:Record<string,string>}>}|null=null;
  let lastError="Os servidores comunitários de mapas não responderam.";
  for(const endpoint of endpoints){
    try{
      // POST evita URLs de consulta longas e é o método recomendado pelo Overpass.
      const response=await fetch(endpoint,{
        method:"POST",
        headers:{"Accept":"application/json","Content-Type":"application/x-www-form-urlencoded;charset=UTF-8","User-Agent":"GlutenZero/1.0 (community establishment directory)"},
        body:new URLSearchParams({data:query}).toString(),
        signal:AbortSignal.timeout(25000)
      });
      const raw=await response.text();
      const trimmed=raw.trim();
      if(!response.ok){
        lastError="Servidor de mapas respondeu HTTP "+response.status+".";
        continue;
      }
      if(!trimmed.startsWith("{")){
        const remark=trimmed.match(/<remark[^>]*>([\\s\\S]*?)<\\/remark>/i)?.[1];
        const title=trimmed.match(/<title[^>]*>([\\s\\S]*?)<\\/title>/i)?.[1];
        const detail=(remark||title||trimmed.replace(/<[^>]*>/g," ")).replace(/\\s+/g," ").trim().slice(0,240);
        lastError="Servidor "+endpoint.split("/")[2]+" retornou XML/HTML"+(detail?": "+detail:" sem dados JSON.");
        continue;
      }
      let payload:{elements?:Array<{type:string;id:number;lat?:number;lon?:number;center?:{lat:number;lon:number};tags?:Record<string,string>}>};
      try{payload=JSON.parse(trimmed) as typeof payload;}
      catch{lastError="Servidor de mapas devolveu JSON inválido.";continue;}
      if(!Array.isArray(payload.elements)){lastError="Resposta JSON sem lista de estabelecimentos.";continue;}
      data=payload;
      break;
    }catch(error){
      lastError=error instanceof Error?error.message:"Falha de conexão com servidor de mapas.";
    }
  }
  if(!data) throw new Error("Busca comunitária indisponível: "+lastError);

  const elements=data.elements||[];
  const places=elements.map(element=>{
    const tags=element.tags||{},lat=element.lat??element.center?.lat,lon=element.lon??element.center?.lon;
    if(lat==null||lon==null)return null;
    const name=tags.name||tags.brand||tags.operator;
    if(!name)return null;
    const street=[tags["addr:street"],tags["addr:housenumber"]].filter(Boolean).join(", ");
    const address=[street,tags["addr:suburb"],tags["addr:city"],tags["addr:state"]].filter(Boolean).join(", ");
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
    return {id:"osm-"+element.type+"-"+element.id,sourceName:"OpenStreetMap",displayName:{text:name},formattedAddress:address||[tags["addr:city"],tags["addr:state"]].filter(Boolean).join(", ")||"Endereço não informado",location:{latitude:lat,longitude:lon},types,nationalPhoneNumber:tags.phone||tags["contact:phone"]||undefined,websiteUri:tags.website||tags["contact:website"]||undefined,regularOpeningHours:tags.opening_hours?{weekdayDescriptions:[tags.opening_hours]}:undefined,googleMapsUri:"https://www.openstreetmap.org/"+osmType+"/"+element.id,addressComponents:[
      ...(tags["addr:city"]?[{longText:tags["addr:city"],types:["locality"]}]:[]),
      ...(tags["addr:state"]?[{longText:tags["addr:state"],shortText:tags["addr:state"],types:["administrative_area_level_1"]}]:[]),
      ...(tags["addr:suburb"]?[{longText:tags["addr:suburb"],types:["sublocality"]}]:[])
    ]};
  }).filter(Boolean).slice(0,100);
  res.setHeader("Cache-Control","private, no-store");
  return res.status(200).json({places,glutenMatches:[],glutenSearchDiagnostics:[],source:"OpenStreetMap",notice:"Resultados comunitários do OpenStreetMap. Consulte o estabelecimento para confirmar opções e prevenção de contaminação cruzada."});
}

export default async function handler(req:VercelRequest,res:VercelResponse) {
  if(req.method!=="GET"&&req.method!=="POST") {
    res.setHeader("Allow","GET, POST");
    return res.status(405).json({error:"Método não permitido."});
  }
  const body=(req.method==="GET"?req.query:(req.body||{})) as {latitude?:number|string;longitude?:number|string;radiusKm?:number|string};
  const latitude=Number(body.latitude), longitude=Number(body.longitude), radiusKm=Number(body.radiusKm);
  if(!Number.isFinite(latitude)||!Number.isFinite(longitude)||!Number.isFinite(radiusKm)||latitude < -90||latitude > 90||longitude < -180||longitude > 180||radiusKm<=0||radiusKm>50) {
    return res.status(400).json({error:"Localização ou raio de busca inválido."});
  }
  try {
    return await searchOpenStreetMap(latitude,longitude,radiusKm,res);
  } catch(error) {
    return res.status(502).json({error:error instanceof Error?error.message:"Falha na busca OpenStreetMap."});
  }
}
