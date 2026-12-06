declare const process: { env: Record<string, string | undefined> };

type VercelRequest = { method?: string; body?: unknown; };
type VercelResponse = { status(code:number): VercelResponse; json(body:unknown): void; setHeader(name:string,value:string): void };

export default async function handler(req:VercelRequest,res:VercelResponse) {
  if(req.method!=="POST") {
    res.setHeader("Allow","POST");
    return res.status(405).json({error:"Método não permitido."});
  }
  const apiKey=process.env.GOOGLE_MAPS_API_KEY;
  if(!apiKey) return res.status(503).json({error:"Google Maps ainda não foi configurado no servidor. Adicione GOOGLE_MAPS_API_KEY no Vercel."});
  const body=(req.body||{}) as {latitude?:number;longitude?:number;radiusKm?:number};
  const latitude=Number(body.latitude), longitude=Number(body.longitude), radiusKm=Number(body.radiusKm);
  if(!Number.isFinite(latitude)||!Number.isFinite(longitude)||!Number.isFinite(radiusKm)||latitude < -90||latitude > 90||longitude < -180||longitude > 180||radiusKm<=0||radiusKm>50) {
    return res.status(400).json({error:"Localização ou raio de busca inválido."});
  }
  try {
    // Inicia Nearby Search em paralelo com as consultas especializadas para não somar latências.
    const nearbyPromise=fetch("https://places.googleapis.com/v1/places:searchNearby",{
      method:"POST",
      headers:{
        "Content-Type":"application/json",
        "X-Goog-Api-Key":apiKey,
        "X-Goog-FieldMask":"places.id,places.displayName,places.formattedAddress,places.addressComponents,places.location,places.types,places.nationalPhoneNumber,places.websiteUri,places.regularOpeningHours,places.googleMapsUri,places.businessStatus,places.photos"
      },
      body:JSON.stringify({
        includedTypes:["supermarket","grocery_store","convenience_store","bakery","restaurant","cafe","meal_takeaway","meal_delivery","food_store","store"],
        maxResultCount:20,
        rankPreference:"DISTANCE",
        locationRestriction:{circle:{center:{latitude,longitude},radius:Math.min(radiusKm*1000,50000)}}
      }),
      signal:AbortSignal.timeout(8000)
    });

    // Pesquisas especializadas por categorias e expressões usadas por consumidores.
    // Os resultados são pistas públicas, nunca confirmação de segurança para celíacos.
    const glutenQueries=[
      "restaurante com opções sem glúten",
      "restaurante gluten free",
      "padaria sem glúten",
      "supermercado produtos sem glúten",
      "loja de produtos sem glúten",
      "pizzaria sem glúten",
      "cafeteria ou confeitaria sem glúten",
      "alimentos sem glúten"
    ];
    const glutenResults=await Promise.all(glutenQueries.map(async query=>{
      try {
        const result=await fetch("https://places.googleapis.com/v1/places:searchText",{
          method:"POST",
          headers:{"Content-Type":"application/json","X-Goog-Api-Key":apiKey,"X-Goog-FieldMask":"places.id,places.displayName,places.formattedAddress,places.addressComponents,places.location,places.types,places.nationalPhoneNumber,places.websiteUri,places.regularOpeningHours,places.googleMapsUri,places.businessStatus,places.photos"},
          body:JSON.stringify({textQuery:query,maxResultCount:20,locationBias:{circle:{center:{latitude,longitude},radius:Math.min(radiusKm*1000,50000)}}}),
          signal:AbortSignal.timeout(8000)
        });
        const resultData=await result.json() as {places?:any[];error?:{message?:string;status?:string}};
        return {items:result.ok?(resultData.places||[]).map(place=>({place,query})):[],diagnostic:{query,ok:result.ok,count:resultData.places?.length||0,error:result.ok?null:(resultData.error?.status||result.statusText||"Falha na pesquisa")}};
      } catch(error) {
        return {items:[],diagnostic:{query,ok:false,count:0,error:error instanceof Error?error.message:"Falha na pesquisa"}};
      }
    }));
    const response=await nearbyPromise;
    const data=await response.json() as {places?:any[];error?:{message?:string;status?:string}};
    if(!response.ok) return res.status(response.status).json({error:data.error?.message||"O Google Places não conseguiu concluir a busca.",status:data.error?.status});
    const glutenSearchDiagnostics=glutenResults.map(result=>result.diagnostic);
    const matched=new Map<string,{place:any;searchTerms:string[]}>();
    for(const item of glutenResults.flatMap(result=>result.items)){
      if(!item.place.id)continue;
      const existing=matched.get(item.place.id);
      if(existing)existing.searchTerms.push(item.query);
      else matched.set(item.place.id,{place:item.place,searchTerms:[item.query]});
    }
    const places=new Map<string,any>();
    for(const place of data.places||[])if(place.id)places.set(place.id,place);
    for(const item of matched.values())if(item.place.id&&!places.has(item.place.id))places.set(item.place.id,item.place);
    const glutenMatches=Array.from(matched.values()).map(item=>({placeId:item.place.id,searchTerms:item.searchTerms}));
    // Solicita a URL temporária de uma foto pública por estabelecimento.
    // O nome do recurso da foto não é persistido; ele vem da busca atual.
    const photoCandidates=Array.from(places.values()).filter(place=>place.photos?.[0]?.name).slice(0,40);
    const photoResults=await Promise.all(photoCandidates.map(async place=>{
      try {
        const photoName=String(place.photos[0].name);
        if(!/^places\\/[A-Za-z0-9_-]+\\/photos\\/[A-Za-z0-9_-]+$/.test(photoName))return null;
        const photoResponse=await fetch(`https://places.googleapis.com/v1/${photoName}/media?maxWidthPx=900&maxHeightPx=600&skipHttpRedirect=true&key=${encodeURIComponent(apiKey)}`,{signal:AbortSignal.timeout(7000)});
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
    res.setHeader("Cache-Control","no-store");
    return res.status(200).json({places:enrichedPlaces,glutenMatches,glutenSearchDiagnostics,source:"Google Maps Platform"});
  } catch(error) {
    return res.status(502).json({error:error instanceof Error?error.message:"Falha ao consultar o Google Places."});
  }
}
