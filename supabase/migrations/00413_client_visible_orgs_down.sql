-- Migration 00413 (DOWN)
create or replace function public.get_my_client_visible_org_ids()
returns setof uuid language sql stable security definer set search_path = public as $$
  select cc.cabinet_id
  from public.cabinet_clients cc
  join public.client_portal_contacts cpc on cpc.client_org_id = cc.client_org_id
  where cpc.user_id = public.get_my_user_id()
  union
  select cpc.client_org_id
  from public.client_portal_contacts cpc
  where cpc.user_id = public.get_my_user_id();
$$;
