-- Migration: users_profile_allowlist (UP)
-- La garde de public.users (00168) listait les colonnes interdites : toute autre colonne restait
-- modifiable par son titulaire. Elle liste désormais les seules colonnes de profil autorisées, si
-- bien qu'une colonne ajoutée plus tard est protégée d'office.

create or replace function public.guard_users_privileged_columns()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  -- updated_at est posée par trg_users_updated_at.
  profile_columns constant text[] := array['first_name', 'last_name', 'phone', 'job_title', 'avatar_url', 'updated_at'];
begin
  -- Seul un utilisateur applicatif standard (`authenticated`) est bridé.
  -- service_role et postgres passent (opérations d'admin / migrations légitimes).
  if current_user = 'authenticated'
     and (to_jsonb(new) - profile_columns) is distinct from (to_jsonb(old) - profile_columns) then
    raise exception 'Modification interdite : seules les informations de profil sont modifiables par leur titulaire'
      using errcode = 'insufficient_privilege';
  end if;
  return new;
end;
$$;

comment on function public.guard_users_privileged_columns() is
  'Garde de public.users : un rôle authenticated ne modifie que ses informations de profil (prénom, nom, téléphone, fonction, photo). service_role et postgres non concernés.';
