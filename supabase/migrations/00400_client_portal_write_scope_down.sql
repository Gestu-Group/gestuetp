-- Retour arrière de 00400 : rouvre les droits antérieurs du portail client.
drop trigger if exists trg_guard_client_portal_car on public.corrective_action_requests;
drop trigger if exists trg_guard_client_portal_action_items on public.client_action_items;
drop function if exists public.guard_client_portal_writes();

drop policy if exists "cp_interviews_update" on public.interview_schedules;
create policy "cp_interviews_update"
  on public.interview_schedules for update to authenticated
  using (
    public.is_client_role()
    and mission_id in (
      select cma.mission_id from public.client_mission_access cma
      join public.client_portal_contacts cpc on cpc.id = cma.contact_id
      where cpc.user_id = public.get_my_user_id()
        and cma.permission in ('contributor', 'approver')
    )
  );

drop policy if exists "mer_update_client_decline" on public.mission_evidence_requests;
create policy "mer_update_client_decline"
  on public.mission_evidence_requests for update to authenticated
  using (
    public.is_client_role()
    and mission_id in (
      select cma.mission_id from public.client_mission_access cma
      join public.client_portal_contacts cpc on cpc.id = cma.contact_id
      where cpc.user_id = public.get_my_user_id()
        and cma.permission in ('contributor', 'approver')
    )
  )
  with check (
    public.is_client_role()
    and mission_id in (
      select cma.mission_id from public.client_mission_access cma
      join public.client_portal_contacts cpc on cpc.id = cma.contact_id
      where cpc.user_id = public.get_my_user_id()
        and cma.permission in ('contributor', 'approver')
    )
  );

drop policy if exists "cp_validations_select" on public.assessment_validations;
create policy "cp_validations_select"
  on public.assessment_validations for select to authenticated
  using (
    (select public.is_client_role())
    and assessment_id in (
      select ca.id from public.control_assessments ca
      where ca.mission_id in (select public.get_my_client_mission_ids())
    )
  );
