-- Droits de l'équipe d'une mission : l'auteur d'une évaluation la lit et la modifie tant qu'il est dans l'équipe,
-- et les décisions des responsables demandent la double authentification.
alter policy ca_select_auditor on public.control_assessments
  using (auditor_id = (select public.get_my_user_id()) and (mission_id in (select public.get_my_mission_ids()) or mission_id in (select public.get_my_lead_mission_ids())));
alter policy ca_update_auditor on public.control_assessments
  using (auditor_id = (select public.get_my_user_id()) and status in ('draft', 'rejected')
    and (mission_id in (select public.get_my_mission_ids()) or mission_id in (select public.get_my_lead_mission_ids())))
  with check (auditor_id = (select public.get_my_user_id())
    and (mission_id in (select public.get_my_mission_ids()) or mission_id in (select public.get_my_lead_mission_ids())));

create or replace function public.is_mission_lead_or_associate(p_mission_id uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select public.is_aal2() and exists (
    select 1 from public.missions m
    where m.id = p_mission_id and public.get_my_user_id() in (m.lead_auditor_id, m.associate_id)
  );
$$;
