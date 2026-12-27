-- Migration 00402 (DOWN) : rétablit les politiques de 00393, dans leur forme de 00396.

drop policy if exists "cp_assessments_select" on public.control_assessments;
create policy "cp_assessments_select"
  on public.control_assessments for select to authenticated
  using (
    (select public.is_client_role())
    and mission_id in (select public.get_my_client_mission_ids())
    and mission_id in (select id from public.missions where status in ('client_review', 'closure'))
  );

drop policy if exists "cp_findings_select" on public.assessment_findings;
create policy "cp_findings_select"
  on public.assessment_findings for select to authenticated
  using (
    (select public.is_client_role())
    and assessment_id in (
      select ca.id from public.control_assessments ca
      where ca.mission_id in (select public.get_my_client_mission_ids())
        and ca.mission_id in (select id from public.missions where status in ('client_review', 'closure'))
    )
  );
