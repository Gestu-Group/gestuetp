-- Migration 00402 : le portail client lit les résultats transmis par le cabinet.
-- Pendant la validation, « in_review » attend la décision du client et « approved » est validé.
-- Les autres statuts sont le travail en cours de l'équipe.
-- Seules deux politiques de lecture changent ; aucune donnée n'est modifiée.

drop policy if exists "cp_assessments_select" on public.control_assessments;
create policy "cp_assessments_select"
  on public.control_assessments for select to authenticated
  using (
    (select public.is_client_role())
    and status in ('in_review', 'approved')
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
      where ca.status in ('in_review', 'approved')
        and ca.mission_id in (select public.get_my_client_mission_ids())
        and ca.mission_id in (select id from public.missions where status in ('client_review', 'closure'))
    )
  );
