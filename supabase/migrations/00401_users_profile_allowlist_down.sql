-- Migration: users_profile_allowlist (DOWN)
-- Rétablit la garde de la migration 00168. À ne dérouler qu'en cas de régression avérée.

create or replace function public.guard_users_privileged_columns()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  -- Seul un utilisateur applicatif standard (`authenticated`) est bridé.
  -- service_role et postgres passent (opérations d'admin / migrations légitimes).
  if current_user = 'authenticated' then
    if new.is_platform_owner is distinct from old.is_platform_owner
       or new.role            is distinct from old.role
       or new.organization_id is distinct from old.organization_id
       or new.client_org_id   is distinct from old.client_org_id
       or new.is_active       is distinct from old.is_active then
      raise exception 'Modification interdite : les colonnes de privilège/tenant de users sont réservées au service_role'
        using errcode = 'insufficient_privilege';
    end if;
  end if;
  return new;
end;
$$;

comment on function public.guard_users_privileged_columns() is
  'Garde C1 (OWASP A01) : empêche un rôle authenticated de modifier is_platform_owner/role/organization_id/client_org_id/is_active sur sa propre ligne users. service_role et postgres non concernés.';

