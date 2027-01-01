-- 00428 - Rattacher un document du cadrage à une preuve attendue.
--
-- Même résultat que 00294, 00391 et 00409 là où elles sont passées : sans effet dans ce cas.
-- Seule la preuve d'un document est modifiable, par l'équipe de la mission, tant que celle-ci est ouverte.

revoke update on public.documents from anon, authenticated;
grant update (evidence_item_id) on public.documents to authenticated;

drop policy if exists "documents_update_team" on public.documents;
create policy "documents_update_team" on public.documents for update to authenticated
  using (exists (select 1 from public.mission_members mm
    where mm.mission_id = documents.mission_id and mm.user_id = (select public.get_my_user_id())))
  with check (exists (select 1 from public.mission_members mm
    where mm.mission_id = documents.mission_id and mm.user_id = (select public.get_my_user_id())));

drop policy if exists "documents_open_mission_update" on public.documents;
create policy "documents_open_mission_update" on public.documents as restrictive for update to authenticated
  using (public.can_add_mission_evidence(mission_id::text));
