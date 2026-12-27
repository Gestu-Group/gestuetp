-- Migration 00399 : compter les évaluations dans la base.
-- Les écrans téléchargeaient toutes les évaluations pour les compter ; l'API limite le nombre de lignes
-- renvoyées, donc les compteurs devenaient faux pour les plus gros cabinets.
-- SECURITY INVOKER : chacun ne compte que les évaluations qu'il a le droit de lire (RLS inchangée).
-- Un seul objet jsonb est renvoyé : la limite de lignes de l'API ne s'y applique pas.
create or replace function public.mission_assessment_stats(p_mission_ids uuid[])
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select coalesce(jsonb_agg(to_jsonb(s)), '[]'::jsonb)
  from (
    select mission_id, status, conformity_level, count(*) as n
    from public.control_assessments
    where mission_id = any (p_mission_ids)
    group by mission_id, status, conformity_level
  ) s;
$$;

revoke all on function public.mission_assessment_stats(uuid[]) from public, anon;
grant execute on function public.mission_assessment_stats(uuid[]) to authenticated;
