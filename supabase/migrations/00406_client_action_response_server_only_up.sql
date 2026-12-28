-- Migration 00406 : réponses et décisions du plan d'action passent par les Edge Functions seulement.
-- À appliquer une fois l'écran qui utilise respond-car (00405) en ligne. Aucune donnée n'est modifiée.
drop policy if exists "cp_car_update" on public.corrective_action_requests;

-- L'équipe lit les actions ; créer, décider, clore ou rouvrir passe déjà par le serveur.
drop policy if exists "car_all_team" on public.corrective_action_requests;
create policy "car_select_team" on public.corrective_action_requests for select to authenticated
  using (mission_id in (select public.get_my_mission_ids()));
