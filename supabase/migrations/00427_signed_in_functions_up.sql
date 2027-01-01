-- Fonctions à droits élevés : réservées aux personnes connectées et au serveur.
-- Les fonctions utilisées par les règles d'accès gardent leur droit : sans compte, elles ne rendent rien.
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef and p.proname in (
    '_vendor_assessment_guard', '_vendor_portal_guard', 'add_directive_evidence', 'add_supervision_assignment',
    'add_vendor_evidence', 'add_vendor_finding', 'admin_cron_status', 'admin_org_scores',
    'can_supervise_org', 'check_mission_quota', 'check_user_quota', 'close_vendor_assessment',
    'create_supervised_scenario', 'create_vendor_assessment', 'delete_vendor_evidence', 'delete_vendor_finding',
    'get_audited_org_risks', 'get_audited_scenario_bowtie', 'get_control_policies', 'get_directive_evidence',
    'get_my_contact_id', 'get_my_supervised_org_ids', 'get_my_supervisor_org_ids', 'get_my_vendor_self_assessment_detail',
    'get_my_vendor_self_assessments', 'get_my_vendors', 'get_national_regul_summary', 'get_national_risk_summary',
    'get_plan_contents', 'get_regulator_action_tracking', 'get_scenario_provenance', 'get_scenario_template_nodes',
    'get_scenario_templates', 'get_sector_usage', 'get_sectors', 'get_supervised_org_portfolio',
    'get_supervised_plan', 'get_supervised_risks', 'get_supervised_scenario_bowtie', 'get_supervision_assignments',
    'get_supervisor_directives', 'get_vendor_assessment_detail', 'get_vendor_assessments', 'get_vendor_evidence',
    'get_vendor_findings', 'my_capabilities', 'my_features', 'my_related_org_ids',
    'my_vocab', 'org_effective_quota', 'org_entitlement_state', 'org_has_capability',
    'org_has_entitlement', 'org_mrr', 'org_subscription_state', 'platform_mrr',
    'promote_finding', 'promote_findings_bulk', 'promote_mission_risk', 'reassign_sector',
    'remove_supervision_assignment', 'request_risk_treatment', 'request_vendor_self_assessment', 'respond_risk_directive',
    'set_vendor_evaluation', 'set_vendor_self_evaluation', 'submit_vendor_self_assessment', 'user_belongs_to_cabinet',
    'verify_risk_treatment')
  loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end $$;

-- Utilisée par des règles d'accès : le droit reste, mais elle ne rend rien sans compte.
create or replace function public.get_subsidiary_ids(parent_id uuid)
 returns setof uuid
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  with recursive tree(org_id) as (
    select r.target_org_id
    from public.organization_relationships r
    join public.organizations o on o.id = r.target_org_id and o.is_active
    where r.actor_org_id = parent_id
      and coalesce(auth.role(), '') <> 'anon'
      and r.status = 'active'
      and r.nature in ('group_ownership', 'regulatory_supervision')
    union
    select r.target_org_id
    from public.organization_relationships r
    join tree t on r.actor_org_id = t.org_id
    join public.organizations o on o.id = r.target_org_id and o.is_active
    where r.status = 'active'
      and r.nature in ('group_ownership', 'regulatory_supervision')
  )
  select org_id from tree;
$function$;
