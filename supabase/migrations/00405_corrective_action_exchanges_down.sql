-- Migration 00405 (DOWN). Remettre d'abord les anciennes Edge Functions, puis 00406 (DOWN).
-- S'arrête si des échanges existent : ils font partie du dossier et seraient perdus.
lock table public.corrective_action_events in access exclusive mode;
do $$
begin
  if exists (select 1 from public.corrective_action_events where not is_backfill) then
    raise exception 'Des échanges existent : exportez-les avant de revenir en arrière.';
  end if;
end $$;
drop function public.respond_to_action(uuid, uuid, text, text, text, date, uuid, text);
drop function public.decide_action(uuid, uuid, text, text, text, integer, timestamptz);
drop table public.corrective_action_events;
alter table public.corrective_action_requests drop column response_due_date, drop column client_delay_reason;
