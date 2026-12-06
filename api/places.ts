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
        "X-Goog-FieldMask":"places.id,places.displayName,places.formattedAddress,places.addressComponents,places.location,places.types,places.nationalPhoneNumber,places.websiteUri,places.regularOpeningHours,places.googleMapsUri,places.businessStatus"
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
          headers:{"Content-Type":"application/json","X-Goog-Api-Key":apiKey,"X-Goog-FieldMask":"places.id,places.displayName,places.formattedAddress,places.addressComponents,places.location,places.types,places.nationalPhoneNumber,places.websiteUri,places.regularOpeningHours,places.googleMapsUri,places.businessStatus"},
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
    return res.status(200).json({places:Array.from(places.values()),glutenMatches,glutenSearchDiagnostics,source:"Google Maps Platform"});
  } catch(error) {
    return res.status(502).json({error:error instanceof Error?error.message:"Falha ao consultar o Google Places."});
  }
}
