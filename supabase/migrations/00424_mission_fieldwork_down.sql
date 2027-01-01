-- Annule 00424. Les motifs de non-applicabilité, les explications, les attentes et les preuves des constats sont perdus.
drop trigger if exists trg_release_assessment_waits on public.mission_evidence_requests;
drop function if exists public.release_assessment_waits(), public.wait_for_client(uuid), public.resume_assessment(uuid), public.assessment_evidence(uuid[]);
drop table if exists public.assessment_waits, public.assessment_evidence_gaps;
drop trigger if exists trg_guard_finding_proof on public.assessment_findings;
drop function if exists public.guard_finding_proof();
alter table public.assessment_findings drop constraint if exists assessment_findings_one_proof, drop column if exists document_id, drop column if exists interview_id;
create or replace function public.guard_control_assessment_writes()
returns trigger language plpgsql set search_path to 'public' as $function$
declare
  c_allowed constant text[] := array['evidence_notes', 'observations', 'conformity_level', 'review_delta', 'updated_at'];
begin
  if current_user in ('authenticated', 'anon')
     and (to_jsonb(new) - c_allowed) is distinct from (to_jsonb(old) - c_allowed) then
    raise exception 'Modification réservée au serveur' using errcode = '42501';
  end if;
  return new;
end;
$function$;
drop function if exists public.client_mission_results(uuid);
create function public.client_mission_results(p_mission uuid)
returns table (assessment_id uuid, control_id uuid, correcting boolean, conformity_level text, findings jsonb, observations jsonb)
language sql stable security definer set search_path to 'public' as $$
  select ca.id, ca.control_id, ca.status <> 'approved',
    case when ca.status = 'approved' then ca.conformity_level else l.shown_level end,
    case when ca.status = 'approved' then coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', f.id, 'classification', f.classification, 'description', f.description, 'risk', f.risk,
        'recommendation', f.recommendation, 'priority', f.priority, 'proposed_deadline', f.proposed_deadline) order by f.ord)
      from public.assessment_findings f where f.assessment_id = ca.id), '[]'::jsonb)
      else coalesce(l.shown_findings, '[]'::jsonb) end,
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id, 'kind', c.kind, 'reason', c.reason, 'contested_at', c.contested_at,
        'author', u.first_name || ' ' || u.last_name, 'mine', c.contested_by = public.get_my_user_id(),
        'file_name', c.file_name, 'previous_level', c.shown_level, 'previous_findings', c.shown_findings,
        'decision', c.decision, 'response', c.response, 'response_at', c.response_at,
        'responder', r.first_name || ' ' || r.last_name) order by c.contested_at)
      from public.result_contests c
      left join public.users u on u.id = c.contested_by
      left join public.users r on r.id = c.response_by
      where c.assessment_id = ca.id), '[]'::jsonb)
  from public.control_assessments ca
  left join lateral (
    select c.shown_level, c.shown_findings from public.result_contests c
    where c.assessment_id = ca.id order by c.contested_at desc, c.id desc limit 1) l on true
  where ca.mission_id = p_mission
    and (select public.is_aal2())
    and ca.id in (select public.get_my_client_result_ids())
$$;
revoke all on function public.client_mission_results(uuid) from public, anon;
grant execute on function public.client_mission_results(uuid) to authenticated, service_role;
alter table public.control_assessments drop column if exists na_reason, drop column if exists na_details;

grant insert, update, delete on public.mission_evidence_requests to authenticated;
create policy "mer_update_auditor_decision" on public.mission_evidence_requests for update to authenticated
  using (mission_id in (select public.get_my_mission_ids())) with check (mission_id in (select public.get_my_mission_ids()));
drop policy "meo_insert_leads" on public.mission_evidence_overrides;
drop policy "meo_update_leads" on public.mission_evidence_overrides;
drop policy "meo_delete_leads" on public.mission_evidence_overrides;
create policy "meo_insert_cabinet" on public.mission_evidence_overrides for insert to authenticated with check (mission_id in (select m.id from public.missions m where m.cabinet_id = public.get_my_organization_id()));
create policy "meo_update_cabinet" on public.mission_evidence_overrides for update to authenticated using (mission_id in (select m.id from public.missions m where m.cabinet_id = public.get_my_organization_id())) with check (mission_id in (select m.id from public.missions m where m.cabinet_id = public.get_my_organization_id()));
create policy "meo_delete_cabinet" on public.mission_evidence_overrides for delete to authenticated using (mission_id in (select m.id from public.missions m where m.cabinet_id = public.get_my_organization_id()));
