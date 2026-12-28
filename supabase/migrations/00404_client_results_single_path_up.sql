-- Migration 00404 : le portail client lit les résultats par client_mission_results (00403) seulement.
-- À appliquer une fois le portail qui utilise cette fonction en ligne. Aucune donnée n'est modifiée.

drop policy if exists "cp_assessments_select" on public.control_assessments;
drop policy if exists "cp_findings_select" on public.assessment_findings;
