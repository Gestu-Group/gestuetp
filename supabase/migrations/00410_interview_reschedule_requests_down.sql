-- Migration 00410 (DOWN). Les demandes d'un autre horaire sont perdues.
drop trigger if exists trg_interviews_close_reschedule on public.interview_schedules;
drop function public.client_mission_interviews(uuid);
create function public.client_mission_interviews(p_mission uuid)
returns table (
  id uuid, title text, scheduled_date date, scheduled_time time, duration_minutes integer,
  location text, status text, auditor_name text, topics text[]
) language sql stable security definer set search_path to 'public' as $$
  select i.id, i.title, i.scheduled_date, i.scheduled_time, i.duration_minutes, i.location, i.status::text,
    nullif(trim(concat_ws(' ', u.first_name, u.last_name)), ''),
    coalesce((
      select array_agg(t.name order by t.name)
      from public.interview_topics it join public.audit_topics t on t.id = it.topic_id
      where it.interview_id = i.id), '{}')
  from public.interview_schedules i
  left join public.users u on u.id = i.auditor_id
  where i.mission_id = p_mission
    and (select public.is_aal2())
    and p_mission in (select public.get_my_client_mission_ids())
  order by i.scheduled_date, i.scheduled_time
$$;
revoke all on function public.client_mission_interviews(uuid) from public, anon;
grant execute on function public.client_mission_interviews(uuid) to authenticated, service_role;

drop function if exists public.trg_close_reschedule_requests();
drop table if exists public.interview_reschedule_requests;
drop function if exists public.trg_check_reschedule_request();
