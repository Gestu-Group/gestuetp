-- Migration 00396 : règles de lecture évaluées une fois par requête, et non une fois par ligne.
--
-- Les règles RLS appelaient directement get_my_user_id(), is_platform_owner(), etc. PostgreSQL
-- recalculait ces fonctions pour chaque ligne. Placées dans un « ( SELECT f() ) », elles sont
-- calculées une seule fois : leur valeur ne dépend que de l'utilisateur, pas de la ligne.
-- is_mission_lead_or_associate(mission_id) dépend de la ligne : elle devient une appartenance à la
-- liste des missions dirigées, calculée une fois elle aussi.
--
-- Le sens des règles ne change pas. Seules les règles de lecture (SELECT, ALL) des tables les plus
-- lentes sont réécrites, à partir de leur définition en vigueur. Une table absente est ignorée :
-- migration à rejouer après la mise en production des modules récents.

create or replace function public.get_my_lead_mission_ids()
returns setof uuid
language sql stable security definer
set search_path = ''
as $$
  select m.id from public.missions m
  where m.lead_auditor_id = public.get_my_user_id() or m.associate_id = public.get_my_user_id();
$$;
revoke all on function public.get_my_lead_mission_ids() from public, anon;
grant execute on function public.get_my_lead_mission_ids() to authenticated, service_role;

do $$
declare
  p record; v text;
  f constant text := '(get_my_user_id|get_my_organization_id|get_my_parent_org_id|is_client_role|is_platform_owner|is_aal2)';
begin
  for p in
    select tablename, policyname, qual from pg_policies
    where schemaname = 'public' and cmd in ('SELECT', 'ALL') and qual is not null and tablename in (
      'control_assessments', 'assessment_validations', 'assessment_findings', 'mission_control_assignments',
      'control_planning', 'corrective_action_requests', 'questionnaire_responses', 'mission_evidence_requests',
      'documents', 'missions', 'mission_members', 'organizations', 'activity_log', 'org_entitlements',
      'risk_scenario_templates', 'risk_scenario_template_nodes', 'risk_control_links', 'vendor_control_evaluation')
  loop
    v := p.qual;
    -- Déjà regroupé : on défait d'abord, pour pouvoir rejouer la migration.
    v := regexp_replace(v, '\( SELECT ' || f || '\(\) AS \1\)', '\1()', 'g');
    v := regexp_replace(v, '\( SELECT auth\.uid\(\) AS uid\)', 'auth.uid()', 'g');
    v := regexp_replace(v, '\( SELECT ((?:user_)?has_cabinet_permission)\(((?:get_my_user_id\(\), )?''[a-z_]+''::text)\) AS \1\)', '\1(\2)', 'g');

    v := regexp_replace(v, '\mis_mission_lead_or_associate\(([a-z_.]+)\)', '(\1 IN ( SELECT get_my_lead_mission_ids()))', 'g');
    v := regexp_replace(v, '\m((?:user_)?has_cabinet_permission)\(((?:get_my_user_id\(\), )?''[a-z_]+''::text)\)', '( SELECT \1(\2))', 'g');
    v := regexp_replace(v, '\m' || f || '\(\)', '( SELECT \1())', 'g');
    v := regexp_replace(v, '\mauth\.uid\(\)', '( SELECT auth.uid())', 'g');
    if v <> p.qual then
      execute format('alter policy %I on public.%I using (%s)', p.policyname, p.tablename, v);
    end if;
  end loop;
end $$;
