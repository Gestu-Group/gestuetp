-- Migration 00410 (UP). Le client peut demander un autre horaire pour un entretien prévu.
-- L'équipe décide : l'entretien n'est jamais modifié par le client. Écritures par request-interview-change
-- et notify-interview (service_role) ; une demande se ferme seule quand l'équipe change l'horaire ou le statut.

create table public.interview_reschedule_requests (
  id uuid primary key default gen_random_uuid(),
  interview_id uuid not null references public.interview_schedules(id) on delete cascade,
  mission_id uuid not null references public.missions(id) on delete cascade,
  message text not null check (char_length(message) between 1 and 1000),
  requested_by uuid references public.users(id) on delete set null,
  -- Copié : l'équipe ne lit pas les profils des contacts du client.
  requested_by_name text,
  created_at timestamptz not null default now(),
  handled_at timestamptz
);
-- Une seule demande ouverte par entretien.
create unique index idx_reschedule_open on public.interview_reschedule_requests (interview_id) where handled_at is null;
create index idx_reschedule_mission on public.interview_reschedule_requests (mission_id);

alter table public.interview_reschedule_requests enable row level security;
revoke all on public.interview_reschedule_requests from anon, authenticated;
grant select on public.interview_reschedule_requests to authenticated;
grant all on public.interview_reschedule_requests to service_role;

create policy "require_aal2" on public.interview_reschedule_requests as restrictive for all to authenticated
  using ((select public.is_aal2())) with check (public.is_aal2());
-- L'équipe de la mission. Le client voit sa demande par client_mission_interviews.
create policy "irr_select_mission_team" on public.interview_reschedule_requests for select to authenticated
  using (not (select public.is_client_role()) and mission_id in (select public.get_my_mission_ids()));

create function public.trg_close_reschedule_requests()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  update public.interview_reschedule_requests set handled_at = now()
  where interview_id = new.id and handled_at is null;
  return null;
end $$;
revoke all on function public.trg_close_reschedule_requests() from public, anon, authenticated;

create trigger trg_interviews_close_reschedule
  after update of scheduled_date, scheduled_time, status on public.interview_schedules
  for each row when (old.scheduled_date is distinct from new.scheduled_date
    or old.scheduled_time is distinct from new.scheduled_time or old.status is distinct from new.status)
  execute function public.trg_close_reschedule_requests();

-- Une demande ne s'ouvre que sur un entretien encore prévu. Le verrou attend un changement d'horaire
-- en cours, pour ne pas laisser une demande ouverte sur un entretien déplacé ou annulé entre-temps.
create function public.trg_check_reschedule_request()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  perform 1 from public.interview_schedules
  where id = new.interview_id and mission_id = new.mission_id and status = 'scheduled' and scheduled_date >= current_date
  for share;
  if not found then
    raise exception 'interview_not_ahead' using errcode = 'check_violation';
  end if;
  return new;
end $$;
revoke all on function public.trg_check_reschedule_request() from public, anon, authenticated;

create trigger trg_reschedule_check
  before insert on public.interview_reschedule_requests
  for each row execute function public.trg_check_reschedule_request();

-- Même lecture qu'avant, avec la date de la demande en cours.
drop function public.client_mission_interviews(uuid);
create function public.client_mission_interviews(p_mission uuid)
returns table (
  id uuid, title text, scheduled_date date, scheduled_time time, duration_minutes integer,
  location text, status text, auditor_name text, topics text[], reschedule_requested_at timestamptz
) language sql stable security definer set search_path to 'public' as $$
  select i.id, i.title, i.scheduled_date, i.scheduled_time, i.duration_minutes, i.location, i.status::text,
    nullif(trim(concat_ws(' ', u.first_name, u.last_name)), ''),
    coalesce((
      select array_agg(t.name order by t.name)
      from public.interview_topics it join public.audit_topics t on t.id = it.topic_id
      where it.interview_id = i.id), '{}'),
    (select r.created_at from public.interview_reschedule_requests r where r.interview_id = i.id and r.handled_at is null)
  from public.interview_schedules i
  left join public.users u on u.id = i.auditor_id
  where i.mission_id = p_mission
    and (select public.is_aal2())
    and p_mission in (select public.get_my_client_mission_ids())
  order by i.scheduled_date, i.scheduled_time
$$;
revoke all on function public.client_mission_interviews(uuid) from public, anon;
grant execute on function public.client_mission_interviews(uuid) to authenticated, service_role;
