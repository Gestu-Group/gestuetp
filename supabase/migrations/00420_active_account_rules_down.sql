alter policy findings_modify_auditor on public.assessment_findings
  using (exists (select 1 from public.control_assessments ca
    where ca.id = assessment_findings.assessment_id
      and ca.auditor_id in (select users.id from public.users where users.auth_id = (select auth.uid()))
      and ca.status in ('draft', 'rejected')))
  with check (exists (select 1 from public.control_assessments ca
    where ca.id = assessment_findings.assessment_id
      and ca.auditor_id in (select users.id from public.users where users.auth_id = (select auth.uid()))
      and ca.status in ('draft', 'rejected')));

alter policy findings_select_auditor on public.assessment_findings
  using (exists (select 1 from public.control_assessments ca
    where ca.id = assessment_findings.assessment_id
      and ca.auditor_id in (select users.id from public.users where users.auth_id = (select auth.uid()))));

alter policy findings_select_lead_associate on public.assessment_findings
  using (exists (select 1 from public.control_assessments ca
    join public.missions m on m.id = ca.mission_id
    join public.users u on u.auth_id = (select auth.uid())
    where ca.id = assessment_findings.assessment_id
      and (m.lead_auditor_id = u.id or m.associate_id = u.id)));

alter policy cpc_select_own_org on public.client_portal_contacts
  using (client_org_id = (select u.client_org_id from public.users u
    where u.auth_id = auth.uid() and u.role = 'client' limit 1));

alter policy mse_select_mission_team on public.mission_status_events
  using (exists (select 1 from public.mission_members mm join public.users u on u.id = mm.user_id
    where mm.mission_id = mission_status_events.mission_id and u.auth_id = auth.uid()));

alter policy users_update_self on public.users
  using (auth_id = auth.uid()) with check (auth_id = auth.uid());

do $$
declare
  v_team constant text := 'exists (select 1 from public.mission_members mm join public.users u on u.id = mm.user_id
    where mm.mission_id = documents.mission_id and u.auth_id = auth.uid())';
begin
  if exists (select 1 from pg_policies where schemaname = 'public'
      and tablename = 'documents' and policyname = 'documents_update_team') then
    execute format('alter policy documents_update_team on public.documents using (%s) with check (%s)', v_team, v_team);
  end if;
  if exists (select 1 from pg_policies where schemaname = 'public'
      and tablename = 'risk_scenario_templates' and policyname = 'rst_select') then
    alter policy rst_select on public.risk_scenario_templates using (not (select public.is_client_role())
      and (owner_org_id is null or owner_org_id = (select public.get_my_organization_id())));
  end if;
  if exists (select 1 from pg_policies where schemaname = 'public'
      and tablename = 'org_sectors' and policyname = 'os_select') then
    alter policy os_select on public.org_sectors using (not public.is_client_role()
      and (owner_org_id is null or owner_org_id = public.get_my_organization_id()));
  end if;
  if exists (select 1 from pg_policies where schemaname = 'public'
      and tablename = 'incident_notification_rules' and policyname = 'inr_select_staff') then
    alter policy inr_select_staff on public.incident_notification_rules using (not public.is_client_role());
  end if;
end $$;

alter policy questions_select_authenticated on public.questions
  using (not (select public.is_client_role()) and exists (select 1 from public.questionnaire_templates qt
    where qt.id = questions.template_id and qt.is_active = true));

alter policy question_controls_select_authenticated on public.question_controls
  using (not (select public.is_client_role()));

do $$
declare v_fn regprocedure;
begin
  foreach v_fn in array array['public.org_entitlement_state(uuid)'::regprocedure, 'public.org_subscription_state(uuid)'::regprocedure] loop
    execute replace(pg_get_functiondef(v_fn), 'v_owner := public.is_platform_owner();',
      'select is_platform_owner into v_owner from public.users where auth_id = auth.uid();');
  end loop;
end $$;
