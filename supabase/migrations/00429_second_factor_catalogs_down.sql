-- Retour de 00429.
do $$
declare t text;
begin
  foreach t in array array['finding_templates', 'evidence_items', 'report_templates', 'notification_preferences'] loop
    if to_regclass('public.' || t) is not null then execute format('drop policy if exists "require_aal2" on public.%I', t); end if;
  end loop;
end $$;
