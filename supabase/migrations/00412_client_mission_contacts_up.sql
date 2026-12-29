-- Migration 00412 (UP). Le client voit qui conduit chacune de ses missions : l'organisme et le
-- chef de mission, par leur nom seulement.

create function public.client_mission_contacts()
returns table (mission_id uuid, provider_name text, lead_name text)
language sql stable security definer set search_path to 'public'
as $$
  select m.id, o.name, nullif(btrim(concat_ws(' ', u.first_name, u.last_name)), '')
  from public.missions m
  join public.organizations o on o.id = m.cabinet_id
  -- Un compte désactivé n'est plus un interlocuteur.
  left join public.users u on u.id = m.lead_auditor_id and u.is_active
  where (select public.is_aal2())
    and m.id in (select public.get_my_client_mission_ids())
$$;

revoke all on function public.client_mission_contacts() from public, anon;
grant execute on function public.client_mission_contacts() to authenticated;
