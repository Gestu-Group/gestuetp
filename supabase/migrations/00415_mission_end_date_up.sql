-- 00415 - Date de fin prévue d'une mission, modifiable en cours de mission.
--
-- Les écritures directes sur missions restent limitées (00380) : passage par une fonction
-- qui vérifie le rôle (chef de mission ou associé), l'étape et la cohérence des dates.
-- La modification est inscrite dans la piste d'audit par trg_activity_missions (00180).
create or replace function public.set_mission_end_date(p_mission_id uuid, p_end_date date)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_mission record;
begin
  select m.status, m.start_date into v_mission
    from public.missions m
    where m.id = p_mission_id
      and m.cabinet_id = public.get_my_organization_id()
      and public.get_my_user_id() in (m.lead_auditor_id, m.associate_id)
    for update;
  if not found or not public.is_aal2() then return 'forbidden'; end if;
  if v_mission.status = 'closure' then return 'closed'; end if;
  if p_end_date is null or p_end_date < v_mission.start_date or p_end_date > current_date + 3650 then return 'before_start'; end if;

  update public.missions set end_date = p_end_date where id = p_mission_id;
  return 'ok';
end;
$$;

revoke all on function public.set_mission_end_date(uuid, date) from public, anon;
grant execute on function public.set_mission_end_date(uuid, date) to authenticated, service_role;

comment on function public.set_mission_end_date(uuid, date) is
  'Change la fin prévue d''une mission. Chef de mission ou associé, mission non clôturée. Retourne ok, forbidden, closed ou before_start.';
