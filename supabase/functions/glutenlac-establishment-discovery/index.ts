import { createClient } from "npm:@supabase/supabase-js@2";
const url=Deno.env.get("SUPABASE_URL")??"";
const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"";
const geoKey=Deno.env.get("GEOAPIFY_API_KEY")??"";
const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
const cities=[
 {name:"Porto Alegre",state:"RS",lat:-29.9178,lon:-51.1837},
 {name:"São Paulo",state:"SP",lat:-23.5505,lon:-46.6333},
 {name:"Rio de Janeiro",state:"RJ",lat:-22.9068,lon:-43.1729},
 {name:"Curitiba",state:"PR",lat:-25.4284,lon:-49.2733},
 {name:"Belo Horizonte",state:"MG",lat:-19.9167,lon:-43.9345},
 {name:"Brasília",state:"DF",lat:-15.7939,lon:-47.8828},
];
const valid=new Set(["yes","only","limited","designated"]);
async function discoverGeoapify(city:typeof cities[number]){
 const endpoint=new URL("https://api.geoapify.com/v2/places");
 endpoint.searchParams.set("categories","catering,commercial");
 endpoint.searchParams.set("conditions","gluten_free");
 endpoint.searchParams.set("filter",`circle:${city.lon},${city.lat},20000`);
 endpoint.searchParams.set("limit","100");
 endpoint.searchParams.set("lang","pt");
 endpoint.searchParams.set("apiKey",geoKey);
 const response=await fetch(endpoint,{headers:{Accept:"application/json"},signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw new Error(city.name+" Geoapify HTTP "+response.status);
 const json=await response.json();
 return (json.features??[]).map((feature:any)=>{
   const p=feature.properties??{};
   const raw=p.datasource?.raw??{};
   const lat=Number(p.lat),lon=Number(p.lon);
   if(!Number.isFinite(lat)||!Number.isFinite(lon))return null;
   const name=String(p.name??raw.name??"").trim();
   if(!name)return null;
   return {key:"geoapify:"+String(p.place_id??name+"-"+lat+"-"+lon),name,category:(p.categories??[]).join(",")||"establishment",
     address:String(p.formatted??p.address_line1??city.name),city:String(p.city??raw["addr:city"]??city.name),state:String(p.state??raw["addr:state"]??city.state),
     lat,lon,source:"geoapify",sourceUrl:String(p.datasource?.url??("https://www.openstreetmap.org/search?query="+encodeURIComponent(name))),
     glutenClaim:"geoapify_condition_gluten_free",lactoseClaim:String(raw["diet:lactose_free"]??raw.lactose_free??"").toLowerCase(),
     raw:feature};
 }).filter(Boolean);
}
async function discoverOverpass(){
 const selectors:string[]=[];
 for(const c of cities)for(const tag of ["diet:gluten_free","gluten_free","diet:lactose_free","lactose_free"])
  selectors.push('nwr["'+tag+'"~"^(yes|only|limited|designated)$"](around:20000,'+c.lat+','+c.lon+');');
 const query='[out:json][timeout:35];('+selectors.join("")+');out center tags;';
 const endpoints=["https://overpass-api.de/api/interpreter","https://overpass.private.coffee/api/interpreter"];
 let last="Nenhuma fonte Overpass respondeu";
 for(const endpoint of endpoints){
  try{
   const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded","Accept":"application/json"},body:"data="+encodeURIComponent(query),signal:AbortSignal.timeout(40000)});
   if(!response.ok){last="Overpass HTTP "+response.status;continue;}
   const json=await response.json();return (json.elements??[]).map((item:any)=>{
    const tags=item.tags??{},lat=Number(item.lat??item.center?.lat),lon=Number(item.lon??item.center?.lon),name=String(tags.name??"").trim();
    if(!name||!Number.isFinite(lat)||!Number.isFinite(lon))return null;
    const city=cities.find(c=>Math.hypot((lat-c.lat)*111,(lon-c.lon)*85)<25)??cities[0];
    const street=[tags["addr:street"],tags["addr:housenumber"]].filter(Boolean).join(", ");
    return {key:"osm:"+item.type+":"+item.id,name,category:tags.amenity??tags.shop??"establishment",
     address:[street,tags["addr:suburb"]??tags["addr:neighbourhood"],city.name].filter(Boolean).join(", "),
     city:tags["addr:city"]??city.name,state:tags["addr:state"]??city.state,lat,lon,source:"openstreetmap",
     sourceUrl:"https://www.openstreetmap.org/"+item.type+"/"+item.id,
     glutenClaim:String(tags["diet:gluten_free"]??tags.gluten_free??"").toLowerCase(),
     lactoseClaim:String(tags["diet:lactose_free"]??tags.lactose_free??"").toLowerCase(),raw:item};
   }).filter(Boolean);
  }catch(e){last=e instanceof Error?e.message:String(e);}
 }
 throw new Error(last);
}
Deno.serve(async(req)=>{
 if(req.method!=="POST")return Response.json({error:"POST required"},{status:405});
 if(!url||!key)return Response.json({error:"Supabase service credentials missing"},{status:500});
 const token=req.headers.get("x-agent-token")??"";
 const {data:authorized,error:authError}=await db.rpc("verify_agent_runtime_token",{p_token:token});
 if(authError||authorized!==true)return Response.json({error:"Unauthorized"},{status:401});
 const {data:run,error:runError}=await db.from("agent_runs").insert({agent_key:"establishment_discovery",status:"running"}).select("id").single();
 if(runError||!run)return Response.json({error:runError?.message??"Could not start run"},{status:500});
 let candidates:any[]=[];const errors:string[]=[];
 if(geoKey){
  const results=await Promise.allSettled(cities.map(discoverGeoapify));
  results.forEach((result,i)=>{if(result.status==="fulfilled")candidates.push(...result.value);else errors.push(cities[i].name+": "+String(result.reason));});
 }else{
  try{candidates=await discoverOverpass();}catch(e){errors.push((e instanceof Error?e.message:String(e))+"; configure GEOAPIFY_API_KEY para usar a fonte estruturada.");}
 }
 let inserted=0,updated=0,seen=0;
 for(const candidate of candidates){
  const gluten=String(candidate.glutenClaim??"").toLowerCase();
  const lactose=String(candidate.lactoseClaim??"").toLowerCase();
  const evidence={gluten_free:gluten==="geoapify_condition_gluten_free"?"Geoapify condition gluten_free":valid.has(gluten)?gluten:null,
    lactose_free:valid.has(lactose)?lactose:null,
    source_note:"Diretório público/condição de busca; não é certificação independente nem garantia contra contaminação cruzada."};
  const {data:existing}=await db.from("agent_discovery_candidates").select("status").eq("candidate_key",candidate.key).maybeSingle();
  const patch={candidate_key:candidate.key,candidate_type:"establishment",name:candidate.name,category:candidate.category,address:candidate.address||null,city:candidate.city,state:candidate.state,latitude:candidate.lat,longitude:candidate.lon,evidence,source:candidate.source,source_url:candidate.sourceUrl,raw_data:candidate.raw,last_seen_at:new Date().toISOString()};
  if(existing){const {error}=await db.from("agent_discovery_candidates").update(patch).eq("candidate_key",candidate.key);if(error)errors.push(candidate.name+": "+error.message);else updated++;}
  else{const {error}=await db.from("agent_discovery_candidates").insert(patch);if(error)errors.push(candidate.name+": "+error.message);else inserted++;}
  seen++;
 }
 const status=errors.length?(seen?"partial":"failed"):"completed";
 const summary={provider:geoKey?"Geoapify":"OpenStreetMap",cities_checked:cities.length,places_seen:seen,inserted,updated,errors};
 await db.from("agent_runs").update({status,finished_at:new Date().toISOString(),summary,error_message:errors.length?errors.join(" | ").slice(0,2000):null}).eq("id",run.id);
 await db.from("agent_registry").update({last_run_at:new Date().toISOString(),last_status:status==="completed"?"healthy":status==="failed"?"failed":"warning",updated_at:new Date().toISOString()}).eq("agent_key","establishment_discovery");
 return Response.json({ok:status!=="failed",status,...summary});
});
