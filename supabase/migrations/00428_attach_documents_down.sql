-- Retour de 00428 : un document déposé n'est plus modifiable par l'équipe.
drop policy if exists "documents_open_mission_update" on public.documents;
drop policy if exists "documents_update_team" on public.documents;
revoke update (evidence_item_id) on public.documents from authenticated;
