-- 00417 - Cadrage : ce qui est audité, exclusions motivées, risques reliés aux contrôles, note partagée.
--
-- Le chef de mission et l'associé décrivent la mission, puis partagent une note de cadrage. Une version
-- partagée ne change plus. L'accord du client porte sur les conditions de l'audit et reste facultatif.
-- Le cadrage se termine par une décision explicite (finish_scoping).

-- 1. Ce qui est audité -------------------------------------------------------------------------
create table public.mission_scope (
  mission_id uuid primary key references public.missions(id) on delete cascade,
  reason text check (reason in ('management_request', 'regulatory', 'certification', 'follow_up')),
  objectives text check (char_length(objectives) <= 5000),
  criteria text check (char_length(criteria) <= 5000),
  entities text[] not null default '{}' check (cardinality(entities) <= 50 and char_length(array_to_string(entities, '')) <= 5000),
  sites text[] not null default '{}' check (cardinality(sites) <= 50 and char_length(array_to_string(sites, '')) <= 5000),
  systems text[] not null default '{}' check (cardinality(systems) <= 50 and char_length(array_to_string(systems, '')) <= 5000),
  period_start date,
  period_end date,
  out_of_scope text check (char_length(out_of_scope) <= 5000),
  -- Textes de la note, relus avant chaque partage.
  commitments text check (char_length(commitments) <= 5000),
  limits text check (char_length(limits) <= 5000),
  updated_by uuid references public.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  check (period_end >= period_start)
);
comment on table public.mission_scope is 'Cadrage d''une mission : raison, objectifs, critères et ce qui est audité. Écrit par save_mission_scope.';
alter table public.mission_scope enable row level security;
revoke all on public.mission_scope from anon, authenticated;
grant select on public.mission_scope to authenticated;
grant all on public.mission_scope to service_role;
create policy "require_aal2" on public.mission_scope as restrictive for all to authenticated
  using ((select public.is_aal2())) with check (public.is_aal2());
create policy "mission_scope_select_team" on public.mission_scope for select to authenticated
  using (mission_id in (select public.get_my_mission_ids()));

-- Listes de la fiche client, proposées au cadrage suivant.
alter table public.engagement_profiles
  add column entities text[] not null default '{}',
  add column sites text[] not null default '{}';

-- Liste sans doublon ni ligne vide, dans l'ordre de saisie.
create function public.clean_text_list(p_list jsonb)
returns text[] language sql immutable set search_path = '' as $$
  select coalesce(array_agg(s.v order by s.o), '{}') from (
    select distinct on (lower(btrim(t.x))) btrim(t.x) as v, t.o
    from jsonb_array_elements_text(case when jsonb_typeof(p_list) = 'array' then p_list else '[]'::jsonb end) with ordinality t(x, o)
    where btrim(t.x) <> '' order by lower(btrim(t.x)), t.o) s
$$;

-- Enregistre la partie « Mission ». p_expected : date de la version lue, pour ne pas écraser le travail d'un collègue.
create function public.save_mission_scope(p_mission_id uuid, p_expected timestamptz, p_scope jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_status text; v_current timestamptz; v_now timestamptz := clock_timestamp();
begin
  if not public.is_aal2() then return jsonb_build_object('status', 'forbidden'); end if;
  select m.status into v_status from public.missions m
    where m.id = p_mission_id and public.get_my_user_id() in (m.lead_auditor_id, m.associate_id) for update;
  if not found then return jsonb_build_object('status', 'forbidden'); end if;
  if v_status = 'closure' then return jsonb_build_object('status', 'closed'); end if;
  select s.updated_at into v_current from public.mission_scope s where s.mission_id = p_mission_id;
  if v_current is distinct from p_expected then return jsonb_build_object('status', 'changed'); end if;
  insert into public.mission_scope as s (mission_id, reason, objectives, criteria, entities, sites, systems,
      period_start, period_end, out_of_scope, updated_by, updated_at)
    values (p_mission_id, nullif(p_scope->>'reason', ''), nullif(btrim(p_scope->>'objectives'), ''), nullif(btrim(p_scope->>'criteria'), ''),
      public.clean_text_list(p_scope->'entities'), public.clean_text_list(p_scope->'sites'), public.clean_text_list(p_scope->'systems'),
      nullif(p_scope->>'period_start', '')::date, nullif(p_scope->>'period_end', '')::date,
      nullif(btrim(p_scope->>'out_of_scope'), ''), public.get_my_user_id(), v_now)
    on conflict (mission_id) do update set reason = excluded.reason, objectives = excluded.objectives, criteria = excluded.criteria,
      entities = excluded.entities, sites = excluded.sites, systems = excluded.systems, period_start = excluded.period_start,
      period_end = excluded.period_end, out_of_scope = excluded.out_of_scope, updated_by = excluded.updated_by, updated_at = excluded.updated_at;
  return jsonb_build_object('status', 'ok', 'updated_at', v_now);
exception when check_violation or invalid_datetime_format or datetime_field_overflow then
  return jsonb_build_object('status', 'invalid');
end $$;

-- Ajoute à la fiche du client les entités, sites et systèmes de la mission. Rien n'y est retiré.
create function public.add_scope_to_client(p_mission_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_engagement uuid;
begin
  if not public.is_aal2() or not coalesce(public.has_cabinet_permission('can_manage_clients'), false) then return 'forbidden'; end if;
  select r.id into v_engagement from public.missions m
    join public.organization_relationships r on r.actor_org_id = m.cabinet_id and r.target_org_id = m.client_id
      and r.nature = 'audit_engagement' and r.status = 'active'
    where m.id = p_mission_id and m.cabinet_id = public.get_my_organization_id()
      and public.get_my_user_id() in (m.lead_auditor_id, m.associate_id)
    limit 1;
  if v_engagement is null then return 'no_sheet'; end if;
  insert into public.engagement_profiles (engagement_id) values (v_engagement) on conflict (engagement_id) do nothing;
  update public.engagement_profiles p set updated_at = now(),
      entities = public.clean_text_list(to_jsonb(p.entities || s.entities)),
      sites = public.clean_text_list(to_jsonb(p.sites || s.sites)),
      it_systems = public.clean_text_list(to_jsonb(p.it_systems || s.systems))
    from public.mission_scope s where s.mission_id = p_mission_id and p.engagement_id = v_engagement;
  return 'ok';
end $$;

-- 2. Exclusions motivées -----------------------------------------------------------------------
alter table public.mission_exclusions
  add column excluded_by uuid references public.users(id) on delete set null,
  add column from_client_answer boolean not null default false;

create function public.guard_mission_exclusion()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_mission uuid; v_control uuid; v_status text; v_framework uuid;
begin
  if tg_op = 'DELETE' then v_mission := old.mission_id; v_control := old.control_id;
  else v_mission := new.mission_id; v_control := new.control_id; end if;
  select m.status, m.framework_id into v_status, v_framework from public.missions m where m.id = v_mission for share;
  -- Suppression de la mission ou du contrôle lui-même : rien à protéger.
  if tg_op = 'DELETE' and (v_status is null or not exists (select 1 from public.controls c where c.id = v_control)) then return old; end if;
  if v_status in ('internal_review', 'client_review', 'closure') then
    raise exception 'Le périmètre ne change plus à cette étape' using errcode = 'P0001', hint = 'scope_frozen';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  new.reason := btrim(new.reason);
  if char_length(new.reason) not between 1 and 1000 then
    raise exception 'Motif d''exclusion obligatoire' using errcode = 'P0001', hint = 'reason_required';
  end if;
  if not exists (select 1 from public.controls c join public.domains d on d.id = c.domain_id
    where c.id = v_control and d.framework_id = v_framework) then
    raise exception 'Contrôle absent du référentiel de la mission' using errcode = 'P0001', hint = 'wrong_control';
  end if;
  if exists (select 1 from public.control_assessments ca
    where ca.mission_id = v_mission and ca.control_id = v_control and ca.status in ('submitted', 'in_review', 'approved')) then
    raise exception 'Contrôle déjà évalué' using errcode = 'P0001', hint = 'already_evaluated';
  end if;
  new.excluded_by := coalesce(public.get_my_user_id(), new.excluded_by);
  return new;
end $$;
create trigger trg_guard_mission_exclusion before insert or delete on public.mission_exclusions
  for each row execute function public.guard_mission_exclusion();

-- Le périmètre se décide par le chef de mission ou l'associé.
revoke all on public.mission_exclusions from anon, authenticated;
grant select, delete on public.mission_exclusions to authenticated;
grant insert (mission_id, control_id, reason, from_client_answer) on public.mission_exclusions to authenticated;
drop policy "me_insert_team" on public.mission_exclusions;
create policy "me_insert_leads" on public.mission_exclusions for insert to authenticated
  with check (mission_id in (select public.get_my_lead_mission_ids()));
drop policy "me_delete_team" on public.mission_exclusions;
create policy "me_delete_leads" on public.mission_exclusions for delete to authenticated
  using (mission_id in (select public.get_my_lead_mission_ids()));

-- 3. Risques reliés aux contrôles à examiner en premier ----------------------------------------
create table public.mission_risk_controls (
  risk_id uuid not null references public.mission_risks(id) on delete cascade,
  control_id uuid not null references public.controls(id) on delete cascade,
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (risk_id, control_id)
);
create index idx_mission_risk_controls_control on public.mission_risk_controls (control_id);
alter table public.mission_risk_controls enable row level security;
revoke all on public.mission_risk_controls from anon, authenticated;
grant select on public.mission_risk_controls to authenticated;
grant all on public.mission_risk_controls to service_role;
create policy "require_aal2" on public.mission_risk_controls as restrictive for all to authenticated
  using ((select public.is_aal2())) with check (public.is_aal2());
-- Visible par qui lit le risque : les règles de mission_risks s'appliquent ici.
create policy "mrc_select_with_risk" on public.mission_risk_controls for select to authenticated
  using (exists (select 1 from public.mission_risks r where r.id = risk_id));

-- Ajoute ou modifie un risque et ses contrôles, d'un seul tenant.
create function public.save_mission_risk(
  p_mission_id uuid, p_risk_id uuid, p_title text, p_level text, p_description text, p_source text, p_control_ids uuid[]
) returns text language plpgsql security definer set search_path = '' as $$
declare v_me uuid := public.get_my_user_id(); v_status text; v_framework uuid; v_risk uuid; v_ids uuid[];
begin
  if not public.is_aal2() then return 'forbidden'; end if;
  select m.status, m.framework_id into v_status, v_framework from public.missions m
    where m.id = p_mission_id and v_me in (m.lead_auditor_id, m.associate_id) for update;
  if not found then return 'forbidden'; end if;
  if v_status = 'closure' then return 'closed'; end if;
  select coalesce(array_agg(distinct x), '{}') into v_ids from unnest(p_control_ids) x;
  if coalesce(char_length(btrim(p_title)), 0) not between 1 and 300 or p_level is null or p_level not in ('critical', 'high', 'medium', 'low')
     or char_length(p_description) > 5000 or char_length(p_source) > 300
     or cardinality(v_ids) <> (select count(*) from public.controls c join public.domains d on d.id = c.domain_id
       where c.id = any(v_ids) and d.framework_id = v_framework
         and not exists (select 1 from public.mission_exclusions e where e.mission_id = p_mission_id and e.control_id = c.id)) then
    return 'invalid';
  end if;
  if p_risk_id is null then
    insert into public.mission_risks (mission_id, title, risk_level, description, source, created_by)
      values (p_mission_id, btrim(p_title), p_level::public.risk_level, nullif(btrim(p_description), ''), nullif(btrim(p_source), ''), v_me)
      returning id into v_risk;
  else
    update public.mission_risks set title = btrim(p_title), risk_level = p_level::public.risk_level,
        description = nullif(btrim(p_description), ''), source = nullif(btrim(p_source), '')
      where id = p_risk_id and mission_id = p_mission_id returning id into v_risk;
    if v_risk is null then return 'gone'; end if;
    -- Le lien vers un contrôle exclu entre-temps est gardé : il revient avec le contrôle.
    delete from public.mission_risk_controls l where l.risk_id = v_risk and l.control_id <> all(v_ids)
      and not exists (select 1 from public.mission_exclusions e where e.mission_id = p_mission_id and e.control_id = l.control_id);
  end if;
  insert into public.mission_risk_controls (risk_id, control_id, created_by)
    select v_risk, x, v_me from unnest(v_ids) x on conflict do nothing;
  return 'ok';
end $$;

revoke all on public.mission_risks from anon, authenticated;
grant select, delete on public.mission_risks to authenticated;
drop policy "mr_insert_team" on public.mission_risks;
drop policy "mr_update_team" on public.mission_risks;
drop policy "mr_delete_team" on public.mission_risks;
create policy "mr_delete_leads" on public.mission_risks for delete to authenticated
  using (mission_id in (select public.get_my_lead_mission_ids())
    and exists (select 1 from public.missions m where m.id = mission_id and m.status <> 'closure'));

-- 4. Note de cadrage ---------------------------------------------------------------------------
create table public.mission_scoping_notes (
  id uuid primary key default gen_random_uuid(),
  mission_id uuid not null references public.missions(id) on delete cascade,
  version integer not null check (version > 0),
  content jsonb not null,
  change_note text check (char_length(change_note) between 1 and 1000),
  shared_by uuid references public.users(id) on delete set null,
  shared_at timestamptz not null default now(),
  approval_requested boolean not null,
  requested_from uuid references public.users(id) on delete set null,
  read_by uuid references public.users(id) on delete set null,
  read_at timestamptz,
  response text check (response in ('agreed', 'correction')),
  response_text text check (char_length(response_text) between 1 and 2000),
  responded_by uuid references public.users(id) on delete set null,
  responded_at timestamptz,
  unique (mission_id, version),
  check (response <> 'correction' or response_text is not null)
);
comment on table public.mission_scoping_notes is 'Versions partagées de la note de cadrage, figées, avec la lecture et la réponse du client.';
alter table public.mission_scoping_notes enable row level security;
revoke all on public.mission_scoping_notes from anon, authenticated;
grant select on public.mission_scoping_notes to authenticated;
grant all on public.mission_scoping_notes to service_role;
create policy "require_aal2" on public.mission_scoping_notes as restrictive for all to authenticated
  using ((select public.is_aal2())) with check (public.is_aal2());
create policy "msn_select_team" on public.mission_scoping_notes for select to authenticated
  using (mission_id in (select public.get_my_mission_ids()));
create policy "msn_select_client" on public.mission_scoping_notes for select to authenticated
  using ((select public.is_client_role()) and mission_id in (select public.get_my_client_mission_ids()));

-- Contenu de la note, lu dans la mission. Ni risques, ni coordonnées : la note est remise au client.
create function public.scoping_note_source(p_mission uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'mission', m.name, 'reference', left(m.id::text, 8), 'cabinet', cab.name, 'client', cli.name,
    'framework', concat_ws(' ', f.name, nullif(f.version, '')),
    'start_date', m.start_date, 'end_date', m.end_date,
    'reason', s.reason, 'objectives', s.objectives, 'criteria', s.criteria,
    'entities', to_jsonb(coalesce(s.entities, '{}')), 'sites', to_jsonb(coalesce(s.sites, '{}')), 'systems', to_jsonb(coalesce(s.systems, '{}')),
    'period_start', s.period_start, 'period_end', s.period_end, 'out_of_scope', s.out_of_scope,
    'commitments', s.commitments, 'limits', s.limits,
    'lead_label', coalesce((select nullif(btrim(v.value), '') from public.organization_vocab v where v.org_id = m.cabinet_id and v.key = 'lead_term'), 'Chef de mission'),
    'associate_label', coalesce((select nullif(btrim(v.value), '') from public.organization_vocab v where v.org_id = m.cabinet_id and v.key = 'associate_term'), 'Associé'),
    'domains', coalesce((select jsonb_agg(jsonb_build_object('code', x.code, 'name', x.name, 'total', x.total, 'included', x.included) order by x.sort_order, x.code)
      from (select d.code, d.name, d.sort_order, count(*) as total, count(*) filter (where e.id is null) as included
        from public.domains d join public.controls c on c.domain_id = d.id and c.is_active
        left join public.mission_exclusions e on e.mission_id = m.id and e.control_id = c.id
        where d.framework_id = m.framework_id and d.is_active group by d.id) x), '[]'::jsonb),
    'exclusions', coalesce((select jsonb_agg(jsonb_build_object('code', c.code, 'name', c.name, 'reason', e.reason) order by d.sort_order, c.sort_order, c.code)
      from public.mission_exclusions e join public.controls c on c.id = e.control_id join public.domains d on d.id = c.domain_id
      where e.mission_id = m.id), '[]'::jsonb),
    'team', coalesce((select jsonb_agg(jsonb_build_object('name', concat_ws(' ', u.first_name, u.last_name), 'job', u.job_title,
        'role', case when u.id = m.lead_auditor_id then 'lead_auditor' when u.id = m.associate_id then 'associate' else 'auditor' end)
        order by u.id is distinct from m.lead_auditor_id, u.id is distinct from m.associate_id, u.last_name)
      from public.users u where u.id in (select mm.user_id from public.mission_members mm where mm.mission_id = m.id)
        or u.id in (m.lead_auditor_id, m.associate_id)), '[]'::jsonb),
    'contacts', coalesce((select jsonb_agg(jsonb_build_object('name', cc.name, 'job', cc.job_title) order by cc.is_primary desc, cc.name)
      from public.client_contacts cc where cc.mission_id = m.id), '[]'::jsonb),
    'template', (select jsonb_build_object('sections', t.sections, 'texts', t.texts) from public.report_templates t
      where t.organization_id = m.cabinet_id and t.document_type = 'scoping_note'
        and (t.client_id = m.client_id or (t.scope = 'cabinet' and t.is_default))
      order by t.scope = 'client' desc limit 1))
  from public.missions m
  join public.organizations cab on cab.id = m.cabinet_id
  join public.organizations cli on cli.id = m.client_id
  join public.frameworks f on f.id = m.framework_id
  left join public.mission_scope s on s.mission_id = m.id
  where m.id = p_mission
$$;

-- Contenu remis : ce que le modèle du cabinet masque n'y figure pas du tout, données comprises.
create function public.scoping_note_content(p_mission uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v jsonb := public.scoping_note_source(p_mission); v_sections jsonb; v_hidden text[]; v_texts jsonb;
begin
  v_sections := v #> '{template,sections}';
  if jsonb_typeof(v_sections) is distinct from 'array' then return v; end if;
  select coalesce(array_agg(x ->> 'key'), '{}') into v_hidden from jsonb_array_elements(v_sections) x where x -> 'visible' is distinct from 'true'::jsonb;
  if cardinality(v_hidden) = 0 then return v; end if;
  select coalesce(jsonb_object_agg(t.key, t.value), '{}'::jsonb) into v_texts
    from jsonb_each(case when jsonb_typeof(v #> '{template,texts}') = 'object' then v #> '{template,texts}' else '{}'::jsonb end) t
    where split_part(t.key, '.', 1) <> all(v_hidden);
  v := v || jsonb_build_object('template', jsonb_build_object('texts', v_texts, 'sections',
    (select coalesce(jsonb_agg(x.s order by x.n), '[]'::jsonb) from jsonb_array_elements(v_sections) with ordinality x(s, n) where x.s -> 'visible' = 'true'::jsonb)));
  if 'preambule' = any(v_hidden) then v := v || '{"reason": null}'; end if;
  if 'objectifs' = any(v_hidden) then v := v || '{"objectives": null, "criteria": null}'; end if;
  if 'perimetre' = any(v_hidden) then
    v := v || '{"entities": [], "sites": [], "systems": [], "period_start": null, "period_end": null, "out_of_scope": null, "domains": [], "exclusions": []}';
  end if;
  if 'equipe' = any(v_hidden) then v := v || '{"team": [], "contacts": []}'; end if;
  if 'planning' = any(v_hidden) then v := v || '{"start_date": null, "end_date": null}'; end if;
  if 'hypotheses' = any(v_hidden) then v := v || '{"commitments": null, "limits": null}'; end if;
  return v;
end $$;

-- Empreinte de ce que l'équipe relit, avec le numéro de la dernière version : un partage part de ce qui a été relu.
create function public.scoping_note_fingerprint(p_mission uuid)
returns text language sql stable security definer set search_path = '' as $$
  select md5((public.scoping_note_source(p_mission) - 'commitments' - 'limits')::text
    || (select coalesce(max(n.version), 0) from public.mission_scoping_notes n where n.mission_id = p_mission)::text)
$$;

-- Aperçu avant partage, avec les textes en cours de relecture.
create function public.preview_scoping_note(p_mission_id uuid, p_commitments text, p_limits text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_aal2() or not public.is_mission_lead_or_associate(p_mission_id) then return null; end if;
  return public.scoping_note_content(p_mission_id)
    || jsonb_build_object('commitments', nullif(btrim(p_commitments), ''), 'limits', nullif(btrim(p_limits), ''), 'fingerprint', public.scoping_note_fingerprint(p_mission_id));
end $$;

-- L'organisation auditée est seulement informée : contrôle d'un régulateur.
create function public.scoping_note_informative(p_mission uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select m.workflow_version = 'controle' or public.org_has_capability(m.cabinet_id, 'supervision')
  from public.missions m where m.id = p_mission
$$;

-- Fige une version. L'Edge Function vérifie l'appelant, puis prévient le client.
-- status : ok, forbidden, closed, incomplete (objectifs ou textes absents), not_approver, invalid,
-- changed (le cadrage a changé depuis la relecture) ou unchanged (rien de nouveau depuis la dernière version).
create function public.share_scoping_note(
  p_mission uuid, p_user uuid, p_commitments text, p_limits text, p_change_note text, p_requested_from uuid, p_expected text
) returns jsonb language plpgsql set search_path = '' as $$
declare v_mission record; v_id uuid; v_version integer; v_approval boolean; v_content jsonb;
begin
  select m.status, m.client_id, m.cabinet_id into v_mission from public.missions m
    where m.id = p_mission and p_user in (m.lead_auditor_id, m.associate_id) for update;
  if not found then return jsonb_build_object('status', 'forbidden'); end if;
  if v_mission.status = 'closure' then return jsonb_build_object('status', 'closed'); end if;
  if nullif(btrim(p_commitments), '') is null or nullif(btrim(p_limits), '') is null
     or not exists (select 1 from public.mission_scope s where s.mission_id = p_mission and s.objectives is not null) then
    return jsonb_build_object('status', 'incomplete');
  end if;
  v_approval := p_requested_from is not null and v_mission.client_id <> v_mission.cabinet_id and not public.scoping_note_informative(p_mission);
  if v_approval and not exists (
    select 1 from public.client_mission_access a
    join public.client_portal_contacts c on c.id = a.contact_id
    join public.users u on u.id = c.user_id
    where a.mission_id = p_mission and a.permission = 'approver' and c.client_org_id = v_mission.client_id
      and u.id = p_requested_from and u.is_active) then
    return jsonb_build_object('status', 'not_approver');
  end if;
  if p_expected is distinct from public.scoping_note_fingerprint(p_mission) then return jsonb_build_object('status', 'changed'); end if;
  update public.mission_scope set commitments = btrim(p_commitments), limits = btrim(p_limits) where mission_id = p_mission;
  select coalesce(max(n.version), 0) + 1 into v_version from public.mission_scoping_notes n where n.mission_id = p_mission;
  v_content := public.scoping_note_content(p_mission);
  if exists (select 1 from public.mission_scoping_notes n where n.mission_id = p_mission and n.version = v_version - 1 and n.content = v_content
      and n.requested_from is not distinct from case when v_approval then p_requested_from end) then
    return jsonb_build_object('status', 'unchanged');
  end if;
  insert into public.mission_scoping_notes (mission_id, version, content, change_note, shared_by, approval_requested, requested_from)
    values (p_mission, v_version, v_content, nullif(btrim(p_change_note), ''), p_user, v_approval,
      case when v_approval then p_requested_from end)
    returning id into v_id;
  return jsonb_build_object('status', 'ok', 'id', v_id, 'version', v_version, 'approval', v_approval);
exception when check_violation then
  return jsonb_build_object('status', 'invalid');
end $$;

-- Première lecture par un contact du client.
create function public.mark_scoping_note_read(p_note_id uuid)
returns void language sql security definer set search_path = '' as $$
  update public.mission_scoping_notes n set read_by = public.get_my_user_id(), read_at = now()
  where n.id = p_note_id and n.read_at is null and public.is_aal2() and public.is_client_role()
    and n.mission_id in (select public.get_my_client_mission_ids())
$$;

-- Réponse d'un approbateur du client sur la dernière version. Renvoie ok, forbidden, replaced, answered, closed ou invalid.
create function public.respond_scoping_note(p_note_id uuid, p_agree boolean, p_text text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_me uuid := public.get_my_user_id(); v_note record; v_mission record; v_text text := nullif(btrim(p_text), ''); v_name text;
begin
  if not public.is_aal2() or not public.is_client_role() then return 'forbidden'; end if;
  select n.mission_id into v_note from public.mission_scoping_notes n where n.id = p_note_id;
  if not found then return 'forbidden'; end if;
  -- La mission d'abord : share_scoping_note prend le même verrou.
  select m.id, m.name, m.status, m.client_id, m.lead_auditor_id, m.associate_id into v_mission
    from public.missions m where m.id = v_note.mission_id for update;
  if not exists (
    select 1 from public.client_mission_access a join public.client_portal_contacts c on c.id = a.contact_id
    where a.mission_id = v_mission.id and a.permission = 'approver' and c.user_id = v_me and c.client_org_id = v_mission.client_id) then
    return 'forbidden';
  end if;
  if v_mission.status = 'closure' then return 'closed'; end if;
  if p_agree is null or (not p_agree and v_text is null) or char_length(v_text) > 2000 then return 'invalid'; end if;
  select n.version, n.approval_requested, n.response, n.version = (select max(x.version) from public.mission_scoping_notes x where x.mission_id = n.mission_id) as latest
    into v_note from public.mission_scoping_notes n where n.id = p_note_id for update;
  if not v_note.latest then return 'replaced'; end if;
  if not v_note.approval_requested then return 'forbidden'; end if;
  if v_note.response is not null then return 'answered'; end if;
  update public.mission_scoping_notes set response = case when p_agree then 'agreed' else 'correction' end,
      response_text = v_text, responded_by = v_me, responded_at = now(),
      read_by = coalesce(read_by, v_me), read_at = coalesce(read_at, now())
    where id = p_note_id;
  select concat_ws(' ', u.first_name, u.last_name) into v_name from public.users u where u.id = v_me;
  insert into public.notifications (user_id, type, title, body, link, metadata)
    select u.id, 'client_response', case when p_agree then 'Accord sur la note de cadrage' else 'Point à corriger dans la note de cadrage' end,
      v_name || case when p_agree then ' est d''accord avec les conditions de la mission ' else ' a répondu sur la mission ' end || v_mission.name || '.',
      '/missions/' || v_mission.id || '?tab=scoping&sub=note', jsonb_build_object('mission_id', v_mission.id)
    from public.users u where u.id in (v_mission.lead_auditor_id, v_mission.associate_id) and u.is_active
      and not exists (select 1 from public.notification_preferences p where p.user_id = u.id and 'client_response' = any(p.muted_types));
  return 'ok';
end $$;

-- 5. Fin du cadrage ----------------------------------------------------------------------------
-- Décidée par le chef de mission ou l'associé. Renvoie ok, forbidden, step ou empty (aucun contrôle retenu).
create function public.finish_scoping(p_mission_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_status text; v_framework uuid;
begin
  if not public.is_aal2() then return 'forbidden'; end if;
  select m.status, m.framework_id into v_status, v_framework from public.missions m
    where m.id = p_mission_id and public.get_my_user_id() in (m.lead_auditor_id, m.associate_id) for update;
  if not found then return 'forbidden'; end if;
  if v_status not in ('initialization', 'scoping') then return 'step'; end if;
  if not exists (select 1 from public.controls c join public.domains d on d.id = c.domain_id
    where d.framework_id = v_framework and c.is_active and d.is_active
      and not exists (select 1 from public.mission_exclusions e where e.mission_id = p_mission_id and e.control_id = c.id)) then
    return 'empty';
  end if;
  update public.missions set status = 'planning' where id = p_mission_id;
  return 'ok';
end $$;

-- Le navigateur ne fait plus avancer lui-même une mission hors du cadrage.
create or replace function public.guard_missions_client_writes()
returns trigger language plpgsql set search_path to 'public' as $function$
declare
  -- updated_at et closed_at sont posées par d'autres triggers, jamais par l'appelant.
  v_open constant text[] := array['status', 'audit_conclusion', 'audit_conclusion_comment', 'updated_at', 'closed_at'];
  v_manager boolean;
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    raise exception 'Création de mission réservée au serveur' using errcode = '42501';
  end if;

  if (to_jsonb(new) - v_open) is distinct from (to_jsonb(old) - v_open) then
    raise exception 'Modification de mission réservée au serveur' using errcode = '42501';
  end if;

  v_manager := coalesce(public.get_my_user_id() in (old.lead_auditor_id, old.associate_id), false);

  if new.status is distinct from old.status then
    if old.status = 'fieldwork' and new.status = 'internal_review' then
      if not v_manager then
        raise exception 'Passage en revue réservé au chef de mission et à l''associé' using errcode = '42501';
      end if;
    else
      raise exception 'Changement de statut réservé au serveur' using errcode = '42501';
    end if;
  end if;

  if new.audit_conclusion is distinct from old.audit_conclusion
     or new.audit_conclusion_comment is distinct from old.audit_conclusion_comment then
    if not v_manager then
      raise exception 'Conclusion réservée au chef de mission et à l''associé' using errcode = '42501';
    end if;
    -- Une mission clôturée sans conclusion peut être complétée une fois, puis tout est figé.
    if old.status = 'closure' and old.audit_conclusion is not null then
      raise exception 'Conclusion figée depuis la clôture' using errcode = '42501';
    end if;
  end if;

  return new;
end;
$function$;

revoke all on function public.save_mission_scope(uuid, timestamptz, jsonb), public.add_scope_to_client(uuid),
  public.save_mission_risk(uuid, uuid, text, text, text, text, uuid[]), public.preview_scoping_note(uuid, text, text),
  public.mark_scoping_note_read(uuid), public.respond_scoping_note(uuid, boolean, text), public.finish_scoping(uuid) from public, anon;
grant execute on function public.save_mission_scope(uuid, timestamptz, jsonb), public.add_scope_to_client(uuid),
  public.save_mission_risk(uuid, uuid, text, text, text, text, uuid[]), public.preview_scoping_note(uuid, text, text),
  public.mark_scoping_note_read(uuid), public.respond_scoping_note(uuid, boolean, text), public.finish_scoping(uuid) to authenticated, service_role;
revoke all on function public.scoping_note_source(uuid), public.scoping_note_fingerprint(uuid), public.scoping_note_content(uuid), public.scoping_note_informative(uuid), public.clean_text_list(jsonb),
  public.guard_mission_exclusion(), public.share_scoping_note(uuid, uuid, text, text, text, uuid, text) from public, anon, authenticated;
grant execute on function public.scoping_note_content(uuid), public.scoping_note_fingerprint(uuid), public.scoping_note_informative(uuid), public.clean_text_list(jsonb),
  public.share_scoping_note(uuid, uuid, text, text, text, uuid, text) to service_role;
