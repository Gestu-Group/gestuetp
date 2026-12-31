alter policy ca_select_auditor on public.control_assessments using (auditor_id = (select public.get_my_user_id()));
alter policy ca_update_auditor on public.control_assessments
  using (auditor_id = public.get_my_user_id() and status in ('draft', 'rejected'))
  with check (auditor_id = public.get_my_user_id());

create or replace function public.is_mission_lead_or_associate(p_mission_id uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from public.missions m
    where m.id = p_mission_id and public.get_my_user_id() in (m.lead_auditor_id, m.associate_id)
  );
$$;
