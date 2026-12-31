-- Migration 00419 : archiver et supprimer un utilisateur ou un client (UP)
-- Archiver = réversible. Supprimer = définitif : la connexion et les coordonnées partent,
-- le nom reste sur le travail d'audit. Un compte sans aucune trace est effacé entièrement.

alter table public.users alter column auth_id drop not null;
alter table public.users
  add column if not exists deleted_at timestamptz,
  add column if not exists closed_with_client uuid references public.cabinet_clients(id) on delete set null;
alter table public.cabinet_clients
  add column if not exists archived_at timestamptz,
  add column if not exists archived_by uuid references public.users(id) on delete set null,
  add column if not exists archived_access jsonb;
comment on column public.users.deleted_at is 'Compte supprimé : seul le nom reste, pour les dossiers d''audit';
comment on column public.users.closed_with_client is 'Fiche client dont l''archivage a fermé ce compte : le rétablissement le rouvre';

-- Missions en cours dont la personne est chef de mission ou associée : elle doit être remplacée.
create or replace function public.open_mission_leads(p_user uuid)
returns table (id uuid, name text)
language sql stable security definer set search_path = public as $$
  select m.id, m.name from public.missions m
  where m.status <> 'closure' and (m.lead_auditor_id = p_user or m.associate_id = p_user)
  order by m.name;
$$;

-- La personne laisse-t-elle un travail ? Toute référence compte, sauf ses réglages personnels.
create or replace function public.user_has_history(p_user uuid)
returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  v_ref record;
  v_found boolean;
begin
  for v_ref in
    select c.conrelid::regclass::text as tbl, a.attname as col
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and c.confrelid = 'public.users'::regclass
  loop
    continue when replace(v_ref.tbl, 'public.', '') || '.' || v_ref.col = any (array[
      'notifications.user_id', 'notification_preferences.user_id', 'email_preferences.user_id', 'email_log.user_id',
      'password_history.user_id', 'password_setup_tokens.user_id', 'user_platform_roles.user_id', 'user_dismissed_tips.user_id',
      'onboarding_tours_seen.user_id', 'onboarding_conversations.user_id', 'demo_preferences.user_id',
      'member_audit_logs.target_user_id', 'client_portal_contacts.user_id']);
    execute format('select exists (select 1 from %s where %I = $1)', v_ref.tbl, v_ref.col) into v_found using p_user;
    if v_found then return true; end if;
  end loop;
  return false;
end;
$$;

-- Un acteur extérieur à l'organisation appelante (et à son groupe) suit-il cette organisation ?
create or replace function public.org_followed_elsewhere(p_org uuid, p_cabinet uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.cabinet_clients f where f.client_org_id = p_org and f.cabinet_id <> p_cabinet)
    or exists (
      select 1 from public.organization_relationships r
      where r.target_org_id = p_org and r.status = 'active' and r.nature <> 'self' and r.actor_org_id <> p_cabinet
        and r.actor_org_id not in (select public.get_subsidiary_ids(p_cabinet)));
$$;

-- Dernier contrôle, sous verrou de l'organisation : jamais sans administrateur ni sans chef de mission.
create or replace function public.assert_member_closable(p_user uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_org uuid;
begin
  select organization_id into v_org from public.users where id = p_user and role <> 'client';
  if not found then return; end if;
  perform 1 from public.organizations where id = v_org for update;
  if exists (select 1 from public.open_mission_leads(p_user)) then
    raise exception 'Compte protégé : chef de mission ou associé d''une mission en cours';
  end if;
  if exists (select 1 from public.user_platform_roles ur join public.platform_roles r on r.id = ur.platform_role_id
             where ur.user_id = p_user and r.permissions ->> 'can_manage_roles' = 'true')
     and not exists (select 1 from public.user_platform_roles ur
             join public.platform_roles r on r.id = ur.platform_role_id and r.organization_id = v_org
             join public.users u on u.id = ur.user_id and u.is_active
             where ur.user_id <> p_user and r.permissions ->> 'can_manage_roles' = 'true') then
    raise exception 'Compte protégé : dernier administrateur';
  end if;
end;
$$;

-- Le compte sert-il aussi à une autre organisation que celle de l'appelant ?
create or replace function public.portal_account_shared(p_user uuid, p_cabinet uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  with mine as (
    select client_org_id as org_id from public.cabinet_clients where cabinet_id = p_cabinet
    union select public.get_subsidiary_ids(p_cabinet)
    union select p_cabinet
  )
  select exists (select 1 from public.users u where u.id = p_user and u.organization_id not in (select org_id from mine where org_id is not null))
    or exists (select 1 from public.users u where u.id = p_user and u.organization_id <> p_cabinet and public.org_followed_elsewhere(u.organization_id, p_cabinet))
    or exists (select 1 from public.client_portal_contacts c where c.user_id = p_user and c.client_org_id not in (select org_id from mine where org_id is not null))
    or exists (
      select 1 from public.client_portal_contacts c
      join public.client_mission_access a on a.contact_id = c.id
      join public.missions m on m.id = a.mission_id
      where c.user_id = p_user and m.cabinet_id <> p_cabinet);
$$;

-- Ouvre ou ferme un compte. Fermé, ses sessions s'arrêtent aussitôt.
create or replace function public.set_account_active(p_user uuid, p_active boolean)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_auth uuid;
begin
  if not p_active then perform public.assert_member_closable(p_user); end if;
  update public.users set is_active = p_active, closed_with_client = null
  where id = p_user and deleted_at is null returning auth_id into v_auth;
  if not found then return false; end if;
  if not p_active then delete from auth.sessions where user_id = v_auth; end if;
  return true;
end;
$$;

-- Retire l'accès d'un contact à une mission de l'organisation, ou à toutes.
create or replace function public.revoke_portal_access(p_contact uuid, p_cabinet uuid, p_mission uuid default null)
returns integer
language sql security definer set search_path = public as $$
  with gone as (
    delete from public.client_mission_access a using public.missions m
    where m.id = a.mission_id and a.contact_id = p_contact and m.cabinet_id = p_cabinet
      and (p_mission is null or m.id = p_mission)
    returning 1)
  select count(*)::integer from gone;
$$;

-- Supprime un contact du portail. Cité dans un plan d'action, ou auteur d'un travail (p_keep), il garde son nom.
create or replace function public.remove_portal_contact(p_contact uuid, p_keep boolean default false)
returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.client_mission_access where contact_id = p_contact;
  if p_keep or exists (select 1 from public.corrective_action_requests where client_responsible_id = p_contact)
     or exists (select 1 from public.client_action_items where assigned_contact_id = p_contact) then
    update public.client_portal_contacts
    set user_id = case when p_keep then user_id end, email = 'supprime-' || id || '@compte-supprime.invalid', phone = null, job_title = null, portal_status = 'pending'
    where id = p_contact;
  else
    delete from public.client_portal_contacts where id = p_contact;
  end if;
end;
$$;

-- Supprime un compte : « erased » (aucune trace, tout part), « closed » (le nom reste) ou « missing ».
create or replace function public.close_account(p_user uuid)
returns text
language plpgsql security definer set search_path = public as $$
declare
  v_user public.users;
  v_contact uuid;
  v_keep boolean;
begin
  select * into v_user from public.users where id = p_user and deleted_at is null for update;
  if not found then return 'missing'; end if;
  perform public.assert_member_closable(p_user);
  v_keep := public.user_has_history(p_user);
  for v_contact in select id from public.client_portal_contacts where user_id = p_user loop
    perform public.remove_portal_contact(v_contact, v_keep);
  end loop;
  if not v_keep then
    delete from public.users where id = p_user;
  else
    delete from public.user_platform_roles where user_id = p_user;
    delete from public.password_history where user_id = p_user;
    delete from public.password_setup_tokens where user_id = p_user;
    delete from public.notifications where user_id = p_user;
    update public.users
    set auth_id = null, is_active = false, deleted_at = now(), closed_with_client = null, is_platform_owner = false,
        email = 'supprime-' || id || '@compte-supprime.invalid', phone = null, avatar_url = null, job_title = null
    where id = p_user;
  end if;
  -- Efface aussi la double authentification, les sessions et l'adresse, qui peut resservir.
  delete from auth.users where id = v_user.auth_id;
  return case when v_keep then 'closed' else 'erased' end;
end;
$$;

-- Archive ou rétablit un client. Renvoie « ok », « open_missions » ou « missing ».
create or replace function public.archive_client(p_fiche uuid, p_actor uuid, p_archive boolean)
returns text
language plpgsql security definer set search_path = public as $$
declare
  v_fiche public.cabinet_clients;
  v_row record;
  v_access jsonb := '[]';
begin
  select * into v_fiche from public.cabinet_clients where id = p_fiche for update;
  if not found then return 'missing'; end if;
  if (v_fiche.archived_at is not null) = p_archive then return 'ok'; end if;
  if p_archive and exists (select 1 from public.missions where cabinet_id = v_fiche.cabinet_id and client_id = v_fiche.client_org_id and status <> 'closure') then
    return 'open_missions';
  end if;
  update public.cabinet_clients
  set archived_at = case when p_archive then now() end, archived_by = case when p_archive then p_actor end
  where id = p_fiche;
  if p_archive then
    for v_row in
      select c.id as contact_id, u.id as user_id from public.client_portal_contacts c join public.users u on u.id = c.user_id
      where c.client_org_id = v_fiche.client_org_id and u.role = 'client' and u.is_active and u.deleted_at is null
    loop
      if public.portal_account_shared(v_row.user_id, v_fiche.cabinet_id)
         or exists (select 1 from public.client_portal_contacts o where o.user_id = v_row.user_id and o.client_org_id <> v_fiche.client_org_id) then
        -- La personne travaille aussi avec d'autres : seul l'accès à ce client se ferme, et il est retenu.
        select v_access || coalesce(jsonb_agg(jsonb_build_object('contact_id', a.contact_id, 'mission_id', a.mission_id, 'permission', a.permission, 'granted_by', a.granted_by)), '[]')
        into v_access from public.client_mission_access a join public.missions m on m.id = a.mission_id
        where a.contact_id = v_row.contact_id and m.cabinet_id = v_fiche.cabinet_id;
        perform public.revoke_portal_access(v_row.contact_id, v_fiche.cabinet_id);
      else
        perform public.set_account_active(v_row.user_id, false);
        update public.users set closed_with_client = p_fiche where id = v_row.user_id;
      end if;
    end loop;
    update public.cabinet_clients set archived_access = nullif(v_access, '[]') where id = p_fiche;
  else
    insert into public.client_mission_access (contact_id, mission_id, permission, granted_by)
    select x.contact_id, x.mission_id, x.permission, coalesce(g.id, p_actor)
    from jsonb_to_recordset(coalesce(v_fiche.archived_access, '[]')) as x(contact_id uuid, mission_id uuid, permission text, granted_by uuid)
    join public.client_portal_contacts c on c.id = x.contact_id
    join public.missions m on m.id = x.mission_id
    left join public.users g on g.id = x.granted_by
    on conflict (contact_id, mission_id) do nothing;
    update public.cabinet_clients set archived_access = null where id = p_fiche;
    update public.users set is_active = true, closed_with_client = null where closed_with_client = p_fiche and deleted_at is null;
  end if;
  return 'ok';
end;
$$;

-- Supprime un client sans mission. Renvoie « ok », « missions » ou « missing ».
create or replace function public.delete_client(p_fiche uuid, p_shared boolean)
returns text
language plpgsql security definer set search_path = public as $$
declare
  v_fiche public.cabinet_clients;
  v_row record;
begin
  select * into v_fiche from public.cabinet_clients where id = p_fiche for update;
  if not found then return 'missing'; end if;
  if exists (select 1 from public.missions where cabinet_id = v_fiche.cabinet_id and client_id = v_fiche.client_org_id) then return 'missions'; end if;
  -- Suivie par d'autres, ou liée à nous autrement (fournisseur par exemple) : seule la fiche part.
  if p_shared or v_fiche.client_org_id is null
     or public.org_followed_elsewhere(v_fiche.client_org_id, v_fiche.cabinet_id)
     or exists (select 1 from public.organization_relationships r where r.actor_org_id = v_fiche.cabinet_id and r.target_org_id = v_fiche.client_org_id and r.nature <> 'audit_engagement') then
    delete from public.organization_relationships
    where actor_org_id = v_fiche.cabinet_id and target_org_id = v_fiche.client_org_id and nature = 'audit_engagement';
    delete from public.cabinet_clients where id = p_fiche;
    return 'ok';
  end if;
  for v_row in select id, user_id from public.client_portal_contacts where client_org_id = v_fiche.client_org_id loop
    if v_row.user_id is null or public.portal_account_shared(v_row.user_id, v_fiche.cabinet_id)
       or exists (select 1 from public.client_portal_contacts o where o.user_id = v_row.user_id and o.client_org_id <> v_fiche.client_org_id)
       or not exists (select 1 from public.users u where u.id = v_row.user_id and u.role = 'client') then
      perform public.remove_portal_contact(v_row.id);
    else
      perform public.close_account(v_row.user_id);
    end if;
  end loop;
  delete from public.cabinet_clients where id = p_fiche;
  begin
    -- Un compte y est encore rattaché (nom conservé, ou personne active ailleurs) : ne pas l'emporter.
    if exists (select 1 from public.users where organization_id = v_fiche.client_org_id) then
      raise exception 'comptes rattachés';
    end if;
    delete from public.organizations where id = v_fiche.client_org_id;
  exception when others then
    -- Encore citée ailleurs : l'organisation reste, sans lien.
    raise warning 'delete_client: %', sqlerrm;
    delete from public.organization_relationships where actor_org_id = v_fiche.cabinet_id and target_org_id = v_fiche.client_org_id;
    update public.organizations set is_active = false where id = v_fiche.client_org_id
      and not exists (select 1 from public.users where organization_id = v_fiche.client_org_id and is_active);
  end;
  return 'ok';
end;
$$;

-- Un client archivé ne peut ni recevoir une mission ni en voir une rouverte.
create or replace function public.missions_archived_client_guard()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status <> 'closure' then
    perform 1 from public.cabinet_clients
    where cabinet_id = new.cabinet_id and client_org_id = new.client_id and archived_at is not null for share;
    if found then raise exception 'Client archivé : rétablissez-le avant de travailler sur une mission'; end if;
  end if;
  return new;
end;
$$;
drop trigger if exists trg_missions_archived_client on public.missions;
create trigger trg_missions_archived_client before insert or update of status on public.missions
  for each row execute function public.missions_archived_client_guard();

-- Utilisateurs du portail d'une organisation auditée, ou d'une mission.
create or replace function public.portal_users(p_org uuid default null, p_mission uuid default null)
returns table (contact_id uuid, user_id uuid, contact_name text, email text, job_title text, state text, permission text, missions integer, sole_approver boolean)
language sql stable security definer set search_path = public as $$
  with target as (
    select coalesce(p_org, (select m.client_id from public.missions m where m.id = p_mission and m.cabinet_id = public.get_my_organization_id())) as org_id
  ), allowed as (
    select t.org_id from target t
    where public.is_aal2() and not public.is_client_role()
      and (t.org_id in (select public.get_my_client_org_ids()) or t.org_id in (select public.get_subsidiary_ids(public.get_my_organization_id())))
  ), access as (
    select a.contact_id, a.mission_id, a.permission, m.status from public.client_mission_access a
    join public.missions m on m.id = a.mission_id and m.cabinet_id = public.get_my_organization_id()
  )
  select c.id, c.user_id, c.contact_name, c.email, c.job_title,
    case when c.user_id is null then 'none' when not u.is_active then 'suspended'
      when u.last_sign_in_at is not null or u.password_changed_at is not null then 'active' else 'invited' end,
    (select a.permission from access a where a.contact_id = c.id and a.mission_id = p_mission),
    (select count(*)::integer from access a where a.contact_id = c.id),
    exists (select 1 from access a where a.contact_id = c.id and a.permission = 'approver' and a.status <> 'closure'
      and (p_mission is null or a.mission_id = p_mission)
      and not exists (select 1 from access o join public.client_portal_contacts oc on oc.id = o.contact_id join public.users ou on ou.id = oc.user_id and ou.is_active
        where o.mission_id = a.mission_id and o.permission = 'approver' and o.contact_id <> c.id))
  from public.client_portal_contacts c
  join allowed on allowed.org_id = c.client_org_id
  left join public.users u on u.id = c.user_id
  where c.email not like '%@compte-supprime.invalid'
    and (p_mission is null or exists (select 1 from access a where a.contact_id = c.id and a.mission_id = p_mission))
  order by c.contact_name;
$$;

revoke all on function public.open_mission_leads(uuid), public.user_has_history(uuid), public.portal_account_shared(uuid, uuid),
  public.set_account_active(uuid, boolean), public.revoke_portal_access(uuid, uuid, uuid), public.remove_portal_contact(uuid, boolean),
  public.close_account(uuid), public.archive_client(uuid, uuid, boolean), public.delete_client(uuid, boolean),
  public.org_followed_elsewhere(uuid, uuid), public.assert_member_closable(uuid), public.missions_archived_client_guard(),
  public.portal_users(uuid, uuid) from public, anon, authenticated;
grant execute on function public.open_mission_leads(uuid), public.user_has_history(uuid), public.portal_account_shared(uuid, uuid),
  public.set_account_active(uuid, boolean), public.revoke_portal_access(uuid, uuid, uuid), public.remove_portal_contact(uuid, boolean),
  public.close_account(uuid), public.archive_client(uuid, uuid, boolean), public.delete_client(uuid, boolean),
  public.org_followed_elsewhere(uuid, uuid), public.assert_member_closable(uuid) to service_role;
grant execute on function public.portal_users(uuid, uuid) to authenticated;
