-- Migration 00405 : plan d'action, historique des échanges avec le client, date limite de réponse
-- et motif d'un délai. Les écritures passent par les Edge Functions respond-car et verify-car.

alter table public.corrective_action_requests
  add column response_due_date date,
  add column client_delay_reason text check (char_length(client_delay_reason) <= 2000);
comment on column public.corrective_action_requests.response_due_date is
  'Date limite de réponse du client, distincte de deadline (échéance de l''action).';

-- En ajout seul : une réponse remplacée ou une précision demandée reste au dossier.
-- author_name est copié : le client ne lit pas les profils de l'équipe, et inversement.
create table public.corrective_action_events (
  id uuid primary key default gen_random_uuid(),
  action_id uuid not null references public.corrective_action_requests(id) on delete cascade,
  mission_id uuid not null references public.missions(id) on delete cascade,
  kind text not null check (kind in ('responded', 'precision', 'rejected', 'accepted')),
  body text check (char_length(body) <= 2000),
  target_date date,
  delay_reason text check (char_length(delay_reason) <= 2000),
  author_id uuid references public.users(id) on delete set null,
  author_name text,
  -- Ligne reprise des anciennes colonnes, encore présentes sur l'action.
  is_backfill boolean not null default false,
  created_at timestamptz not null default now()
);
create index idx_corrective_action_events_action on public.corrective_action_events (action_id, created_at);
create index idx_corrective_action_events_mission on public.corrective_action_events (mission_id);

alter table public.corrective_action_events enable row level security;
revoke all on public.corrective_action_events from anon, authenticated;
grant select on public.corrective_action_events to authenticated;
grant all on public.corrective_action_events to service_role;

create policy "require_aal2" on public.corrective_action_events as restrictive for all to authenticated
  using ((select public.is_aal2())) with check (public.is_aal2());
create policy "cae_select_team" on public.corrective_action_events for select to authenticated
  using (mission_id in (select public.get_my_mission_ids()));
create policy "cae_select_client" on public.corrective_action_events for select to authenticated
  using ((select public.is_client_role()) and mission_id in (select public.get_my_client_mission_ids()));

-- Reprise de ce qui est daté de façon sûre : la réponse en attente et la dernière décision.
insert into public.corrective_action_events (action_id, mission_id, kind, body, target_date, created_at, is_backfill)
  select id, mission_id, 'responded', left(client_action, 2000), client_target_date, updated_at, true
  from public.corrective_action_requests
  where status = 'client_responded' and client_action is not null and mission_id is not null;
insert into public.corrective_action_events (action_id, mission_id, kind, body, author_id, author_name, created_at, is_backfill)
  select c.id, c.mission_id,
    case c.verification_status when 'accepted' then 'accepted' when 'rejected' then 'rejected' else 'precision' end,
    left(c.verification_comment, 2000), c.verified_by, nullif(trim(concat_ws(' ', u.first_name, u.last_name)), ''), c.verified_at, true
  from public.corrective_action_requests c left join public.users u on u.id = c.verified_by
  where c.verified_at is not null and c.mission_id is not null;

-- Réponse du client et trace, ensemble ou pas du tout. Faux si l'action n'attend plus de réponse.
-- L'Edge Function vérifie les droits.
create function public.respond_to_action(
  p_action uuid, p_user uuid, p_name text, p_text text, p_cause text, p_date date, p_responsible uuid, p_delay text
) returns boolean language plpgsql set search_path to 'public' as $$
declare v_mission uuid;
begin
  update public.corrective_action_requests set
    client_action = p_text, client_root_cause = p_cause, client_target_date = p_date,
    client_responsible_id = p_responsible, client_delay_reason = p_delay,
    status = 'client_responded', verification_status = 'pending'
  where id = p_action and status = 'open' and mission_id is not null
  returning mission_id into v_mission;
  if v_mission is null then return false; end if;
  insert into public.corrective_action_events (action_id, mission_id, kind, body, target_date, delay_reason, author_id, author_name)
    values (p_action, v_mission, 'responded', p_text, p_date, p_delay, p_user, p_name);
  return true;
end $$;

-- Décision de l'équipe et trace. Une action renvoyée au client reçoit une nouvelle date limite.
-- p_seen : version (updated_at) lue par la personne. Faux si le client a renvoyé une autre réponse depuis.
create function public.decide_action(
  p_action uuid, p_user uuid, p_name text, p_decision text, p_comment text, p_response_days integer, p_seen timestamptz
) returns boolean language plpgsql set search_path to 'public' as $$
declare v_mission uuid;
begin
  update public.corrective_action_requests set
    verified_by = p_user, verified_at = now(), verification_comment = p_comment,
    status = case p_decision when 'accepted' then 'verified' else 'open' end,
    verification_status = case p_decision when 'precision' then 'pending' else p_decision end,
    response_due_date = case p_decision when 'accepted' then response_due_date else current_date + p_response_days end
  where id = p_action and status = 'client_responded' and (p_seen is null or updated_at = p_seen)
  returning mission_id into v_mission;
  if v_mission is null then return false; end if;
  insert into public.corrective_action_events (action_id, mission_id, kind, body, author_id, author_name)
    values (p_action, v_mission, p_decision, p_comment, p_user, p_name);
  return true;
end $$;

revoke all on function public.respond_to_action(uuid, uuid, text, text, text, date, uuid, text),
  public.decide_action(uuid, uuid, text, text, text, integer, timestamptz) from public, anon, authenticated;
grant execute on function public.respond_to_action(uuid, uuid, text, text, text, date, uuid, text),
  public.decide_action(uuid, uuid, text, text, text, integer, timestamptz) to service_role;
