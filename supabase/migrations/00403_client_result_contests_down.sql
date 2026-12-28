-- Migration 00403 (DOWN). Dans l'ordre : remettre l'ancien portail et les anciennes Edge Functions,
-- puis 00404 (DOWN) si elle est en place, puis ce fichier.
-- S'arrête si des contestations existent : elles font partie du dossier d'audit et seraient perdues.
lock table public.result_contests in access exclusive mode;
do $$
begin
  if exists (select 1 from public.result_contests) then
    raise exception 'Des contestations existent : exportez-les avant de revenir en arrière.';
  end if;
end $$;

alter table public.assessment_observations drop constraint assessment_observations_text_length;
grant update on public.assessment_observations to anon, authenticated;

drop policy "obs_select_client" on public.assessment_observations;
create policy "obs_select_client" on public.assessment_observations for select to authenticated
  using (
    public.is_client_role()
    and assessment_id in (
      select ca.id from public.control_assessments ca
      where ca.mission_id in (select public.get_my_client_mission_ids()))
  );

drop policy "obs_insert_client" on public.assessment_observations;
create policy "obs_insert_client" on public.assessment_observations for insert to authenticated
  with check (
    public.is_client_role()
    and observation_by = public.get_my_user_id()
    and assessment_id in (
      select ca.id from public.control_assessments ca
      where ca.mission_id in (
        select cma.mission_id from public.client_mission_access cma
        join public.client_portal_contacts cpc on cpc.id = cma.contact_id
        where cpc.user_id = public.get_my_user_id() and cma.permission in ('contributor', 'approver')))
  );

drop policy "cp_validations_select" on public.assessment_validations;
create policy "cp_validations_select" on public.assessment_validations for select to authenticated
  using (
    (select public.is_client_role())
    and stage = 'client_review'
    and assessment_id in (
      select ca.id from public.control_assessments ca
      where ca.mission_id in (select public.get_my_client_mission_ids()))
  );

drop function public.approve_client_results(uuid, uuid, uuid[]);
drop function public.decide_client_result(uuid, uuid, boolean, text, boolean, uuid);
drop function public.client_pending_results();
drop function public.client_mission_results(uuid);
drop function public.get_my_client_result_ids(boolean);
alter table public.assessment_validations drop column with_reserve;
drop table public.result_contests;
