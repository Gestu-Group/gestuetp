-- Migration 00419 : archiver et supprimer un utilisateur ou un client (DOWN)
-- Les comptes déjà supprimés ne reviennent pas : auth_id reste donc facultatif s'il en existe.
drop trigger if exists trg_missions_archived_client on public.missions;
drop function if exists public.missions_archived_client_guard();
drop function if exists public.portal_users(uuid, uuid);
drop function if exists public.delete_client(uuid, boolean);
drop function if exists public.archive_client(uuid, uuid, boolean);
drop function if exists public.close_account(uuid);
drop function if exists public.remove_portal_contact(uuid, boolean);
drop function if exists public.revoke_portal_access(uuid, uuid, uuid);
drop function if exists public.set_account_active(uuid, boolean);
drop function if exists public.portal_account_shared(uuid, uuid);
drop function if exists public.assert_member_closable(uuid);
drop function if exists public.org_followed_elsewhere(uuid, uuid);
drop function if exists public.user_has_history(uuid);
drop function if exists public.open_mission_leads(uuid);
alter table public.cabinet_clients drop column if exists archived_access, drop column if exists archived_by, drop column if exists archived_at;
do $$ begin
  if not exists (select 1 from public.users where auth_id is null) then
    alter table public.users alter column auth_id set not null;
    alter table public.users drop column if exists deleted_at;
  end if;
end $$;
alter table public.users drop column if exists closed_with_client;
