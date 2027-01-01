-- Annule 00421. Le calendrier, les contrôles des entretiens et les déclarations d'indépendance sont perdus.
drop function if exists public.set_mission_dates(uuid, text, uuid, date, date), public.client_mission_milestones(uuid),
  public.set_interview_controls(uuid, uuid[]), public.declare_independence(uuid, text, text, text), public.request_independence(uuid, uuid),
  public.decide_independence(uuid, uuid, timestamptz, text, text, uuid[], uuid);
create or replace function public.transition_mission_to_fieldwork(p_mission_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
  v_framework_id uuid;
  v_total_controls integer;
  v_assigned_count integer;
  v_missing jsonb := '[]'::jsonb;
begin
  -- 1. Access check
  if p_mission_id is null then
    return jsonb_build_object('ok', false, 'error', 'invalid_mission_id');
  end if;
  if not exists (select 1 from public.get_my_mission_ids() mid where mid = p_mission_id)
     or not public.is_mission_lead_or_associate(p_mission_id) then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;

  -- 2. Read mission state
  select status, framework_id into v_status, v_framework_id
  from public.missions where id = p_mission_id;
  if v_status is null then
    return jsonb_build_object('ok', false, 'error', 'mission_not_found');
  end if;
  if v_status <> 'planning' then
    return jsonb_build_object('ok', false, 'error', 'invalid_status', 'current_status', v_status);
  end if;

  -- 3. SEUL prérequis bloquant : tous les contrôles DU PÉRIMÈTRE (hors exclusions)
  --    affectés à un auditeur.
  select count(*) into v_total_controls
  from public.controls c
  join public.domains d on d.id = c.domain_id
  where d.framework_id = v_framework_id
    and not exists (
      select 1 from public.mission_exclusions me
      where me.mission_id = p_mission_id and me.control_id = c.id
    );

  select count(distinct mca.control_id) into v_assigned_count
  from public.mission_control_assignments mca
  join public.controls c on c.id = mca.control_id
  join public.domains d on d.id = c.domain_id
  where mca.mission_id = p_mission_id
    and d.framework_id = v_framework_id
    and not exists (
      select 1 from public.mission_exclusions me
      where me.mission_id = p_mission_id and me.control_id = mca.control_id
    );

  if v_assigned_count < v_total_controls then
    v_missing := v_missing || jsonb_build_object(
      'key', 'assigned',
      'label', 'Tous les contrôles affectés à un auditeur',
      'count', v_assigned_count,
      'total', v_total_controls
    );
  end if;

  -- (technique d'audit / acteurs SI / entretiens : NON bloquants - retirés du gate.)

  -- 4. Decision
  if jsonb_array_length(v_missing) > 0 then
    return jsonb_build_object('ok', false, 'error', 'blockers_failed', 'missing', v_missing);
  end if;

  -- 5. Apply transition
  update public.missions
  set status = 'fieldwork', updated_at = now()
  where id = p_mission_id and status = 'planning';

  return jsonb_build_object('ok', true);
end;
$$;

drop function if exists public.notify_mission_people(uuid, uuid[], text, text, text, text);
drop table if exists public.mission_independence_decisions, public.mission_independence, public.interview_controls, public.mission_calendar;
