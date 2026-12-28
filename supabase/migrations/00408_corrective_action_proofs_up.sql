-- Migration 00408 : une action corrective se termine après vérification d'une preuve.
-- Réponse acceptée = à réaliser (in_progress) ; preuve envoyée = à vérifier (proof_submitted).
-- Les actions déjà « vérifiées » restent terminées.

alter table public.corrective_action_requests drop constraint chk_car_status;
alter table public.corrective_action_requests add constraint chk_car_status
  check (status in ('open', 'client_responded', 'in_progress', 'proof_submitted', 'verified', 'closed'));

alter table public.corrective_action_events drop constraint corrective_action_events_kind_check;
alter table public.corrective_action_events add constraint corrective_action_events_kind_check
  check (kind in ('responded', 'precision', 'rejected', 'accepted',
                  'proof_submitted', 'proof_accepted', 'proof_rejected', 'closed_without_proof'));

-- Fichiers envoyés avec une preuve. En ajout seul, comme les échanges.
create table if not exists public.corrective_action_proofs (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.corrective_action_events(id) on delete cascade,
  action_id uuid not null references public.corrective_action_requests(id) on delete cascade,
  mission_id uuid not null references public.missions(id) on delete cascade,
  file_path text not null unique,
  file_name text not null check (char_length(file_name) between 1 and 255),
  file_size bigint not null check (file_size > 0),
  created_at timestamptz not null default now()
);
create index if not exists idx_corrective_action_proofs_event on public.corrective_action_proofs (event_id);
create index if not exists idx_corrective_action_proofs_action on public.corrective_action_proofs (action_id);
create index if not exists idx_corrective_action_proofs_mission on public.corrective_action_proofs (mission_id);

alter table public.corrective_action_proofs enable row level security;
revoke all on public.corrective_action_proofs from anon, authenticated;
grant select on public.corrective_action_proofs to authenticated;
grant all on public.corrective_action_proofs to service_role;

drop policy if exists "require_aal2" on public.corrective_action_proofs;
create policy "require_aal2" on public.corrective_action_proofs as restrictive for all to authenticated
  using ((select public.is_aal2())) with check (public.is_aal2());
drop policy if exists "cap_select_team" on public.corrective_action_proofs;
create policy "cap_select_team" on public.corrective_action_proofs for select to authenticated
  using (mission_id in (select public.get_my_mission_ids()));
drop policy if exists "cap_select_client" on public.corrective_action_proofs;
create policy "cap_select_client" on public.corrective_action_proofs for select to authenticated
  using ((select public.is_client_role()) and mission_id in (select public.get_my_client_mission_ids()));

-- Dossier séparé des preuves d'audit, qui restent fermées après la clôture (00390).
-- Aucune règle d'ajout, de remplacement ni de suppression : le serveur délivre un droit d'envoi par fichier.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('action-proofs', 'action-proofs', false, 33554432, array[
  'application/pdf', 'application/msword', 'application/vnd.ms-excel', 'text/csv', 'text/plain',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set public = excluded.public,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Lisible par qui lit la preuve enregistrée : les règles de corrective_action_proofs s'appliquent ici.
drop policy if exists "action_proofs_read" on storage.objects;
create policy "action_proofs_read" on storage.objects for select to authenticated
  using (bucket_id = 'action-proofs'
    and exists (select 1 from public.corrective_action_proofs p where p.file_path = storage.objects.name));

-- Preuve du client et trace, ensemble ou pas du tout. Faux si l'action n'attend pas de preuve.
-- p_files : [{ path, name, size }], déjà contrôlés par l'Edge Function, comme les droits.
create or replace function public.submit_action_proof(p_action uuid, p_user uuid, p_name text, p_comment text, p_files jsonb)
returns boolean language plpgsql set search_path to 'public' as $$
declare v_mission uuid; v_event uuid;
begin
  if coalesce(jsonb_array_length(p_files), 0) = 0 then return false; end if;
  update public.corrective_action_requests set status = 'proof_submitted', verification_status = 'pending'
  where id = p_action and status = 'in_progress' and mission_id is not null
  returning mission_id into v_mission;
  if v_mission is null then return false; end if;
  insert into public.corrective_action_events (action_id, mission_id, kind, body, author_id, author_name)
    values (p_action, v_mission, 'proof_submitted', p_comment, p_user, p_name) returning id into v_event;
  insert into public.corrective_action_proofs (event_id, action_id, mission_id, file_path, file_name, file_size)
    select v_event, p_action, v_mission, f->>'path', f->>'name', (f->>'size')::bigint from jsonb_array_elements(p_files) f;
  return true;
end $$;

-- Décision de l'équipe et trace. Chaque décision n'est possible que depuis l'étape où elle a un sens.
-- p_seen : version (updated_at) lue par la personne. Faux si l'action a changé depuis.
create or replace function public.decide_action(
  p_action uuid, p_user uuid, p_name text, p_decision text, p_comment text, p_response_days integer, p_seen timestamptz
) returns boolean language plpgsql set search_path to 'public' as $$
declare v_mission uuid; v_from text[]; v_status text; v_verification text;
begin
  case p_decision
    when 'accepted' then v_from := '{client_responded}'; v_status := 'in_progress'; v_verification := 'accepted';
    when 'precision' then v_from := '{client_responded}'; v_status := 'open'; v_verification := 'pending';
    when 'rejected' then v_from := '{client_responded}'; v_status := 'open'; v_verification := 'rejected';
    when 'proof_accepted' then v_from := '{proof_submitted}'; v_status := 'verified'; v_verification := 'accepted';
    when 'proof_rejected' then v_from := '{proof_submitted}'; v_status := 'in_progress'; v_verification := 'rejected';
    when 'closed_without_proof' then v_from := '{open,client_responded,in_progress}'; v_status := 'closed'; v_verification := 'accepted';
    else return false;
  end case;
  if p_decision = 'closed_without_proof' and coalesce(trim(p_comment), '') = '' then return false; end if;
  update public.corrective_action_requests set
    verified_by = p_user, verified_at = now(), verification_comment = p_comment,
    status = v_status, verification_status = v_verification,
    response_due_date = case v_status when 'open' then current_date + p_response_days else response_due_date end
  where id = p_action and status = any (v_from) and mission_id is not null and (p_seen is null or updated_at = p_seen)
  returning mission_id into v_mission;
  if v_mission is null then return false; end if;
  insert into public.corrective_action_events (action_id, mission_id, kind, body, author_id, author_name)
    values (p_action, v_mission, p_decision, p_comment, p_user, p_name);
  return true;
end $$;

revoke all on function public.submit_action_proof(uuid, uuid, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.submit_action_proof(uuid, uuid, text, text, jsonb) to service_role;

-- Rapport national : une date plus tardive compte une fois la réponse acceptée, comme sur les écrans.
do $$
declare v_def text; v_new text;
begin
  if to_regprocedure('public.get_national_regul_summary(date, date)') is null then return; end if;
  v_def := pg_get_functiondef('public.get_national_regul_summary(date, date)'::regprocedure);
  v_new := replace(v_def, 'and c.deadline is not null and c.deadline < current_date',
    'and case when c.status in (''in_progress'', ''proof_submitted'') then coalesce(c.client_target_date, c.deadline) else c.deadline end < current_date');
  if v_new = v_def then raise exception 'get_national_regul_summary : condition attendue introuvable.'; end if;
  execute v_new;
end $$;
