-- Migration 00400 : le client du portail répond, il ne décide pas à la place de l'équipe d'audit.
--
-- Les règles du portail limitaient les lignes modifiables, pas les champs. Un contributeur ou un
-- approbateur pouvait, hors écran, accepter sa propre action corrective, repousser une échéance,
-- annuler un entretien ou classer une demande de document. Il lisait aussi les relectures internes.
-- Aucun écran du portail ne dépend de ces droits.

-- 1. Champs que le portail peut modifier ; tout autre changement est refusé.
-- SECURITY INVOKER obligatoire (même modèle que 00168 et 00381) : en SECURITY DEFINER,
-- current_user serait le propriétaire de la fonction et la garde sauterait.
-- L'équipe de mission n'est pas concernée : get_my_mission_ids() est vide pour un client.
create or replace function public.guard_client_portal_writes()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user not in ('authenticated', 'anon')
     or old.mission_id in (select public.get_my_mission_ids()) then
    return new;
  end if;
  if (to_jsonb(new) - tg_argv) is distinct from (to_jsonb(old) - tg_argv) then
    raise exception 'Champ réservé à l''équipe d''audit' using errcode = '42501';
  end if;
  -- Une réponse ne vaut que pour une action en attente du client.
  if tg_table_name = 'corrective_action_requests'
     and not (old.status = 'open' and new.status = 'client_responded') then
    raise exception 'Cette action n''attend pas de réponse du client' using errcode = '42501';
  end if;
  return new;
end;
$$;
comment on function public.guard_client_portal_writes() is
  'Limite les champs modifiables depuis le portail client (arguments du trigger). Doit rester SECURITY INVOKER.';
revoke all on function public.guard_client_portal_writes() from public, anon, authenticated;

drop trigger if exists trg_guard_client_portal_car on public.corrective_action_requests;
create trigger trg_guard_client_portal_car
  before update on public.corrective_action_requests
  for each row execute function public.guard_client_portal_writes(
    'client_root_cause', 'client_action', 'client_target_date', 'client_responsible_id', 'status', 'updated_at');

drop trigger if exists trg_guard_client_portal_action_items on public.client_action_items;
create trigger trg_guard_client_portal_action_items
  before update on public.client_action_items
  for each row execute function public.guard_client_portal_writes('status', 'updated_at');

-- 2. Droits d'écriture qu'aucun écran n'utilise. Le refus d'un document passe par la fonction
--    serveur decline-evidence-request.
drop policy if exists "cp_interviews_update" on public.interview_schedules;
drop policy if exists "mer_update_client_decline" on public.mission_evidence_requests;

-- 3. Le client lit ses propres décisions, pas la relecture interne du cabinet.
drop policy if exists "cp_validations_select" on public.assessment_validations;
create policy "cp_validations_select"
  on public.assessment_validations for select to authenticated
  using (
    (select public.is_client_role())
    and stage = 'client_review'
    and assessment_id in (
      select ca.id from public.control_assessments ca
      where ca.mission_id in (select public.get_my_client_mission_ids())
    )
  );
