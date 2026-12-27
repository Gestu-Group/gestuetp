-- Migration 00398 : une acceptation de risque dit vrai (revue, constat 18).
-- Le navigateur fournissait le signataire, la date, le statut et le niveau de risque : une personne
-- habilitée pouvait signer pour un collègue, antidater, ou minorer le niveau pour éviter la dérogation.
-- La base les fixe désormais elle-même. Une décision enregistrée ne change plus : elle se révoque.

-- Même calcul que src/features/risk/scenarioBowtieModel.ts, à garder identique.
-- SECURITY INVOKER : le calcul lit ce que la personne voit à l'écran, ni plus ni moins.
create or replace function public.risk_scenario_levels(p_scenario uuid, out inherent int, out residual int)
language plpgsql stable
set search_path = public
as $$
declare
  s record;
  v_bump int;
  v_likelihood numeric;
  v_prev numeric;
  v_corr numeric;
begin
  select organization_id, dimension::text as dimension, inherent_likelihood, inherent_impact
    into s from risk_scenarios where id = p_scenario;
  if not found then return; end if;

  -- Incidents de l'année : liés à ce risque, ou sans lien mais de même dimension.
  select coalesce(max(case i.severity when 'critique' then 2 when 'eleve' then 1 else 0 end), 0) into v_bump
  from incidents i
  where i.entity_id = s.organization_id and i.declared_at >= now() - interval '12 months'
    and (
      exists (select 1 from incident_risk_links l where l.incident_id = i.id and l.risk_scenario_id = p_scenario)
      or (not exists (select 1 from incident_risk_links l where l.incident_id = i.id and l.organization_id = s.organization_id)
        and (case i.category when 'intrusion' then 'security' when 'ransomware' then 'resilience'
          when 'fuite_donnees' then 'data_protection' when 'deni_service' then 'resilience' end) is not distinct from s.dimension)
    );
  v_likelihood := least(4, s.inherent_likelihood + v_bump);

  -- Barrières : part d'évaluations approuvées d'un contrôle, force de preuve d'une politique.
  select avg(b.eff) filter (where b.kind = 'preventive'), avg(b.eff) filter (where b.kind <> 'preventive')
    into v_prev, v_corr
  from (
    select l.kind, coalesce((select avg(case when ca.status = 'approved' then 1.0 else 0 end)
      from control_assessments ca where ca.control_id = l.control_id), 0) as eff
    from risk_control_links l where l.risk_scenario_id = p_scenario
    union all
    select l.kind, case
        when p.id is null or p.status not in ('approved', 'published') then 0
        when exists (select 1 from policy_effectiveness_attestations a where a.policy_id = p.id and a.status = 'applied') then 1.0
        else 0.5 end
    from policy_risk_links l left join policies p on p.id = l.policy_id where l.risk_scenario_id = p_scenario
  ) b;

  inherent := round(v_likelihood * s.inherent_impact / 16 * 100);
  residual := round(v_likelihood * (1 - coalesce(v_prev, 0)) * s.inherent_impact * (1 - coalesce(v_corr, 0)) / 16 * 100);
end;
$$;
comment on function public.risk_scenario_levels(uuid) is
  'Niveaux inhérent et résiduel d''un risque, calculés comme à l''écran. Doit rester SECURITY INVOKER.';
revoke all on function public.risk_scenario_levels(uuid) from public, anon;
grant execute on function public.risk_scenario_levels(uuid) to authenticated, service_role;

-- SECURITY INVOKER obligatoire (voir 00383). Le nom place ce déclencheur avant le contrôle du seuil.
create or replace function public.guard_risk_acceptance_writes()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  c_revocation constant text[] := array['status', 'updated_at'];
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if tg_op = 'INSERT' then
    new.accepted_by := public.get_my_user_id();
    new.created_by := new.accepted_by;
    new.accepted_at := now();
    new.created_at := now();
    new.status := 'active';
    select l.residual into new.residual_level from public.risk_scenario_levels(new.risk_scenario_id) l;
    if new.residual_level is null then
      raise exception 'Niveau de risque impossible à calculer.' using errcode = '42501';
    end if;
  elsif new.status is distinct from 'revoked' or old.status is distinct from 'active'
     or (to_jsonb(new) - c_revocation) is distinct from (to_jsonb(old) - c_revocation) then
    raise exception 'Une acceptation enregistrée ne se modifie pas : elle se révoque.' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_risk_acceptance_writes() from public, anon, authenticated;

drop trigger if exists trg_b_guard_risk_acceptance on public.risk_acceptances;
create trigger trg_b_guard_risk_acceptance
  before insert or update on public.risk_acceptances
  for each row execute function public.guard_risk_acceptance_writes();

-- Même principe pour les niveaux figés dans une revue de risque (auteur et date : 00385).
create or replace function public.guard_risk_review_writes()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user in ('authenticated', 'anon') then
    new.reviewed_by := public.get_my_user_id();
    new.reviewed_at := now();
    select l.inherent, l.residual into new.inherent_level, new.residual_level
      from public.risk_scenario_levels(new.risk_scenario_id) l;
  end if;
  return new;
end;
$$;

-- Droits de table inutiles à l'application (les règles RLS ne s'appliquent pas à TRUNCATE).
revoke all on public.risk_acceptances, public.risk_reviews from anon;
revoke delete, truncate, references, trigger on public.risk_acceptances, public.risk_reviews from authenticated;
