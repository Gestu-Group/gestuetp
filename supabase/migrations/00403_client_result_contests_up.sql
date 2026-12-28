-- Migration 00403 : contestations du client, réponse de l'équipe d'audit et validation avec réserve.
-- Une contestation garde une copie du résultat tel que le client l'a vu : c'est elle qu'il relit
-- pendant la correction. Les écritures passent par les Edge Functions.

create table public.result_contests (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.control_assessments(id) on delete cascade,
  mission_id uuid not null references public.missions(id) on delete cascade,
  reason text not null check (char_length(reason) between 1 and 2000),
  contested_by uuid references public.users(id) on delete set null,
  contested_at timestamptz not null default now(),
  shown_level text,
  shown_findings jsonb not null default '[]'::jsonb,
  response text check (char_length(response) between 1 and 2000),
  response_by uuid references public.users(id) on delete set null,
  response_at timestamptz
);
create index idx_result_contests_assessment on public.result_contests (assessment_id, contested_at desc);
create index idx_result_contests_mission on public.result_contests (mission_id);

alter table public.result_contests enable row level security;
revoke all on public.result_contests from anon, authenticated;
grant select on public.result_contests to authenticated;
grant all on public.result_contests to service_role;

create policy "require_aal2" on public.result_contests as restrictive for all to authenticated
  using ((select public.is_aal2())) with check (public.is_aal2());
-- L'équipe qui relit ou corrige. Le client passe par client_mission_results.
create policy "rc_select_mission_team" on public.result_contests for select to authenticated
  using (
    mission_id in (select public.get_my_lead_mission_ids())
    or exists (
      select 1 from public.control_assessments ca
      where ca.id = assessment_id and ca.auditor_id = (select public.get_my_user_id())
    )
  );

alter table public.assessment_validations add column with_reserve boolean not null default false;

-- Résultats que le contact peut consulter : transmis, ou contestés et en cours d'examen.
-- « p_contribute » les limite aux missions où il peut écrire.
create function public.get_my_client_result_ids(p_contribute boolean default false)
returns setof uuid language sql stable security definer set search_path to 'public' as $$
  select ca.id
  from public.control_assessments ca
  join public.missions m on m.id = ca.mission_id
  where (select public.is_client_role())
    and ca.mission_id in (
      select cma.mission_id from public.client_mission_access cma
      join public.client_portal_contacts cpc on cpc.id = cma.contact_id
      where cpc.user_id = public.get_my_user_id()
        and (not p_contribute or cma.permission in ('contributor', 'approver')))
    and m.status in ('client_review', 'closure')
    and (ca.status in ('in_review', 'approved')
      or exists (select 1 from public.result_contests c where c.assessment_id = ca.id))
$$;

-- Résultats d'une mission pour le portail. Tant que l'équipe corrige, le client relit la copie
-- de ce qu'il a contesté ; la réponse lui parvient avec le résultat renvoyé.
create function public.client_mission_results(p_mission uuid)
returns table (
  assessment_id uuid, control_id uuid, state text, conformity_level text,
  findings jsonb, contests jsonb, reserve text
) language sql stable security definer set search_path to 'public' as $$
  select ca.id, ca.control_id,
    case ca.status when 'approved' then 'validated' when 'in_review' then 'to_validate'
      when 'submitted' then 'reviewing' else 'examining' end,
    case when s.sent then ca.conformity_level else l.shown_level end,
    case when s.sent then coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', f.id, 'classification', f.classification, 'description', f.description, 'risk', f.risk,
        'recommendation', f.recommendation, 'priority', f.priority, 'proposed_deadline', f.proposed_deadline) order by f.ord)
      from public.assessment_findings f where f.assessment_id = ca.id), '[]'::jsonb)
      else coalesce(l.shown_findings, '[]'::jsonb) end,
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id, 'reason', c.reason, 'contested_at', c.contested_at, 'previous_level', c.shown_level,
        'response', case when s.sent or c.id <> l.id then c.response end,
        'response_at', case when s.sent or c.id <> l.id then c.response_at end) order by c.contested_at)
      from public.result_contests c where c.assessment_id = ca.id), '[]'::jsonb),
    case when ca.status = 'approved' then (
      select v.comment from public.assessment_validations v
      where v.assessment_id = ca.id and v.stage = 'client_review' and v.decision = 'approved' and v.with_reserve
      order by v.created_at desc limit 1) end
  from public.control_assessments ca
  cross join lateral (select ca.status in ('in_review', 'approved') as sent) s
  left join lateral (
    select c.id, c.shown_level, c.shown_findings from public.result_contests c
    where c.assessment_id = ca.id order by c.contested_at desc, c.id desc limit 1) l on true
  where ca.mission_id = p_mission
    and (select public.is_aal2())
    and ca.id in (select public.get_my_client_result_ids())
$$;

-- Nombre de résultats qui attendent la décision du client, par mission.
create function public.client_pending_results()
returns table (mission_id uuid, pending bigint)
language sql stable security definer set search_path to 'public' as $$
  select ca.mission_id, count(*)
  from public.control_assessments ca
  join public.missions m on m.id = ca.mission_id and m.status = 'client_review'
  where (select public.is_aal2())
    and ca.status = 'in_review'
    and ca.id in (select public.get_my_client_result_ids())
  group by ca.mission_id
$$;

-- Décision du client sur un résultat : statut, trace et copie du résultat contesté, ensemble ou pas du tout.
-- p_seen : dernière contestation affichée au client. Si elle a changé, il n'a pas relu la version en cours.
-- Renvoie faux si le résultat n'attend plus cette décision. L'Edge Function vérifie les droits.
create function public.decide_client_result(
  p_assessment uuid, p_user uuid, p_approve boolean, p_comment text, p_reserve boolean, p_seen uuid
) returns boolean language plpgsql set search_path to 'public' as $$
declare v_mission uuid; v_level text; v_latest uuid; v_findings jsonb;
begin
  select ca.mission_id, ca.conformity_level into v_mission, v_level
    from public.control_assessments ca join public.missions m on m.id = ca.mission_id
    where ca.id = p_assessment and ca.status = 'in_review' and m.status = 'client_review'
    for update of ca for share of m;
  if v_mission is null then return false; end if;
  select id into v_latest from public.result_contests
    where assessment_id = p_assessment order by contested_at desc, id desc limit 1;
  if v_latest is distinct from p_seen then return false; end if;

  if not p_approve then
    select coalesce(jsonb_agg(jsonb_build_object(
        'id', f.id, 'classification', f.classification, 'description', f.description, 'risk', f.risk,
        'recommendation', f.recommendation, 'priority', f.priority, 'proposed_deadline', f.proposed_deadline) order by f.ord), '[]'::jsonb)
      into v_findings from public.assessment_findings f where f.assessment_id = p_assessment;
    insert into public.result_contests (assessment_id, mission_id, reason, contested_by, shown_level, shown_findings)
      values (p_assessment, v_mission, p_comment, p_user, v_level, v_findings);
  end if;
  insert into public.assessment_validations (assessment_id, stage, decision, comment, with_reserve, validated_by)
    values (p_assessment, 'client_review', case when p_approve then 'approved' else 'rejected' end::public.validation_decision,
      p_comment, p_approve and p_reserve, p_user);
  update public.control_assessments
    set status = case when p_approve then 'approved' else 'draft' end::public.assessment_status where id = p_assessment;
  return true;
end $$;

-- Validation groupée : seuls les résultats sans écart, jamais contestés et encore en attente.
-- Une trace par résultat. Renvoie les résultats réellement validés.
create function public.approve_client_results(p_mission uuid, p_user uuid, p_ids uuid[])
returns setof uuid language sql set search_path to 'public' as $$
  with done as (
    update public.control_assessments ca set status = 'approved'
    where ca.id = any(p_ids) and ca.mission_id = p_mission and ca.status = 'in_review'
      and exists (select 1 from public.missions m where m.id = p_mission and m.status = 'client_review')
      and ca.conformity_level in ('c', 'na')
      and not exists (select 1 from public.assessment_findings f
        where f.assessment_id = ca.id and f.classification in ('major_nc', 'minor_nc'))
      and not exists (select 1 from public.result_contests c where c.assessment_id = ca.id)
    returning ca.id
  )
  insert into public.assessment_validations (assessment_id, stage, decision, validated_by)
    select id, 'client_review', 'approved', p_user from done
  returning assessment_id
$$;

revoke all on function public.get_my_client_result_ids(boolean), public.client_mission_results(uuid), public.client_pending_results() from public, anon;
grant execute on function public.get_my_client_result_ids(boolean), public.client_mission_results(uuid), public.client_pending_results() to authenticated, service_role;
revoke all on function public.decide_client_result(uuid, uuid, boolean, text, boolean, uuid), public.approve_client_results(uuid, uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.decide_client_result(uuid, uuid, boolean, text, boolean, uuid), public.approve_client_results(uuid, uuid, uuid[]) to service_role;

-- Les échanges et les décisions suivent la même liste de résultats.
drop policy "obs_select_client" on public.assessment_observations;
create policy "obs_select_client" on public.assessment_observations for select to authenticated
  using (assessment_id in (select public.get_my_client_result_ids()));

drop policy "obs_insert_client" on public.assessment_observations;
create policy "obs_insert_client" on public.assessment_observations for insert to authenticated
  with check (
    observation_by = public.get_my_user_id()
    and assessment_id in (select public.get_my_client_result_ids(true))
    -- Une question arrive sans réponse.
    and response_text is null and response_by is null and response_at is null and response_action is null
  );

drop policy "cp_validations_select" on public.assessment_validations;
create policy "cp_validations_select" on public.assessment_validations for select to authenticated
  using (stage = 'client_review' and assessment_id in (select public.get_my_client_result_ids()));

-- Chacun n'écrit que sa part : la question reste telle que le client l'a posée.
revoke update on public.assessment_observations from anon, authenticated;
grant update (response_text, response_by, response_at, response_action) on public.assessment_observations to authenticated;
alter table public.assessment_observations
  add constraint assessment_observations_text_length check (char_length(observation_text) <= 2000) not valid;
