-- 00414 - Décisions de mission réservées au chef de mission et à l'associé.
--
-- 1. Réponse à une observation : chef ou associé de la mission, une seule fois ;
--    auteur et date fixés par la base.
-- 2. Lancement des travaux : chef ou associé de la mission.

drop policy if exists "obs_update_mission_team" on public.assessment_observations;
drop policy if exists "obs_update_mission_leads" on public.assessment_observations;
create policy "obs_update_mission_leads"
  on public.assessment_observations for update to authenticated
  using (
    response_text is null
    and assessment_id in (
      select ca.id from public.control_assessments ca
      join public.missions m on m.id = ca.mission_id
      where m.cabinet_id = public.get_my_organization_id()
        and m.id in (select public.get_my_lead_mission_ids())
    )
  )
  with check (
    response_text is not null
    and assessment_id in (
      select ca.id from public.control_assessments ca
      join public.missions m on m.id = ca.mission_id
      where m.cabinet_id = public.get_my_organization_id()
        and m.id in (select public.get_my_lead_mission_ids())
    )
  );

create or replace function public.stamp_observation_response()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Le serveur (service_role) n'a pas d'utilisateur connecté : il fixe lui-même l'auteur.
  if auth.uid() is not null then
    new.response_by := public.get_my_user_id();
    new.response_at := now();
  end if;
  return new;
end;
$$;
revoke all on function public.stamp_observation_response() from public, anon, authenticated;

drop trigger if exists trg_observations_stamp_response on public.assessment_observations;
create trigger trg_observations_stamp_response
  before update on public.assessment_observations
  for each row execute function public.stamp_observation_response();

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

comment on function public.transition_mission_to_fieldwork(uuid) is
  'SECURITY DEFINER - bascule planning→fieldwork. Seul bloquant : contrôles DU PÉRIMÈTRE (hors mission_exclusions) tous affectés (mig 00372). Retourne {ok, missing[]?, error?}.';

revoke all on function public.transition_mission_to_fieldwork(uuid) from public, anon;
grant execute on function public.transition_mission_to_fieldwork(uuid) to authenticated, service_role;
