-- 00424 - Travaux : preuves attendues, attente du client, motif de non-applicabilité, preuve d'un constat.
--
-- Une seule définition des preuves attendues sert à l'écran et au serveur. L'explication donnée quand une preuve
-- manque, et l'attente d'un document, sont internes à l'équipe : le client ne les lit pas.

-- 1. Motif d'un contrôle non applicable, lu par l'équipe et par le client ------------------------
alter table public.control_assessments
  add column na_reason text check (na_reason in ('no_activity', 'outsourced', 'covered_elsewhere')),
  add column na_details text check (char_length(na_details) <= 2000);
comment on column public.control_assessments.na_reason is 'Pourquoi le contrôle ne s''applique pas. Obligatoire à la soumission d''un contrôle non applicable, lu par le client.';

create or replace function public.guard_control_assessment_writes()
returns trigger language plpgsql set search_path to 'public' as $function$
declare
  c_allowed constant text[] := array['evidence_notes', 'observations', 'conformity_level', 'review_delta', 'na_reason', 'na_details', 'updated_at'];
begin
  if current_user in ('authenticated', 'anon')
     and (to_jsonb(new) - c_allowed) is distinct from (to_jsonb(old) - c_allowed) then
    raise exception 'Modification réservée au serveur' using errcode = '42501';
  end if;
  return new;
end;
$function$;

-- 2. Preuve d'un constat : un document ou un entretien de la même mission ------------------------
alter table public.assessment_findings
  add column document_id uuid references public.documents(id) on delete set null,
  add column interview_id uuid references public.interview_schedules(id) on delete set null,
  add constraint assessment_findings_one_proof check (num_nonnulls(document_id, interview_id) <= 1);
create index assessment_findings_document_idx on public.assessment_findings (document_id) where document_id is not null;
create index assessment_findings_interview_idx on public.assessment_findings (interview_id) where interview_id is not null;

create function public.guard_finding_proof()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_mission uuid;
begin
  if new.document_id is null and new.interview_id is null then return new; end if;
  select ca.mission_id into v_mission from public.control_assessments ca where ca.id = new.assessment_id;
  if (new.document_id is not null and not exists (select 1 from public.documents d where d.id = new.document_id and d.mission_id = v_mission))
     or (new.interview_id is not null and not exists (select 1 from public.interview_schedules i where i.id = new.interview_id and i.mission_id = v_mission)) then
    raise exception 'Cette preuve n''appartient pas à la mission' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function public.guard_finding_proof() from public, anon, authenticated;
create trigger trg_guard_finding_proof before insert or update of assessment_id, document_id, interview_id on public.assessment_findings
  for each row execute function public.guard_finding_proof();

-- 3. Preuves attendues ---------------------------------------------------------------------------
-- Une preuve est attendue si elle est essentielle (choix de la mission, sinon du catalogue) ou demandée au client.
-- Elle ne l'est plus quand l'équipe a accepté son absence ou en a fait un constat.
create function public.assessment_evidence(p_assessments uuid[])
returns table (
  assessment_id uuid, evidence_catalog_id uuid, evidence_item_id uuid, name text, description text,
  expected boolean, document_ids uuid[], request_id uuid, request_status text, requested_at timestamptz, due_date date, shared_controls integer
) language sql stable security definer set search_path = '' as $$
  with mine as (
    select ca.id, ca.mission_id, ca.control_id from public.control_assessments ca
    where ca.id = any (p_assessments)
      and (coalesce(auth.role(), '') = 'service_role'
        or ((select public.is_aal2()) and not (select public.is_client_role()) and (ca.mission_id in (select public.get_my_lead_mission_ids())
          or (ca.auditor_id = (select public.get_my_user_id()) and ca.mission_id in (select public.get_my_mission_ids())))))
  ),
  -- Une preuve citée deux fois pour un contrôle n'apparaît qu'une fois, de préférence la ligne mutualisée.
  wanted as (
    select distinct on (m.id, lower(btrim(ec.name))) m.id, m.mission_id, ec.id as catalog_id, ec.evidence_item_id, ec.name, ec.description, ec.sort_order,
      bool_or(coalesce(o.is_essential, ec.is_required)) over (partition by m.id, lower(btrim(ec.name))) as essential
    from mine m
    join public.evidence_catalog ec on ec.control_id = m.control_id
    left join public.mission_evidence_overrides o on o.mission_id = m.mission_id and o.evidence_name = ec.name
    order by m.id, lower(btrim(ec.name)), (ec.evidence_item_id is null), ec.sort_order
  )
  select w.id, w.catalog_id, w.evidence_item_id, w.name, w.description,
    (w.essential or r.id is not null) and coalesce(r.status, '') not in ('accepted', 'escalated_to_finding'),
    coalesce(d.ids, '{}'), r.id, r.status, r.created_at, r.due_date, coalesce(s.n, 1)::integer
  from wanted w
  left join lateral (
    select q.id, q.status, q.created_at, q.due_date, q.auditor_decided_at from public.mission_evidence_requests q
    where q.mission_id = w.mission_id and (q.evidence_catalog_id = w.catalog_id or q.evidence_item_id = w.evidence_item_id)
    order by (q.evidence_catalog_id = w.catalog_id) desc limit 1
  ) r on true
  -- Même rapprochement que refresh_evidence_requests (00409) : un document refusé ne compte plus.
  left join lateral (
    select array_agg(x.id order by x.created_at) as ids from public.documents x
    where x.mission_id = w.mission_id
      and (r.status is distinct from 'reissued' or x.created_at > r.auditor_decided_at)
      and (x.evidence_item_id = w.evidence_item_id or x.evidence_request_id = r.id
        or position('[EVIDENCE:' || w.name || ']' in coalesce(x.description, '')) > 0)
  ) d on true
  left join lateral (
    select count(distinct c.control_id) as n from public.evidence_catalog c where c.evidence_item_id = w.evidence_item_id
  ) s on true
  order by w.id, w.sort_order, w.name
$$;

-- 4. Explication d'une preuve manquante, réservée à l'équipe -------------------------------------
create table public.assessment_evidence_gaps (
  assessment_id uuid primary key references public.control_assessments(id) on delete cascade,
  reason text not null check (reason in ('seen_on_site', 'replaced', 'unavailable')),
  details text check (char_length(details) <= 2000),
  evidence_names text[] not null check (cardinality(evidence_names) > 0),
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now()
);
comment on table public.assessment_evidence_gaps is 'Pourquoi un contrôle a été soumis sans une preuve attendue. Écrit par les fonctions de soumission, lu par l''équipe seule.';
create index assessment_evidence_gaps_author_idx on public.assessment_evidence_gaps (created_by);

-- 5. Attente d'un document du client -------------------------------------------------------------
create table public.assessment_waits (
  assessment_id uuid not null references public.control_assessments(id) on delete cascade,
  request_id uuid not null references public.mission_evidence_requests(id) on delete cascade,
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (assessment_id, request_id)
);
comment on table public.assessment_waits is 'Contrôle mis de côté en attendant un document du client. Levé dès que la demande reçoit une réponse.';
create index assessment_waits_request_idx on public.assessment_waits (request_id);
create index assessment_waits_author_idx on public.assessment_waits (created_by);

do $$
declare v_table text;
begin
  foreach v_table in array array['assessment_evidence_gaps', 'assessment_waits'] loop
    execute format('alter table public.%I enable row level security', v_table);
    execute format('revoke all on public.%I from anon, authenticated', v_table);
    execute format('grant select on public.%I to authenticated', v_table);
    execute format('grant all on public.%I to service_role', v_table);
    execute format('create policy "require_aal2" on public.%I as restrictive for all to authenticated using ((select public.is_aal2())) with check (public.is_aal2())', v_table);
    -- Comme l'évaluation : son auteur tant qu'il est dans l'équipe, le chef de mission et l'associé.
    execute format('create policy %I on public.%I for select to authenticated using (not (select public.is_client_role()) and assessment_id in (
      select ca.id from public.control_assessments ca where ca.mission_id in (select public.get_my_lead_mission_ids())
        or (ca.auditor_id = (select public.get_my_user_id()) and ca.mission_id in (select public.get_my_mission_ids()))))', v_table || '_select_team', v_table);
  end loop;
end $$;

-- Met un contrôle de côté : ses documents demandés au client et pas encore reçus. Renvoie ok, forbidden, closed ou nothing.
create function public.wait_for_client(p_assessment uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_me uuid := public.get_my_user_id(); v_mission uuid; v_status text;
begin
  if not public.is_aal2() or public.is_client_role() then return 'forbidden'; end if;
  select ca.mission_id, m.status into v_mission, v_status from public.control_assessments ca join public.missions m on m.id = ca.mission_id
    where ca.id = p_assessment and ca.auditor_id = v_me and ca.status in ('draft', 'rejected')
      and ca.mission_id in (select public.get_my_mission_ids()) for update of ca;
  if not found then return 'forbidden'; end if;
  if v_status = 'closure' then return 'closed'; end if;
  -- Les demandes sont verrouillées : une réponse reçue au même moment n'est pas manquée.
  perform 1 from public.mission_evidence_requests q where q.mission_id = v_mission for share;
  insert into public.assessment_waits (assessment_id, request_id, created_by)
    select p_assessment, q.id, v_me from public.assessment_evidence(array[p_assessment]) e
    join public.mission_evidence_requests q on q.id = e.request_id and q.status in ('pending', 'reissued')
    where e.expected
    on conflict do nothing;
  return case when exists (select 1 from public.assessment_waits w where w.assessment_id = p_assessment) then 'ok' else 'nothing' end;
end $$;

-- Reprend l'évaluation sans attendre.
create function public.resume_assessment(p_assessment uuid)
returns text language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_aal2() or not exists (
    select 1 from public.control_assessments ca where ca.id = p_assessment and ca.auditor_id = public.get_my_user_id()
      and ca.mission_id in (select public.get_my_mission_ids())) then
    return 'forbidden';
  end if;
  delete from public.assessment_waits w where w.assessment_id = p_assessment;
  return 'ok';
end $$;

-- La demande a reçu une réponse : l'attente est levée, et l'auditeur est prévenu quand il n'attend plus rien.
create function public.release_assessment_waits()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_row record;
begin
  for v_row in
    with freed as (delete from public.assessment_waits w where w.request_id = new.id returning w.assessment_id)
    select ca.id, ca.mission_id, c.code, c.name,
      -- L'auditeur, sinon le chef de mission quand l'auditeur a quitté l'équipe.
      case when ca.auditor_id in (m.lead_auditor_id, m.associate_id) or exists (
        select 1 from public.mission_members mm where mm.mission_id = m.id and mm.user_id = ca.auditor_id) then ca.auditor_id else m.lead_auditor_id end as told
    from freed f
    join public.control_assessments ca on ca.id = f.assessment_id
    join public.missions m on m.id = ca.mission_id
    join public.controls c on c.id = ca.control_id
  loop
    -- Dans cette même commande, la ligne supprimée est encore visible : elle est écartée.
    if exists (select 1 from public.assessment_waits w where w.assessment_id = v_row.id and w.request_id <> new.id) then continue; end if;
    perform public.notify_mission_people(v_row.mission_id, array[v_row.told], 'client_response',
      'Vous pouvez reprendre le contrôle ' || v_row.code,
      case new.status when 'declined_by_client' then 'Le client a déclaré le document indisponible : ' else 'Le document attendu est arrivé : ' end || v_row.name || '.',
      '/missions/' || v_row.mission_id || '?tab=fieldwork&assessment=' || v_row.id);
  end loop;
  return null;
end $$;
create trigger trg_release_assessment_waits after update of status on public.mission_evidence_requests
  for each row when (old.status in ('pending', 'reissued') and new.status not in ('pending', 'reissued'))
  execute function public.release_assessment_waits();

revoke all on function public.assessment_evidence(uuid[]), public.wait_for_client(uuid), public.resume_assessment(uuid) from public, anon;
grant execute on function public.assessment_evidence(uuid[]), public.wait_for_client(uuid), public.resume_assessment(uuid) to authenticated, service_role;
revoke all on function public.release_assessment_waits() from public, anon, authenticated;

-- Le client lit le motif d'un contrôle non applicable, une fois le résultat approuvé.
drop function public.client_mission_results(uuid);
create function public.client_mission_results(p_mission uuid)
returns table (assessment_id uuid, control_id uuid, correcting boolean, conformity_level text, findings jsonb, observations jsonb, na_reason text, na_details text)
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
      where c.assessment_id = ca.id), '[]'::jsonb),
    case when ca.status = 'approved' and ca.conformity_level = 'na' then ca.na_reason end,
    case when ca.status = 'approved' and ca.conformity_level = 'na' then ca.na_details end
  from public.control_assessments ca
  left join lateral (
    select c.shown_level, c.shown_findings from public.result_contests c
    where c.assessment_id = ca.id order by c.contested_at desc, c.id desc limit 1) l on true
  where ca.mission_id = p_mission
    and (select public.is_aal2())
    and ca.id in (select public.get_my_client_result_ids())
$$;
revoke all on function public.client_mission_results(uuid) from public, anon;
grant execute on function public.client_mission_results(uuid) to authenticated, service_role;

-- Les demandes de documents s'écrivent par les fonctions du serveur, qui vérifient l'étape et gardent la trace.
drop policy if exists "mer_update_auditor_decision" on public.mission_evidence_requests;
revoke insert, update, delete on public.mission_evidence_requests from anon, authenticated;

-- Ce qui est attendu se décide au cadrage : chef de mission et associé.
drop policy "meo_insert_cabinet" on public.mission_evidence_overrides;
drop policy "meo_update_cabinet" on public.mission_evidence_overrides;
drop policy "meo_delete_cabinet" on public.mission_evidence_overrides;
create policy "meo_insert_leads" on public.mission_evidence_overrides for insert to authenticated
  with check (mission_id in (select public.get_my_lead_mission_ids()) and created_by = (select public.get_my_user_id()));
create policy "meo_update_leads" on public.mission_evidence_overrides for update to authenticated
  using (mission_id in (select public.get_my_lead_mission_ids()))
  with check (mission_id in (select public.get_my_lead_mission_ids()) and created_by = (select public.get_my_user_id()));
create policy "meo_delete_leads" on public.mission_evidence_overrides for delete to authenticated
  using (mission_id in (select public.get_my_lead_mission_ids()));
