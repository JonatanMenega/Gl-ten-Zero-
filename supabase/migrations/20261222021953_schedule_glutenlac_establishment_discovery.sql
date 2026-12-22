select cron.schedule('glutenlac-establishment-discovery-twice-daily','0 8,20 * * *',$job$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name='gluten_zero_project_url') || '/functions/v1/glutenlac-establishment-discovery',
    headers := jsonb_build_object('Content-Type','application/json','apikey',(select decrypted_secret from vault.decrypted_secrets where name='gluten_zero_anon_key'),'Authorization','Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name='gluten_zero_anon_key'),'x-agent-token',(select decrypted_secret from vault.decrypted_secrets where name='glutenlac_agent_supervisor_token')),
    body := '{}'::jsonb, timeout_milliseconds := 45000
  );
$job$);