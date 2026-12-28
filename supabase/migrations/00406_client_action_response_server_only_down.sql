-- Migration 00406 (DOWN) : rétablit l'écriture directe, celle du client étant limitée par le garde-fou de 00400.
drop policy if exists "car_select_team" on public.corrective_action_requests;
create policy "car_all_team" on public.corrective_action_requests for all to authenticated
  using (mission_id in (select public.get_my_mission_ids()));
create policy "cp_car_update" on public.corrective_action_requests for update to authenticated
  using (
    public.is_client_role()
    and mission_id in (
      select cma.mission_id from public.client_mission_access cma
      join public.client_portal_contacts cpc on cpc.id = cma.contact_id
      where cpc.user_id = public.get_my_user_id() and cma.permission in ('contributor', 'approver'))
  );
