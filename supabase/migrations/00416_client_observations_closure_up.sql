-- 00416 - Observations du client et clôture par l'associé.
--
-- Le client consulte les résultats et peut, sans obligation, demander qu'un constat soit reconsidéré
-- ou émettre une réserve. Les contrôles transmis restent approuvés. Le chef de mission ou l'associé
-- maintient la conclusion ou rouvre le contrôle. L'associé clôture, puis le rapport final est conservé.
-- result_contests porte ces observations. Les écritures passent par les Edge Functions.

-- 1. Observations -------------------------------------------------------------------------------
alter table public.result_contests
  add column kind text not null default 'reconsider' check (kind in ('reconsider', 'reserve')),
  add column decision text check (decision in ('kept', 'changed')),
  -- Consigne pour l'auditeur, jamais montrée au client.
  add column instruction text check (char_length(instruction) between 1 and 2000),
  add column file_path text unique,
  add column file_name text check (char_length(file_name) between 1 and 255),
  add column file_size bigint check (file_size > 0);
comment on table public.result_contests is 'Observations du client sur un résultat transmis (demande de reconsidération ou réserve), avec la décision de l''équipe.';

alter table public.missions
  add column results_sent_at timestamptz,
  add column observations_due_date date;
comment on column public.missions.observations_due_date is 'Date jusqu''à laquelle le client est invité à faire ses observations. Sans réponse, la clôture reste possible.';

-- Reprise des missions en cours. Les résultats en attente du client sont approuvés.
update public.control_assessments ca set status = 'approved'
  from public.missions m
  where m.id = ca.mission_id and m.status = 'client_review' and m.workflow_version <> 'controle' and ca.status = 'in_review';
update public.missions m set
    results_sent_at = coalesce((select max(e.created_at) from public.mission_status_events e
      where e.mission_id = m.id and e.event_type = 'sent_to_client'), m.updated_at),
    observations_due_date = current_date + 15
  where m.status = 'client_review';
-- Un contrôle évalué par le chef de mission et corrigé après une contestation attend l'associé, seul à pouvoir le relire.
update public.control_assessments ca set status = 'in_review'
  from public.missions m
  where m.id = ca.mission_id and m.status = 'client_review' and m.workflow_version <> 'controle'
    and ca.status = 'submitted' and ca.auditor_id = m.lead_auditor_id;
-- Une contestation est retenue si le résultat a changé ensuite ou se corrige encore ; sinon la conclusion est maintenue.
-- Une réponse pas encore relue n'est pas montrée au client : elle rejoint la consigne interne.
with seen as (
  select c.id, c.response, c.shown_level, c.shown_findings, ca.status, ca.conformity_level,
    lead(c.shown_level) over w as next_level, lead(c.shown_findings) over w as next_findings, lead(c.id) over w as next_id,
    coalesce((select jsonb_agg(jsonb_build_object('classification', f.classification, 'description', f.description,
      'risk', f.risk, 'recommendation', f.recommendation) order by f.ord)
      from public.assessment_findings f where f.assessment_id = ca.id), '[]'::jsonb) as current_findings
  from public.result_contests c join public.control_assessments ca on ca.id = c.assessment_id
  window w as (partition by c.assessment_id order by c.contested_at, c.id)
), judged as (
  select s.id, s.next_id is null and s.status <> 'approved' as pending,
    s.shown_level is not distinct from case when s.next_id is null then s.conformity_level else s.next_level end
      and (select coalesce(jsonb_agg(jsonb_build_array(f->'classification', f->'description', f->'risk', f->'recommendation')), '[]')
        from jsonb_array_elements(s.shown_findings) f)
      = (select coalesce(jsonb_agg(jsonb_build_array(f->'classification', f->'description', f->'risk', f->'recommendation')), '[]')
        from jsonb_array_elements(case when s.next_id is null then s.current_findings else s.next_findings end) f) as same
  from seen s
)
update public.result_contests c set
    decision = case when j.same and not j.pending then 'kept' else 'changed' end,
    instruction = case when j.pending then c.response end,
    response = case when j.pending then null else c.response end,
    response_at = coalesce(c.response_at, now())
  from judged j where j.id = c.id;
-- Les réserves déjà émises rejoignent les observations : elles restent au rapport.
insert into public.result_contests (assessment_id, mission_id, kind, reason, contested_by, contested_at, shown_level, shown_findings, decision)
  select ca.id, ca.mission_id, 'reserve', left(v.comment, 2000), v.validated_by, v.created_at, ca.conformity_level, coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', f.id, 'classification', f.classification, 'description', f.description, 'risk', f.risk,
        'recommendation', f.recommendation, 'priority', f.priority, 'proposed_deadline', f.proposed_deadline) order by f.ord)
      from public.assessment_findings f where f.assessment_id = ca.id), '[]'::jsonb), 'kept'
  from public.control_assessments ca
  cross join lateral (
    select av.comment, av.validated_by, av.created_at, av.with_reserve from public.assessment_validations av
    where av.assessment_id = ca.id and av.stage = 'client_review' and av.decision = 'approved'
    order by av.created_at desc limit 1) v
  where ca.status = 'approved' and v.with_reserve and nullif(btrim(v.comment), '') is not null;

-- Une seule observation à examiner par résultat.
create unique index uq_result_contests_undecided on public.result_contests (assessment_id) where decision is null;

create or replace function public.get_my_client_result_ids(p_contribute boolean default false)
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
    and (ca.status = 'approved'
      or exists (select 1 from public.result_contests c where c.assessment_id = ca.id))
$$;

-- Un membre de l'organisation auditée lit les résultats une fois transmis, jamais la version en correction.
drop policy "ca_select_client" on public.control_assessments;
create policy "ca_select_client" on public.control_assessments for select to authenticated
  using (status = 'approved' and exists (
    select 1 from public.missions m
    where m.id = control_assessments.mission_id and m.status in ('client_review', 'closure')
      and m.client_id = (select public.get_my_organization_id())));
drop policy "findings_select_client" on public.assessment_findings;
create policy "findings_select_client" on public.assessment_findings for select to authenticated
  using (not (select public.is_client_role()) and exists (
    select 1 from public.control_assessments ca join public.missions m on m.id = ca.mission_id
    where ca.id = assessment_findings.assessment_id and ca.status = 'approved'
      and m.status in ('client_review', 'closure') and m.client_id = (select public.get_my_organization_id())));

-- Résultats d'une mission pour le portail. Pendant une correction, le client relit la version transmise.
drop function public.client_mission_results(uuid);
create function public.client_mission_results(p_mission uuid)
returns table (assessment_id uuid, control_id uuid, correcting boolean, conformity_level text, findings jsonb, observations jsonb)
language sql stable security definer set search_path to 'public' as $$
  select ca.id, ca.control_id, ca.status <> 'approved',
    case when ca.status = 'approved' then ca.conformity_level else l.shown_level end,
    case when ca.status = 'approved' then coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', f.id, 'classification', f.classification, 'description', f.description, 'risk', f.risk,
        'recommendation', f.recommendation, 'priority', f.priority, 'proposed_deadline', f.proposed_deadline) order by f.ord)
      from public.assessment_findings f where f.assessment_id = ca.id), '[]'::jsonb)
      else coalesce(l.shown_findings, '[]'::jsonb) end,
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id, 'kind', c.kind, 'reason', c.reason, 'contested_at', c.contested_at,
        'author', u.first_name || ' ' || u.last_name, 'mine', c.contested_by = public.get_my_user_id(),
        'file_name', c.file_name, 'previous_level', c.shown_level, 'previous_findings', c.shown_findings,
        'decision', c.decision, 'response', c.response, 'response_at', c.response_at,
        'responder', r.first_name || ' ' || r.last_name) order by c.contested_at)
      from public.result_contests c
      left join public.users u on u.id = c.contested_by
      left join public.users r on r.id = c.response_by
      where c.assessment_id = ca.id), '[]'::jsonb)
  from public.control_assessments ca
  left join lateral (
    select c.shown_level, c.shown_findings from public.result_contests c
    where c.assessment_id = ca.id order by c.contested_at desc, c.id desc limit 1) l on true
  where ca.mission_id = p_mission
    and (select public.is_aal2())
    and ca.id in (select public.get_my_client_result_ids())
$$;

drop function public.client_pending_results();
drop function public.decide_client_result(uuid, uuid, boolean, text, boolean, uuid);
drop function public.approve_client_results(uuid, uuid, uuid[]);

-- Observation du client, avec la copie du résultat qu'il a lu. L'Edge Function vérifie les droits et le fichier.
-- Renvoie ok, closed (mission plus à cette étape), correcting ou waiting (une observation est déjà à examiner).
create function public.add_client_observation(
  p_assessment uuid, p_user uuid, p_kind text, p_text text, p_file_path text, p_file_name text, p_file_size bigint
) returns text language plpgsql set search_path to 'public' as $$
declare v_mission uuid; v_step text; v_status text; v_level text;
begin
  -- La mission d'abord : close_mission prend le même verrou, une observation ne peut pas passer pendant la clôture.
  select m.id, m.status into v_mission, v_step from public.missions m
    where m.id = (select ca.mission_id from public.control_assessments ca where ca.id = p_assessment) for share;
  if v_step is distinct from 'client_review' then return 'closed'; end if;
  select ca.status, ca.conformity_level into v_status, v_level
    from public.control_assessments ca where ca.id = p_assessment for update;
  if v_status <> 'approved' then return 'correcting'; end if;
  if exists (select 1 from public.result_contests c where c.assessment_id = p_assessment and c.decision is null) then return 'waiting'; end if;
  insert into public.result_contests (assessment_id, mission_id, kind, reason, contested_by, shown_level, shown_findings, file_path, file_name, file_size)
    values (p_assessment, v_mission, p_kind, p_text, p_user, v_level, coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', f.id, 'classification', f.classification, 'description', f.description, 'risk', f.risk,
        'recommendation', f.recommendation, 'priority', f.priority, 'proposed_deadline', f.proposed_deadline) order by f.ord)
      from public.assessment_findings f where f.assessment_id = p_assessment), '[]'::jsonb),
      p_file_path, p_file_name, p_file_size);
  return 'ok';
end $$;

-- Décision de l'équipe : maintenir, ou rouvrir le contrôle. Faux si l'observation n'attend plus de décision.
create function public.decide_observation(
  p_observation uuid, p_user uuid, p_change boolean, p_response text, p_instruction text
) returns boolean language plpgsql set search_path to 'public' as $$
declare v_assessment uuid; v_step text;
begin
  select m.status into v_step from public.missions m
    where m.id = (select c.mission_id from public.result_contests c where c.id = p_observation) for share;
  if v_step is distinct from 'client_review' then return false; end if;
  update public.result_contests set decision = case when p_change then 'changed' else 'kept' end,
      response = p_response, instruction = case when p_change then p_instruction end, response_by = p_user, response_at = now()
    where id = p_observation and decision is null
    returning assessment_id into v_assessment;
  if v_assessment is null then return false; end if;
  if p_change then
    update public.control_assessments set status = 'draft' where id = v_assessment and status = 'approved';
    if not found then raise exception 'Contrôle déjà rouvert' using errcode = 'P0001'; end if;
    -- La conclusion sera à relire : une clôture déjà demandée ne vaut plus.
    update public.mission_closure_requests set requested_at = null
      where mission_id = (select ca.mission_id from public.control_assessments ca where ca.id = v_assessment);
  end if;
  return true;
end $$;

-- 2. Clôture ------------------------------------------------------------------------------------
-- Conclusion en préparation, demande du chef de mission et renvoi éventuel par l'associé.
-- La conclusion n'est copiée dans missions qu'à la clôture.
create table public.mission_closure_requests (
  mission_id uuid primary key references public.missions(id) on delete cascade,
  requested_by uuid references public.users(id) on delete set null,
  requested_at timestamptz,
  returned_by uuid references public.users(id) on delete set null,
  returned_at timestamptz,
  return_note text check (char_length(return_note) between 1 and 2000),
  conclusion text check (conclusion in ('conformant', 'partially_conformant', 'non_conformant')),
  comment text check (char_length(comment) between 1 and 5000)
);
insert into public.mission_closure_requests (mission_id, conclusion, comment)
  select id, audit_conclusion, left(nullif(btrim(audit_conclusion_comment), ''), 5000) from public.missions
  where status <> 'closure' and audit_conclusion is not null;
update public.missions set audit_conclusion = null, audit_conclusion_comment = null
  where status <> 'closure' and (audit_conclusion is not null or audit_conclusion_comment is not null);
revoke update (audit_conclusion, audit_conclusion_comment) on public.missions from authenticated;
alter table public.mission_closure_requests enable row level security;
revoke all on public.mission_closure_requests from anon, authenticated;
grant select on public.mission_closure_requests to authenticated;
grant all on public.mission_closure_requests to service_role;
create policy "require_aal2" on public.mission_closure_requests as restrictive for all to authenticated
  using ((select public.is_aal2())) with check (public.is_aal2());
create policy "mcr_select_leads" on public.mission_closure_requests for select to authenticated
  using (mission_id in (select public.get_my_lead_mission_ids()));

-- Conclusion d'audit : en préparation jusqu'à la clôture, ou une seule fois après si elle manquait.
create function public.save_audit_conclusion(p_mission_id uuid, p_conclusion text, p_comment text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_mission record; v_comment text := nullif(btrim(p_comment), '');
begin
  if not public.is_aal2() then return 'forbidden'; end if;
  select m.status, m.audit_conclusion into v_mission from public.missions m
    where m.id = p_mission_id and public.get_my_user_id() in (m.lead_auditor_id, m.associate_id) for update;
  if not found then return 'forbidden'; end if;
  if p_conclusion is null or p_conclusion not in ('conformant', 'partially_conformant', 'non_conformant') or char_length(v_comment) > 5000 then
    return 'invalid';
  end if;
  if v_mission.status = 'closure' then
    if v_mission.audit_conclusion is not null then return 'frozen'; end if;
    update public.missions set audit_conclusion = p_conclusion, audit_conclusion_comment = v_comment where id = p_mission_id;
  else
    insert into public.mission_closure_requests (mission_id, conclusion, comment) values (p_mission_id, p_conclusion, v_comment)
      on conflict (mission_id) do update set conclusion = excluded.conclusion, comment = excluded.comment;
  end if;
  return 'ok';
end $$;

-- Conditions communes à la demande et à la clôture. Null si tout est prêt.
create function public.mission_closure_blocker(p_mission uuid)
returns text language sql stable set search_path to 'public' as $$
  select case
    when m.status = 'closure' then 'closed'
    -- Résultats transmis au client, sauf si le parcours ne comporte pas cette étape.
    when m.status <> 'client_review' and not (m.status = 'internal_review' and (
      m.workflow_version = 'controle' or m.kind = 'continuous_supervision' or m.client_id = m.cabinet_id
      or 'client_review' = any(coalesce(m.workflow_disabled_steps, '{}')))) then 'step'
    when not exists (select 1 from public.control_assessments ca where ca.mission_id = m.id) then 'empty'
    when exists (select 1 from public.control_assessments ca where ca.mission_id = m.id and ca.status <> 'approved') then 'controls'
    when not exists (select 1 from public.mission_closure_requests r where r.mission_id = m.id and r.conclusion is not null) then 'conclusion'
  end
  from public.missions m where m.id = p_mission
$$;

-- Clôture : l'associé confirme la conclusion qu'il a lue et les observations laissées sans réponse.
-- Renvoie ok, un motif de mission_closure_blocker, ou changed si l'un des deux n'est plus le même.
create function public.close_mission(p_mission uuid, p_user uuid, p_conclusion text, p_comment text, p_unexamined uuid[])
returns text language plpgsql set search_path to 'public' as $$
declare v_blocker text; v_conclusion text; v_comment text; v_unexamined uuid[];
begin
  perform 1 from public.missions m where m.id = p_mission for update;
  if not found then return 'step'; end if;
  v_blocker := public.mission_closure_blocker(p_mission);
  if v_blocker is not null then return v_blocker; end if;
  select r.conclusion, r.comment into v_conclusion, v_comment from public.mission_closure_requests r where r.mission_id = p_mission;
  select coalesce(array_agg(id), '{}') into v_unexamined from public.result_contests where mission_id = p_mission and decision is null;
  if v_conclusion is distinct from p_conclusion or coalesce(v_comment, '') <> coalesce(p_comment, '')
     or not (v_unexamined <@ p_unexamined and p_unexamined <@ v_unexamined) then
    return 'changed';
  end if;
  insert into public.reports (mission_id, format, status, version, generated_by) values (p_mission, 'pdf', 'ready', 1, p_user);
  update public.missions set status = 'closure', audit_conclusion = v_conclusion, audit_conclusion_comment = v_comment where id = p_mission;
  return 'ok';
end $$;

-- 3. Rapport final ------------------------------------------------------------------------------
alter table public.reports
  add column file_sha256 text check (file_sha256 ~ '^[0-9a-f]{64}$'),
  add column file_size bigint check (file_size > 0),
  add column saved_by uuid references public.users(id) on delete set null,
  add column saved_at timestamptz,
  add column delivered_by uuid references public.users(id) on delete set null,
  add column delivered_at timestamptz;
create unique index uq_reports_file_path on public.reports (file_path) where file_path is not null;
revoke insert, update, delete, truncate on public.reports from anon, authenticated;

-- Le client ne voit un rapport qu'une fois remis.
drop policy "cp_reports_select" on public.reports;
create policy "cp_reports_select" on public.reports for select to authenticated
  using (delivered_at is not null and (select public.is_client_role())
    and mission_id in (select public.get_my_client_mission_ids()));
drop policy "reports_select_client" on public.reports;
create policy "reports_select_client" on public.reports for select to authenticated
  using (delivered_at is not null and status = 'ready' and exists (
    select 1 from public.missions m
    where m.id = reports.mission_id and m.client_id = (select public.get_my_organization_id())));

-- Dossiers fermés : aucune règle d'ajout, de remplacement ni de suppression.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('observation-files', 'observation-files', false, 33554432, array['application/pdf']),
  ('mission-reports', 'mission-reports', false, 52428800, array['application/pdf'])
on conflict (id) do update set public = excluded.public,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
-- Lisible par qui lit la ligne correspondante : les règles de ces tables s'appliquent ici.
create policy "observation_files_read" on storage.objects for select to authenticated
  using (bucket_id = 'observation-files'
    and exists (select 1 from public.result_contests c where c.file_path = storage.objects.name));
create policy "mission_reports_read" on storage.objects for select to authenticated
  using (bucket_id = 'mission-reports'
    and exists (select 1 from public.reports r where r.file_path = storage.objects.name));

-- 4. Remplacer l'associé --------------------------------------------------------------------------
-- L'associé clôture : s'il n'est plus disponible, un autre doit pouvoir être désigné.
-- Le chef de mission ne choisit pas qui le contrôle, même s'il compose les équipes : seulement si l'associé actuel n'a plus
-- de compte actif. Pour la même raison, personne ne prend soi-même la place d'un associé disponible.
create function public.set_mission_associate(p_mission_id uuid, p_user_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_mission record; v_me uuid := public.get_my_user_id(); v_available boolean;
begin
  if not public.is_aal2() then return 'forbidden'; end if;
  select m.cabinet_id, m.lead_auditor_id, m.associate_id, m.status into v_mission from public.missions m
    where m.id = p_mission_id and m.cabinet_id = public.get_my_organization_id() for update;
  if not found then return 'forbidden'; end if;
  v_available := exists (select 1 from public.users u where u.id = v_mission.associate_id and u.is_active);
  if not (v_me is not distinct from v_mission.associate_id
      or (v_me is not distinct from v_mission.lead_auditor_id and not v_available)
      or (v_me is distinct from v_mission.lead_auditor_id and coalesce(public.has_cabinet_permission('can_assign_team'), false)
        and (not v_available or p_user_id is distinct from v_me))) then
    return 'forbidden';
  end if;
  if v_mission.status = 'closure' and v_available then return 'closed'; end if;
  if p_user_id is not distinct from v_mission.lead_auditor_id or not exists (
    select 1 from public.users u where u.id = p_user_id and u.is_active
      and u.organization_id = v_mission.cabinet_id and u.role <> 'client') then
    return 'not_eligible';
  end if;
  -- L'associé relit tous les contrôles : il ne peut pas en évaluer.
  if exists (select 1 from public.mission_control_assignments a where a.mission_id = p_mission_id and a.auditor_id = p_user_id)
    or exists (select 1 from public.control_assessments ca where ca.mission_id = p_mission_id and ca.auditor_id = p_user_id) then
    return 'evaluates';
  end if;
  update public.missions set associate_id = p_user_id where id = p_mission_id;
  return 'ok';
end $$;

revoke all on function public.client_mission_results(uuid), public.set_mission_associate(uuid, uuid),
  public.save_audit_conclusion(uuid, text, text) from public, anon;
grant execute on function public.client_mission_results(uuid), public.set_mission_associate(uuid, uuid),
  public.save_audit_conclusion(uuid, text, text) to authenticated, service_role;
revoke all on function public.add_client_observation(uuid, uuid, text, text, text, text, bigint),
  public.decide_observation(uuid, uuid, boolean, text, text), public.mission_closure_blocker(uuid),
  public.close_mission(uuid, uuid, text, text, uuid[]) from public, anon, authenticated;
grant execute on function public.add_client_observation(uuid, uuid, text, text, text, text, bigint),
  public.decide_observation(uuid, uuid, boolean, text, text), public.mission_closure_blocker(uuid),
  public.close_mission(uuid, uuid, text, text, uuid[]) to service_role;
