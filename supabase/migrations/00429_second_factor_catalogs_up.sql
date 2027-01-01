-- 00429 - Second facteur exigé aussi sur les tables arrivées après 00173.
--
-- Une table absente de la base est ignorée : cette migration passe partout à l'identique.
do $$
declare t text;
begin
  foreach t in array array['finding_templates', 'evidence_items', 'report_templates', 'notification_preferences'] loop
    if to_regclass('public.' || t) is null then continue; end if;
    execute format('drop policy if exists "require_aal2" on public.%I', t);
    execute format('create policy "require_aal2" on public.%I as restrictive for all to authenticated '
      'using ((select public.is_aal2())) with check (public.is_aal2())', t);
  end loop;
end $$;
