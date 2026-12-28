-- Count only real visitor traffic: exclude the primary administrator and known crawlers.
-- The request header is read server-side when available; the client UA is a fallback.
drop function if exists public.track_analytics_event(text,text,text,uuid,uuid,text,text);

create function public.track_analytics_event(
  p_event_name text,
  p_page_name text default null,
  p_entity_type text default null,
  p_entity_id uuid default null,
  p_session_id uuid default null,
  p_source text default 'acesso_direto',
  p_referrer_host text default null,
  p_user_agent text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := (select auth.uid());
  v_session_id uuid := coalesce(p_session_id, gen_random_uuid());
  v_source text := coalesce(nullif(left(trim(coalesce(p_source,'')),40),''),'acesso_direto');
  v_referrer text := nullif(left(trim(coalesce(p_referrer_host,'')),120),'');
  v_user_agent text := lower(coalesce(
    nullif(p_user_agent,''),
    (nullif(current_setting('request.headers', true),'')::jsonb ->> 'user-agent'),
    ''
  ));
begin
  if p_event_name not in ('page_view','search','product_view','product_open','product_share','store_open','favorite_toggle','favorite_add','review_submit','offer_submit') then
    raise exception 'Unsupported analytics event' using errcode='22023';
  end if;
  if p_page_name is not null and length(p_page_name)>80 then raise exception 'Invalid page name' using errcode='22023'; end if;
  if p_entity_type is not null and p_entity_type not in ('product','store') then raise exception 'Invalid entity type' using errcode='22023'; end if;
  if v_source !~ '^[a-zA-Z0-9_-]{1,40}$' then raise exception 'Invalid traffic source' using errcode='22023'; end if;

  -- The primary administrator's authenticated activity never enters analytics.
  if v_user_id is not null and private.is_primary_metrics_admin() then
    return;
  end if;

  -- Ignore common search, social-preview, monitoring and AI crawlers, including OpenAI crawlers.
  if v_user_agent ~* '(gptbot|chatgpt-user|oai-searchbot|openai|claudebot|anthropic-ai|google-extended|googlebot|bingbot|duckduckbot|yandexbot|baiduspider|facebookexternalhit|facebot|twitterbot|linkedinbot|slackbot|discordbot|whatsapp|telegrambot|pinterestbot|ahrefsbot|semrushbot|mj12bot|uptimerobot|pingdom|pagespeed|lighthouse|headlesschrome)' then
    return;
  end if;

  insert into public.analytics_events(user_id,event_name,page_name,entity_type,entity_id,session_id,source,referrer_host)
  values(v_user_id,p_event_name,p_page_name,p_entity_type,p_entity_id,v_session_id,v_source,v_referrer);
end;
$function$;

revoke all on function public.track_analytics_event(text,text,text,uuid,uuid,text,text,text) from public;
grant execute on function public.track_analytics_event(text,text,text,uuid,uuid,text,text,text) to anon, authenticated;
