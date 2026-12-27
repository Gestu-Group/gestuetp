-- Rollback 00398 : rend au navigateur le choix du signataire et du niveau d'une acceptation.
drop trigger if exists trg_b_guard_risk_acceptance on public.risk_acceptances;
drop function if exists public.guard_risk_acceptance_writes();

create or replace function public.guard_risk_review_writes()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user in ('authenticated', 'anon') then
    new.reviewed_by := public.get_my_user_id();
    new.reviewed_at := now();
  end if;
  return new;
end;
$$;

drop function if exists public.risk_scenario_levels(uuid);
grant all on public.risk_acceptances, public.risk_reviews to anon, authenticated;
