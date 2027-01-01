-- 00425 - Revue interne : versions des évaluations, renvoi de contrôles précis, accord de l'associé.
--
-- Chaque soumission fige une version de l'évaluation. L'associé relit les écarts, les contrôles à examiner en premier
-- et ceux évalués par le chef de mission, puis donne un accord daté, exigé avant de transmettre ou de clôturer.
-- Versions et accords sont internes à l'équipe d'audit : le client ne les lit pas.

-- 1. Versions ------------------------------------------------------------------------------------
create table public.assessment_versions (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.control_assessments(id) on delete cascade,
  version integer not null check (version > 0),
  -- Absent pour les évaluations soumises avant cette migration sans trace de soumission.
  validation_id uuid unique references public.assessment_validations(id) on delete set null,
  submitted_by uuid references public.users(id) on delete set null,
  submitted_at timestamptz not null default now(),
  conformity_level text,
  override_reason text,
  na_reason text,
  na_details text,
  notes text,
  observations text,
  findings jsonb not null default '[]',
  documents text[] not null default '{}',
  gap jsonb,
  unique (assessment_id, version)
);
comment on table public.assessment_versions is 'Évaluation telle que soumise, figée par un déclencheur. Aucune écriture possible par l''application, serveur compris.';
create index assessment_versions_author_idx on public.assessment_versions (submitted_by);

create function public.freeze_assessment_version(p_assessment uuid, p_validation uuid, p_by uuid, p_at timestamptz)
returns void language sql security definer set search_path = '' as $$
  insert into public.assessment_versions (assessment_id, version, validation_id, submitted_by, submitted_at,
    conformity_level, override_reason, na_reason, na_details, notes, observations, findings, documents, gap)
  select ca.id, coalesce((select max(v.version) from public.assessment_versions v where v.assessment_id = ca.id), 0) + 1,
    p_validation, p_by, p_at, ca.conformity_level, ca.conformity_override_reason, ca.na_reason, ca.na_details,
    ca.evidence_notes, ca.observations,
    coalesce((select jsonb_agg(jsonb_build_object(
        'id', f.id, 'classification', f.classification, 'description', f.description, 'risk', f.risk,
        'recommendation', f.recommendation, 'priority', f.priority, 'proposed_deadline', f.proposed_deadline,
        'proof', coalesce(d.file_name, i.title)) order by f.ord, f.created_at)
      from public.assessment_findings f
      left join public.documents d on d.id = f.document_id
      left join public.interview_schedules i on i.id = f.interview_id
      where f.assessment_id = ca.id), '[]'::jsonb),
    coalesce((select array_agg(distinct d.file_name order by d.file_name) from public.documents d
      where d.mission_id = ca.mission_id and (d.control_id = ca.control_id or d.assessment_id = ca.id
        or d.id in (select unnest(e.document_ids) from public.assessment_evidence(array[ca.id]) e))), '{}'),
    (select jsonb_build_object('reason', g.reason, 'details', g.details, 'names', to_jsonb(g.evidence_names))
      from public.assessment_evidence_gaps g where g.assessment_id = ca.id)
  from public.control_assessments ca where ca.id = p_assessment
$$;

create function public.freeze_submitted_version()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- Deux soumissions du même contrôle ne peuvent pas recevoir le même numéro.
  perform 1 from public.control_assessments ca where ca.id = new.assessment_id for update;
  perform public.freeze_assessment_version(new.assessment_id, new.id, new.validated_by, new.created_at);
  return null;
end $$;
create trigger trg_freeze_submitted_version after insert on public.assessment_validations
  for each row when (new.stage = 'auditor_submitted') execute function public.freeze_submitted_version();

-- Évaluations déjà soumises : leur état actuel devient la première version connue.
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select public.freeze_assessment_version(ca.id, v.id, coalesce(v.validated_by, ca.auditor_id), coalesce(v.created_at, ca.updated_at))
  from public.control_assessments ca
  left join lateral (
    select av.id, av.validated_by, av.created_at from public.assessment_validations av
    where av.assessment_id = ca.id and av.stage = 'auditor_submitted' order by av.created_at desc limit 1) v on true
  where ca.status in ('submitted', 'in_review', 'approved');
select set_config('request.jwt.claims', '', true);

alter table public.assessment_versions enable row level security;
revoke all on public.assessment_versions from anon, authenticated, service_role;
grant select on public.assessment_versions to authenticated, service_role;
create policy "require_aal2" on public.assessment_versions as restrictive for all to authenticated
  using ((select public.is_aal2())) with check (public.is_aal2());
-- Comme l'évaluation : son auteur tant qu'il est dans l'équipe, le chef de mission et l'associé.
create policy "assessment_versions_select_team" on public.assessment_versions for select to authenticated
  using (not (select public.is_client_role()) and assessment_id in (
    select ca.id from public.control_assessments ca where ca.mission_id in (select public.get_my_lead_mission_ids())
      or (ca.auditor_id = (select public.get_my_user_id()) and ca.mission_id in (select public.get_my_mission_ids()))));

-- Les échanges de relecture restent dans l'équipe d'audit ; l'organisation auditée garde l'étape qui la concerne.
drop policy "av_select_client" on public.assessment_validations;
create policy "av_select_client" on public.assessment_validations for select to authenticated
  using (stage = 'client_review' and exists (
    select 1 from public.control_assessments ca join public.missions m on m.id = ca.mission_id
    where ca.id = assessment_validations.assessment_id and m.client_id = (select public.get_my_organization_id())));

-- 2. Accord de l'associé --------------------------------------------------------------------------
create table public.mission_review_agreements (
  id uuid primary key default gen_random_uuid(),
  mission_id uuid not null references public.missions(id) on delete cascade,
  requested_by uuid references public.users(id) on delete set null,
  requested_at timestamptz,
  given_by uuid references public.users(id) on delete set null,
  given_at timestamptz,
  comment text check (char_length(comment) between 1 and 2000),
  controls integer,
  score integer,
  cancelled_by uuid references public.users(id) on delete set null,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  check (requested_at is not null or given_at is not null)
);
comment on table public.mission_review_agreements is 'Accord de l''associé sur l''ensemble des résultats. Une seule ligne en cours par mission ; les accords annulés sont conservés.';
create unique index uq_review_agreement_current on public.mission_review_agreements (mission_id) where cancelled_at is null;
create index mission_review_agreements_mission_idx on public.mission_review_agreements (mission_id);
alter table public.mission_review_agreements enable row level security;
revoke all on public.mission_review_agreements from anon, authenticated;
grant select on public.mission_review_agreements to authenticated;
grant all on public.mission_review_agreements to service_role;
create policy "require_aal2" on public.mission_review_agreements as restrictive for all to authenticated
  using ((select public.is_aal2())) with check (public.is_aal2());
create policy "mra_select_leads" on public.mission_review_agreements for select to authenticated
  using (not (select public.is_client_role()) and mission_id in (select public.get_my_lead_mission_ids()));

-- Un contrôle approuvé qui redevient modifiable pendant la revue interne annule l'accord et la clôture demandée.
create function public.cancel_review_agreement()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.missions m where m.id = new.mission_id and m.status = 'internal_review') then return null; end if;
  update public.mission_review_agreements a set cancelled_at = clock_timestamp(),
      cancelled_by = nullif(current_setting('gestu.review_actor', true), '')::uuid
    where a.mission_id = new.mission_id and a.cancelled_at is null and a.given_at is not null;
  update public.mission_closure_requests r set requested_at = null where r.mission_id = new.mission_id and r.requested_at is not null;
  return null;
end $$;
create trigger trg_cancel_review_agreement after update of status on public.control_assessments
  for each row when (old.status = 'approved' and new.status <> 'approved') execute function public.cancel_review_agreement();

-- L'associé relit les écarts, les contrôles reliés à un risque, le travail du chef de mission
-- et toute correction faite après la transmission au client. Sans associé, ils attendent qu'il soit désigné. Le chef de mission suffit pour le reste.
create function public.needs_associate_review(p_assessment uuid)
returns boolean language sql stable set search_path = '' as $$
  select m.status = 'client_review' or ca.auditor_id is not distinct from m.lead_auditor_id
    or coalesce(ca.conformity_level, 'nc') in ('pc', 'nc')
    or exists (select 1 from public.assessment_findings f where f.assessment_id = ca.id and f.classification in ('major_nc', 'minor_nc'))
    or exists (select 1 from public.mission_risks r join public.mission_risk_controls l on l.risk_id = r.id
      where r.mission_id = m.id and l.control_id = ca.control_id)
  from public.control_assessments ca join public.missions m on m.id = ca.mission_id where ca.id = p_assessment
$$;

-- Le chef de mission demande l'accord : il ne reste que des contrôles à relire par l'associé.
create function public.request_review_agreement(p_mission uuid, p_user uuid)
returns text language plpgsql set search_path = '' as $$
declare v_mission record;
begin
  select m.status, m.lead_auditor_id, m.associate_id into v_mission from public.missions m where m.id = p_mission for update;
  if not found or v_mission.lead_auditor_id is distinct from p_user then return 'forbidden'; end if;
  if v_mission.status <> 'internal_review' then return 'step'; end if;
  if v_mission.associate_id is null then return 'associate'; end if;
  if exists (select 1 from public.mission_review_agreements a where a.mission_id = p_mission and a.cancelled_at is null) then return 'already'; end if;
  if exists (select 1 from public.control_assessments ca where ca.mission_id = p_mission and ca.status not in ('in_review', 'approved'))
     or not exists (select 1 from public.control_assessments ca where ca.mission_id = p_mission) then return 'controls'; end if;
  insert into public.mission_review_agreements (mission_id, requested_by, requested_at) values (p_mission, p_user, clock_timestamp());
  return 'ok';
end $$;

-- L'associé donne son accord sur ce qu'il a lu : nombre de contrôles et score. Une demande n'est pas indispensable.
create function public.give_review_agreement(p_mission uuid, p_user uuid, p_comment text, p_controls integer, p_score integer)
returns text language plpgsql set search_path = '' as $$
declare v_mission record; v_controls integer; v_pending integer; v_score integer; v_comment text := nullif(btrim(p_comment), '');
begin
  select m.status, m.associate_id into v_mission from public.missions m where m.id = p_mission for update;
  if not found or v_mission.associate_id is distinct from p_user then return 'forbidden'; end if;
  if v_mission.status <> 'internal_review' then return 'step'; end if;
  if exists (select 1 from public.mission_review_agreements a where a.mission_id = p_mission and a.cancelled_at is null and a.given_at is not null) then return 'already'; end if;
  perform 1 from public.control_assessments ca where ca.mission_id = p_mission for share;
  select count(*), count(*) filter (where ca.status <> 'approved'),
      round(avg(case ca.conformity_level when 'c' then 100 when 'lc' then 75 when 'pc' then 50 when 'nc' then 0 end))
    into v_controls, v_pending, v_score from public.control_assessments ca where ca.mission_id = p_mission;
  if v_controls = 0 or v_pending > 0 then return 'controls'; end if;
  if v_controls is distinct from p_controls or v_score is distinct from p_score then return 'changed'; end if;
  update public.mission_review_agreements set given_by = p_user, given_at = clock_timestamp(), comment = v_comment, controls = v_controls, score = v_score
    where mission_id = p_mission and cancelled_at is null;
  if not found then
    insert into public.mission_review_agreements (mission_id, given_by, given_at, comment, controls, score)
      values (p_mission, p_user, clock_timestamp(), v_comment, v_controls, v_score);
  end if;
  return 'ok';
end $$;

-- 3. Renvoi de contrôles précis ---------------------------------------------------------------------
-- p_returns est une liste d'objets assessment_id et comment. Tout est renvoyé, ou rien. L'étape de la mission ne change pas.
create function public.return_controls(p_mission uuid, p_user uuid, p_returns jsonb)
returns text language plpgsql set search_path = '' as $$
declare v_mission record; v_allowed text[]; v_row record; v_returned integer;
begin
  select m.status, m.name, m.lead_auditor_id, m.associate_id into v_mission from public.missions m where m.id = p_mission for update;
  if not found or not coalesce(p_user = v_mission.lead_auditor_id or p_user = v_mission.associate_id, false) then return 'forbidden'; end if;
  -- Une fois les résultats transmis, un contrôle approuvé se rouvre par une observation du client.
  v_allowed := case when v_mission.status in ('fieldwork', 'internal_review') then array['submitted', 'in_review', 'approved']
    when v_mission.status = 'client_review' then array['submitted', 'in_review'] end;
  if v_allowed is null then return 'step'; end if;
  perform 1 from public.control_assessments ca where ca.mission_id = p_mission
    and ca.id in (select (r->>'assessment_id')::uuid from jsonb_array_elements(p_returns) r) order by ca.id for update;
  select count(*) into v_returned from public.control_assessments ca where ca.mission_id = p_mission and ca.status::text = any (v_allowed)
    and ca.id in (select (r->>'assessment_id')::uuid from jsonb_array_elements(p_returns) r);
  if v_returned = 0 or v_returned <> jsonb_array_length(p_returns) then return 'changed'; end if;

  perform set_config('gestu.review_actor', p_user::text, true);
  update public.control_assessments ca set status = 'rejected'
    where ca.id in (select (r->>'assessment_id')::uuid from jsonb_array_elements(p_returns) r);
  insert into public.assessment_validations (assessment_id, stage, decision, comment, validated_by)
    select (r->>'assessment_id')::uuid, (case when p_user = v_mission.associate_id then 'associate_review' else 'lead_review' end)::public.validation_stage,
      'rejected', btrim(r->>'comment'), p_user from jsonb_array_elements(p_returns) r;

  -- Une notification par auditeur, ou pour le chef de mission si l'auditeur a quitté l'équipe.
  for v_row in
    select x.told, count(*) as n, min(x.comment) as comment, min(x.code) as code, min(x.id::text) as assessment from (
      select case when ca.auditor_id in (v_mission.lead_auditor_id, v_mission.associate_id) or exists (
          select 1 from public.mission_members mm where mm.mission_id = p_mission and mm.user_id = ca.auditor_id) then ca.auditor_id else v_mission.lead_auditor_id end as told,
        btrim(r->>'comment') as comment, c.code, ca.id
      from jsonb_array_elements(p_returns) r
      join public.control_assessments ca on ca.id = (r->>'assessment_id')::uuid
      join public.controls c on c.id = ca.control_id) x
    group by x.told
  loop
    perform public.notify_mission_people(p_mission, array_remove(array[v_row.told], p_user), 'rejection',
      case when v_row.n = 1 then 'Contrôle ' || v_row.code || ' à corriger' else v_row.n || ' contrôles à corriger' end,
      case when v_row.n = 1 then left(v_row.comment, 300) else 'Mission ' || v_mission.name || '. Le motif est indiqué sur chaque contrôle.' end,
      '/missions/' || p_mission || '?tab=fieldwork' || case when v_row.n = 1 then '&assessment=' || v_row.assessment else '' end);
  end loop;
  -- Le chef de mission suit les renvois de l'associé, sauf s'il vient d'être prévenu pour ses propres contrôles.
  if p_user = v_mission.associate_id and exists (
    select 1 from public.control_assessments ca where ca.auditor_id is distinct from v_mission.lead_auditor_id
      and ca.id in (select (r->>'assessment_id')::uuid from jsonb_array_elements(p_returns) r)) then
    perform public.notify_mission_people(p_mission, array_remove(array[v_mission.lead_auditor_id], p_user), 'rejection',
      case when v_returned = 1 then 'L''associé a renvoyé un contrôle' else 'L''associé a renvoyé ' || v_returned || ' contrôles' end,
      'Mission ' || v_mission.name || '. Vous les relirez une fois corrigés.', '/missions/' || p_mission || '?tab=internal_review');
  end if;
  return 'ok';
end $$;

-- 4. Transmission et clôture -------------------------------------------------------------------------
-- Étape, contrôles et accord sont vérifiés sous le même verrou que les renvois.
create function public.send_mission_results(p_mission uuid, p_due date)
returns text language plpgsql set search_path = '' as $$
declare v_status text;
begin
  select m.status into v_status from public.missions m where m.id = p_mission for update;
  if v_status is distinct from 'internal_review' then return 'step'; end if;
  if exists (select 1 from public.control_assessments ca where ca.mission_id = p_mission and ca.status <> 'approved')
     or not exists (select 1 from public.control_assessments ca where ca.mission_id = p_mission) then return 'controls'; end if;
  if not exists (select 1 from public.mission_review_agreements a where a.mission_id = p_mission and a.cancelled_at is null and a.given_at is not null) then return 'agreement'; end if;
  update public.missions set status = 'client_review', results_sent_at = now(), observations_due_date = p_due where id = p_mission;
  return 'ok';
end $$;

create or replace function public.mission_closure_blocker(p_mission uuid)
returns text language sql stable set search_path to 'public' as $$
  select case
    when m.status = 'closure' then 'closed'
    -- Résultats transmis au client, sauf si le parcours ne comporte pas cette étape.
    when m.status <> 'client_review' and not (m.status = 'internal_review' and (
      m.workflow_version = 'controle' or m.kind = 'continuous_supervision' or m.client_id = m.cabinet_id
      or 'client_review' = any(coalesce(m.workflow_disabled_steps, '{}')))) then 'step'
    when not exists (select 1 from public.control_assessments ca where ca.mission_id = m.id) then 'empty'
    when exists (select 1 from public.control_assessments ca where ca.mission_id = m.id and ca.status <> 'approved') then 'controls'
    -- Sans étape client, l'accord de l'associé n'a pas encore été vérifié.
    when m.status = 'internal_review' and not exists (select 1 from public.mission_review_agreements a
      where a.mission_id = m.id and a.cancelled_at is null and a.given_at is not null) then 'agreement'
    when not exists (select 1 from public.mission_closure_requests r where r.mission_id = m.id and r.conclusion is not null) then 'conclusion'
  end
  from public.missions m where m.id = p_mission
$$;

-- 5. Chef de mission ou associé désigné en cours de route --------------------------------------------
-- Personne ne relit son propre travail : ce que le chef de mission a évalué attend l'associé.
create function public.route_lead_controls()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.associate_id is not null then
    update public.control_assessments ca set status = 'in_review'
      where ca.mission_id = new.id and ca.status = 'submitted' and ca.auditor_id = new.lead_auditor_id;
  end if;
  -- L'accord engage l'associé en place : un nouvel associé doit le donner à son tour.
  if new.associate_id is distinct from old.associate_id and new.status = 'internal_review' then
    update public.mission_review_agreements a set cancelled_at = clock_timestamp() where a.mission_id = new.id and a.cancelled_at is null;
    update public.mission_closure_requests r set requested_at = null where r.mission_id = new.id and r.requested_at is not null;
  end if;
  return null;
end $$;
create trigger trg_route_lead_controls after update of lead_auditor_id, associate_id on public.missions
  for each row when (new.lead_auditor_id is distinct from old.lead_auditor_id or new.associate_id is distinct from old.associate_id)
  execute function public.route_lead_controls();

-- 6. Messages de l'équipe -----------------------------------------------------------------------------
-- Un message sur un contrôle prévient son auditeur, le chef de mission et l'associé ; un message de la revue, les deux derniers.
create function public.notify_team_message()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_mission record; v_code text; v_assessment uuid; v_auditor uuid; v_name text;
begin
  select m.name, m.lead_auditor_id, m.associate_id into v_mission from public.missions m where m.id = new.mission_id;
  select btrim(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '')) into v_name from public.users u where u.id = new.author_id;
  if new.control_id is not null then
    select c.code, ca.id, ca.auditor_id into v_code, v_assessment, v_auditor
      from public.controls c left join public.control_assessments ca on ca.control_id = c.id and ca.mission_id = new.mission_id
      where c.id = new.control_id;
    -- L'auditeur seulement s'il est encore dans l'équipe.
    if not exists (select 1 from public.mission_members mm where mm.mission_id = new.mission_id and mm.user_id = v_auditor) then v_auditor := null; end if;
  end if;
  perform public.notify_mission_people(new.mission_id,
    array(select distinct x from unnest(array[v_mission.lead_auditor_id, v_mission.associate_id, v_auditor]) x where x is not null and x is distinct from new.author_id),
    'submission',
    coalesce(nullif(v_name, ''), 'Un membre de l''équipe') || case when new.control_id is null then ' a écrit un message de revue' else ' a écrit sur le contrôle ' || v_code end,
    'Mission ' || v_mission.name || ' : ' || left(new.text, 200),
    '/missions/' || new.mission_id || case when new.control_id is null then '?tab=internal_review' else '?tab=fieldwork' || coalesce('&assessment=' || v_assessment, '') end);
  return null;
end $$;
create trigger trg_notify_team_message after insert on public.control_comments
  for each row execute function public.notify_team_message();

revoke all on function public.freeze_assessment_version(uuid, uuid, uuid, timestamptz), public.freeze_submitted_version(), public.cancel_review_agreement(),
  public.route_lead_controls(), public.notify_team_message() from public, anon, authenticated, service_role;
revoke all on function public.needs_associate_review(uuid), public.request_review_agreement(uuid, uuid),
  public.give_review_agreement(uuid, uuid, text, integer, integer), public.return_controls(uuid, uuid, jsonb),
  public.send_mission_results(uuid, date) from public, anon, authenticated;
grant execute on function public.needs_associate_review(uuid), public.request_review_agreement(uuid, uuid),
  public.give_review_agreement(uuid, uuid, text, integer, integer), public.return_controls(uuid, uuid, jsonb),
  public.send_mission_results(uuid, date) to service_role;
