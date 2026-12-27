-- Retour arrière de 00396 : appels directs, une fois par ligne. Même sens, lecture plus lente.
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
    v := regexp_replace(v, '\( SELECT ' || f || '\(\) AS \1\)', '\1()', 'g');
    v := regexp_replace(v, '\( SELECT auth\.uid\(\) AS uid\)', 'auth.uid()', 'g');
    v := regexp_replace(v, '\( SELECT ((?:user_)?has_cabinet_permission)\(((?:get_my_user_id\(\), )?''[a-z_]+''::text)\) AS \1\)', '\1(\2)', 'g');
    v := regexp_replace(v, '\(([a-z_.]+) IN \( SELECT get_my_lead_mission_ids\(\) AS get_my_lead_mission_ids\)\)', 'is_mission_lead_or_associate(\1)', 'g');
    if v <> p.qual then
      execute format('alter policy %I on public.%I using (%s)', p.policyname, p.tablename, v);
    end if;
  end loop;
end $$;
drop function if exists public.get_my_lead_mission_ids();
