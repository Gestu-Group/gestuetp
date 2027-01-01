-- 00426 - Plan d'action : préparé en brouillon, relu, puis envoyé. Suivi avec le client, ou simplement remis.
--
-- Le brouillon vit dans ses propres tables, lues par l'équipe seule : rien ne paraît dans les actions
-- correctives, donc chez le client et dans les tableaux de bord, avant l'envoi.
-- Une action remise sans suivi porte le statut « delivered » : aucune réponse, preuve ni retard possible.

-- 1. Actions envoyées --------------------------------------------------------------------------
alter table public.corrective_action_requests drop constraint chk_car_status;
alter table public.corrective_action_requests add constraint chk_car_status
  check (status in ('open', 'client_responded', 'in_progress', 'proof_submitted', 'verified', 'closed', 'delivered'));
-- Origine d'une action, comme dans 00353 : sans effet là où cette migration est déjà passée.
alter table public.corrective_action_requests
  add column if not exists source text not null default 'mission' check (source in ('mission', 'manual'));
alter table public.corrective_action_requests
  add column title text check (char_length(title) between 1 and 300),
  add column covered_findings jsonb not null default '[]',
  add column last_reminder_at timestamptz;
comment on column public.corrective_action_requests.title is 'Ce que le client doit faire. Null pour les actions créées avant la migration 00426.';
comment on column public.corrective_action_requests.covered_findings is
  'Écarts couverts, copiés à l''envoi : [{ control_code, control_name, classification, description, risk, recommendation }].';

-- 2. Plan d'une mission ------------------------------------------------------------------------
create table public.mission_action_plans (
  mission_id uuid primary key references public.missions(id) on delete cascade,
  follow_up boolean not null default true,
  reminders boolean not null default true,
  -- Actions proposées à partir des écarts : distingue un plan vide d'un plan pas encore ouvert.
  prepared_at timestamptz,
  sent_at timestamptz,
  sent_by uuid references public.users(id) on delete set null,
  -- Copié : le client ne lit pas les profils de l'équipe.
  sent_by_name text,
  -- Suivi ouvert après une simple remise.
  follow_up_opened_at timestamptz,
  -- Change avec chaque modification du brouillon : l'envoi part de ce qui a été relu.
  updated_at timestamptz not null default now()
);
comment on table public.mission_action_plans is 'Suivi ou simple remise du plan d''action, et son envoi. Sans ligne : plan suivi, pas encore préparé.';

-- Une action en préparation. « optional » : point d'attention proposé, pas encore retenu.
create table public.action_plan_items (
  id uuid primary key default gen_random_uuid(),
  mission_id uuid not null references public.missions(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 300),
  deadline date,
  state text not null check (state in ('kept', 'optional', 'removed')),
  removal_reason text check (removal_reason in ('already_fixed', 'risk_accepted', 'other_plan', 'other')),
  removal_note text check (char_length(removal_note) <= 1000),
  decided_by uuid references public.users(id) on delete set null,
  -- Action créée à l'envoi.
  action_id uuid references public.corrective_action_requests(id) on delete set null,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  check ((state = 'removed') = (removal_reason is not null)),
  check (removal_reason is distinct from 'other' or coalesce(btrim(removal_note), '') <> '')
);
create index idx_action_plan_items_mission on public.action_plan_items (mission_id);

-- Un écart appartient à une seule action.
create table public.action_plan_item_findings (
  finding_id uuid primary key references public.assessment_findings(id) on delete cascade,
  item_id uuid not null references public.action_plan_items(id) on delete cascade
);
create index idx_action_plan_item_findings_item on public.action_plan_item_findings (item_id);

do $$
declare t text;
begin
  foreach t in array array['mission_action_plans', 'action_plan_items', 'action_plan_item_findings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('create policy "require_aal2" on public.%I as restrictive for all to authenticated using ((select public.is_aal2())) with check (public.is_aal2())', t);
  end loop;
end $$;
create policy "map_select_team" on public.mission_action_plans for select to authenticated
  using (mission_id in (select public.get_my_mission_ids()));
create policy "map_select_client" on public.mission_action_plans for select to authenticated
  using (sent_at is not null and (select public.is_client_role()) and mission_id in (select public.get_my_client_mission_ids()));
create policy "api_select_team" on public.action_plan_items for select to authenticated
  using (mission_id in (select public.get_my_mission_ids()));
-- Visible par qui lit l'action : les règles de action_plan_items s'appliquent ici.
create policy "apif_select_with_item" on public.action_plan_item_findings for select to authenticated
  using (exists (select 1 from public.action_plan_items i where i.id = item_id));

-- Plans déjà envoyés : suivis, à la date de leur première action.
insert into public.mission_action_plans (mission_id, sent_at, sent_by, sent_by_name)
  select distinct on (c.mission_id) c.mission_id, c.created_at, c.created_by, nullif(btrim(concat_ws(' ', u.first_name, u.last_name)), '')
  from public.corrective_action_requests c left join public.users u on u.id = c.created_by
  where c.source = 'mission' and c.mission_id is not null
  order by c.mission_id, c.created_at;

-- 3. Préparer ----------------------------------------------------------------------------------
-- Chef de mission ou associé, mission clôturée, plan pas encore envoyé. Prend le verrou de la mission.
create function public.action_plan_refusal(p_mission uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_status text;
begin
  if not public.is_aal2() then return 'forbidden'; end if;
  select m.status into v_status from public.missions m
    where m.id = p_mission and public.get_my_user_id() in (m.lead_auditor_id, m.associate_id) for update;
  if not found then return 'forbidden'; end if;
  if exists (select 1 from public.mission_action_plans p where p.mission_id = p_mission and p.sent_at is not null) then return 'sent'; end if;
  if v_status <> 'closure' then return 'step'; end if;
  return null;
end $$;

-- Ce qu'il faut faire, proposé d'après l'écart : première phrase de la recommandation, sinon le contrôle.
create function public.action_plan_title(p_finding uuid)
returns text language sql stable security definer set search_path = '' as $$
  select left(coalesce(
      nullif(rtrim(btrim(coalesce(substring(x.line from '^(.+?[.!?])(?:\s|$)'), x.line)), '. '), ''),
      'Corriger l''écart : ' || x.control), 300)
  from (select split_part(btrim(coalesce(f.recommendation, '')), E'\n', 1) as line, c.name as control
    from public.assessment_findings f join public.control_assessments a on a.id = f.assessment_id join public.controls c on c.id = a.control_id
    where f.id = p_finding) x
$$;

create function public.add_action_plan_item(p_mission uuid, p_findings uuid[])
returns void language plpgsql security definer set search_path = '' as $$
declare v_item uuid;
begin
  insert into public.action_plan_items (mission_id, title, deadline, state)
    select p_mission, public.action_plan_title((array_agg(f.id order by f.is_systemic_origin desc, f.ord, f.id))[1]),
      min(f.proposed_deadline) filter (where f.proposed_deadline > current_date),
      case when bool_and(f.classification = 'observation') then 'optional' else 'kept' end
    from public.assessment_findings f where f.id = any(p_findings)
    returning id into v_item;
  insert into public.action_plan_item_findings (finding_id, item_id) select x, v_item from unnest(p_findings) x;
end $$;

-- Une action par écart ; un écart commun à plusieurs contrôles n'en donne qu'une. Rejouable sans doublon.
create function public.prepare_action_plan(p_mission_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_refusal text := public.action_plan_refusal(p_mission_id); v_group record;
begin
  if v_refusal is not null then return v_refusal; end if;
  insert into public.mission_action_plans as p (mission_id, prepared_at) values (p_mission_id, now())
    on conflict (mission_id) do update set prepared_at = coalesce(p.prepared_at, now());
  for v_group in
    select array_agg(f.id) as ids
    from public.assessment_findings f
    join public.control_assessments a on a.id = f.assessment_id
    join public.controls c on c.id = a.control_id join public.domains d on d.id = c.domain_id
    where a.mission_id = p_mission_id and f.classification in ('major_nc', 'minor_nc', 'observation')
      and not exists (select 1 from public.mission_exclusions e where e.mission_id = p_mission_id and e.control_id = a.control_id)
      and not exists (select 1 from public.action_plan_item_findings l where l.finding_id = f.id)
    group by coalesce(f.systemic_group_id, f.id)
    order by min(d.sort_order), min(c.sort_order), min(c.code), min(f.ord)
  loop
    perform public.add_action_plan_item(p_mission_id, v_group.ids);
  end loop;
  return 'ok';
end $$;

create function public.touch_action_plan(p_mission uuid)
returns void language sql security definer set search_path = '' as $$
  update public.mission_action_plans set updated_at = clock_timestamp() where mission_id = p_mission
$$;

-- Texte, échéance et écarts couverts. Un écart retiré retrouve sa propre action ; une action vidée disparaît.
-- Renvoie ok, forbidden, step, sent, gone, changed (modifiée par un collègue), past ou invalid.
create function public.save_action_plan_item(p_item_id uuid, p_expected timestamptz, p_title text, p_deadline date, p_finding_ids uuid[])
returns text language plpgsql security definer set search_path = '' as $$
declare v_mission uuid; v_refusal text; v_updated timestamptz; v_ids uuid[]; v_freed uuid;
begin
  select i.mission_id into v_mission from public.action_plan_items i where i.id = p_item_id;
  if not found then return 'gone'; end if;
  v_refusal := public.action_plan_refusal(v_mission);
  if v_refusal is not null then return v_refusal; end if;
  select i.updated_at into v_updated from public.action_plan_items i where i.id = p_item_id;
  if not found then return 'gone'; end if;
  if v_updated is distinct from p_expected then return 'changed'; end if;
  if p_deadline < current_date then return 'past'; end if;
  select coalesce(array_agg(distinct x), '{}') into v_ids from unnest(p_finding_ids) x;
  if coalesce(char_length(btrim(p_title)), 0) not between 1 and 300 or cardinality(v_ids) = 0
     or cardinality(v_ids) <> (select count(*) from public.action_plan_item_findings l join public.action_plan_items i on i.id = l.item_id
       where l.finding_id = any(v_ids) and i.mission_id = v_mission) then
    return 'invalid';
  end if;
  for v_freed in delete from public.action_plan_item_findings l where l.item_id = p_item_id and l.finding_id <> all(v_ids) returning l.finding_id loop
    perform public.add_action_plan_item(v_mission, array[v_freed]);
  end loop;
  -- Une action qui perd un écart a changé : un collègue qui l'a ouverte en est averti.
  update public.action_plan_items i set updated_at = clock_timestamp() where i.id <> p_item_id
    and exists (select 1 from public.action_plan_item_findings l where l.item_id = i.id and l.finding_id = any(v_ids));
  update public.action_plan_item_findings set item_id = p_item_id where finding_id = any(v_ids) and item_id <> p_item_id;
  delete from public.action_plan_items i where i.mission_id = v_mission and i.id <> p_item_id
    and not exists (select 1 from public.action_plan_item_findings l where l.item_id = i.id);
  update public.action_plan_items set title = btrim(p_title), deadline = p_deadline, state = 'kept', removal_reason = null, removal_note = null,
    decided_by = public.get_my_user_id(), updated_at = clock_timestamp() where id = p_item_id;
  perform public.touch_action_plan(v_mission);
  return 'ok';
end $$;

-- Retenir, mettre de côté (point d'attention) ou retirer avec un motif. Mêmes réponses que ci-dessus.
create function public.decide_action_plan_item(p_item_id uuid, p_expected timestamptz, p_state text, p_reason text, p_note text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_mission uuid; v_refusal text; v_updated timestamptz;
begin
  select i.mission_id into v_mission from public.action_plan_items i where i.id = p_item_id;
  if not found then return 'gone'; end if;
  v_refusal := public.action_plan_refusal(v_mission);
  if v_refusal is not null then return v_refusal; end if;
  select i.updated_at into v_updated from public.action_plan_items i where i.id = p_item_id;
  if not found then return 'gone'; end if;
  if v_updated is distinct from p_expected then return 'changed'; end if;
  -- Un écart ne se met pas de côté sans motif : seuls les points d'attention le peuvent.
  if p_state = 'optional' and exists (select 1 from public.action_plan_item_findings l join public.assessment_findings f on f.id = l.finding_id
    where l.item_id = p_item_id and f.classification <> 'observation') then
    return 'invalid';
  end if;
  update public.action_plan_items set state = p_state,
      removal_reason = case when p_state = 'removed' then p_reason end,
      removal_note = case when p_state = 'removed' then nullif(btrim(p_note), '') end,
      decided_by = public.get_my_user_id(), updated_at = clock_timestamp()
    where id = p_item_id;
  perform public.touch_action_plan(v_mission);
  return 'ok';
exception when check_violation or not_null_violation then
  return 'invalid';
end $$;

-- 4. Suivre ou remettre ------------------------------------------------------------------------
-- Le contrôle d'un régulateur est toujours suivi.
create function public.mission_follow_up(p_mission uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.scoping_note_informative(p_mission)
    or coalesce((select p.follow_up from public.mission_action_plans p where p.mission_id = p_mission), true)
$$;

-- Choix fait au cadrage, modifiable jusqu'à l'envoi ; les rappels restent modifiables ensuite.
-- Renvoie ok, forbidden, sent ou always (régulateur).
create function public.set_action_plan_options(p_mission_id uuid, p_follow_up boolean, p_reminders boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare v_refusal text := public.action_plan_refusal(p_mission_id);
begin
  if v_refusal = 'forbidden' then return v_refusal; end if;
  if p_follow_up is not null then
    if v_refusal = 'sent' then return 'sent'; end if;
    if not p_follow_up and public.scoping_note_informative(p_mission_id) then return 'always'; end if;
  end if;
  insert into public.mission_action_plans as p (mission_id, follow_up, reminders)
    values (p_mission_id, coalesce(p_follow_up, true), coalesce(p_reminders, true))
    on conflict (mission_id) do update set follow_up = coalesce(p_follow_up, p.follow_up), reminders = coalesce(p_reminders, p.reminders), updated_at = clock_timestamp();
  return 'ok';
end $$;

-- 5. Envoyer -----------------------------------------------------------------------------------
-- Crée les actions du client. L'Edge Function vérifie l'appelant, puis prévient le client.
-- p_seen : version du brouillon relue. status : ok, forbidden, step, sent, changed, past, empty.
create function public.send_action_plan(p_mission uuid, p_user uuid, p_name text, p_response_days integer, p_seen timestamptz)
returns jsonb language plpgsql set search_path = '' as $$
declare v_status text; v_plan record; v_follow boolean; v_item record; v_action uuid; v_count integer := 0; v_major integer := 0;
begin
  select m.status into v_status from public.missions m where m.id = p_mission and p_user in (m.lead_auditor_id, m.associate_id) for update;
  if not found then return jsonb_build_object('status', 'forbidden'); end if;
  select p.sent_at, p.updated_at into v_plan from public.mission_action_plans p where p.mission_id = p_mission;
  if v_plan.sent_at is not null then return jsonb_build_object('status', 'sent'); end if;
  if v_status <> 'closure' then return jsonb_build_object('status', 'step'); end if;
  if v_plan.updated_at is null or v_plan.updated_at is distinct from p_seen then return jsonb_build_object('status', 'changed'); end if;
  if exists (select 1 from public.action_plan_items i where i.mission_id = p_mission and i.state = 'kept' and i.deadline < current_date) then
    return jsonb_build_object('status', 'past');
  end if;
  v_follow := public.mission_follow_up(p_mission);

  for v_item in
    select i.id, i.title, i.deadline, x.* from public.action_plan_items i
    join lateral (
      select (array_agg(f.id order by s.rank, f.is_systemic_origin desc, c.code))[1] as finding_id,
        (array_agg(f.assessment_id order by s.rank, f.is_systemic_origin desc, c.code))[1] as assessment_id,
        (array_agg(f.classification order by s.rank))[1] as classification, min(s.rank) as rank,
        (array_agg(c.code order by s.rank, f.is_systemic_origin desc, c.code))[1] as control_code,
        (array_agg(c.name order by s.rank, f.is_systemic_origin desc, c.code))[1] as control_name,
        string_agg(distinct coalesce(nullif(btrim(f.description), ''), 'Constat à préciser.'), E'\n\n') as description,
        jsonb_agg(jsonb_build_object('control_code', c.code, 'control_name', c.name, 'classification', f.classification,
          'description', f.description, 'risk', f.risk, 'recommendation', f.recommendation) order by s.rank, f.is_systemic_origin desc, c.code) as covered
      from public.action_plan_item_findings l
      join public.assessment_findings f on f.id = l.finding_id
      cross join lateral (select case f.classification when 'major_nc' then 1 when 'minor_nc' then 2 else 3 end as rank) s
      join public.control_assessments a on a.id = f.assessment_id join public.controls c on c.id = a.control_id
      where l.item_id = i.id) x on x.finding_id is not null
    where i.mission_id = p_mission and i.state = 'kept'
    order by x.rank, i.created_at, i.id
  loop
    v_count := v_count + 1;
    if v_item.rank = 1 then v_major := v_major + 1; end if;
    insert into public.corrective_action_requests (mission_id, assessment_id, finding_id, code, finding_classification, control_code, control_name,
        title, description, covered_findings, normative_reference, deadline, response_due_date, status, verification_status, created_by)
      values (p_mission, v_item.assessment_id, v_item.finding_id, 'CAR-' || lpad(v_count::text, 3, '0'), v_item.classification, v_item.control_code, v_item.control_name,
        v_item.title, v_item.description, v_item.covered, v_item.control_code || ' (' || v_item.control_name || ')',
        coalesce(v_item.deadline, current_date + case v_item.rank when 1 then 30 else 90 end),
        -- Une réponse n'est jamais attendue après l'échéance de l'action.
        case when v_follow then least(current_date + p_response_days, coalesce(v_item.deadline, current_date + case v_item.rank when 1 then 30 else 90 end)) end, case when v_follow then 'open' else 'delivered' end, 'pending', p_user)
      returning id into v_action;
    update public.action_plan_items set action_id = v_action where id = v_item.id;
  end loop;
  if v_count = 0 then return jsonb_build_object('status', 'empty'); end if;
  update public.mission_action_plans set sent_at = now(), sent_by = p_user, sent_by_name = p_name, follow_up = v_follow, updated_at = clock_timestamp()
    where mission_id = p_mission;
  return jsonb_build_object('status', 'ok', 'count', v_count, 'major', v_major, 'follow_up', v_follow);
end $$;

-- Ouvre le suivi d'un plan simplement remis. Une échéance trop proche laisse au moins le temps de répondre.
create function public.open_action_plan_follow_up(p_mission uuid, p_user uuid, p_response_days integer)
returns integer language plpgsql set search_path = '' as $$
declare v_count integer;
begin
  perform 1 from public.missions m where m.id = p_mission and p_user in (m.lead_auditor_id, m.associate_id) for update;
  if not found then return null; end if;
  update public.mission_action_plans set follow_up = true, follow_up_opened_at = now(), updated_at = clock_timestamp()
    where mission_id = p_mission and sent_at is not null and not follow_up;
  if not found then return 0; end if;
  update public.corrective_action_requests set status = 'open', response_due_date = current_date + p_response_days,
      deadline = greatest(deadline, current_date + p_response_days)
    where mission_id = p_mission and status = 'delivered';
  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- L'écran n'annonce des rappels que si la tâche planifiée existe.
create function public.action_reminders_active()
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare v boolean;
begin
  if to_regclass('cron.job') is null then return false; end if;
  execute 'select exists (select 1 from cron.job where active and command like ''%evidence-reminders%'')' into v;
  return v;
end $$;

-- 6. Textes qui dépendent du plan --------------------------------------------------------------
do $$
declare v_def text; v_new text;
begin
  v_def := pg_get_functiondef('public.scoping_note_source(uuid)'::regprocedure);
  v_new := replace(v_def, '''commitments'', s.commitments', '''follow_up'', public.mission_follow_up(m.id), ''commitments'', s.commitments');
  if v_new = v_def then raise exception 'scoping_note_source : texte attendu introuvable.'; end if;
  execute v_new;
  -- Une preuve insuffisante peut aussi mener à terminer l'action sans preuve, avec un motif.
  v_def := pg_get_functiondef('public.decide_action(uuid, uuid, text, text, text, integer, timestamptz)'::regprocedure);
  v_new := replace(v_def, '''{open,client_responded,in_progress}''', '''{open,client_responded,in_progress,proof_submitted}''');
  if v_new = v_def then raise exception 'decide_action : texte attendu introuvable.'; end if;
  execute v_new;
  -- Rapport national : une action remise sans suivi n'est ni ouverte ni en retard.
  if to_regprocedure('public.get_national_regul_summary(date, date)') is not null then
    v_def := pg_get_functiondef('public.get_national_regul_summary(date, date)'::regprocedure);
    v_new := replace(v_def, 'and c.created_at::date between', 'and c.status <> ''delivered'' and c.created_at::date between');
    if v_new = v_def then raise exception 'get_national_regul_summary : condition attendue introuvable.'; end if;
    execute v_new;
  end if;
end $$;

-- 7. Droits ------------------------------------------------------------------------------------
revoke all on function public.action_plan_refusal(uuid), public.action_plan_title(uuid), public.add_action_plan_item(uuid, uuid[]), public.touch_action_plan(uuid),
  public.mission_follow_up(uuid), public.send_action_plan(uuid, uuid, text, integer, timestamptz), public.open_action_plan_follow_up(uuid, uuid, integer),
  public.prepare_action_plan(uuid), public.save_action_plan_item(uuid, timestamptz, text, date, uuid[]), public.decide_action_plan_item(uuid, timestamptz, text, text, text),
  public.set_action_plan_options(uuid, boolean, boolean), public.action_reminders_active() from public, anon, authenticated;
grant execute on function public.prepare_action_plan(uuid), public.save_action_plan_item(uuid, timestamptz, text, date, uuid[]),
  public.decide_action_plan_item(uuid, timestamptz, text, text, text), public.set_action_plan_options(uuid, boolean, boolean), public.action_reminders_active() to authenticated;
grant execute on function public.mission_follow_up(uuid), public.send_action_plan(uuid, uuid, text, integer, timestamptz),
  public.open_action_plan_follow_up(uuid, uuid, integer) to service_role;
