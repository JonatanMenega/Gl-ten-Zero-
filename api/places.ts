declare const process: { env: Record<string, string | undefined> };

type VercelRequest = { method?: string; body?: unknown; };
type VercelResponse = { status(code:number): VercelResponse; json(body:unknown): void; setHeader(name:string,value:string): void };


async function searchOpenStreetMap(latitude:number,longitude:number,radiusKm:number,res:VercelResponse) {
  const radius=Math.min(radiusKm*1000,50000);
  const query=`[out:json][timeout:6];(nwr(around:${radius},${latitude},${longitude})[shop~"^(supermarket|convenience|grocery|health_food)$"];nwr(around:${radius},${latitude},${longitude})[shop=bakery];nwr(around:${radius},${latitude},${longitude})[amenity~"^(restaurant|cafe|fast_food)$"];);out center tags;`;
  const endpoints=[
    "https://overpass.private.coffee/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass.nchc.org.tw/api/interpreter"
  ];
  let data:{elements?:Array<{type:string;id:number;lat?:number;lon?:number;center?:{lat:number;lon:number};tags?:Record<string,string>}>}|null=null;
  let lastError="Os servidores comunitários de mapas não responderam.";
  for(const endpoint of endpoints){
    try{
      const response=await fetch(endpoint,{
        method:"POST",
        headers:{"Content-Type":"application/x-www-form-urlencoded;charset=UTF-8","Accept":"application/json"},
        body:"data="+encodeURIComponent(query),
        signal:AbortSignal.timeout(6500)
      });
      if(!response.ok){lastError="Servidor de mapas respondeu HTTP "+response.status+".";continue;}
      const payload=await response.json() as {elements?:Array<{type:string;id:number;lat?:number;lon?:number;center?:{lat:number;lon:number};tags?:Record<string,string>}>};
      if(!Array.isArray(payload.elements)){lastError="Resposta inválida do servidor de mapas.";continue;}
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
  if(req.method!=="POST") {
    res.setHeader("Allow","POST");
    return res.status(405).json({error:"Método não permitido."});
  }
  const apiKey=process.env.GOOGLE_MAPS_API_KEY;
  const body=(req.body||{}) as {latitude?:number;longitude?:number;radiusKm?:number};
  const latitude=Number(body.latitude), longitude=Number(body.longitude), radiusKm=Number(body.radiusKm);
  if(!Number.isFinite(latitude)||!Number.isFinite(longitude)||!Number.isFinite(radiusKm)||latitude < -90||latitude > 90||longitude < -180||longitude > 180||radiusKm<=0||radiusKm>50) {
    return res.status(400).json({error:"Localização ou raio de busca inválido."});
  }
  if(!apiKey) {
    try { return await searchOpenStreetMap(latitude,longitude,radiusKm,res); }
    catch(error) { return res.status(502).json({error:error instanceof Error?error.message:"Falha na busca de estabelecimentos."}); }
  }
  const fieldMask="places.id,places.displayName,places.formattedAddress,places.addressComponents,places.location,places.types,places.nationalPhoneNumber,places.websiteUri,places.regularOpeningHours,places.googleMapsUri,places.businessStatus,places.photos";
  const headers={"Content-Type":"application/json","X-Goog-Api-Key":apiKey,"X-Goog-FieldMask":fieldMask};
  try {
    // A busca principal é a primeira prioridade: retorna com até 20 comércios por distância.
    const nearbyPromise=fetch("https://places.googleapis.com/v1/places:searchNearby",{
      method:"POST",headers,
      body:JSON.stringify({
        includedTypes:["supermarket","grocery_store","convenience_store","bakery","restaurant","cafe","meal_takeaway","meal_delivery","food_store"],
        maxResultCount:20,rankPreference:"DISTANCE",
        locationRestriction:{circle:{center:{latitude,longitude},radius:Math.min(radiusKm*1000,50000)}}
      }),
      signal:AbortSignal.timeout(6500)
    });

    // Menos consultas especializadas e menor limite por consulta reduzem custo e latência.
    const glutenQueries=["restaurante com opções sem glúten","padaria sem glúten","supermercado produtos sem glúten","loja de produtos sem glúten"];
    const glutenPromise=Promise.all(glutenQueries.map(async query=>{
      try {
        const result=await fetch("https://places.googleapis.com/v1/places:searchText",{
          method:"POST",headers,
          body:JSON.stringify({textQuery:query,maxResultCount:10,locationBias:{circle:{center:{latitude,longitude},radius:Math.min(radiusKm*1000,50000)}}}),
          signal:AbortSignal.timeout(5000)
        });
        const resultData=await result.json() as {places?:any[];error?:{message?:string;status?:string}};
        return {items:result.ok?(resultData.places||[]).map(place=>({place,query})):[],diagnostic:{query,ok:result.ok,count:resultData.places?.length||0,error:result.ok?null:(resultData.error?.status||result.statusText||"Falha na pesquisa")}};
      } catch(error) {
        return {items:[],diagnostic:{query,ok:false,count:0,error:error instanceof Error?error.message:"Falha na pesquisa"}};
      }
    }));

    const nearbyResponse=await nearbyPromise;
    const nearbyData=await nearbyResponse.json() as {places?:any[];error?:{message?:string;status?:string}};
    if(!nearbyResponse.ok) {
      const googleError=nearbyData.error?.message||"O Google Places não conseguiu concluir a busca.";
      try {
        const fallback=await searchOpenStreetMap(latitude,longitude,radiusKm,res);
        return fallback;
      } catch {
        return res.status(502).json({error:"Google Maps: "+googleError+" A busca alternativa também está indisponível."});
      }
    }

    // Aguarda a busca especializada, mas elimina a etapa lenta de dezenas de chamadas de fotos.
    const glutenResults=await glutenPromise;
    const glutenSearchDiagnostics=glutenResults.map(result=>result.diagnostic);
    const matched=new Map<string,{place:any;searchTerms:string[]}>();
    for(const item of glutenResults.flatMap(result=>result.items)){
      if(!item.place.id)continue;
      const existing=matched.get(item.place.id);
      if(existing)existing.searchTerms.push(item.query);
      else matched.set(item.place.id,{place:item.place,searchTerms:[item.query]});
    }
    const places=new Map<string,any>();
    for(const place of nearbyData.places||[])if(place.id)places.set(place.id,place);
    for(const item of matched.values())if(item.place.id&&!places.has(item.place.id))places.set(item.place.id,item.place);
    const glutenMatches=Array.from(matched.values()).map(item=>({placeId:item.place.id,searchTerms:item.searchTerms}));
    // Enriquece apenas os primeiros locais com foto: evita dezenas de chamadas sequenciais/concomitantes.
    const photoCandidates=Array.from(places.values()).filter(place=>place.photos?.[0]?.name).slice(0,8);
    const photoResults=await Promise.all(photoCandidates.map(async place=>{
      try {
        const photoName=String(place.photos[0].name);
        if(!/^places\/[A-Za-z0-9_-]+\/photos\/[A-Za-z0-9_-]+$/.test(photoName))return null;
        const photoResponse=await fetch(`https://places.googleapis.com/v1/${photoName}/media?maxWidthPx=900&maxHeightPx=600&skipHttpRedirect=true&key=${encodeURIComponent(apiKey)}`,{signal:AbortSignal.timeout(2500)});
        if(!photoResponse.ok)return null;
        const photoData=await photoResponse.json() as {photoUri?:string};
        if(!photoData.photoUri)return null;
        const attribution=place.photos[0].authorAttributions?.[0];
        return {id:place.id,imageUrl:photoData.photoUri,imageSourceName:attribution?.displayName||"Google Maps",imageSourceUrl:attribution?.uri||null};
      } catch { return null; }
    }));
    const photoMap=new Map(photoResults.filter(Boolean).map(item=>[item!.id,item]));
    const enrichedPlaces=Array.from(places.values()).map(place=>{
      const photo=photoMap.get(place.id);
      return {...place,imageUrl:photo?.imageUrl||null,imageSourceName:photo?.imageSourceName||null,imageSourceUrl:photo?.imageSourceUrl||null};
    });
    res.setHeader("Cache-Control","private, no-store");
    return res.status(200).json({places:enrichedPlaces,glutenMatches,glutenSearchDiagnostics,source:"Google Maps Platform"});
  } catch(error) {
    const googleError=error instanceof Error?error.message:"Falha ao consultar o Google Places.";
    try {
      return await searchOpenStreetMap(latitude,longitude,radiusKm,res);
    } catch {
      return res.status(502).json({error:"Google Maps: "+googleError+" A busca alternativa também está indisponível."});
    }
  }
}