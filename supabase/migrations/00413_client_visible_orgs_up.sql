-- Migration 00413 (UP). Un contact du portail ne lit que la fiche de sa propre organisation.
-- Le nom de l'organisme qui conduit ses missions vient de client_mission_contacts() (00412).

create or replace function public.get_my_client_visible_org_ids()
returns setof uuid language sql stable security definer set search_path = public as $$
  select cpc.client_org_id
  from public.client_portal_contacts cpc
  where cpc.user_id = public.get_my_user_id();
$$;
