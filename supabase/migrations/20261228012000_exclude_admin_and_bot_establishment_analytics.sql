create or replace function public.track_establishment_interaction(
  p_establishment_id uuid default null,
  p_external_place_id text default null,
  p_event_name text default null,
  p_search_term text default null,
  p_channel text default null,
  p_establishment_name text default null,
  p_establishment_type text default null,
  p_address text default null,
  p_city text default null,
  p_state text default null,
  p_visitor_session_id uuid default null
)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_establishment public.establishments%rowtype;
  v_name text; v_type text; v_address text; v_city text; v_state text;
  v_external_id text := nullif(left(trim(coalesce(p_external_place_id,'')),200),'');
  v_term text := nullif(left(trim(coalesce(p_search_term,'')),120),'');
  v_channel text := nullif(left(trim(coalesce(p_channel,'')),40),'');
  v_user_id uuid := (select auth.uid());
  v_user_agent text := lower(coalesce((nullif(current_setting('request.headers', true),'')::jsonb ->> 'user-agent'), ''));
begin
  if v_user_id is not null and private.is_primary_metrics_admin() then return; end if;
  if v_user_agent ~* '(gptbot|chatgpt-user|oai-searchbot|openai|claudebot|anthropic-ai|google-extended|googlebot|bingbot|duckduckbot|yandexbot|baiduspider|facebookexternalhit|facebot|twitterbot|linkedinbot|slackbot|discordbot|whatsapp|telegrambot|pinterestbot|ahrefsbot|semrushbot|mj12bot|uptimerobot|pingdom|pagespeed|lighthouse|headlesschrome)' then return; end if;
  if p_event_name not in ('search_result','establishment_click','phone_click','map_click','route_click','favorite_add','favorite_remove') then raise exception 'Evento inválido' using errcode='22023'; end if;
  if p_event_name='search_result' and v_term is null then raise exception 'Termo de pesquisa obrigatório' using errcode='22023'; end if;
  if p_event_name='route_click' and v_channel not in ('google_maps','waze') then raise exception 'Canal de rota inválido' using errcode='22023'; end if;
  if p_establishment_id is not null then
    select * into v_establishment from public.establishments where id=p_establishment_id and is_published=true;
    if not found then raise exception 'Estabelecimento não encontrado ou não publicado' using errcode='22023'; end if;
    v_name:=v_establishment.name; v_type:=v_establishment.establishment_type; v_address:=v_establishment.address; v_city:=v_establishment.city; v_state:=v_establishment.state; v_external_id:=null;
  else
    if v_external_id is null or v_external_id !~ '^[A-Za-z0-9_-]{1,200}$' then raise exception 'Identificador público do estabelecimento inválido' using errcode='22023'; end if;
    v_name:=nullif(left(trim(coalesce(p_establishment_name,'')),180),'');
    v_type:=case when p_establishment_type in ('restaurant','bakery','market','health_store','food_supplier','other') then p_establishment_type else 'other' end;
    v_address:=nullif(left(trim(coalesce(p_address,'')),300),''); v_city:=nullif(left(trim(coalesce(p_city,'')),100),''); v_state:=upper(left(trim(coalesce(p_state,'')),2));
    if v_name is null or v_city is null or v_state !~ '^[A-Z]{2}$' then raise exception 'Nome, cidade e UF são obrigatórios para locais externos' using errcode='22023'; end if;
  end if;
  insert into public.establishment_analytics_events(establishment_id,external_place_id,event_name,search_term,channel,establishment_name,establishment_type,address,city,state,visitor_session_id)
  values(p_establishment_id,v_external_id,p_event_name,v_term,v_channel,v_name,v_type,v_address,v_city,v_state,p_visitor_session_id);
end;
$$;