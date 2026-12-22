REVOKE EXECUTE ON FUNCTION public.get_agent_supervisor_report() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_agent_supervisor_report() TO authenticated;
