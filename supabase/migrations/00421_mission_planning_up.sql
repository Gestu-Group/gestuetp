-- 00421 - Planification : calendrier par domaine, contrôles couverts par un entretien, indépendance de l'équipe.
--
-- Le chef de mission et l'associé fixent le calendrier. L'équipe le lit en entier, le client ne lit que les
-- grandes étapes. Chaque membre déclare un lien éventuel avec l'organisation auditée : seuls lui-même, le chef
-- de mission et l'associé lisent sa réponse, et personne ne décide de son propre cas.

-- 1. Calendrier ----------------------------------------------------------------------------------
create table public.mission_calendar (
  id uuid primary key default gen_random_uuid(),
  mission_id uuid not null references public.missions(id) on delete cascade,
  -- priority : contrôles à examiner en premier ; domain : autres contrôles d'un domaine ; sinon une grande étape.
  slot text not null check (slot in ('priority', 'domain', 'fieldwork', 'internal_review', 'client_review')),
  domain_id uuid references public.domains(id) on delete cascade,
  start_date date not null,
  end_date date not null,
  updated_by uuid references public.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  check (end_date >= start_date),
  check ((slot = 'domain') = (domain_id is not null))
);
comment on table public.mission_calendar is 'Dates prévues d''une mission, par domaine et par grande étape. Écrit par set_mission_dates.';
create unique index mission_calendar_slot_key on public.mission_calendar (mission_id, slot) where domain_id is null;
create unique index mission_calendar_domain_key on public.mission_calendar (mission_id, domain_id) where domain_id is not null;
create index mission_calendar_domain_idx on public.mission_calendar (domain_id);
alter table public.mission_calendar enable row level security;
revoke all on public.mission_calendar from anon, authenticated;
grant select on public.mission_calendar to authenticated;
grant all on public.mission_calendar to service_role;
create policy "require_aal2" on public.mission_calendar as restrictive for all to authenticated
  using ((select public.is_aal2())) with check (public.is_aal2());
create policy "mission_calendar_select_team" on public.mission_calendar for select to authenticated
  using (not (select public.is_client_role()) and mission_id in (select public.get_my_mission_ids()));

-- Fixe ou efface (dates nulles) une seule ligne du calendrier : deux responsables n'écrasent pas leur travail.
create function public.set_mission_dates(p_mission_id uuid, p_slot text, p_domain_id uuid, p_start date, p_end date)
returns text language plpgsql security definer set search_path = '' as $$
declare v_status text; v_framework uuid;
begin
  if not public.is_aal2() then return 'forbidden'; end if;
  select m.status, m.framework_id into v_status, v_framework from public.missions m
    where m.id = p_mission_id and public.get_my_user_id() in (m.lead_auditor_id, m.associate_id) for update;
  if not found then return 'forbidden'; end if;
  if v_status = 'closure' then return 'closed'; end if;
  if (p_start is null) <> (p_end is null) then return 'invalid'; end if;
  if p_domain_id is not null and not exists (select 1 from public.domains d where d.id = p_domain_id and d.framework_id = v_framework) then
    return 'invalid';
  end if;
  delete from public.mission_calendar c where c.mission_id = p_mission_id and c.slot = p_slot and c.domain_id is not distinct from p_domain_id;
  if p_start is not null then
    insert into public.mission_calendar (mission_id, slot, domain_id, start_date, end_date, updated_by)
      values (p_mission_id, p_slot, p_domain_id, p_start, p_end, public.get_my_user_id());
  end if;
  return 'ok';
exception when check_violation or not_null_violation then
  return 'invalid';
end $$;

-- Grandes étapes, lues par le client de la mission une fois le cadrage terminé.
create function public.client_mission_milestones(p_mission uuid)
returns table (slot text, start_date date, end_date date)
language sql stable security definer set search_path = '' as $$
  select c.slot, c.start_date, c.end_date from public.mission_calendar c
  join public.missions m on m.id = c.mission_id
  where c.mission_id = p_mission and c.slot in ('fieldwork', 'internal_review', 'client_review')
    and m.status not in ('initialization', 'scoping')
    and (select public.is_aal2())
    and p_mission in (select public.get_my_client_mission_ids())
  order by c.start_date
$$;

-- 2. Contrôles couverts par un entretien ---------------------------------------------------------
create table public.interview_controls (
  interview_id uuid not null references public.interview_schedules(id) on delete cascade,
  control_id uuid not null references public.controls(id) on delete cascade,
  primary key (interview_id, control_id)
);
comment on table public.interview_controls is 'Contrôles abordés pendant un entretien : ses notes y sont reprises. Écrit par set_interview_controls.';
create index interview_controls_control_idx on public.interview_controls (control_id);
alter table public.interview_controls enable row level security;
revoke all on public.interview_controls from anon, authenticated;
grant select on public.interview_controls to authenticated;
grant all on public.interview_controls to service_role;
create policy "require_aal2" on public.interview_controls as restrictive for all to authenticated
  using ((select public.is_aal2())) with check (public.is_aal2());
create policy "interview_controls_select_team" on public.interview_controls for select to authenticated
  using (not (select public.is_client_role()) and interview_id in (
    select i.id from public.interview_schedules i where i.mission_id in (select public.get_my_mission_ids())));

-- Remplace la liste des contrôles d'un entretien. Les contrôles exclus ou d'un autre référentiel sont refusés.
create function public.set_interview_controls(p_interview_id uuid, p_control_ids uuid[])
returns text language plpgsql security definer set search_path = '' as $$
declare v_mission public.missions; v_ids uuid[];
begin
  if not public.is_aal2() or public.is_client_role() then return 'forbidden'; end if;
  select m.* into v_mission from public.missions m join public.interview_schedules i on i.mission_id = m.id
    where i.id = p_interview_id and m.id in (select public.get_my_mission_ids()) for share of m;
  if not found then return 'forbidden'; end if;
  if v_mission.status = 'closure' then return 'closed'; end if;
  select coalesce(array_agg(distinct x), '{}') into v_ids from unnest(p_control_ids) x where x is not null;
  if exists (select 1 from unnest(v_ids) x where not exists (
      select 1 from public.controls c join public.domains d on d.id = c.domain_id
      where c.id = x and d.framework_id = v_mission.framework_id
        and not exists (select 1 from public.mission_exclusions e where e.mission_id = v_mission.id and e.control_id = x))) then
    return 'invalid';
  end if;
  perform 1 from public.interview_schedules i where i.id = p_interview_id for update;
  delete from public.interview_controls ic where ic.interview_id = p_interview_id and ic.control_id <> all (v_ids);
  insert into public.interview_controls (interview_id, control_id) select p_interview_id, x from unnest(v_ids) x on conflict do nothing;
  return 'ok';
end $$;

-- 3. Indépendance de l'équipe --------------------------------------------------------------------
create table public.mission_independence (
  mission_id uuid not null references public.missions(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  requested_at timestamptz,
  answer text check (answer in ('none', 'link')),
  link_kind text check (link_kind in ('advice', 'employer', 'personal', 'financial')),
  details text check (char_length(details) <= 2000),
  answered_at timestamptz,
  primary key (mission_id, user_id),
  check ((answer is null) = (answered_at is null)),
  check (answer is distinct from 'link' or (link_kind is not null and btrim(coalesce(details, '')) <> '')),
  check (answer is not distinct from 'link' or (link_kind is null and details is null))
);
comment on table public.mission_independence is 'Lien déclaré par un membre avec l''organisation auditée. Écrit par declare_independence.';
create index mission_independence_user_idx on public.mission_independence (user_id);

-- Décisions prises après un lien signalé, conservées avec la déclaration à laquelle elles répondent.
create table public.mission_independence_decisions (
  id uuid primary key default gen_random_uuid(),
  mission_id uuid not null references public.missions(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  link_kind text not null,
  details text not null,
  answered_at timestamptz not null,
  decision text not null check (decision in ('reassign', 'keep', 'remove')),
  reason text check (char_length(reason) <= 2000),
  replacement_id uuid references public.users(id) on delete set null,
  control_ids uuid[] not null default '{}',
  decided_by uuid references public.users(id) on delete set null,
  decided_at timestamptz not null default now(),
  check (decision <> 'keep' or btrim(coalesce(reason, '')) <> '')
);
comment on table public.mission_independence_decisions is 'Suites données à un lien déclaré. Une ligne ne change plus. Écrit par decide_independence.';
create index mission_independence_decisions_mission_idx on public.mission_independence_decisions (mission_id);
create index mission_independence_decisions_user_idx on public.mission_independence_decisions (user_id);

do $$
declare v_table text;
begin
  foreach v_table in array array['mission_independence', 'mission_independence_decisions'] loop
    execute format('alter table public.%I enable row level security', v_table);
    execute format('revoke all on public.%I from anon, authenticated', v_table);
    execute format('grant select on public.%I to authenticated', v_table);
    execute format('grant all on public.%I to service_role', v_table);
    execute format('create policy "require_aal2" on public.%I as restrictive for all to authenticated using ((select public.is_aal2())) with check (public.is_aal2())', v_table);
    execute format('create policy %I on public.%I for select to authenticated using (not (select public.is_client_role()) and (user_id = (select public.get_my_user_id()) or mission_id in (select public.get_my_lead_mission_ids())))',
      v_table || '_select_self_or_leads', v_table);
  end loop;
end $$;

-- Notification dans l'application, selon les préférences de chacun. Réservée aux fonctions de la base.
create function public.notify_mission_people(p_mission_id uuid, p_users uuid[], p_type text, p_title text, p_body text, p_link text)
returns void language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, type, title, body, link, metadata)
    select u.id, p_type, p_title, p_body, p_link, jsonb_build_object('mission_id', p_mission_id)
    from public.users u where u.id = any (p_users) and u.is_active
      and u.id is distinct from public.get_my_user_id()
      and not exists (select 1 from public.notification_preferences p where p.user_id = u.id and p_type = any (p.muted_types))
$$;

-- Réponse d'un membre de l'équipe, modifiable jusqu'à la clôture.
create function public.declare_independence(p_mission_id uuid, p_answer text, p_kind text, p_details text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_me uuid := public.get_my_user_id(); v_mission public.missions; v_name text; v_before text;
begin
  if not public.is_aal2() or p_mission_id not in (select public.get_my_mission_ids()) then return 'forbidden'; end if;
  select m.* into v_mission from public.missions m where m.id = p_mission_id for update;
  if v_mission.status = 'closure' then return 'closed'; end if;
  if p_answer is null then return 'invalid'; end if;
  select i.answer into v_before from public.mission_independence i where i.mission_id = p_mission_id and i.user_id = v_me;
  insert into public.mission_independence as i (mission_id, user_id, answer, link_kind, details, answered_at)
    values (p_mission_id, v_me, p_answer, case when p_answer = 'link' then p_kind end,
      case when p_answer = 'link' then btrim(p_details) end, clock_timestamp())
    on conflict (mission_id, user_id) do update set answer = excluded.answer, link_kind = excluded.link_kind,
      details = excluded.details, answered_at = excluded.answered_at;
  if p_answer = 'link' or v_before = 'link' then
    select btrim(u.first_name || ' ' || u.last_name) into v_name from public.users u where u.id = v_me;
    -- Le détail reste dans la mission : la notification dit seulement qu'une décision est attendue.
    perform public.notify_mission_people(p_mission_id, array[v_mission.lead_auditor_id, v_mission.associate_id], 'mission_assigned',
      case when p_answer = 'link' then 'Lien signalé par un membre de l''équipe' else 'Lien retiré par un membre de l''équipe' end,
      case when p_answer = 'link' then v_name || ' a signalé un lien pour la mission ' || v_mission.name || '. Une décision est attendue.'
        else v_name || ' avait signalé un lien pour la mission ' || v_mission.name || ' et déclare maintenant n''en avoir aucun.' end,
      '/missions/' || p_mission_id || '?tab=planning&sub=equipe');
  end if;
  return 'ok';
exception when check_violation then
  return 'invalid';
end $$;

-- Demande ou relance : une personne, ou toute l'équipe (p_user_id nul). Une relance par jour et par personne au plus.
create function public.request_independence(p_mission_id uuid, p_user_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_mission public.missions; v_waiting uuid[]; v_targets uuid[];
begin
  if not public.is_aal2() then return 'forbidden'; end if;
  select m.* into v_mission from public.missions m
    where m.id = p_mission_id and public.get_my_user_id() in (m.lead_auditor_id, m.associate_id) for update;
  if not found then return 'forbidden'; end if;
  if v_mission.status = 'closure' then return 'closed'; end if;
  select array_agg(distinct mm.user_id) into v_waiting from public.mission_members mm
    join public.users u on u.id = mm.user_id and u.is_active
    left join public.mission_independence i on i.mission_id = mm.mission_id and i.user_id = mm.user_id
    where mm.mission_id = p_mission_id and (p_user_id is null or mm.user_id = p_user_id) and i.answer is null;
  if v_waiting is null then return 'none'; end if;
  select array_agg(x) into v_targets from unnest(v_waiting) x where not exists (
    select 1 from public.mission_independence i where i.mission_id = p_mission_id and i.user_id = x and i.requested_at > now() - interval '1 day');
  if v_targets is null then return 'recent'; end if;
  insert into public.mission_independence (mission_id, user_id, requested_at) select p_mission_id, x, now() from unnest(v_targets) x
    on conflict (mission_id, user_id) do update set requested_at = excluded.requested_at;
  perform public.notify_mission_people(p_mission_id, v_targets, 'invitation', 'Déclarez votre indépendance',
    'Dites si vous avez un lien avec l''organisation auditée pour la mission ' || v_mission.name || '.', '/missions/' || p_mission_id);
  return 'ok';
end $$;

-- Suite donnée à un lien signalé. p_answered_at : réponse lue à l'écran, pour ne pas décider sur une réponse modifiée depuis.
create function public.decide_independence(p_mission_id uuid, p_user_id uuid, p_answered_at timestamptz, p_decision text,
  p_reason text, p_control_ids uuid[], p_replacement_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := public.get_my_user_id();
  v_mission public.missions;
  v_answer public.mission_independence;
  v_ids uuid[] := '{}';
  v_holder uuid;
begin
  if not public.is_aal2() then return 'forbidden'; end if;
  select m.* into v_mission from public.missions m
    where m.id = p_mission_id and v_me in (m.lead_auditor_id, m.associate_id) for update;
  if not found then return 'forbidden'; end if;
  if p_user_id = v_me then return 'own_case'; end if;
  if v_mission.status = 'closure' then return 'closed'; end if;
  select i.* into v_answer from public.mission_independence i where i.mission_id = p_mission_id and i.user_id = p_user_id for update;
  if v_answer.answer is distinct from 'link' or v_answer.answered_at is distinct from p_answered_at then return 'changed'; end if;
  if exists (select 1 from public.mission_independence_decisions d
      where d.mission_id = p_mission_id and d.user_id = p_user_id and d.answered_at = v_answer.answered_at) then
    return 'changed';
  end if;

  if p_decision = 'reassign' then
    if p_replacement_id = p_user_id or p_replacement_id = v_mission.associate_id or not exists (
        select 1 from public.mission_members mm join public.users u on u.id = mm.user_id and u.is_active
        where mm.mission_id = p_mission_id and mm.user_id = p_replacement_id and mm.role in ('auditor', 'lead_auditor')) then
      return 'replacement';
    end if;
    select coalesce(array_agg(distinct x), '{}') into v_ids from unnest(p_control_ids) x;
    v_holder := p_replacement_id;
  elsif p_decision = 'remove' then
    if p_user_id in (v_mission.lead_auditor_id, v_mission.associate_id) then return 'responsible'; end if;
    select coalesce(array_agg(a.control_id), '{}') into v_ids from public.mission_control_assignments a
      where a.mission_id = p_mission_id and a.auditor_id = p_user_id and not exists (
        select 1 from public.control_assessments ca where ca.mission_id = p_mission_id and ca.control_id = a.control_id
          and ca.status not in ('draft', 'rejected'));
    -- Le brouillon change de mains avec le contrôle ; le chef de mission le garde en attendant.
    v_holder := v_mission.lead_auditor_id;
  elsif p_decision is distinct from 'keep' then
    return 'invalid';
  end if;

  if p_decision = 'reassign' then
    -- Un contrôle déjà soumis garde son auteur.
    if cardinality(v_ids) = 0 or exists (select 1 from unnest(v_ids) x where not exists (
        select 1 from public.mission_control_assignments a where a.mission_id = p_mission_id and a.control_id = x and a.auditor_id = p_user_id)
        or exists (select 1 from public.control_assessments ca where ca.mission_id = p_mission_id and ca.control_id = x
          and ca.status not in ('draft', 'rejected'))) then
      return 'controls';
    end if;
    update public.mission_control_assignments a set auditor_id = p_replacement_id where a.mission_id = p_mission_id and a.control_id = any (v_ids);
  elsif p_decision = 'remove' then
    delete from public.mission_control_assignments a where a.mission_id = p_mission_id and a.control_id = any (v_ids);
    delete from public.mission_members mm where mm.mission_id = p_mission_id and mm.user_id = p_user_id;
  end if;
  if v_holder is not null then
    update public.control_assessments ca set auditor_id = v_holder
      where ca.mission_id = p_mission_id and ca.control_id = any (v_ids) and ca.status in ('draft', 'rejected');
  end if;

  insert into public.mission_independence_decisions (mission_id, user_id, link_kind, details, answered_at, decision, reason, replacement_id, control_ids, decided_by)
    values (p_mission_id, p_user_id, v_answer.link_kind, v_answer.details, v_answer.answered_at, p_decision, nullif(btrim(p_reason), ''),
      case when p_decision = 'reassign' then p_replacement_id end, v_ids, v_me);

  perform public.notify_mission_people(p_mission_id, array[p_user_id], 'mission_assigned', 'Décision après votre déclaration',
    case p_decision when 'keep' then 'Vos affectations ne changent pas' when 'remove' then 'Vous ne faites plus partie de l''équipe'
      else 'Une partie de vos contrôles est confiée à une autre personne' end || ' pour la mission ' || v_mission.name || '.',
    case when p_decision <> 'remove' then '/missions/' || p_mission_id end);
  if p_decision = 'reassign' then
    perform public.notify_mission_people(p_mission_id, array[p_replacement_id], 'mission_assigned', 'Nouveaux contrôles',
      'Des contrôles vous sont confiés pour la mission ' || v_mission.name || '.', '/missions/' || p_mission_id);
  end if;
  return 'ok';
exception when check_violation then
  return 'invalid';
end $$;

-- 4. Départ des travaux : les auditeurs sont prévenus --------------------------------------------
create or replace function public.transition_mission_to_fieldwork(p_mission_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare
  v_status text;
  v_framework_id uuid;
  v_name text;
  v_total_controls integer;
  v_assigned_count integer;
begin
  if p_mission_id is null then
    return jsonb_build_object('ok', false, 'error', 'invalid_mission_id');
  end if;
  if not exists (select 1 from public.get_my_mission_ids() mid where mid = p_mission_id)
     or not public.is_mission_lead_or_associate(p_mission_id) then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;

  select status, framework_id, name into v_status, v_framework_id, v_name
  from public.missions where id = p_mission_id for update;
  if v_status is null then
    return jsonb_build_object('ok', false, 'error', 'mission_not_found');
  end if;
  if v_status <> 'planning' then
    return jsonb_build_object('ok', false, 'error', 'invalid_status', 'current_status', v_status);
  end if;

  -- Seul prérequis : chaque contrôle du périmètre (hors exclusions) a un auditeur.
  select count(*), count(mca.control_id) into v_total_controls, v_assigned_count
  from public.controls c
  join public.domains d on d.id = c.domain_id
  left join public.mission_control_assignments mca on mca.mission_id = p_mission_id and mca.control_id = c.id
  where d.framework_id = v_framework_id
    and not exists (select 1 from public.mission_exclusions me where me.mission_id = p_mission_id and me.control_id = c.id);
  if v_assigned_count < v_total_controls then
    return jsonb_build_object('ok', false, 'error', 'blockers_failed', 'missing', jsonb_build_array(jsonb_build_object(
      'key', 'assigned', 'label', 'Tous les contrôles affectés à un auditeur', 'count', v_assigned_count, 'total', v_total_controls)));
  end if;

  update public.missions set status = 'fieldwork', updated_at = now() where id = p_mission_id and status = 'planning';
  perform public.notify_mission_people(p_mission_id,
    array(select distinct a.auditor_id from public.mission_control_assignments a where a.mission_id = p_mission_id),
    'mission_assigned', 'Les travaux commencent', 'Vous pouvez évaluer vos contrôles pour la mission ' || v_name || '.',
    '/missions/' || p_mission_id || '?tab=fieldwork');
  return jsonb_build_object('ok', true);
end;
$function$;

revoke all on function public.set_mission_dates(uuid, text, uuid, date, date), public.client_mission_milestones(uuid),
  public.set_interview_controls(uuid, uuid[]), public.declare_independence(uuid, text, text, text), public.request_independence(uuid, uuid),
  public.decide_independence(uuid, uuid, timestamptz, text, text, uuid[], uuid) from public, anon;
grant execute on function public.set_mission_dates(uuid, text, uuid, date, date), public.client_mission_milestones(uuid),
  public.set_interview_controls(uuid, uuid[]), public.declare_independence(uuid, text, text, text), public.request_independence(uuid, uuid),
  public.decide_independence(uuid, uuid, timestamptz, text, text, uuid[], uuid) to authenticated, service_role;
revoke all on function public.notify_mission_people(uuid, uuid[], text, text, text, text) from public, anon, authenticated;
grant execute on function public.notify_mission_people(uuid, uuid[], text, text, text, text) to service_role;
