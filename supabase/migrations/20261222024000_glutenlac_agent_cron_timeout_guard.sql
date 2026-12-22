do $$
declare v_job bigint;
begin
 select jobid into v_job from cron.job where jobname='glutenlac-agent-supervisor-every-15-minutes';
 if v_job is not null then perform cron.unschedule(v_job); end if;
 perform cron.schedule('glutenlac-agent-supervisor-every-15-minutes','*/15 * * * *',$job$
  select net.http_post(
   url := (select decrypted_secret from vault.decrypted_secrets where name='gluten_zero_project_url') || '/functions/v1/glutenlac-agent-supervisor',
   headers := jsonb_build_object('Content-Type','application/json','apikey',(select decrypted_secret from vault.decrypted_secrets where name='gluten_zero_anon_key'),'Authorization','Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name='gluten_zero_anon_key'),'x-agent-token',(select decrypted_secret from vault.decrypted_secrets where name='glutenlac_agent_supervisor_token')),
   body := '{}'::jsonb, timeout_milliseconds := 30000
  );
 $job$);
 select jobid into v_job from cron.job where jobname='glutenlac-agent-orchestrator-every-5-minutes';
 if v_job is not null then perform cron.unschedule(v_job); end if;
 perform cron.schedule('glutenlac-agent-orchestrator-every-5-minutes','*/5 * * * *',$job$
  select net.http_post(
   url := (select decrypted_secret from vault.decrypted_secrets where name='gluten_zero_project_url') || '/functions/v1/glutenlac-agent-orchestrator',
   headers := jsonb_build_object('Content-Type','application/json','apikey',(select decrypted_secret from vault.decrypted_secrets where name='gluten_zero_anon_key'),'Authorization','Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name='gluten_zero_anon_key'),'x-agent-token',(select decrypted_secret from vault.decrypted_secrets where name='glutenlac_agent_supervisor_token')),
   body := '{}'::jsonb, timeout_milliseconds := 30000
  );
 $job$);
end $$;