-- Retour arrière 00416. Les observations, demandes et rapports enregistrés après la migration sont perdus
-- en partie : les colonnes ajoutées disparaissent. Les fichiers restent dans leurs dossiers, devenus illisibles.
drop function if exists public.set_mission_associate(uuid, uuid);
drop policy if exists "mission_reports_read" on storage.objects;
drop policy if exists "observation_files_read" on storage.objects;

drop policy if exists "reports_select_client" on public.reports;
create policy "reports_select_client" on public.reports for select to authenticated
  using (exists (select 1 from public.missions m
    where m.id = reports.mission_id and m.client_id = public.get_my_organization_id() and reports.status = 'ready'));
drop policy if exists "cp_reports_select" on public.reports;
create policy "cp_reports_select" on public.reports for select to authenticated
  using (public.is_client_role() and mission_id in (select public.get_my_client_mission_ids()));
drop index if exists public.uq_reports_file_path;
alter table public.reports drop column file_sha256, drop column file_size, drop column saved_by, drop column saved_at,
  drop column delivered_by, drop column delivered_at;

drop function if exists public.close_mission(uuid, uuid, text, text, uuid[]);
drop function if exists public.save_audit_conclusion(uuid, text, text);
drop function if exists public.mission_closure_blocker(uuid);
update public.missions m set audit_conclusion = r.conclusion, audit_conclusion_comment = r.comment
  from public.mission_closure_requests r where r.mission_id = m.id and m.status <> 'closure';
grant update (audit_conclusion, audit_conclusion_comment) on public.missions to authenticated;
drop table if exists public.mission_closure_requests;
drop function if exists public.decide_observation(uuid, uuid, boolean, text, text);
drop function if exists public.add_client_observation(uuid, uuid, text, text, text, text, bigint);
drop function if exists public.client_mission_results(uuid);
drop index if exists public.uq_result_contests_undecided;

-- Les résultats transmis attendent de nouveau le client.
update public.control_assessments ca set status = 'in_review'
  from public.missions m
  where m.id = ca.mission_id and m.status = 'client_review' and m.workflow_version <> 'controle' and ca.status = 'approved';
drop policy if exists "ca_select_client" on public.control_assessments;
create policy "ca_select_client" on public.control_assessments for select to authenticated
  using (exists (select 1 from public.missions m
    where m.id = control_assessments.mission_id and m.client_id = (select public.get_my_organization_id())
      and control_assessments.status in ('approved', 'in_review')));
drop policy if exists "findings_select_client" on public.assessment_findings;
create policy "findings_select_client" on public.assessment_findings for select to authenticated
  using (not public.is_client_role() and exists (
    select 1 from public.control_assessments ca
    join public.missions m on m.id = ca.mission_id
    join public.users u on u.organization_id = m.client_id
    where ca.id = assessment_findings.assessment_id and u.auth_id = auth.uid() and u.is_active = true
      and ca.status in ('approved', 'in_review')));
-- Les réserves existent toujours dans assessment_validations ; les observations maintenues n'ont pas d'équivalent.
delete from public.result_contests where kind = 'reserve';
alter table public.missions drop column results_sent_at, drop column observations_due_date;
alter table public.result_contests drop column kind, drop column decision, drop column instruction,
  drop column file_path, drop column file_name, drop column file_size;

create or replace function public.get_my_client_result_ids(p_contribute boolean default false)
returns setof uuid language sql stable security definer set search_path to 'public' as $$
  select ca.id
  from public.control_assessments ca
  join public.missions m on m.id = ca.mission_id
  where (select public.is_client_role())
    and ca.mission_id in (
      select cma.mission_id from public.client_mission_access cma
      join public.client_portal_contacts cpc on cpc.id = cma.contact_id
      where cpc.user_id = public.get_my_user_id()
        and (not p_contribute or cma.permission in ('contributor', 'approver')))
    and m.status in ('client_review', 'closure')
    and (ca.status in ('in_review', 'approved')
      or exists (select 1 from public.result_contests c where c.assessment_id = ca.id))
$$;

create function public.client_mission_results(p_mission uuid)
returns table (
  assessment_id uuid, control_id uuid, state text, conformity_level text,
  findings jsonb, contests jsonb, reserve text
) language sql stable security definer set search_path to 'public' as $$
  select ca.id, ca.control_id,
    case ca.status when 'approved' then 'validated' when 'in_review' then 'to_validate'
      when 'submitted' then 'reviewing' else 'examining' end,
    case when s.sent then ca.conformity_level else l.shown_level end,
    case when s.sent then coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', f.id, 'classification', f.classification, 'description', f.description, 'risk', f.risk,
        'recommendation', f.recommendation, 'priority', f.priority, 'proposed_deadline', f.proposed_deadline) order by f.ord)
      from public.assessment_findings f where f.assessment_id = ca.id), '[]'::jsonb)
      else coalesce(l.shown_findings, '[]'::jsonb) end,
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id, 'reason', c.reason, 'contested_at', c.contested_at, 'previous_level', c.shown_level,
        'response', case when s.sent or c.id <> l.id then c.response end,
        'response_at', case when s.sent or c.id <> l.id then c.response_at end) order by c.contested_at)
      from public.result_contests c where c.assessment_id = ca.id), '[]'::jsonb),
    case when ca.status = 'approved' then (
      select v.comment from public.assessment_validations v
      where v.assessment_id = ca.id and v.stage = 'client_review' and v.decision = 'approved' and v.with_reserve
      order by v.created_at desc limit 1) end
  from public.control_assessments ca
  cross join lateral (select ca.status in ('in_review', 'approved') as sent) s
  left join lateral (
    select c.id, c.shown_level, c.shown_findings from public.result_contests c
    where c.assessment_id = ca.id order by c.contested_at desc, c.id desc limit 1) l on true
  where ca.mission_id = p_mission
    and (select public.is_aal2())
    and ca.id in (select public.get_my_client_result_ids())
$$;

create function public.client_pending_results()
returns table (mission_id uuid, pending bigint)
language sql stable security definer set search_path to 'public' as $$
  select ca.mission_id, count(*)
  from public.control_assessments ca
  join public.missions m on m.id = ca.mission_id and m.status = 'client_review'
  where (select public.is_aal2())
    and ca.status = 'in_review'
    and ca.id in (select public.get_my_client_result_ids())
  group by ca.mission_id
$$;

create function public.decide_client_result(
  p_assessment uuid, p_user uuid, p_approve boolean, p_comment text, p_reserve boolean, p_seen uuid
) returns boolean language plpgsql set search_path to 'public' as $$
declare v_mission uuid; v_level text; v_latest uuid; v_findings jsonb;
begin
  select ca.mission_id, ca.conformity_level into v_mission, v_level
    from public.control_assessments ca join public.missions m on m.id = ca.mission_id
    where ca.id = p_assessment and ca.status = 'in_review' and m.status = 'client_review'
    for update of ca for share of m;
  if v_mission is null then return false; end if;
  select id into v_latest from public.result_contests
    where assessment_id = p_assessment order by contested_at desc, id desc limit 1;
  if v_latest is distinct from p_seen then return false; end if;

  if not p_approve then
    select coalesce(jsonb_agg(jsonb_build_object(
        'id', f.id, 'classification', f.classification, 'description', f.description, 'risk', f.risk,
        'recommendation', f.recommendation, 'priority', f.priority, 'proposed_deadline', f.proposed_deadline) order by f.ord), '[]'::jsonb)
      into v_findings from public.assessment_findings f where f.assessment_id = p_assessment;
    insert into public.result_contests (assessment_id, mission_id, reason, contested_by, shown_level, shown_findings)
      values (p_assessment, v_mission, p_comment, p_user, v_level, v_findings);
  end if;
  insert into public.assessment_validations (assessment_id, stage, decision, comment, with_reserve, validated_by)
    values (p_assessment, 'client_review', case when p_approve then 'approved' else 'rejected' end::public.validation_decision,
      p_comment, p_approve and p_reserve, p_user);
  update public.control_assessments
    set status = case when p_approve then 'approved' else 'draft' end::public.assessment_status where id = p_assessment;
  return true;
end $$;

create function public.approve_client_results(p_mission uuid, p_user uuid, p_ids uuid[])
returns setof uuid language sql set search_path to 'public' as $$
  with done as (
    update public.control_assessments ca set status = 'approved'
    where ca.id = any(p_ids) and ca.mission_id = p_mission and ca.status = 'in_review'
      and exists (select 1 from public.missions m where m.id = p_mission and m.status = 'client_review')
      and ca.conformity_level in ('c', 'na')
      and not exists (select 1 from public.assessment_findings f
        where f.assessment_id = ca.id and f.classification in ('major_nc', 'minor_nc'))
      and not exists (select 1 from public.result_contests c where c.assessment_id = ca.id)
    returning ca.id
  )
  insert into public.assessment_validations (assessment_id, stage, decision, validated_by)
    select id, 'client_review', 'approved', p_user from done
  returning assessment_id
$$;

revoke all on function public.client_mission_results(uuid), public.client_pending_results() from public, anon;
grant execute on function public.client_mission_results(uuid), public.client_pending_results() to authenticated, service_role;
revoke all on function public.decide_client_result(uuid, uuid, boolean, text, boolean, uuid), public.approve_client_results(uuid, uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.decide_client_result(uuid, uuid, boolean, text, boolean, uuid), public.approve_client_results(uuid, uuid, uuid[]) to service_role;
