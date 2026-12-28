-- Migration 00408 (DOWN). Remettre d'abord les anciennes Edge Functions et les anciens écrans.
-- Une action à réaliser redevient ouverte, une preuve à vérifier redevient une réponse à examiner.
-- Les preuves déjà envoyées, leur historique et leurs fichiers sont conservés.
lock table public.corrective_action_events, public.corrective_action_requests in access exclusive mode;

drop function public.submit_action_proof(uuid, uuid, text, text, jsonb);
create or replace function public.decide_action(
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

update public.corrective_action_requests set
  -- « accepted » : l'ancien écran n'y voit pas une précision demandée. Nouveau délai pour répondre.
  verification_status = case status when 'in_progress' then 'accepted' else 'pending' end,
  response_due_date = case status when 'in_progress' then current_date + 15 else response_due_date end,
  status = case status when 'in_progress' then 'open' else 'client_responded' end
where status in ('in_progress', 'proof_submitted');
alter table public.corrective_action_requests drop constraint chk_car_status;
alter table public.corrective_action_requests add constraint chk_car_status
  check (status in ('open', 'client_responded', 'verified', 'closed'));

do $$
begin
  if exists (select 1 from public.corrective_action_events where kind like 'proof%' or kind = 'closed_without_proof') then
    raise notice 'Des preuves existent : table, fichiers et historique conservés.';
    return;
  end if;
  alter table public.corrective_action_events drop constraint corrective_action_events_kind_check;
  alter table public.corrective_action_events add constraint corrective_action_events_kind_check
    check (kind in ('responded', 'precision', 'rejected', 'accepted'));
  -- Le dossier « action-proofs » reste en place : Supabase refuse sa suppression en SQL. Sans règle, il est fermé.
  drop policy "action_proofs_read" on storage.objects;
  drop table public.corrective_action_proofs;
end $$;

do $$
declare v_def text;
begin
  if to_regprocedure('public.get_national_regul_summary(date, date)') is null then return; end if;
  v_def := pg_get_functiondef('public.get_national_regul_summary(date, date)'::regprocedure);
  execute replace(v_def,
    'and case when c.status in (''in_progress'', ''proof_submitted'') then coalesce(c.client_target_date, c.deadline) else c.deadline end < current_date',
    'and c.deadline is not null and c.deadline < current_date');
end $$;
