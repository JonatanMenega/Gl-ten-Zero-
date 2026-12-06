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
    const response=await fetch("https://places.googleapis.com/v1/places:searchNearby",{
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
      signal:AbortSignal.timeout(15000)
    });
    const data=await response.json() as {places?:unknown[];error?:{message?:string;status?:string}};
    if(!response.ok) return res.status(response.status).json({error:data.error?.message||"O Google Places não conseguiu concluir a busca.",status:data.error?.status});
    return res.status(200).json({places:data.places||[],source:"Google Maps Platform"});
  } catch(error) {
    return res.status(502).json({error:error instanceof Error?error.message:"Falha ao consultar o Google Places."});
  }
}
