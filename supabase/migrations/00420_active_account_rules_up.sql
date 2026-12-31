-- Un compte archivé (users.is_active = false) ne lit ni n'écrit plus rien, hormis
-- son propre profil (users_select_self), nécessaire à l'écran « compte désactivé ».
-- get_my_user_id() ne renvoie que les comptes actifs : les règles qui comparaient
-- directement auth.uid() passent par elle.

alter policy findings_modify_auditor on public.assessment_findings
  using (exists (select 1 from public.control_assessments ca
    where ca.id = assessment_findings.assessment_id
      and ca.auditor_id = (select public.get_my_user_id())
      and ca.status in ('draft', 'rejected')))
  with check (exists (select 1 from public.control_assessments ca
    where ca.id = assessment_findings.assessment_id
      and ca.auditor_id = (select public.get_my_user_id())
      and ca.status in ('draft', 'rejected')));

alter policy findings_select_auditor on public.assessment_findings
  using (exists (select 1 from public.control_assessments ca
    where ca.id = assessment_findings.assessment_id
      and ca.auditor_id = (select public.get_my_user_id())));

alter policy findings_select_lead_associate on public.assessment_findings
  using (exists (select 1 from public.control_assessments ca
    join public.missions m on m.id = ca.mission_id
    where ca.id = assessment_findings.assessment_id
      and (select public.get_my_user_id()) in (m.lead_auditor_id, m.associate_id)));

alter policy cpc_select_own_org on public.client_portal_contacts
  using (client_org_id = (select u.client_org_id from public.users u
    where u.id = (select public.get_my_user_id()) and u.role = 'client'));

alter policy mse_select_mission_team on public.mission_status_events
  using (exists (select 1 from public.mission_members mm
    where mm.mission_id = mission_status_events.mission_id
      and mm.user_id = (select public.get_my_user_id())));

alter policy users_update_self on public.users
  using (id = (select public.get_my_user_id()))
  with check (id = (select public.get_my_user_id()));

-- Règles absentes de certaines bases, et catalogues ouverts à tout compte non client.
do $$
declare
  v_team constant text := 'exists (select 1 from public.mission_members mm
    where mm.mission_id = documents.mission_id and mm.user_id = (select public.get_my_user_id()))';
  r record;
begin
  if exists (select 1 from pg_policies where schemaname = 'public'
      and tablename = 'documents' and policyname = 'documents_update_team') then
    execute format('alter policy documents_update_team on public.documents using (%s) with check (%s)', v_team, v_team);
  end if;

  for r in
    select tablename, policyname, qual from pg_policies
    where schemaname = 'public' and cmd = 'SELECT' and qual !~ 'get_my_user_id'
      and (tablename, policyname) in (
        ('questions', 'questions_select_authenticated'),
        ('question_controls', 'question_controls_select_authenticated'),
        ('incident_notification_rules', 'inr_select_staff'),
        ('org_sectors', 'os_select'),
        ('risk_scenario_templates', 'rst_select'))
  loop
    execute format('alter policy %I on public.%I using ((select public.get_my_user_id()) is not null and (%s))',
      r.policyname, r.tablename, r.qual);
  end loop;
end $$;

-- États d'abonnement : même contrôle, par is_platform_owner() qui exige un compte actif.
do $$
declare v_fn regprocedure; v_def text;
  v_old constant text := 'select is_platform_owner into v_owner from public.users where auth_id = auth.uid();';
begin
  foreach v_fn in array array['public.org_entitlement_state(uuid)'::regprocedure, 'public.org_subscription_state(uuid)'::regprocedure] loop
    v_def := pg_get_functiondef(v_fn);
    if position(v_old in v_def) = 0 then
      raise exception 'Définition inattendue : %', v_fn;
    end if;
    execute replace(v_def, v_old, 'v_owner := public.is_platform_owner();');
  end loop;
end $$;
