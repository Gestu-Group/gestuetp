-- Retour arrière de 00425. Les versions et les accords enregistrés sont perdus.
drop trigger trg_notify_team_message on public.control_comments;
drop function public.notify_team_message();
drop trigger trg_route_lead_controls on public.missions;
drop function public.route_lead_controls();

create or replace function public.mission_closure_blocker(p_mission uuid)
returns text language sql stable set search_path to 'public' as $$
  select case
    when m.status = 'closure' then 'closed'
    when m.status <> 'client_review' and not (m.status = 'internal_review' and (
      m.workflow_version = 'controle' or m.kind = 'continuous_supervision' or m.client_id = m.cabinet_id
      or 'client_review' = any(coalesce(m.workflow_disabled_steps, '{}')))) then 'step'
    when not exists (select 1 from public.control_assessments ca where ca.mission_id = m.id) then 'empty'
    when exists (select 1 from public.control_assessments ca where ca.mission_id = m.id and ca.status <> 'approved') then 'controls'
    when not exists (select 1 from public.mission_closure_requests r where r.mission_id = m.id and r.conclusion is not null) then 'conclusion'
  end
  from public.missions m where m.id = p_mission
$$;

drop function public.send_mission_results(uuid, date);
drop function public.return_controls(uuid, uuid, jsonb);
drop function public.give_review_agreement(uuid, uuid, text, integer, integer);
drop function public.request_review_agreement(uuid, uuid);
drop function public.needs_associate_review(uuid);
drop trigger trg_cancel_review_agreement on public.control_assessments;
drop function public.cancel_review_agreement();
drop table public.mission_review_agreements;

drop policy "av_select_client" on public.assessment_validations;
create policy "av_select_client" on public.assessment_validations for select to authenticated
  using (exists (select 1 from public.control_assessments ca join public.missions m on m.id = ca.mission_id
    where ca.id = assessment_validations.assessment_id and m.client_id = (select public.get_my_organization_id())));

drop trigger trg_freeze_submitted_version on public.assessment_validations;
drop function public.freeze_submitted_version();
drop function public.freeze_assessment_version(uuid, uuid, uuid, timestamptz);
drop table public.assessment_versions;
