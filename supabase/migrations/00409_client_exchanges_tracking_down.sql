-- Migration 00409 (DOWN). Remettre d'abord les anciennes Edge Functions et les anciens écrans.
-- Rouvre les accès directs du client. Les statuts déjà recalculés sont conservés.
drop trigger if exists trg_requests_refresh on public.mission_evidence_requests;
drop trigger if exists trg_documents_refresh_requests on public.documents;
drop function if exists public.trg_refresh_evidence_requests();
drop function if exists public.refresh_evidence_requests(uuid);

drop policy if exists "qr_update_client" on public.questionnaire_responses;
drop policy if exists "qr_insert_client" on public.questionnaire_responses;
create policy "qr_insert_client" on public.questionnaire_responses for insert to authenticated
  with check (exists (select 1 from public.questionnaire_instances qi join public.missions m on m.id = qi.mission_id
    where qi.id = questionnaire_responses.instance_id and m.client_id = public.get_my_organization_id()));
create policy "qr_update_client" on public.questionnaire_responses for update to authenticated
  using (responded_by = public.get_my_user_id()) with check (responded_by = public.get_my_user_id());
create policy "cp_qr_insert" on public.questionnaire_responses for insert to authenticated
  with check (public.is_client_role() and instance_id in (
    select qi.id from public.questionnaire_instances qi where qi.mission_id in (
      select cma.mission_id from public.client_mission_access cma
      join public.client_portal_contacts cpc on cpc.id = cma.contact_id
      where cpc.user_id = public.get_my_user_id() and cma.permission in ('contributor', 'approver'))));
drop function if exists public.can_answer_questionnaire(uuid);

create or replace function public.can_add_mission_evidence(p_mission_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.missions m
    where m.id::text = p_mission_id and m.status <> 'closure'
      and (m.id in (select public.get_my_mission_ids())
        or m.id in (select public.get_my_client_mission_ids())
        or public.is_platform_owner())
  );
$$;
drop policy if exists "documents_author_and_folder" on public.documents;
create policy "documents_insert_client" on public.documents for insert to authenticated
  with check (exists (select 1 from public.missions m
    where m.id = documents.mission_id and m.client_id = public.get_my_organization_id()));
create policy "cp_documents_insert" on public.documents for insert to authenticated
  with check (public.is_client_role() and mission_id in (
    select cma.mission_id from public.client_mission_access cma
    join public.client_portal_contacts cpc on cpc.id = cma.contact_id
    where cpc.user_id = public.get_my_user_id() and cma.permission in ('contributor', 'approver')));

drop function if exists public.client_mission_interviews(uuid);
create policy "cp_interviews_select" on public.interview_schedules for select to authenticated
  using (public.is_client_role() and mission_id in (select public.get_my_client_mission_ids()));
