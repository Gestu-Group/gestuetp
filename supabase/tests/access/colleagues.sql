-- Droits entre collègues d'un même cabinet. À lancer sur l'environnement de TEST, jamais en production.
-- Tout s'exécute dans une transaction ANNULÉE à la fin : aucune donnée n'est conservée.
--
-- Des comptes fictifs rejoignent une mission existante, chacun avec un seul rôle. Chaque essai dit ce
-- qui est attendu : 'refus' (erreur 42501 ou aucune ligne touchée) ou 'permis' (au moins une ligne).
-- Les usages normaux sont testés aussi : tout refuser ne serait pas une réussite.
begin;
set local statement_timeout = '110s';
-- Autorise les suppressions directes de fichiers : ce sont les règles d'accès qui sont testées.
set local storage.allow_delete_query = 'true';
create temp table essais (n serial, qui text, quoi text, attendu text, sql text) on commit drop;
create temp table bilan (n int, qui text, quoi text, attendu text, obtenu text) on commit drop;
create temp table ids (cle text primary key, id uuid) on commit drop;

create function pg_temp.id(p text) returns uuid language sql as $f$ select id from ids where cle = p $f$;
-- Rappelée dans CHAQUE essai : l'annulation d'un bloc efface l'identité.
create function pg_temp.become(p_auth uuid) returns void language plpgsql as $f$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_auth, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  if auth.uid() is distinct from p_auth then raise exception 'Identité non appliquée'; end if;
  perform set_config('role', 'authenticated', true);
end $f$;

do $$
declare
  m record; a uuid[]; v_who text; v_auth uuid; v_user uuid; v_role uuid; v_contact uuid; v_org uuid; v_id uuid; v_ver uuid;
begin
  -- Mission servant de décor : au moins trois évaluations.
  select mi.* into m from public.missions mi
    where (select count(*) from public.control_assessments ca where ca.mission_id = mi.id) >= 3
    order by mi.created_at limit 1;
  if m.id is null then raise exception 'Aucune mission avec trois évaluations'; end if;
  insert into ids values ('mission', m.id), ('cabinet', m.cabinet_id);

  foreach v_who in array array['auditeur', 'chef', 'affectation', 'risques', 'redacteur', 'approbation', 'organisation', 'partant', 'archive', 'approbateur'] loop
    v_auth := gen_random_uuid(); v_user := gen_random_uuid();
    insert into auth.users (id, email, aud, role) values (v_auth, v_auth || '@collegue.test', 'authenticated', 'authenticated');
    insert into public.users (id, auth_id, organization_id, email, first_name, last_name, role)
      values (v_user, v_auth, case v_who when 'approbateur' then m.client_id else m.cabinet_id end,
        v_auth || '@collegue.test', 'Test', v_who, case v_who when 'approbateur' then 'client' else 'auditor' end);
    insert into ids values (v_who, v_user), (v_who || '_auth', v_auth);
    if v_who <> 'approbateur' then
      insert into public.mission_members (mission_id, user_id, role) values (m.id, v_user, 'auditor');
    end if;
  end loop;
  update public.missions set lead_auditor_id = pg_temp.id('chef') where id = m.id;
  update public.users set is_active = false where id = pg_temp.id('archive');
  insert into public.platform_roles (organization_id, name, permissions)
    values (m.cabinet_id, 'Test ' || gen_random_uuid(), '{"can_assign_team": true}') returning id into v_role;
  insert into public.user_platform_roles (user_id, platform_role_id) values (pg_temp.id('affectation'), v_role);

  insert into public.client_portal_contacts (user_id, contact_name, email, client_org_id)
    values (pg_temp.id('approbateur'), 'Test', pg_temp.id('approbateur') || '@collegue.test', m.client_id) returning id into v_contact;
  insert into public.client_mission_access (contact_id, mission_id, permission, granted_by)
    values (v_contact, m.id, 'approver', pg_temp.id('chef'));
  insert into ids values ('contact', v_contact);
  insert into public.client_portal_contacts (contact_name, email, client_org_id)
    values ('Tiers', gen_random_uuid() || '@collegue.test', m.client_id) returning id into v_contact;
  insert into ids values ('contact_tiers', v_contact);

  select array_agg(id order by id) into a from (select id from public.control_assessments where mission_id = m.id order by id limit 3) x;
  update public.control_assessments set auditor_id = pg_temp.id('auditeur'), status = 'draft' where id = a[1];
  update public.control_assessments set auditor_id = pg_temp.id('auditeur'), status = 'submitted' where id = a[2];
  update public.control_assessments set auditor_id = pg_temp.id('chef'), status = 'draft' where id = a[3];
  insert into ids values ('brouillon', a[1]), ('soumis', a[2]), ('du_chef', a[3]);
  insert into public.assessment_validations (assessment_id, stage, decision, validated_by)
    values (a[2], 'auditor_submitted', 'approved', pg_temp.id('auditeur'));

  insert into public.org_quota_limits (organization_id, quota_key, limit_value) values (m.cabinet_id, 'test_acces', 1);

  -- Risques et politiques : une permission par compte ; deux approbateurs dans le cabinet.
  foreach v_who in array array['risques', 'redacteur', 'approbation', 'organisation'] loop
    insert into public.platform_roles (organization_id, name, permissions)
      values (m.cabinet_id, 'Test ' || gen_random_uuid(), jsonb_build_object(
        case v_who when 'risques' then 'can_manage_risks' when 'redacteur' then 'can_manage_policies'
          when 'organisation' then 'can_edit_organization' else 'can_approve_policies' end, true)
        || case v_who when 'risques' then '{"can_accept_risk": true}'::jsonb else '{}'::jsonb end)
      returning id into v_role;
    insert into public.user_platform_roles (user_id, platform_role_id) values (pg_temp.id(v_who), v_role);
  end loop;
  insert into public.user_platform_roles (user_id, platform_role_id) values (pg_temp.id('affectation'), v_role);

  -- « seul » : unique personne habilitée d'une autre organisation.
  v_org := gen_random_uuid(); v_auth := gen_random_uuid(); v_user := gen_random_uuid();
  insert into public.organizations (id, name, slug, types) values (v_org, 'Test seul', 'test-' || v_org, array['cabinet']);
  insert into auth.users (id, email, aud, role) values (v_auth, v_auth || '@collegue.test', 'authenticated', 'authenticated');
  insert into public.users (id, auth_id, organization_id, email, first_name, last_name, role)
    values (v_user, v_auth, v_org, v_auth || '@collegue.test', 'Test', 'seul', 'auditor');
  insert into public.platform_roles (organization_id, name, permissions)
    values (v_org, 'Test', '{"can_manage_policies": true, "can_approve_policies": true, "can_view_audit_trail": true}') returning id into v_role;
  insert into public.user_platform_roles (user_id, platform_role_id) values (v_user, v_role);
  insert into ids values ('seul', v_user), ('seul_auth', v_auth), ('org_seul', v_org);
  insert into public.organization_capabilities (org_id, capability, status)
    select o, c, 'active' from unnest(array[m.cabinet_id, v_org]) o, unnest(enum_range(null::public.org_capability)) c on conflict do nothing;

  foreach v_who in array array['risque', 'risque_revu', 'risque_accepte', 'risque_directive'] loop
    insert into public.risk_scenarios (organization_id, title, inherent_likelihood, inherent_impact)
      values (m.cabinet_id, 'Test ' || v_who, 2, 2) returning id into v_id;
    insert into ids values (v_who, v_id);
  end loop;
  insert into public.risk_scenarios (organization_id, title, inherent_likelihood, inherent_impact)
    values (m.cabinet_id, 'Test critique', 4, 4) returning id into v_id;
  insert into ids values ('risque_critique', v_id);
  insert into public.risk_reviews (organization_id, risk_scenario_id, decision) values (m.cabinet_id, pg_temp.id('risque_revu'), 'maintain');
  insert into public.risk_acceptances (organization_id, risk_scenario_id, residual_level) values (m.cabinet_id, pg_temp.id('risque_accepte'), 10);

  -- Directives du régulateur : une en attente, une vérifiée ; et une action interne.
  foreach v_who in array array['directive', 'directive_verifiee', 'action'] loop
    insert into public.risk_treatment_actions (organization_id, risk_scenario_id, description, due_date, origin, verification_status)
      values (m.cabinet_id, pg_temp.id('risque_directive'), 'Test', current_date,
        case v_who when 'action' then 'internal' else 'supervisor_directive' end,
        case v_who when 'directive_verifiee' then 'verified' else 'pending' end) returning id into v_id;
    insert into ids values (v_who, v_id);
  end loop;
  insert into public.audit_campaigns (organization_id, framework_id, name, period_label, period_start, period_end, status)
    values (m.cabinet_id, m.framework_id, 'Test', 'Test', current_date, current_date, 'active') returning id into v_id;
  insert into ids values ('campagne', v_id);
  insert into public.tenant_configs (organization_id, display_name) values (m.cabinet_id, 'Test') on conflict do nothing;

  foreach v_who in array array['pol_brouillon', 'pol_approbateur', 'pol_approuvee', 'pol_seul'] loop
    v_user := pg_temp.id(case v_who when 'pol_approbateur' then 'approbation' when 'pol_seul' then 'seul' else 'redacteur' end);
    v_org := case v_who when 'pol_seul' then pg_temp.id('org_seul') else m.cabinet_id end;
    insert into public.policies (organization_id, title, created_by) values (v_org, 'Test ' || v_who, v_user) returning id into v_id;
    insert into public.policy_versions (policy_id, organization_id, version_label, content, created_by, approved_at)
      values (v_id, v_org, 'v1', 'x', v_user, case v_who when 'pol_approuvee' then now() end) returning id into v_ver;
    update public.policies set current_version_id = v_ver, status = case v_who when 'pol_approuvee' then 'approved' else 'draft' end where id = v_id;
    insert into ids values (v_who, v_id), (v_who || '_v', v_ver);
  end loop;

  -- Risque d'une autre organisation.
  insert into public.risk_scenarios (organization_id, title, inherent_likelihood, inherent_impact)
    values (pg_temp.id('org_seul'), 'Test autrui', 2, 2) returning id into v_id;
  insert into ids values ('risque_autrui', v_id);

  -- Preuves : la mission ouverte, et une copie clôturée avec la même équipe et le même client.
  update public.missions set status = 'fieldwork' where id = m.id;
  v_id := gen_random_uuid();
  insert into public.missions (id, cabinet_id, client_id, framework_id, name, status, lead_auditor_id)
    values (v_id, m.cabinet_id, m.client_id, m.framework_id, 'Test clôturée', 'closure', pg_temp.id('chef'));
  insert into public.mission_members (mission_id, user_id, role) values (v_id, pg_temp.id('auditeur'), 'auditor') on conflict do nothing;
  insert into public.client_mission_access (contact_id, mission_id, permission, granted_by)
    values (pg_temp.id('contact'), v_id, 'approver', pg_temp.id('chef'));
  insert into ids values ('mission_close', v_id);
  foreach v_who in array array['mission', 'mission_close'] loop
    insert into public.documents (mission_id, uploaded_by, file_name, file_path)
      values (pg_temp.id(v_who), pg_temp.id('auditeur'), 'preuve', 'missions/' || pg_temp.id(v_who) || '/test-preuve') returning id into v_id;
    insert into ids values ('preuve_' || v_who, v_id);
    insert into storage.objects (bucket_id, name) values ('documents', 'missions/' || pg_temp.id(v_who) || '/test-preuve');
  end loop;

  -- Évaluation d'un auditeur qui quitte le cabinet, sur la mission clôturée.
  insert into public.control_assessments (mission_id, control_id, auditor_id, status)
    select pg_temp.id('mission_close'), control_id, pg_temp.id('partant'), 'approved' from public.control_assessments where id = a[1]
    returning id into v_id;
  insert into ids values ('evaluation_partant', v_id);
  -- Mission à l'étape des observations du client : un résultat par statut, chacun avec un constat.
  insert into public.missions (cabinet_id, client_id, framework_id, name, status, lead_auditor_id)
    values (m.cabinet_id, m.client_id, m.framework_id, 'Test observations client', 'client_review', pg_temp.id('chef')) returning id into v_ver;
  update public.missions set associate_id = pg_temp.id('organisation') where id = v_ver;
  insert into public.client_mission_access (contact_id, mission_id, permission, granted_by)
    values (pg_temp.id('contact'), v_ver, 'approver', pg_temp.id('chef'));
  foreach v_who in array array['draft', 'rejected', 'submitted', 'in_review', 'approved'] loop
    insert into public.control_assessments (mission_id, control_id, auditor_id, status)
      select v_ver, c.id, pg_temp.id('auditeur'), v_who::public.assessment_status
      from public.controls c join public.domains d on d.id = c.domain_id
      where d.framework_id = m.framework_id
        and not exists (select 1 from public.control_assessments x where x.mission_id = v_ver and x.control_id = c.id)
      order by c.id limit 1 returning id into v_id;
    insert into ids values ('client_' || v_who, v_id);
    insert into public.assessment_findings (assessment_id, ord, classification, description) values (v_id, 0, 'observation', 'Test');
  end loop;
  -- Observation retenue : contrôle rouvert, avec ce que le client a lu et une consigne interne.
  insert into public.result_contests (assessment_id, mission_id, reason, contested_by, shown_level, shown_findings, decision, response, instruction, response_by, response_at)
    values (pg_temp.id('client_draft'), v_ver, 'Motif', pg_temp.id('approbateur'), 'pc', '[{"description": "Copie vue"}]', 'changed', 'Réponse au client', 'Consigne interne', pg_temp.id('chef'), now());
  insert into ids values ('mission_client', v_ver);
  insert into public.assessment_observations (assessment_id, observation_text, observation_by) values (pg_temp.id('client_approved'), 'Question', pg_temp.id('approbateur'));
  update public.control_assessments set conformity_level = 'c', evidence_notes = 'Note interne' where id = pg_temp.id('client_in_review');
  insert into public.mission_scoping_notes (mission_id, version, content, shared_by, approval_requested) values (v_ver, 1, '{}', pg_temp.id('chef'), true) returning id into v_id;
  insert into ids values ('note', v_id);
  insert into public.mission_scope (mission_id, objectives) values (v_ver, 'Objectifs internes');
  insert into public.mission_independence (mission_id, user_id, answer, answered_at) values (pg_temp.id('mission'), pg_temp.id('chef'), 'none', now());
  insert into public.mission_calendar (mission_id, slot, start_date, end_date) values (pg_temp.id('mission'), 'internal_review', current_date, current_date + 5);
  insert into public.mission_closure_requests (mission_id, requested_by, requested_at) values (v_ver, pg_temp.id('chef'), now());
  insert into public.reports (mission_id, format, status, version, file_path) values (v_ver, 'pdf', 'ready', 1, 'test/rapport.pdf') returning id into v_id;
  insert into ids values ('rapport', v_id);
  insert into storage.objects (bucket_id, name) values ('mission-reports', 'test/rapport.pdf');
  -- Mission dont le chef a aussi le droit de composer les équipes.
  insert into public.missions (cabinet_id, client_id, framework_id, name, status, lead_auditor_id, associate_id)
    values (m.cabinet_id, m.client_id, m.framework_id, 'Test équipe', 'client_review', pg_temp.id('affectation'), pg_temp.id('redacteur')) returning id into v_id;
  insert into ids values ('mission_equipe', v_id);
  -- Contrôle renvoyé à une personne qui a quitté l'équipe.
  insert into public.control_assessments (mission_id, control_id, auditor_id, status)
    select pg_temp.id('mission_equipe'), control_id, pg_temp.id('partant'), 'rejected' from public.control_assessments where id = a[1] returning id into v_id;
  insert into ids values ('renvoye_partant', v_id);
  -- Mission qui démarre, et fiche client du cabinet pour les logos.
  insert into public.missions (cabinet_id, client_id, framework_id, name, status, lead_auditor_id)
    values (m.cabinet_id, m.client_id, m.framework_id, 'Test démarrage', 'initialization', pg_temp.id('chef')) returning id into v_id;
  insert into ids values ('mission_debut', v_id);
  select id into v_id from public.cabinet_clients where cabinet_id = m.cabinet_id limit 1;
  if v_id is null then
    insert into public.cabinet_clients (cabinet_id, client_org_id) values (m.cabinet_id, m.client_id) returning id into v_id;
  end if;
  insert into ids values ('fiche_client', v_id);

  -- Fournisseur : le client de la mission, évalué par le cabinet. Une évaluation en cours, une remise.
  insert into public.organization_relationships (actor_org_id, target_org_id, nature, status)
    values (m.cabinet_id, m.client_id, 'supplier', 'active')
    on conflict do nothing;
  select id into v_ver from public.organization_relationships
    where actor_org_id = m.cabinet_id and target_org_id = m.client_id and nature = 'supplier' limit 1;
  foreach v_who in array array['self_assessment', 'soumise'] loop
    insert into public.vendor_assessment (relationship_id, framework_id, status) values (v_ver, m.framework_id, v_who) returning id into v_id;
    insert into ids values ('fournisseur_' || v_who, v_id);
    insert into storage.objects (bucket_id, name) values ('documents', 'vendor-assessments/' || v_id || '/x/test-preuve');
  end loop;

  -- Portail client : ce que le client reçoit de l'équipe d'audit.
  foreach v_who in array array['a_repondre', 'repondue', 'a_realiser', 'a_verifier'] loop
    insert into public.corrective_action_requests (mission_id, assessment_id, code, finding_classification, description, deadline, status, created_by)
      values (m.id, a[1], 'TEST-' || v_who, 'minor_nc', 'Test', current_date, case v_who when 'repondue' then 'client_responded' when 'a_realiser' then 'in_progress' when 'a_verifier' then 'proof_submitted' else 'open' end, pg_temp.id('chef'))
      returning id into v_id;
    insert into ids values ('car_' || v_who, v_id);
    insert into public.corrective_action_events (action_id, mission_id, kind, body) values (v_id, m.id, 'responded', 'Test') returning id into v_ver;
    if v_who = 'a_verifier' then
      insert into public.corrective_action_proofs (event_id, action_id, mission_id, file_path, file_name, file_size) values (v_ver, v_id, m.id, 'test/preuve.pdf', 'Preuve.pdf', 1);
      insert into storage.objects (bucket_id, name) values ('action-proofs', 'test/preuve.pdf'), ('action-proofs', 'test/jamais-envoyee.pdf');
    end if;
  end loop;
  -- Plan d'action en préparation, puis plan envoyé d'une autre mission du même client.
  insert into public.assessment_findings (assessment_id, ord, classification, description) values (a[1], 90, 'minor_nc', 'Écart du plan') returning id into v_ver;
  insert into public.mission_action_plans (mission_id) values (m.id) on conflict (mission_id) do update set sent_at = null;
  insert into public.action_plan_items (mission_id, title, state) values (m.id, 'Brouillon', 'kept') returning id into v_id;
  insert into ids values ('plan_action', v_id);
  insert into public.action_plan_item_findings (finding_id, item_id) values (v_ver, v_id);
  insert into public.client_action_items (mission_id, title, due_date, created_by) values (m.id, 'Test', current_date, pg_temp.id('chef')) returning id into v_id;
  insert into ids values ('recommandation', v_id);
  insert into public.interview_schedules (mission_id, auditor_id, title, scheduled_date, scheduled_time, notes)
    values (m.id, pg_temp.id('auditeur'), 'Test', current_date, '10:00', 'Note interne') returning id into v_id;
  insert into ids values ('entretien', v_id);
  insert into public.audit_topics (mission_id, name) values (m.id, 'Test sujet') returning id into v_ver;
  insert into public.interview_topics (interview_id, topic_id) values (v_id, v_ver);
  insert into public.interview_reschedule_requests (interview_id, mission_id, message, requested_by) values (v_id, m.id, 'Test', pg_temp.id('approbateur'));
  insert into public.assessment_evidence_gaps (assessment_id, reason, evidence_names, created_by) values (pg_temp.id('soumis'), 'seen_on_site', array['Test'], pg_temp.id('auditeur'));
  delete from public.mission_evidence_requests where mission_id = m.id;
  insert into public.mission_evidence_requests (mission_id, evidence_catalog_id, requested_by) select m.id, e.id, pg_temp.id('auditeur') from public.evidence_catalog e limit 1 returning id into v_ver;
  insert into public.assessment_waits (assessment_id, request_id, created_by) values (pg_temp.id('brouillon'), v_ver, pg_temp.id('auditeur'));
  -- Contact en lecture seule, et questionnaires : mission en cours, mission clôturée.
  v_auth := gen_random_uuid(); v_user := gen_random_uuid();
  insert into auth.users (id, email, aud, role) values (v_auth, v_auth || '@collegue.test', 'authenticated', 'authenticated');
  insert into public.users (id, auth_id, organization_id, email, first_name, last_name, role) values (v_user, v_auth, m.client_id, v_auth || '@collegue.test', 'Test', 'lecteur', 'client');
  insert into ids values ('lecteur', v_user), ('lecteur_auth', v_auth);
  insert into public.client_portal_contacts (user_id, contact_name, email, client_org_id) values (v_user, 'Test', v_auth || '@collegue.test', m.client_id) returning id into v_contact;
  insert into public.client_mission_access (contact_id, mission_id, permission, granted_by) values (v_contact, m.id, 'viewer', pg_temp.id('chef'));
  delete from public.questionnaire_instances where mission_id = m.id;
  foreach v_who in array array['questionnaire', 'questionnaire_clos'] loop
    insert into public.questionnaire_instances (mission_id, template_id, snapshot)
      select case v_who when 'questionnaire' then m.id else pg_temp.id('mission_close') end, t.id, '{}' from public.questionnaire_templates t limit 1 returning id into v_id;
    insert into ids values (v_who, v_id);
    insert into public.questionnaire_responses (instance_id, question_code, response, skip_reason, responded_by) values
      (v_id, 'TEST-1', '{"value": "a"}', null, pg_temp.id('approbateur')),
      (v_id, 'TEST-3', '{"value": "a"}', null, v_user), (v_id, 'TEST-4', '{"value": null}', 'unknown', v_user);
    insert into public.questionnaire_responses (instance_id, question_code, response, is_prefilled, responded_by) values (v_id, 'TEST-PRE', '{"value": "a"}', true, v_user);
  end loop;
  insert into public.evidence_catalog (control_id, name) select control_id, 'Test ' || gen_random_uuid() from public.control_assessments where id = a[1] returning id into v_ver;
  insert into public.mission_evidence_requests (mission_id, evidence_catalog_id, requested_by) values (m.id, v_ver, pg_temp.id('chef')) returning id into v_id;
  insert into ids values ('demande', v_id);
  insert into public.assessment_validations (assessment_id, stage, decision, comment, validated_by) values
    (pg_temp.id('evaluation_partant'), 'lead_review', 'rejected', 'Test interne', pg_temp.id('chef')),
    (pg_temp.id('evaluation_partant'), 'client_review', 'approved', null, pg_temp.id('approbateur'));
  insert into public.mission_review_agreements (mission_id, requested_by, requested_at) values (m.id, pg_temp.id('chef'), now());
  insert into public.mission_review_agreements (mission_id, requested_by, requested_at) values (pg_temp.id('mission_client'), pg_temp.id('chef'), now());
end $$;

insert into essais (qui, quoi, attendu, sql) values
  -- Auditeur affecté, sans permission
  ('auditeur', 'saisir ses travaux', 'permis', $q$update public.control_assessments set evidence_notes = 'x', observations = 'x', conformity_level = 'c' where id = pg_temp.id('brouillon')$q$),
  ('auditeur', 'approuver son propre contrôle', 'refus', $q$update public.control_assessments set status = 'approved' where id = pg_temp.id('brouillon')$q$),
  ('auditeur', 'soumettre sans passer par le serveur', 'refus', $q$update public.control_assessments set status = 'submitted' where id = pg_temp.id('brouillon')$q$),
  ('auditeur', 'réaffecter son contrôle', 'refus', $q$update public.control_assessments set auditor_id = pg_temp.id('chef') where id = pg_temp.id('brouillon')$q$),
  ('auditeur', 'justifier un écart sans passer par le serveur', 'refus', $q$update public.control_assessments set conformity_override_reason = 'x' where id = pg_temp.id('brouillon')$q$),
  ('auditeur', 'modifier un contrôle déjà soumis', 'refus', $q$update public.control_assessments set observations = 'x' where id = pg_temp.id('soumis')$q$),
  ('auditeur', 'modifier le contrôle d''un collègue', 'refus', $q$update public.control_assessments set observations = 'x' where id = pg_temp.id('du_chef')$q$),
  ('auditeur', 'supprimer une évaluation', 'refus', $q$delete from public.control_assessments where id = pg_temp.id('brouillon')$q$),
  ('auditeur', 'enregistrer une validation', 'refus', $q$insert into public.assessment_validations (assessment_id, stage, decision, validated_by) values (pg_temp.id('brouillon'), 'lead_review', 'approved', pg_temp.id('auditeur'))$q$),
  ('auditeur', 'ouvrir un accès portail', 'refus', $q$insert into public.client_mission_access (contact_id, mission_id, permission, granted_by) values (pg_temp.id('contact_tiers'), pg_temp.id('mission'), 'approver', pg_temp.id('auditeur'))$q$),
  ('auditeur', 'changer un rôle au portail', 'refus', $q$update public.client_mission_access set permission = 'viewer' where contact_id = pg_temp.id('contact')$q$),
  ('auditeur', 'retirer un accès portail', 'refus', $q$delete from public.client_mission_access where contact_id = pg_temp.id('contact')$q$),
  ('auditeur', 'lire les quotas du cabinet', 'permis', $q$select 1 from public.org_quota_limits where organization_id = pg_temp.id('cabinet')$q$),
  ('auditeur', 'modifier un quota', 'refus', $q$update public.org_quota_limits set limit_value = 999 where organization_id = pg_temp.id('cabinet')$q$),
  ('auditeur', 'supprimer un quota', 'refus', $q$delete from public.org_quota_limits where organization_id = pg_temp.id('cabinet')$q$),
  ('auditeur', 'ajouter un abonnement', 'refus', $q$insert into public.org_subscriptions (organization_id, product_key, status) values (pg_temp.id('cabinet'), 'test', 'active')$q$),
  ('auditeur', 'modifier un abonnement', 'refus', $q$update public.org_subscriptions set unit_price = 0 where organization_id = pg_temp.id('cabinet')$q$),
  -- Chef de mission
  ('chef', 'saisir ses propres travaux', 'permis', $q$update public.control_assessments set observations = 'x' where id = pg_temp.id('du_chef')$q$),
  ('chef', 'réécrire les travaux d''un auditeur', 'refus', $q$update public.control_assessments set observations = 'x' where id = pg_temp.id('soumis')$q$),
  ('chef', 'approuver sans passer par le serveur', 'refus', $q$update public.control_assessments set status = 'approved' where id = pg_temp.id('soumis')$q$),
  ('chef', 'effacer une validation', 'refus', $q$delete from public.assessment_validations where assessment_id = pg_temp.id('soumis')$q$),
  ('chef', 'changer un rôle au portail', 'permis', $q$update public.client_mission_access set permission = 'viewer' where contact_id = pg_temp.id('contact')$q$),
  ('chef', 'déplacer un accès vers un autre contact', 'refus', $q$update public.client_mission_access set contact_id = pg_temp.id('contact_tiers') where contact_id = pg_temp.id('contact')$q$),
  -- Membre ayant can_assign_team
  ('affectation', 'changer un rôle au portail', 'permis', $q$update public.client_mission_access set permission = 'contributor' where contact_id = pg_temp.id('contact')$q$),
  -- Client approbateur
  ('approbateur', 'enregistrer une validation', 'refus', $q$insert into public.assessment_validations (assessment_id, stage, decision, validated_by) values (pg_temp.id('soumis'), 'client_review', 'approved', pg_temp.id('approbateur'))$q$),
  ('approbateur', 'modifier une évaluation', 'refus', $q$update public.control_assessments set status = 'approved' where id = pg_temp.id('soumis')$q$),
  -- Portail client (00400) : le client répond, il ne décide pas à la place de l'équipe
  ('approbateur', 'répondre à une action sans passer par le serveur', 'refus', $q$update public.corrective_action_requests set client_action = 'x', client_root_cause = 'x', client_target_date = current_date, client_responsible_id = pg_temp.id('contact'), status = 'client_responded' where id = pg_temp.id('car_a_repondre')$q$),
  ('approbateur', 'accepter sa propre action corrective', 'refus', $q$update public.corrective_action_requests set status = 'verified', verification_status = 'accepted' where id = pg_temp.id('car_repondue')$q$),
  ('approbateur', 'terminer une action par le seul statut', 'refus', $q$update public.corrective_action_requests set status = 'closed' where id = pg_temp.id('car_a_repondre')$q$),
  ('approbateur', 'répondre en repoussant l''échéance', 'refus', $q$update public.corrective_action_requests set client_action = 'x', status = 'client_responded', deadline = current_date + 90 where id = pg_temp.id('car_a_repondre')$q$),
  ('approbateur', 'changer sa réponse pendant l''examen', 'refus', $q$update public.corrective_action_requests set client_action = 'y' where id = pg_temp.id('car_repondue')$q$),
  ('auditeur', 'lire une action corrective', 'permis', $q$select 1 from public.corrective_action_requests where id = pg_temp.id('car_a_repondre')$q$),
  ('auditeur', 'accepter une réponse sans passer par le serveur', 'refus', $q$update public.corrective_action_requests set status = 'verified', verification_status = 'accepted' where id = pg_temp.id('car_repondue')$q$),
  ('chef', 'supprimer une action et ses échanges', 'refus', $q$delete from public.corrective_action_requests where id = pg_temp.id('car_repondue')$q$),
  ('auditeur', 'modifier une action corrective', 'refus', $q$update public.corrective_action_requests set deadline = current_date + 90 where id = pg_temp.id('car_a_repondre')$q$),
  -- Plan d'action (00405) : échanges en ajout seul, écrits par le serveur
  ('approbateur', 'repousser sa date limite de réponse', 'refus', $q$update public.corrective_action_requests set response_due_date = current_date + 90 where id = pg_temp.id('car_a_repondre')$q$),
  ('approbateur', 'lire l''historique d''une action', 'permis', $q$select 1 from public.corrective_action_events where action_id = pg_temp.id('car_repondue')$q$),
  ('approbateur', 'écrire dans l''historique', 'refus', $q$insert into public.corrective_action_events (action_id, mission_id, kind) values (pg_temp.id('car_repondue'), pg_temp.id('mission'), 'accepted')$q$),
  ('approbateur', 'effacer un échange', 'refus', $q$delete from public.corrective_action_events where action_id = pg_temp.id('car_repondue')$q$),
  ('approbateur', 'répondre par la fonction du serveur', 'refus', $q$select public.respond_to_action(pg_temp.id('car_a_repondre'), pg_temp.id('approbateur'), 'x', 'x', null, current_date, null, null)$q$),
  ('auditeur', 'lire l''historique d''une action', 'permis', $q$select 1 from public.corrective_action_events where action_id = pg_temp.id('car_repondue')$q$),
  ('auditeur', 'réécrire un échange', 'refus', $q$update public.corrective_action_events set body = 'x' where action_id = pg_temp.id('car_repondue')$q$),
  ('chef', 'décider par la fonction du serveur', 'refus', $q$select public.decide_action(pg_temp.id('car_repondue'), pg_temp.id('chef'), 'x', 'accepted', null, 15, null)$q$),
  ('serveur', 'enregistrer une réponse du client', 'permis', $q$select 1 where public.respond_to_action(pg_temp.id('car_a_repondre'), pg_temp.id('approbateur'), 'x', 'x', null, current_date, null, null)$q$),
  ('serveur', 'répondre deux fois', 'refus', $q$select 1 where public.respond_to_action(pg_temp.id('car_repondue'), pg_temp.id('approbateur'), 'x', 'x', null, current_date, null, null)$q$),
  ('serveur', 'demander une précision', 'permis', $q$select 1 where public.decide_action(pg_temp.id('car_repondue'), pg_temp.id('chef'), 'x', 'precision', 'x', 15, (select updated_at from public.corrective_action_requests where id = pg_temp.id('car_repondue')))$q$),
  ('serveur', 'accepter une réponse remplacée depuis', 'refus', $q$select 1 where public.decide_action(pg_temp.id('car_repondue'), pg_temp.id('chef'), 'x', 'accepted', null, 15, '2020-01-01')$q$),
  -- Preuve de réalisation (00408) : envoyée et décidée par le serveur
  ('approbateur', 'lire une preuve', 'permis', $q$select 1 from public.corrective_action_proofs where action_id = pg_temp.id('car_a_verifier')$q$),
  ('approbateur', 'ouvrir le fichier d''une preuve', 'permis', $q$select 1 from storage.objects where bucket_id = 'action-proofs' and name = 'test/preuve.pdf'$q$),
  ('approbateur', 'ouvrir un fichier jamais envoyé', 'refus', $q$select 1 from storage.objects where bucket_id = 'action-proofs' and name = 'test/jamais-envoyee.pdf'$q$),
  ('approbateur', 'déposer un fichier de preuve sans le serveur', 'refus', $q$insert into storage.objects (bucket_id, name) values ('action-proofs', 'test/x.pdf')$q$),
  ('approbateur', 'remplacer le fichier d''une preuve', 'refus', $q$update storage.objects set name = 'test/y.pdf' where bucket_id = 'action-proofs' and name = 'test/preuve.pdf'$q$),
  ('approbateur', 'effacer une preuve', 'refus', $q$delete from public.corrective_action_proofs where action_id = pg_temp.id('car_a_verifier')$q$),
  ('auditeur', 'lire une preuve', 'permis', $q$select 1 from public.corrective_action_proofs where action_id = pg_temp.id('car_a_verifier')$q$),
  ('auditeur', 'ouvrir le fichier d''une preuve', 'permis', $q$select 1 from storage.objects where bucket_id = 'action-proofs' and name = 'test/preuve.pdf'$q$),
  ('auditeur', 'ouvrir un fichier jamais envoyé', 'refus', $q$select 1 from storage.objects where bucket_id = 'action-proofs' and name = 'test/jamais-envoyee.pdf'$q$),
  ('auditeur', 'déposer un fichier de preuve sans le serveur', 'refus', $q$insert into storage.objects (bucket_id, name) values ('action-proofs', 'test/x.pdf')$q$),
  ('auditeur', 'remplacer le fichier d''une preuve', 'refus', $q$update storage.objects set name = 'test/y.pdf' where bucket_id = 'action-proofs' and name = 'test/preuve.pdf'$q$),
  ('auditeur', 'effacer une preuve', 'refus', $q$delete from public.corrective_action_proofs where action_id = pg_temp.id('car_a_verifier')$q$),
  ('approbateur', 'ajouter une ligne de preuve', 'refus', $q$insert into public.corrective_action_proofs (event_id, action_id, mission_id, file_path, file_name, file_size) select id, action_id, mission_id, 'test/jamais-envoyee.pdf', 'x', 1 from public.corrective_action_events where action_id = pg_temp.id('car_a_verifier')$q$),
  ('approbateur', 'déclarer une action terminée sans le serveur', 'refus', $q$update public.corrective_action_requests set status = 'proof_submitted' where id = pg_temp.id('car_a_realiser')$q$),
  ('approbateur', 'envoyer une preuve par la fonction du serveur', 'refus', $q$select public.submit_action_proof(pg_temp.id('car_a_realiser'), pg_temp.id('approbateur'), 'x', null, jsonb_build_array(jsonb_build_object('path', 'test/b.pdf', 'name', 'b.pdf', 'size', 5)))$q$),
  ('serveur', 'enregistrer une preuve et son fichier', 'permis', $q$with x as materialized (select public.submit_action_proof(pg_temp.id('car_a_realiser'), pg_temp.id('approbateur'), 'x', null, jsonb_build_array(jsonb_build_object('path', 'test/b.pdf', 'name', 'b.pdf', 'size', 5))) ok) select 1 from x where ok; select 1 from public.corrective_action_proofs where file_path = 'test/b.pdf'$q$),
  ('serveur', 'envoyer une preuve avant l''accord sur le plan', 'refus', $q$select 1 where public.submit_action_proof(pg_temp.id('car_repondue'), pg_temp.id('approbateur'), 'x', null, jsonb_build_array(jsonb_build_object('path', 'test/b.pdf', 'name', 'b.pdf', 'size', 5)))$q$),
  ('serveur', 'envoyer une preuve sans fichier', 'refus', $q$select 1 where public.submit_action_proof(pg_temp.id('car_a_realiser'), pg_temp.id('approbateur'), 'x', null, '[]')$q$),
  ('serveur', 'accepter un plan : l''action reste à réaliser', 'permis', $q$with x as materialized (select public.decide_action(pg_temp.id('car_repondue'), pg_temp.id('chef'), 'x', 'accepted', null, 15, null) ok) select 1 from x where ok; select 1 from public.corrective_action_requests where id = pg_temp.id('car_repondue') and status = 'in_progress'$q$),
  ('serveur', 'accepter une preuve', 'permis', $q$select 1 where public.decide_action(pg_temp.id('car_a_verifier'), pg_temp.id('chef'), 'x', 'proof_accepted', null, 15, null)$q$),
  ('serveur', 'refuser une preuve', 'permis', $q$select 1 where public.decide_action(pg_temp.id('car_a_verifier'), pg_temp.id('chef'), 'x', 'proof_rejected', 'x', 15, null)$q$),
  ('serveur', 'accepter une preuve jamais envoyée', 'refus', $q$select 1 where public.decide_action(pg_temp.id('car_a_realiser'), pg_temp.id('chef'), 'x', 'proof_accepted', null, 15, null)$q$),
  ('serveur', 'clore sans preuve avec un motif', 'permis', $q$select 1 where public.decide_action(pg_temp.id('car_a_realiser'), pg_temp.id('chef'), 'x', 'closed_without_proof', 'x', 15, null)$q$),
  ('serveur', 'clore sans preuve ni motif', 'refus', $q$select 1 where public.decide_action(pg_temp.id('car_a_realiser'), pg_temp.id('chef'), 'x', 'closed_without_proof', null, 15, null)$q$),
  ('serveur', 'décider sans réponse du client', 'refus', $q$select 1 where public.decide_action(pg_temp.id('car_a_repondre'), pg_temp.id('chef'), 'x', 'accepted', null, 15, null)$q$),
  ('approbateur', 'avancer une recommandation', 'permis', $q$update public.client_action_items set status = 'done' where id = pg_temp.id('recommandation')$q$),
  ('approbateur', 'repousser la date d''une recommandation', 'refus', $q$update public.client_action_items set due_date = current_date + 90 where id = pg_temp.id('recommandation')$q$),
  ('auditeur', 'modifier une recommandation', 'permis', $q$update public.client_action_items set due_date = current_date + 90 where id = pg_temp.id('recommandation')$q$),
  ('approbateur', 'lire la fiche de travail d''un entretien', 'refus', $q$select 1 from public.interview_schedules where id = pg_temp.id('entretien')$q$),
  ('approbateur', 'consulter un entretien', 'permis', $q$select 1 from public.client_mission_interviews(pg_temp.id('mission')) i where i.id = pg_temp.id('entretien') and i.topics = array['Test sujet']$q$),
  ('approbateur', 'lire une note d''entretien au portail', 'refus', $q$select 1 from public.client_mission_interviews(pg_temp.id('mission')) i where i::text like '%Note interne%'$q$),
  ('seul', 'consulter les entretiens du client d''un autre cabinet', 'refus', $q$select 1 from public.client_mission_interviews(pg_temp.id('mission'))$q$),
  ('auditeur', 'lire la fiche de travail d''un entretien', 'permis', $q$select 1 from public.interview_schedules where id = pg_temp.id('entretien') and notes = 'Note interne'$q$),
  -- Questionnaire (00409)
  ('approbateur', 'répondre au questionnaire', 'permis', $q$insert into public.questionnaire_responses (instance_id, question_code, response, responded_by) values (pg_temp.id('questionnaire'), 'TEST-2', '{"value": "a"}', pg_temp.id('approbateur'))$q$),
  ('approbateur', 'répondre au nom d''un auditeur', 'refus', $q$insert into public.questionnaire_responses (instance_id, question_code, response, responded_by) values (pg_temp.id('questionnaire'), 'TEST-2', '{"value": "a"}', pg_temp.id('chef'))$q$),
  ('approbateur', 'faire passer sa réponse pour une saisie de l''équipe', 'refus', $q$insert into public.questionnaire_responses (instance_id, question_code, response, responded_by, entered_by_auditor) values (pg_temp.id('questionnaire'), 'TEST-2', '{"value": "a"}', pg_temp.id('approbateur'), true)$q$),
  ('approbateur', 'corriger sa réponse', 'permis', $q$update public.questionnaire_responses set response = '{"value": "b"}' where instance_id = pg_temp.id('questionnaire') and question_code = 'TEST-1'$q$),
  ('approbateur', 'corriger la réponse d''un collègue', 'refus', $q$update public.questionnaire_responses set response = '{"value": "b"}', responded_by = pg_temp.id('approbateur') where instance_id = pg_temp.id('questionnaire') and question_code = 'TEST-3'$q$),
  ('approbateur', 'compléter un « je ne sais pas » d''un collègue', 'permis', $q$insert into public.questionnaire_responses (instance_id, question_code, response, skip_reason, responded_by) values (pg_temp.id('questionnaire'), 'TEST-4', '{"value": "b"}', null, pg_temp.id('approbateur')) on conflict (instance_id, question_code) do update set response = excluded.response, skip_reason = excluded.skip_reason, responded_by = excluded.responded_by$q$),
  ('approbateur', 'corriger sa réponse après la clôture', 'refus', $q$update public.questionnaire_responses set response = '{"value": "b"}' where instance_id = pg_temp.id('questionnaire_clos')$q$),
  ('approbateur', 'répondre après la clôture', 'refus', $q$insert into public.questionnaire_responses (instance_id, question_code, response, responded_by) values (pg_temp.id('questionnaire_clos'), 'TEST-2', '{"value": "a"}', pg_temp.id('approbateur'))$q$),
  ('approbateur', 'corriger une réponse préremplie', 'permis', $q$update public.questionnaire_responses set response = '{"value": "b"}', responded_by = pg_temp.id('approbateur') where instance_id = pg_temp.id('questionnaire') and question_code = 'TEST-PRE'$q$),
  ('lecteur', 'répondre au questionnaire en lecture seule', 'refus', $q$insert into public.questionnaire_responses (instance_id, question_code, response, responded_by) values (pg_temp.id('questionnaire'), 'TEST-2', '{"value": "a"}', pg_temp.id('lecteur'))$q$),
  ('auditeur', 'saisir une réponse pour le client', 'permis', $q$insert into public.questionnaire_responses (instance_id, question_code, response, responded_by, entered_by_auditor) values (pg_temp.id('questionnaire'), 'TEST-2', '{"value": "a"}', pg_temp.id('auditeur'), true)$q$),
  -- Une demande suit les documents reçus (00409)
  ('serveur', 'recevoir le document demandé', 'permis', $q$insert into public.documents (mission_id, uploaded_by, file_name, file_path, evidence_request_id) values (pg_temp.id('mission'), pg_temp.id('approbateur'), 'x', 'x', pg_temp.id('demande')); select 1 from public.mission_evidence_requests where id = pg_temp.id('demande') and status = 'uploaded'$q$),
  ('serveur', 'recevoir un document sans rapport', 'refus', $q$insert into public.documents (mission_id, uploaded_by, file_name, file_path) values (pg_temp.id('mission'), pg_temp.id('approbateur'), 'x', 'x'); select 1 from public.mission_evidence_requests where id = pg_temp.id('demande') and status = 'uploaded'$q$),
  ('serveur', 'retirer le document reçu', 'permis', $q$insert into public.documents (mission_id, uploaded_by, file_name, file_path, evidence_request_id) values (pg_temp.id('mission'), pg_temp.id('approbateur'), 'x', 'x', pg_temp.id('demande')); delete from public.documents where evidence_request_id = pg_temp.id('demande'); select 1 from public.mission_evidence_requests where id = pg_temp.id('demande') and status = 'pending'$q$),
  ('serveur', 'demander une autre version : l''ancien document ne suffit plus', 'permis', $q$insert into public.documents (mission_id, uploaded_by, file_name, file_path, evidence_request_id, created_at) values (pg_temp.id('mission'), pg_temp.id('approbateur'), 'x', 'x', pg_temp.id('demande'), now() - interval '2 days'); update public.mission_evidence_requests set status = 'reissued', auditor_decided_at = now() - interval '1 day' where id = pg_temp.id('demande'); insert into public.documents (mission_id, uploaded_by, file_name, file_path) values (pg_temp.id('mission'), pg_temp.id('approbateur'), 'y', 'y'); select 1 from public.mission_evidence_requests where id = pg_temp.id('demande') and status = 'reissued'$q$),
  ('serveur', 'recevoir l''autre version', 'permis', $q$update public.mission_evidence_requests set status = 'reissued', auditor_decided_at = now() - interval '1 day' where id = pg_temp.id('demande'); insert into public.documents (mission_id, uploaded_by, file_name, file_path, evidence_request_id) values (pg_temp.id('mission'), pg_temp.id('approbateur'), 'x', 'x', pg_temp.id('demande')); select 1 from public.mission_evidence_requests where id = pg_temp.id('demande') and status = 'uploaded'$q$),
  ('serveur', 'garder un refus à trancher malgré un document', 'permis', $q$update public.mission_evidence_requests set status = 'declined_by_client' where id = pg_temp.id('demande'); insert into public.documents (mission_id, uploaded_by, file_name, file_path, evidence_request_id) values (pg_temp.id('mission'), pg_temp.id('approbateur'), 'x', 'x', pg_temp.id('demande')); select 1 from public.mission_evidence_requests where id = pg_temp.id('demande') and status = 'declined_by_client'$q$),
  ('serveur', 'supprimer une mission avec ses documents et demandes', 'permis', $q$insert into public.documents (mission_id, uploaded_by, file_name, file_path, evidence_request_id) values (pg_temp.id('mission'), pg_temp.id('approbateur'), 'x', 'x', pg_temp.id('demande')); delete from public.missions where id = pg_temp.id('mission_debut'); select 1 where not exists (select 1 from public.missions where id = pg_temp.id('mission_debut'))$q$),
  ('approbateur', 'recalculer les demandes sans passer par le serveur', 'refus', $q$select public.refresh_evidence_requests(pg_temp.id('mission'))$q$),
  ('approbateur', 'annuler un entretien', 'refus', $q$update public.interview_schedules set status = 'cancelled' where id = pg_temp.id('entretien')$q$),
  ('approbateur', 'voir que sa demande d''un autre horaire est en cours', 'permis', $q$select 1 from public.client_mission_interviews(pg_temp.id('mission')) i where i.id = pg_temp.id('entretien') and i.reschedule_requested_at is not null$q$),
  ('approbateur', 'lire directement les demandes d''horaire', 'refus', $q$select 1 from public.interview_reschedule_requests$q$),
  ('approbateur', 'demander un autre horaire sans passer par le serveur', 'refus', $q$insert into public.interview_reschedule_requests (interview_id, mission_id, message) values (pg_temp.id('entretien'), pg_temp.id('mission'), 'x')$q$),
  ('auditeur', 'lire la demande d''un autre horaire', 'permis', $q$select 1 from public.interview_reschedule_requests where interview_id = pg_temp.id('entretien')$q$),
  ('seul', 'lire les demandes d''horaire d''un autre cabinet', 'refus', $q$select 1 from public.interview_reschedule_requests where interview_id = pg_temp.id('entretien')$q$),
  ('auditeur', 'fermer une demande d''horaire sans prévenir le client', 'refus', $q$update public.interview_reschedule_requests set handled_at = now()$q$),
  ('auditeur', 'changer l''horaire ferme la demande', 'permis', $q$update public.interview_schedules set scheduled_time = '15:00' where id = pg_temp.id('entretien'); select 1 from public.interview_reschedule_requests where interview_id = pg_temp.id('entretien') and handled_at is not null$q$),
  ('auditeur', 'changer le lieu garde la demande', 'permis', $q$update public.interview_schedules set location = 'Salle C' where id = pg_temp.id('entretien'); select 1 from public.interview_reschedule_requests where interview_id = pg_temp.id('entretien') and handled_at is null$q$),
  ('serveur', 'ouvrir une demande d''horaire sur un entretien annulé', 'erreur 23514 interview_not_ahead', $q$update public.interview_schedules set status = 'cancelled' where id = pg_temp.id('entretien'); insert into public.interview_reschedule_requests (interview_id, mission_id, message) values (pg_temp.id('entretien'), pg_temp.id('mission'), 'x')$q$),
  ('auditeur', 'annuler un entretien', 'permis', $q$update public.interview_schedules set status = 'cancelled' where id = pg_temp.id('entretien')$q$),
  ('approbateur', 'lire une demande de document', 'permis', $q$select 1 from public.mission_evidence_requests where id = pg_temp.id('demande')$q$),
  ('approbateur', 'classer une demande de document', 'refus', $q$update public.mission_evidence_requests set status = 'accepted' where id = pg_temp.id('demande')$q$),
  ('serveur', 'enregistrer un refus de document', 'permis', $q$update public.mission_evidence_requests set status = 'declined_by_client' where id = pg_temp.id('demande')$q$),
  ('approbateur', 'lire un commentaire de relecture interne', 'refus', $q$select 1 from public.assessment_validations where assessment_id = pg_temp.id('evaluation_partant') and stage = 'lead_review'$q$),
  ('approbateur', 'corriger ses coordonnées', 'permis', $q$update public.users set phone = '+221', job_title = 'x' where id = pg_temp.id('approbateur')$q$),
  ('approbateur', 'changer son adresse de connexion', 'refus', $q$update public.users set email = 'x@collegue.test' where id = pg_temp.id('approbateur')$q$),
  ('approbateur', 'repousser l''expiration de son mot de passe', 'refus', $q$update public.users set password_changed_at = now() where id = pg_temp.id('approbateur')$q$),
  ('approbateur', 'falsifier sa dernière connexion', 'refus', $q$update public.users set last_sign_in_at = now() where id = pg_temp.id('approbateur')$q$),
  ('approbateur', 'changer la date de création de son compte', 'refus', $q$update public.users set created_at = '2020-01-01' where id = pg_temp.id('approbateur')$q$),
  ('auditeur', 'changer son adresse de connexion', 'refus', $q$update public.users set email = 'x@collegue.test' where id = pg_temp.id('auditeur')$q$),
  ('auditeur', 'repousser l''expiration de son mot de passe', 'refus', $q$update public.users set password_changed_at = now() where id = pg_temp.id('auditeur')$q$),
  ('auditeur', 'falsifier sa dernière connexion', 'refus', $q$update public.users set last_sign_in_at = now() where id = pg_temp.id('auditeur')$q$),
  ('auditeur', 'changer la date de création de son compte', 'refus', $q$update public.users set created_at = '2020-01-01' where id = pg_temp.id('auditeur')$q$),
  ('auditeur', 'corriger ses coordonnées', 'permis', $q$update public.users set first_name = 'A', last_name = 'B', phone = '+221', job_title = 'x' where id = pg_temp.id('auditeur')$q$),
  ('approbateur', 'devenir auditeur', 'refus', $q$update public.users set role = 'auditor' where id = pg_temp.id('approbateur')$q$),
  ('approbateur', 'modifier un autre profil', 'refus', $q$update public.users set phone = '+221' where id = pg_temp.id('chef')$q$),
  ('approbateur', 'lire une décision du client', 'permis', $q$select 1 from public.assessment_validations where assessment_id = pg_temp.id('evaluation_partant') and stage = 'client_review'$q$),
  -- Risques : lecture pour tous, écriture avec can_manage_risks
  ('auditeur', 'lire un risque', 'permis', $q$select 1 from public.risk_scenarios where id = pg_temp.id('risque')$q$),
  ('auditeur', 'créer un risque', 'refus', $q$insert into public.risk_scenarios (organization_id, title, inherent_likelihood, inherent_impact) values (pg_temp.id('cabinet'), 'x', 1, 1)$q$),
  ('auditeur', 'minorer un risque', 'refus', $q$update public.risk_scenarios set inherent_impact = 1 where id = pg_temp.id('risque')$q$),
  ('auditeur', 'supprimer un risque', 'refus', $q$delete from public.risk_scenarios where id = pg_temp.id('risque')$q$),
  ('auditeur', 'enregistrer une revue de risque', 'refus', $q$insert into public.risk_reviews (organization_id, risk_scenario_id, decision) values (pg_temp.id('cabinet'), pg_temp.id('risque'), 'close')$q$),
  ('auditeur', 'ajouter une action de traitement', 'refus', $q$insert into public.risk_treatment_actions (organization_id, risk_scenario_id, description) values (pg_temp.id('cabinet'), pg_temp.id('risque'), 'x')$q$),
  ('redacteur', 'modifier un risque', 'refus', $q$update public.risk_scenarios set inherent_impact = 1 where id = pg_temp.id('risque')$q$),
  ('risques', 'créer un risque', 'permis', $q$insert into public.risk_scenarios (organization_id, title, inherent_likelihood, inherent_impact) values (pg_temp.id('cabinet'), 'x', 1, 1)$q$),
  ('risques', 'modifier un risque', 'permis', $q$update public.risk_scenarios set inherent_impact = 3 where id = pg_temp.id('risque')$q$),
  ('risques', 'supprimer un risque sans historique', 'permis', $q$delete from public.risk_scenarios where id = pg_temp.id('risque')$q$),
  ('risques', 'supprimer un risque revu', 'refus', $q$delete from public.risk_scenarios where id = pg_temp.id('risque_revu')$q$),
  ('risques', 'supprimer un risque accepté', 'refus', $q$delete from public.risk_scenarios where id = pg_temp.id('risque_accepte')$q$),
  ('risques', 'effacer une revue', 'refus', $q$delete from public.risk_reviews where risk_scenario_id = pg_temp.id('risque_revu')$q$),
  ('risques', 'enregistrer une revue', 'permis', $q$insert into public.risk_reviews (organization_id, risk_scenario_id, decision) values (pg_temp.id('cabinet'), pg_temp.id('risque'), 'close')$q$),
  ('risques', 'ajouter un actif', 'permis', $q$insert into public.risk_assets (organization_id, name, category) values (pg_temp.id('cabinet'), 'x', 'data')$q$),
  ('risques', 'ajouter une cause', 'permis', $q$insert into public.risk_scenario_nodes (organization_id, risk_scenario_id, node_type, label) values (pg_temp.id('cabinet'), pg_temp.id('risque'), 'cause', 'x')$q$),
  ('risques', 'ajouter puis avancer une action', 'permis', $q$insert into public.risk_treatment_actions (organization_id, risk_scenario_id, description) values (pg_temp.id('cabinet'), pg_temp.id('risque'), 'x'); update public.risk_treatment_actions set status = 'done' where risk_scenario_id = pg_temp.id('risque')$q$),
  ('risques', 'lier une politique à un risque', 'permis', $q$insert into public.policy_risk_links (organization_id, policy_id, risk_scenario_id, kind) values (pg_temp.id('cabinet'), pg_temp.id('pol_brouillon'), pg_temp.id('risque'), 'preventive')$q$),
  -- Directives du régulateur : exécutées, jamais réécrites
  ('risques', 'avancer une directive', 'permis', $q$update public.risk_treatment_actions set status = 'in_progress', owner_user_id = pg_temp.id('risques') where id = pg_temp.id('directive')$q$),
  ('risques', 'réécrire une directive', 'refus', $q$update public.risk_treatment_actions set description = 'y' where id = pg_temp.id('directive')$q$),
  ('risques', 'repousser l''échéance d''une directive', 'refus', $q$update public.risk_treatment_actions set due_date = current_date + 90 where id = pg_temp.id('directive')$q$),
  ('risques', 'rattacher une directive à un autre risque', 'refus', $q$update public.risk_treatment_actions set risk_scenario_id = pg_temp.id('risque') where id = pg_temp.id('directive')$q$),
  ('risques', 'annuler une directive', 'refus', $q$update public.risk_treatment_actions set status = 'cancelled' where id = pg_temp.id('directive')$q$),
  ('risques', 'vérifier soi-même une directive', 'refus', $q$update public.risk_treatment_actions set verification_status = 'verified' where id = pg_temp.id('directive')$q$),
  ('risques', 'transformer une directive en action interne', 'refus', $q$update public.risk_treatment_actions set origin = 'internal' where id = pg_temp.id('directive')$q$),
  ('risques', 'rouvrir une directive vérifiée', 'refus', $q$update public.risk_treatment_actions set status = 'in_progress' where id = pg_temp.id('directive_verifiee')$q$),
  ('risques', 'supprimer une directive', 'refus', $q$delete from public.risk_treatment_actions where id = pg_temp.id('directive')$q$),
  ('risques', 'supprimer un risque portant une directive', 'refus', $q$delete from public.risk_scenarios where id = pg_temp.id('risque_directive')$q$),
  ('risques', 'créer une fausse directive', 'refus', $q$insert into public.risk_treatment_actions (organization_id, risk_scenario_id, description, origin) values (pg_temp.id('cabinet'), pg_temp.id('risque'), 'x', 'supervisor_directive')$q$),
  ('risques', 'réécrire une action interne', 'permis', $q$update public.risk_treatment_actions set description = 'y', due_date = current_date + 9 where id = pg_temp.id('action')$q$),
  ('risques', 'supprimer une action interne', 'permis', $q$delete from public.risk_treatment_actions where id = pg_temp.id('action')$q$),
  -- Campagnes et configuration de l'organisation
  ('auditeur', 'lire une campagne', 'permis', $q$select 1 from public.audit_campaigns where id = pg_temp.id('campagne')$q$),
  ('auditeur', 'clore une campagne', 'refus', $q$update public.audit_campaigns set status = 'completed' where id = pg_temp.id('campagne')$q$),
  ('auditeur', 'supprimer une campagne', 'refus', $q$delete from public.audit_campaigns where id = pg_temp.id('campagne')$q$),
  ('auditeur', 'changer la marque du cabinet', 'refus', $q$update public.tenant_configs set display_name = 'y' where organization_id = pg_temp.id('cabinet')$q$),
  ('auditeur', 'modifier la fiche du cabinet', 'refus', $q$update public.organizations set city = 'y' where id = pg_temp.id('cabinet')$q$),
  ('organisation', 'modifier la fiche du cabinet', 'permis', $q$update public.organizations set name = 'y', slug = 'test-' || gen_random_uuid(), website = null, phone = 'y', address = 'y', city = 'y', country = 'y', registration_number = 'y', sector = null, description = 'y' where id = pg_temp.id('cabinet')$q$),
  ('organisation', 'changer d''offre', 'refus', $q$update public.organizations set plan_id = case when plan_id is null then gen_random_uuid() end where id = pg_temp.id('cabinet')$q$),
  ('organisation', 's''accorder une remise', 'refus', $q$update public.organizations set discount_pct = 90 where id = pg_temp.id('cabinet')$q$),
  ('organisation', 'changer le réglage IA', 'refus', $q$update public.organizations set ai_analysis_enabled = not ai_analysis_enabled where id = pg_temp.id('cabinet')$q$),
  ('serveur', 'clore une campagne', 'permis', $q$update public.audit_campaigns set status = 'completed' where id = pg_temp.id('campagne')$q$),
  ('serveur', 'changer l''offre', 'permis', $q$update public.organizations set discount_pct = 5 where id = pg_temp.id('cabinet')$q$),
  -- Politiques : rédiger et approuver sont deux permissions
  ('auditeur', 'lire une politique', 'permis', $q$select 1 from public.policies where id = pg_temp.id('pol_brouillon')$q$),
  ('auditeur', 'attester sa lecture', 'permis', $q$insert into public.policy_acknowledgements (organization_id, policy_id, policy_version_id, user_id) values (pg_temp.id('cabinet'), pg_temp.id('pol_approuvee'), pg_temp.id('pol_approuvee_v'), pg_temp.id('auditeur'))$q$),
  ('auditeur', 'créer une politique', 'refus', $q$insert into public.policies (organization_id, title) values (pg_temp.id('cabinet'), 'x')$q$),
  ('auditeur', 'approuver une politique', 'refus', $q$update public.policies set status = 'approved' where id = pg_temp.id('pol_brouillon')$q$),
  ('auditeur', 'supprimer une politique', 'refus', $q$delete from public.policies where id = pg_temp.id('pol_brouillon')$q$),
  ('auditeur', 'déposer un fichier de politique', 'refus', $q$insert into storage.objects (bucket_id, name) values ('policy-documents', pg_temp.id('cabinet') || '/x/test')$q$),
  ('redacteur', 'déposer un fichier de politique', 'permis', $q$insert into storage.objects (bucket_id, name) values ('policy-documents', pg_temp.id('cabinet') || '/x/test')$q$),
  ('redacteur', 'créer une politique', 'permis', $q$insert into public.policies (organization_id, title) values (pg_temp.id('cabinet'), 'x')$q$),
  ('redacteur', 'créer une politique déjà approuvée', 'refus', $q$insert into public.policies (organization_id, title, status) values (pg_temp.id('cabinet'), 'x', 'approved')$q$),
  ('redacteur', 'réécrire son brouillon', 'permis', $q$update public.policy_versions set content = 'y' where id = pg_temp.id('pol_brouillon_v')$q$),
  ('redacteur', 'mettre en relecture', 'permis', $q$update public.policies set status = 'in_review' where id = pg_temp.id('pol_brouillon')$q$),
  ('redacteur', 'approuver une politique', 'refus', $q$update public.policies set status = 'approved' where id = pg_temp.id('pol_brouillon')$q$),
  ('redacteur', 'publier sans approbation', 'refus', $q$update public.policies set status = 'published' where id = pg_temp.id('pol_brouillon')$q$),
  ('redacteur', 'sceller une version', 'refus', $q$update public.policy_versions set approved_at = now(), approved_by = pg_temp.id('approbation') where id = pg_temp.id('pol_brouillon_v')$q$),
  ('redacteur', 'réécrire un texte approuvé', 'refus', $q$update public.policy_versions set content = 'y' where id = pg_temp.id('pol_approuvee_v')$q$),
  ('redacteur', 'remplacer la version d''une politique approuvée', 'refus', $q$update public.policies set current_version_id = null where id = pg_temp.id('pol_approuvee')$q$),
  ('redacteur', 'publier une politique approuvée', 'permis', $q$update public.policies set status = 'published' where id = pg_temp.id('pol_approuvee')$q$),
  ('redacteur', 'supprimer une politique', 'permis', $q$delete from public.policies where id = pg_temp.id('pol_approuvee')$q$),
  ('redacteur', 'attester l''application', 'refus', $q$insert into public.policy_effectiveness_attestations (organization_id, policy_id, status) values (pg_temp.id('cabinet'), pg_temp.id('pol_approuvee'), 'applied')$q$),
  ('approbation', 'approuver la politique d''un collègue', 'permis', $q$update public.policies set status = 'approved' where id = pg_temp.id('pol_brouillon'); select 1 from public.policy_versions where id = pg_temp.id('pol_brouillon_v') and approved_by = pg_temp.id('approbation')$q$),
  ('approbation', 'approuver sa propre politique', 'refus', $q$update public.policies set status = 'approved' where id = pg_temp.id('pol_approbateur')$q$),
  ('approbation', 'réécrire le texte à approuver', 'refus', $q$update public.policy_versions set content = 'y' where id = pg_temp.id('pol_brouillon_v')$q$),
  ('approbation', 'renommer une politique', 'refus', $q$update public.policies set title = 'y' where id = pg_temp.id('pol_brouillon')$q$),
  ('approbation', 'attester l''application', 'permis', $q$insert into public.policy_effectiveness_attestations (organization_id, policy_id, status) values (pg_temp.id('cabinet'), pg_temp.id('pol_approuvee'), 'applied'); update public.policies set next_review_at = current_date where id = pg_temp.id('pol_approuvee')$q$),
  ('approbation', 'effacer une attestation', 'refus', $q$delete from public.policy_effectiveness_attestations$q$),
  ('seul', 'approuver sa propre politique, avec trace', 'permis', $q$update public.policies set status = 'approved' where id = pg_temp.id('pol_seul'); select 1 from public.activity_log where action = 'policy.self_approved' and target_id = pg_temp.id('pol_seul')$q$),
  -- Risque d'une autre organisation : jamais atteint depuis la sienne
  ('risques', 'enregistrer une revue sur le risque d''autrui', 'refus', $q$insert into public.risk_reviews (organization_id, risk_scenario_id, decision) values (pg_temp.id('cabinet'), pg_temp.id('risque_autrui'), 'close')$q$),
  ('risques', 'accepter un risque', 'permis', $q$insert into public.risk_acceptances (organization_id, risk_scenario_id, residual_level) values (pg_temp.id('cabinet'), pg_temp.id('risque'), 10)$q$),
  ('risques', 'signer pour un collègue : la base remet le vrai signataire, la date et le niveau', 'permis', $q$insert into public.risk_acceptances (organization_id, risk_scenario_id, residual_level, accepted_by, created_by, accepted_at, status) values (pg_temp.id('cabinet'), pg_temp.id('risque'), 1, pg_temp.id('chef'), pg_temp.id('chef'), '2020-01-01', 'expired'); select 1 from public.risk_acceptances where risk_scenario_id = pg_temp.id('risque') and accepted_by = pg_temp.id('risques') and created_by = accepted_by and accepted_at = now() and status = 'active' and residual_level = 25$q$),
  ('risques', 'minorer un risque critique pour éviter la dérogation', 'refus', $q$insert into public.risk_acceptances (organization_id, risk_scenario_id, residual_level) values (pg_temp.id('cabinet'), pg_temp.id('risque_critique'), 1)$q$),
  ('risques', 'accepter un risque critique par dérogation motivée', 'permis', $q$insert into public.risk_acceptances (organization_id, risk_scenario_id, residual_level, is_derogation, justification) values (pg_temp.id('cabinet'), pg_temp.id('risque_critique'), 1, true, 'motif')$q$),
  ('risques', 'réécrire une acceptation', 'refus', $q$update public.risk_acceptances set justification = 'y' where risk_scenario_id = pg_temp.id('risque_accepte')$q$),
  ('risques', 'révoquer en changeant le signataire', 'refus', $q$update public.risk_acceptances set status = 'revoked', accepted_by = pg_temp.id('chef') where risk_scenario_id = pg_temp.id('risque_accepte')$q$),
  ('risques', 'révoquer une acceptation', 'permis', $q$update public.risk_acceptances set status = 'revoked' where risk_scenario_id = pg_temp.id('risque_accepte')$q$),
  ('risques', 'effacer une acceptation', 'refus', $q$delete from public.risk_acceptances where risk_scenario_id = pg_temp.id('risque_accepte')$q$),
  ('risques', 'revue : la base remet le vrai niveau', 'permis', $q$insert into public.risk_reviews (organization_id, risk_scenario_id, decision, residual_level) values (pg_temp.id('cabinet'), pg_temp.id('risque_critique'), 'maintain', 1); select 1 from public.risk_reviews where risk_scenario_id = pg_temp.id('risque_critique') and residual_level = 100$q$),
  ('risques', 'accepter le risque d''autrui', 'refus', $q$insert into public.risk_acceptances (organization_id, risk_scenario_id, residual_level) values (pg_temp.id('cabinet'), pg_temp.id('risque_autrui'), 10)$q$),
  ('risques', 'ajouter une action au risque d''autrui', 'refus', $q$insert into public.risk_treatment_actions (organization_id, risk_scenario_id, description) values (pg_temp.id('cabinet'), pg_temp.id('risque_autrui'), 'x')$q$),
  ('risques', 'déplacer une action vers le risque d''autrui', 'refus', $q$update public.risk_treatment_actions set risk_scenario_id = pg_temp.id('risque_autrui') where id = pg_temp.id('action')$q$),
  ('risques', 'ajouter une cause au risque d''autrui', 'refus', $q$insert into public.risk_scenario_nodes (organization_id, risk_scenario_id, node_type, label) values (pg_temp.id('cabinet'), pg_temp.id('risque_autrui'), 'cause', 'x')$q$),
  ('risques', 'lier une politique au risque d''autrui', 'refus', $q$insert into public.policy_risk_links (organization_id, policy_id, risk_scenario_id, kind) values (pg_temp.id('cabinet'), pg_temp.id('pol_brouillon'), pg_temp.id('risque_autrui'), 'preventive')$q$),
  -- Preuves : l'équipe supprime jusqu'à la clôture, le client jamais, personne ne remplace
  ('auditeur', 'lire une preuve', 'permis', $q$select 1 from storage.objects where name = 'missions/' || pg_temp.id('mission') || '/test-preuve'$q$),
  ('auditeur', 'supprimer un document', 'permis', $q$delete from public.documents where id = pg_temp.id('preuve_mission')$q$),
  ('auditeur', 'supprimer un fichier', 'permis', $q$delete from storage.objects where name = 'missions/' || pg_temp.id('mission') || '/test-preuve'$q$),
  ('auditeur', 'remplacer un fichier', 'refus', $q$update storage.objects set metadata = '{}' where name = 'missions/' || pg_temp.id('mission') || '/test-preuve'$q$),
  ('auditeur', 'déposer un fichier', 'permis', $q$insert into storage.objects (bucket_id, name) values ('documents', 'missions/' || pg_temp.id('mission') || '/test-ajout')$q$),
  ('auditeur', 'enregistrer un document', 'permis', $q$insert into public.documents (mission_id, uploaded_by, file_name, file_path) values (pg_temp.id('mission'), pg_temp.id('auditeur'), 'x', 'missions/' || pg_temp.id('mission') || '/x')$q$),
  ('auditeur', 'enregistrer un document au nom d''un collègue', 'refus', $q$insert into public.documents (mission_id, uploaded_by, file_name, file_path) values (pg_temp.id('mission'), pg_temp.id('chef'), 'x', 'missions/' || pg_temp.id('mission') || '/x')$q$),
  ('auditeur', 'enregistrer le fichier d''une autre mission', 'refus', $q$insert into public.documents (mission_id, uploaded_by, file_name, file_path) values (pg_temp.id('mission'), pg_temp.id('auditeur'), 'x', 'missions/' || pg_temp.id('mission_close') || '/x')$q$),
  ('auditeur', 'enregistrer un chemin qui remonte de dossier', 'refus', $q$insert into public.documents (mission_id, uploaded_by, file_name, file_path) values (pg_temp.id('mission'), pg_temp.id('auditeur'), 'x', 'missions/' || pg_temp.id('mission') || '/../x')$q$),
  ('approbateur', 'lire une preuve', 'permis', $q$select 1 from storage.objects where name = 'missions/' || pg_temp.id('mission') || '/test-preuve'$q$),
  ('approbateur', 'supprimer un document', 'refus', $q$delete from public.documents where id = pg_temp.id('preuve_mission')$q$),
  ('approbateur', 'supprimer un fichier', 'refus', $q$delete from storage.objects where name = 'missions/' || pg_temp.id('mission') || '/test-preuve'$q$),
  ('approbateur', 'remplacer un fichier', 'refus', $q$update storage.objects set metadata = '{}' where name = 'missions/' || pg_temp.id('mission') || '/test-preuve'$q$),
  ('approbateur', 'déposer un fichier sans passer par le serveur', 'refus', $q$insert into storage.objects (bucket_id, name) values ('documents', 'missions/' || pg_temp.id('mission') || '/test-ajout')$q$),
  ('approbateur', 'enregistrer un document sans passer par le serveur', 'refus', $q$insert into public.documents (mission_id, uploaded_by, file_name, file_path) values (pg_temp.id('mission'), pg_temp.id('approbateur'), 'x', 'missions/' || pg_temp.id('mission') || '/x')$q$),
  ('lecteur', 'déposer un fichier en lecture seule', 'refus', $q$insert into storage.objects (bucket_id, name) values ('documents', 'missions/' || pg_temp.id('mission') || '/test-ajout')$q$),
  ('lecteur', 'lire une preuve en lecture seule', 'permis', $q$select 1 from storage.objects where name = 'missions/' || pg_temp.id('mission') || '/test-preuve'$q$),
  ('auditeur', 'lire une preuve après la clôture', 'permis', $q$select 1 from storage.objects where name = 'missions/' || pg_temp.id('mission_close') || '/test-preuve'$q$),
  ('auditeur', 'supprimer un document après la clôture', 'refus', $q$delete from public.documents where id = pg_temp.id('preuve_mission_close')$q$),
  ('auditeur', 'supprimer un fichier après la clôture', 'refus', $q$delete from storage.objects where name = 'missions/' || pg_temp.id('mission_close') || '/test-preuve'$q$),
  ('auditeur', 'remplacer un fichier après la clôture', 'refus', $q$update storage.objects set metadata = '{}' where name = 'missions/' || pg_temp.id('mission_close') || '/test-preuve'$q$),
  ('auditeur', 'déposer un fichier après la clôture', 'refus', $q$insert into storage.objects (bucket_id, name) values ('documents', 'missions/' || pg_temp.id('mission_close') || '/test-ajout')$q$),
  ('auditeur', 'enregistrer un document après la clôture', 'refus', $q$insert into public.documents (mission_id, uploaded_by, file_name, file_path) values (pg_temp.id('mission_close'), pg_temp.id('auditeur'), 'x', 'x')$q$),
  ('approbateur', 'lire une preuve après la clôture', 'permis', $q$select 1 from storage.objects where name = 'missions/' || pg_temp.id('mission_close') || '/test-preuve'$q$),
  ('approbateur', 'supprimer un document après la clôture', 'refus', $q$delete from public.documents where id = pg_temp.id('preuve_mission_close')$q$),
  ('approbateur', 'supprimer un fichier après la clôture', 'refus', $q$delete from storage.objects where name = 'missions/' || pg_temp.id('mission_close') || '/test-preuve'$q$),
  ('approbateur', 'remplacer un fichier après la clôture', 'refus', $q$update storage.objects set metadata = '{}' where name = 'missions/' || pg_temp.id('mission_close') || '/test-preuve'$q$),
  ('approbateur', 'déposer un fichier après la clôture', 'refus', $q$insert into storage.objects (bucket_id, name) values ('documents', 'missions/' || pg_temp.id('mission_close') || '/test-ajout')$q$),
  ('approbateur', 'enregistrer un document après la clôture', 'refus', $q$insert into public.documents (mission_id, uploaded_by, file_name, file_path) values (pg_temp.id('mission_close'), pg_temp.id('approbateur'), 'x', 'x')$q$),
  ('auditeur', 'rattacher un document à une preuve attendue', 'permis', $q$update public.documents set evidence_item_id = null where id = pg_temp.id('preuve_mission')$q$),
  ('auditeur', 'rattacher un document après la clôture', 'refus', $q$update public.documents set evidence_item_id = null where id = pg_temp.id('preuve_mission_close')$q$),
  ('auditeur', 'pointer un document vers un autre fichier', 'refus', $q$update public.documents set file_path = 'y' where id = pg_temp.id('preuve_mission')$q$),
  ('approbateur', 'fournisseur : supprimer sa preuve pendant son auto-évaluation', 'permis', $q$delete from storage.objects where name = 'vendor-assessments/' || pg_temp.id('fournisseur_self_assessment') || '/x/test-preuve'$q$),
  ('approbateur', 'fournisseur : supprimer sa preuve après remise', 'refus', $q$delete from storage.objects where name = 'vendor-assessments/' || pg_temp.id('fournisseur_soumise') || '/x/test-preuve'$q$),
  -- Phases de mission et portail (00393)
  ('serveur', 'planifier une mission sans questionnaire', 'permis', $q$update public.missions set status = 'planning' where id = pg_temp.id('mission_debut')$q$),
  ('serveur', 'démarrer les travaux avant la fin de la planification', 'permis', $q$update public.missions set status = 'fieldwork' where id = pg_temp.id('mission_debut')$q$),
  ('serveur', 'passer en revue interne', 'permis', $q$update public.missions set status = 'internal_review' where id = pg_temp.id('mission')$q$),
  ('serveur', 'clôturer sans revue', 'refus', $q$update public.missions set status = 'closure' where id = pg_temp.id('mission')$q$),
  ('serveur', 'envoyer au client sans revue interne', 'refus', $q$update public.missions set status = 'client_review' where id = pg_temp.id('mission')$q$),
  ('serveur', 'rouvrir une mission clôturée', 'permis', $q$update public.missions set status = 'fieldwork' where id = pg_temp.id('mission_close')$q$),
  ('serveur', 'placer une démonstration dans sa phase', 'permis', $q$update public.missions set status = 'closure', is_demo = true where id = pg_temp.id('mission_debut')$q$),
  ('chef', 'clôturer sans passer par le serveur', 'refus', $q$update public.missions set status = 'closure' where id = pg_temp.id('mission')$q$),
  ('approbateur', 'lire une évaluation pendant les travaux', 'refus', $q$select 1 from public.control_assessments where id = pg_temp.id('soumis')$q$),
  ('approbateur', 'consulter un résultat après la clôture', 'permis', $q$select 1 from public.client_mission_results(pg_temp.id('mission_close')) r where r.assessment_id = pg_temp.id('evaluation_partant')$q$),
  -- Portail pendant la validation : seulement ce que le cabinet a transmis (00402)
  ('approbateur', 'lire un résultat en correction', 'refus', $q$select 1 from public.control_assessments where id = pg_temp.id('client_draft')$q$),
  ('approbateur', 'lire le constat d''un résultat en correction', 'refus', $q$select 1 from public.assessment_findings where assessment_id = pg_temp.id('client_draft')$q$),
  ('approbateur', 'lire un résultat à reprendre', 'refus', $q$select 1 from public.control_assessments where id = pg_temp.id('client_rejected')$q$),
  ('approbateur', 'lire le constat d''un résultat à reprendre', 'refus', $q$select 1 from public.assessment_findings where assessment_id = pg_temp.id('client_rejected')$q$),
  ('approbateur', 'lire un résultat en relecture', 'refus', $q$select 1 from public.control_assessments where id = pg_temp.id('client_submitted')$q$),
  ('approbateur', 'lire le constat d''un résultat en relecture', 'refus', $q$select 1 from public.assessment_findings where assessment_id = pg_temp.id('client_submitted')$q$),
  ('approbateur', 'lire hors du portail un résultat à valider', 'refus', $q$select 1 from public.control_assessments where id = pg_temp.id('client_in_review')$q$),
  ('approbateur', 'lire hors du portail le constat d''un résultat à valider', 'refus', $q$select 1 from public.assessment_findings where assessment_id = pg_temp.id('client_in_review')$q$),
  ('approbateur', 'lire hors du portail un résultat validé', 'refus', $q$select 1 from public.control_assessments where id = pg_temp.id('client_approved')$q$),
  ('approbateur', 'lire hors du portail le constat d''un résultat validé', 'refus', $q$select 1 from public.assessment_findings where assessment_id = pg_temp.id('client_approved')$q$),
  ('approbateur', 'consulter un résultat transmis', 'permis', $q$select 1 from public.client_mission_results(pg_temp.id('mission_client')) r where r.assessment_id = pg_temp.id('client_approved') and not r.correcting and jsonb_array_length(r.findings) = 1$q$),
  ('approbateur', 'consulter un résultat en relecture', 'refus', $q$select 1 from public.client_mission_results(pg_temp.id('mission_client')) r where r.assessment_id = pg_temp.id('client_in_review')$q$),
  ('approbateur', 'revoir ce qu''il avait lu pendant la correction', 'permis', $q$select 1 from public.client_mission_results(pg_temp.id('mission_client')) r where r.assessment_id = pg_temp.id('client_draft') and r.correcting and r.conformity_level = 'pc' and r.findings->0->>'description' = 'Copie vue'$q$),
  ('approbateur', 'lire la réponse à son observation', 'permis', $q$select 1 from public.client_mission_results(pg_temp.id('mission_client')) r where r.observations::text like '%Réponse au client%'$q$),
  ('approbateur', 'lire la consigne donnée à l''auditeur', 'refus', $q$select 1 from public.client_mission_results(pg_temp.id('mission_client')) r where r::text like '%Consigne interne%'$q$),
  ('approbateur', 'consulter un résultat en relecture jamais contesté', 'refus', $q$select 1 from public.client_mission_results(pg_temp.id('mission_client')) r where r.assessment_id = pg_temp.id('client_submitted')$q$),
  ('approbateur', 'lire une note interne dans ses résultats', 'refus', $q$select 1 from public.client_mission_results(pg_temp.id('mission_client')) r where r::text like '%Note interne%'$q$),
  ('approbateur', 'lire le catalogue des questions', 'refus', $q$select 1 from public.questions$q$),
  ('approbateur', 'lire les liens entre questions et contrôles', 'refus', $q$select 1 from public.question_controls$q$),
  ('approbateur', 'lire son questionnaire', 'permis', $q$select 1 from public.questionnaire_instances where id = pg_temp.id('questionnaire')$q$),
  ('chef', 'lire le catalogue des questions', 'permis', $q$select 1 from public.question_controls qc join public.questions q on q.id = qc.question_id$q$),
  ('approbateur', 'voir qui conduit sa mission', 'permis', $q$select 1 from public.client_mission_contacts() c where c.mission_id = pg_temp.id('mission_client') and c.provider_name <> '' and c.lead_name <> ''$q$),
  ('approbateur', 'voir qui conduit une autre mission', 'refus', $q$select 1 from public.client_mission_contacts() c where c.mission_id not in (select public.get_my_client_mission_ids())$q$),
  ('approbateur', 'lire la fiche du chef de mission', 'refus', $q$select 1 from public.users where id = pg_temp.id('chef')$q$),
  ('chef', 'lire les contacts réservés au client', 'refus', $q$select 1 from public.client_mission_contacts()$q$),
  ('approbateur', 'lire la fiche du cabinet', 'refus', $q$select 1 from public.organizations o join public.missions m on m.cabinet_id = o.id where m.id = pg_temp.id('mission_client')$q$),
  ('approbateur', 'lire la fiche de son organisation', 'permis', $q$select 1 from public.organizations o join public.missions m on m.client_id = o.id where m.id = pg_temp.id('mission_client')$q$),
  ('approbateur', 'lire directement les observations', 'refus', $q$select 1 from public.result_contests$q$),
  ('approbateur', 'faire une observation sans passer par le serveur', 'refus', $q$select public.add_client_observation(pg_temp.id('client_approved'), pg_temp.id('approbateur'), 'reconsider', 'x', null, null, null)$q$),
  ('approbateur', 'écrire directement une observation', 'refus', $q$insert into public.result_contests (assessment_id, mission_id, reason) values (pg_temp.id('client_approved'), pg_temp.id('mission_client'), 'x')$q$),
  ('approbateur', 'lire une demande de clôture', 'refus', $q$select 1 from public.mission_closure_requests$q$),
  ('approbateur', 'lire un rapport non remis', 'refus', $q$select 1 from public.reports where id = pg_temp.id('rapport')$q$),
  ('approbateur', 'lire le fichier d''un rapport non remis', 'refus', $q$select 1 from storage.objects where bucket_id = 'mission-reports' and name = 'test/rapport.pdf'$q$),
  ('chef', 'lire le rapport de sa mission', 'permis', $q$select 1 from public.reports where id = pg_temp.id('rapport')$q$),
  ('chef', 'lire le fichier du rapport de sa mission', 'permis', $q$select 1 from storage.objects where bucket_id = 'mission-reports'$q$),
  ('seul', 'lire le fichier du rapport d''un autre cabinet', 'refus', $q$select 1 from storage.objects where bucket_id = 'mission-reports' and name = 'test/rapport.pdf'$q$),
  ('chef', 'modifier un rapport sans passer par le serveur', 'refus', $q$update public.reports set delivered_at = now() where id = pg_temp.id('rapport')$q$),
  ('chef', 'remplacer le fichier du rapport', 'refus', $q$update storage.objects set metadata = '{}' where bucket_id = 'mission-reports'$q$),
  ('chef', 'déposer un rapport sans passer par le serveur', 'refus', $q$insert into storage.objects (bucket_id, name) values ('mission-reports', 'test/autre.pdf')$q$),
  ('approbateur', 'déposer un document sans passer par le serveur', 'refus', $q$insert into storage.objects (bucket_id, name) values ('observation-files', 'test/autre.pdf')$q$),
  ('chef', 'lire une demande de clôture', 'permis', $q$select 1 from public.mission_closure_requests where mission_id = pg_temp.id('mission_client')$q$),
  ('auditeur', 'lire une demande de clôture', 'refus', $q$select 1 from public.mission_closure_requests$q$),
  ('chef', 'demander la clôture sans passer par le serveur', 'refus', $q$update public.mission_closure_requests set requested_at = now()$q$),
  ('chef', 'clôturer par la fonction de la base', 'refus', $q$select public.close_mission(pg_temp.id('mission_client'), pg_temp.id('chef'), 'conformant', null, '{}')$q$),
  ('auditeur', 'désigner un autre associé', 'refus', $q$select 1 where public.set_mission_associate(pg_temp.id('mission_client'), pg_temp.id('risques')) <> 'forbidden'$q$),
  ('chef', 'remplacer un associé disponible', 'refus', $q$select 1 where public.set_mission_associate(pg_temp.id('mission_client'), pg_temp.id('risques')) <> 'forbidden'$q$),
  ('affectation', 'désigner un autre associé', 'permis', $q$select 1 where public.set_mission_associate(pg_temp.id('mission_client'), pg_temp.id('risques')) = 'ok'$q$),
  ('affectation', 'chef de mission qui compose les équipes : remplacer un associé disponible', 'refus', $q$select 1 where public.set_mission_associate(pg_temp.id('mission_equipe'), pg_temp.id('risques')) <> 'forbidden'$q$),
  ('affectation', 'prendre la place d''un associé disponible', 'refus', $q$select 1 where public.set_mission_associate(pg_temp.id('mission_client'), pg_temp.id('affectation')) <> 'forbidden'$q$),
  ('affectation', 'désigner un associé qui évalue des contrôles', 'refus', $q$select 1 where public.set_mission_associate(pg_temp.id('mission_client'), pg_temp.id('auditeur')) = 'ok'$q$),
  ('chef', 'préparer la conclusion', 'permis', $q$select 1 where public.save_audit_conclusion(pg_temp.id('mission_client'), 'conformant', 'Texte') = 'ok'$q$),
  ('auditeur', 'préparer la conclusion', 'refus', $q$select 1 where public.save_audit_conclusion(pg_temp.id('mission_client'), 'conformant', 'Texte') = 'ok'$q$),
  ('approbateur', 'préparer la conclusion', 'refus', $q$select 1 where public.save_audit_conclusion(pg_temp.id('mission_client'), 'conformant', 'Texte') = 'ok'$q$),
  ('chef', 'écrire la conclusion sans passer par la fonction', 'refus', $q$update public.missions set audit_conclusion = 'conformant' where id = pg_temp.id('mission_client')$q$),
  ('affectation', 'désigner le chef comme associé', 'refus', $q$select 1 where public.set_mission_associate(pg_temp.id('mission_client'), pg_temp.id('chef')) = 'ok'$q$),
  ('affectation', 'désigner un client comme associé', 'refus', $q$select 1 where public.set_mission_associate(pg_temp.id('mission_client'), pg_temp.id('approbateur')) = 'ok'$q$),
  ('seul', 'consulter les résultats du client d''un autre cabinet', 'refus', $q$select 1 from public.client_mission_results(pg_temp.id('mission_client'))$q$),
  ('auditeur', 'lire l''observation sur son contrôle', 'permis', $q$select 1 from public.result_contests where assessment_id = pg_temp.id('client_draft')$q$),
  ('chef', 'lire les observations de sa mission', 'permis', $q$select 1 from public.result_contests where mission_id = pg_temp.id('mission_client')$q$),
  ('risques', 'lire les observations d''une mission sans y travailler', 'refus', $q$select 1 from public.result_contests$q$),
  ('auditeur', 'répondre à une observation sans passer par le serveur', 'refus', $q$update public.result_contests set response = 'x' where assessment_id = pg_temp.id('client_draft')$q$),
  ('serveur', 'observation : copie de ce que le client a lu', 'permis', $q$with x as materialized (select public.add_client_observation(pg_temp.id('client_approved'), pg_temp.id('approbateur'), 'reserve', 'Motif', null, null, null) r) select 1 from x where r = 'ok'$q$),
  ('serveur', 'observation pendant une correction', 'refus', $q$select 1 where public.add_client_observation(pg_temp.id('client_draft'), pg_temp.id('approbateur'), 'reconsider', 'Motif', null, null, null) = 'ok'$q$),
  ('serveur', 'observation après la clôture', 'refus', $q$select 1 where public.add_client_observation(pg_temp.id('evaluation_partant'), pg_temp.id('approbateur'), 'reconsider', 'Motif', null, null, null) = 'ok'$q$),
  ('serveur', 'clôturer pendant une correction', 'refus', $q$select 1 where public.close_mission(pg_temp.id('mission_client'), pg_temp.id('chef'), 'conformant', null, '{}') = 'ok'$q$),
  ('chef', 'répondre à une question du client', 'permis', $q$update public.assessment_observations set response_text = 'Réponse', response_by = pg_temp.id('chef'), response_action = 'kept', response_at = now() where assessment_id = pg_temp.id('client_approved')$q$),
  ('chef', 'réécrire la question du client', 'refus', $q$update public.assessment_observations set observation_text = 'y'$q$),
  ('auditeur', 'lire son constat en correction', 'permis', $q$select 1 from public.assessment_findings where assessment_id = pg_temp.id('client_draft')$q$),
  ('chef', 'lire un résultat en relecture', 'permis', $q$select 1 from public.control_assessments where id = pg_temp.id('client_submitted')$q$),
  ('serveur', 'supprimer un auditeur sans perdre ses évaluations', 'permis', $q$delete from public.users where id = pg_temp.id('partant'); select 1 from public.control_assessments where id = pg_temp.id('evaluation_partant') and auditor_id is null$q$),
  ('auditeur', 'déposer le logo d''un client de son cabinet', 'permis', $q$insert into storage.objects (bucket_id, name) values ('client-branding', 'client-logos/' || pg_temp.id('fiche_client') || '/test')$q$),
  ('seul', 'déposer le logo du client d''un autre cabinet', 'refus', $q$insert into storage.objects (bucket_id, name) values ('client-branding', 'client-logos/' || pg_temp.id('fiche_client') || '/test')$q$),
  -- Décisions du chef de mission et de l'associé
  ('auditeur', 'répondre à une observation du client', 'refus', $q$update public.assessment_observations set response_text = 'x', response_action = 'kept' where assessment_id = pg_temp.id('client_approved')$q$),
  ('chef', 'répondre à une observation du client', 'permis', $q$update public.assessment_observations set response_text = 'x', response_action = 'kept' where assessment_id = pg_temp.id('client_approved')$q$),
  ('chef', 'répondre au nom d''un collègue', 'refus', $q$with u as (update public.assessment_observations set response_text = 'x', response_action = 'kept', response_by = pg_temp.id('auditeur') where assessment_id = pg_temp.id('client_approved') returning response_by) select 1 from u where response_by = pg_temp.id('auditeur')$q$),
  ('chef', 'réécrire sa réponse', 'refus', $q$do $x$ begin update public.assessment_observations set response_text = 'x', response_action = 'kept' where assessment_id = pg_temp.id('client_approved'); end $x$; update public.assessment_observations set response_text = 'y' where assessment_id = pg_temp.id('client_approved')$q$),
  ('auditeur', 'lancer les travaux', 'refus', $q$select 1 where (public.transition_mission_to_fieldwork(pg_temp.id('mission')) ->> 'error') is distinct from 'forbidden'$q$),
  ('chef', 'lancer les travaux', 'permis', $q$select 1 where (public.transition_mission_to_fieldwork(pg_temp.id('mission')) ->> 'error') is distinct from 'forbidden'$q$),
  -- Date de fin prévue (00415)
  ('chef', 'changer la date de fin', 'permis', $q$select 1 where public.set_mission_end_date(pg_temp.id('mission'), current_date + 90) = 'ok'$q$),
  ('auditeur', 'changer la date de fin', 'refus', $q$select 1 where public.set_mission_end_date(pg_temp.id('mission'), current_date + 90) = 'ok'$q$),
  ('seul', 'changer la date de fin d''un autre cabinet', 'refus', $q$select 1 where public.set_mission_end_date(pg_temp.id('mission'), current_date + 90) = 'ok'$q$),
  ('chef', 'fixer une date de fin hors limites', 'refus', $q$select 1 where public.set_mission_end_date(pg_temp.id('mission'), current_date + 9000) = 'ok'$q$),
  -- Cadrage (00417)
  ('chef', 'lire une note de cadrage', 'permis', $q$select 1 from public.mission_scoping_notes where id = pg_temp.id('note')$q$),
  ('approbateur', 'lire la note de cadrage de sa mission', 'permis', $q$select 1 from public.mission_scoping_notes where id = pg_temp.id('note')$q$),
  ('seul', 'lire la note de cadrage d''un autre cabinet', 'refus', $q$select 1 from public.mission_scoping_notes$q$),
  ('approbateur', 'lire le brouillon du cadrage', 'refus', $q$select 1 from public.mission_scope$q$),
  ('approbateur', 'lire les contrôles reliés à un risque', 'refus', $q$select 1 from public.mission_risk_controls$q$),
  ('approbateur', 'donner son accord sur la note', 'permis', $q$select 1 where public.respond_scoping_note(pg_temp.id('note'), true, null) = 'ok'$q$),
  ('chef', 'donner l''accord à la place du client', 'refus', $q$select 1 where public.respond_scoping_note(pg_temp.id('note'), true, null) = 'ok'$q$),
  ('chef', 'modifier une note partagée', 'refus', $q$update public.mission_scoping_notes set content = '{}'$q$),
  ('chef', 'partager une note sans passer par le serveur', 'refus', $q$insert into public.mission_scoping_notes (mission_id, version, content) values (pg_temp.id('mission_client'), 2, '{}')$q$),
  ('chef', 'décrire la mission', 'permis', $q$select 1 where (public.save_mission_scope(pg_temp.id('mission'), (select updated_at from public.mission_scope where mission_id = pg_temp.id('mission')), '{"objectives": "x"}') ->> 'status') = 'ok'$q$),
  ('auditeur', 'décrire la mission', 'refus', $q$select 1 where (public.save_mission_scope(pg_temp.id('mission'), (select updated_at from public.mission_scope where mission_id = pg_temp.id('mission')), '{"objectives": "x"}') ->> 'status') = 'ok'$q$),
  ('seul', 'décrire la mission d''un autre cabinet', 'refus', $q$select 1 where (public.save_mission_scope(pg_temp.id('mission'), (select updated_at from public.mission_scope where mission_id = pg_temp.id('mission')), '{"objectives": "x"}') ->> 'status') = 'ok'$q$),
  ('chef', 'écrire le cadrage sans passer par la fonction', 'refus', $q$update public.mission_scope set objectives = 'x'$q$),
  ('auditeur', 'terminer le cadrage', 'refus', $q$select 1 where public.finish_scoping(pg_temp.id('mission')) <> 'forbidden'$q$),
  ('approbateur', 'terminer le cadrage', 'refus', $q$select 1 where public.finish_scoping(pg_temp.id('mission_client')) <> 'forbidden'$q$),
  -- Auteur hors de l'équipe (00422)
  ('partant', 'corriger un contrôle renvoyé après son départ', 'refus', $q$update public.control_assessments set observations = 'x' where id = pg_temp.id('renvoye_partant')$q$),
  ('auditeur', 'corriger son brouillon', 'permis', $q$update public.control_assessments set observations = 'x' where id = pg_temp.id('brouillon')$q$),
  -- Planification (00421)
  ('auditeur', 'déclarer son indépendance', 'permis', $q$select 1 where public.declare_independence(pg_temp.id('mission'), 'none', null, null) = 'ok'$q$),
  ('seul', 'déclarer son indépendance dans un autre cabinet', 'refus', $q$select 1 where public.declare_independence(pg_temp.id('mission'), 'none', null, null) = 'ok'$q$),
  ('auditeur', 'lire la déclaration d''un collègue', 'refus', $q$select 1 from public.mission_independence where user_id = pg_temp.id('chef')$q$),
  ('chef', 'lire les déclarations de l''équipe', 'permis', $q$select 1 from public.mission_independence where user_id = pg_temp.id('chef')$q$),
  ('approbateur', 'lire les déclarations d''indépendance', 'refus', $q$select 1 from public.mission_independence$q$),
  ('chef', 'écrire une déclaration sans passer par la fonction', 'refus', $q$update public.mission_independence set answer = 'none'$q$),
  ('auditeur', 'décider après un lien signalé', 'refus', $q$select 1 where public.decide_independence(pg_temp.id('mission'), pg_temp.id('chef'), now(), 'keep', 'x', '{}', null) <> 'forbidden'$q$),
  ('chef', 'décider de son propre cas', 'refus', $q$select 1 where public.decide_independence(pg_temp.id('mission'), pg_temp.id('chef'), now(), 'keep', 'x', '{}', null) <> 'own_case'$q$),
  ('chef', 'fixer les dates des travaux', 'permis', $q$select 1 where public.set_mission_dates(pg_temp.id('mission'), 'fieldwork', null, current_date, current_date + 5) = 'ok'$q$),
  ('auditeur', 'fixer les dates des travaux', 'refus', $q$select 1 where public.set_mission_dates(pg_temp.id('mission'), 'fieldwork', null, current_date, current_date + 5) = 'ok'$q$),
  ('auditeur', 'lire le calendrier de sa mission', 'permis', $q$select 1 from public.mission_calendar where mission_id = pg_temp.id('mission')$q$),
  ('approbateur', 'lire le calendrier détaillé', 'refus', $q$select 1 from public.mission_calendar$q$),
  ('seul', 'lire le calendrier d''un autre cabinet', 'refus', $q$select 1 from public.mission_calendar$q$),
  ('seul', 'lire les étapes d''une mission d''un autre cabinet', 'refus', $q$select 1 from public.client_mission_milestones(pg_temp.id('mission'))$q$),
  ('approbateur', 'lire les contrôles couverts par un entretien', 'refus', $q$select 1 from public.interview_controls$q$),
  -- Travaux (00424)
  ('auditeur', 'lire l''explication d''une preuve absente', 'permis', $q$select 1 from public.assessment_evidence_gaps where assessment_id = pg_temp.id('soumis')$q$),
  ('chef', 'lire l''explication d''une preuve absente', 'permis', $q$select 1 from public.assessment_evidence_gaps where assessment_id = pg_temp.id('soumis')$q$),
  ('partant', 'lire l''explication d''un collègue', 'refus', $q$select 1 from public.assessment_evidence_gaps$q$),
  ('approbateur', 'lire les explications de preuves absentes', 'refus', $q$select 1 from public.assessment_evidence_gaps$q$),
  ('seul', 'lire les explications d''un autre cabinet', 'refus', $q$select 1 from public.assessment_evidence_gaps$q$),
  ('archive', 'lire les explications de preuves absentes', 'refus', $q$select 1 from public.assessment_evidence_gaps$q$),
  ('auditeur', 'écrire une explication sans passer par le serveur', 'refus', $q$update public.assessment_evidence_gaps set details = 'x'$q$),
  ('auditeur', 'lire son attente du client', 'permis', $q$select 1 from public.assessment_waits where assessment_id = pg_temp.id('brouillon')$q$),
  ('partant', 'lire l''attente d''un collègue', 'refus', $q$select 1 from public.assessment_waits$q$),
  ('chef', 'lire l''attente d''un collègue', 'permis', $q$select 1 from public.assessment_waits where assessment_id = pg_temp.id('brouillon')$q$),
  ('approbateur', 'lire les contrôles en attente', 'refus', $q$select 1 from public.assessment_waits$q$),
  ('seul', 'lire les contrôles en attente d''un autre cabinet', 'refus', $q$select 1 from public.assessment_waits$q$),
  ('auditeur', 'lire les versions de son contrôle', 'permis', $q$select 1 from public.assessment_versions where assessment_id = pg_temp.id('soumis')$q$),
  ('chef', 'lire les versions d''un collègue', 'permis', $q$select 1 from public.assessment_versions where assessment_id = pg_temp.id('soumis')$q$),
  ('partant', 'lire les versions d''un collègue', 'refus', $q$select 1 from public.assessment_versions where assessment_id = pg_temp.id('soumis')$q$),
  ('partant', 'lire les versions d''une mission qu''il a quittée', 'refus', $q$select 1 from public.assessment_versions where assessment_id = pg_temp.id('renvoye_partant')$q$),
  ('approbateur', 'lire les versions soumises', 'refus', $q$select 1 from public.assessment_versions$q$),
  ('approbateur', 'lire l''accord de l''associé', 'refus', $q$select 1 from public.mission_review_agreements$q$),
  ('seul', 'lire les versions soumises', 'refus', $q$select 1 from public.assessment_versions$q$),
  ('seul', 'lire l''accord de l''associé', 'refus', $q$select 1 from public.mission_review_agreements$q$),
  ('archive', 'lire les versions soumises', 'refus', $q$select 1 from public.assessment_versions$q$),
  ('archive', 'lire l''accord de l''associé', 'refus', $q$select 1 from public.mission_review_agreements$q$),
  ('auditeur', 'modifier une version', 'refus', $q$update public.assessment_versions set conformity_level = 'c'$q$),
  ('auditeur', 'effacer une version', 'refus', $q$delete from public.assessment_versions$q$),
  ('auditeur', 'ajouter une version', 'refus', $q$insert into public.assessment_versions (assessment_id, version) values (pg_temp.id('soumis'), 99)$q$),
  ('chef', 'modifier une version', 'refus', $q$update public.assessment_versions set conformity_level = 'c'$q$),
  ('chef', 'effacer une version', 'refus', $q$delete from public.assessment_versions$q$),
  ('chef', 'ajouter une version', 'refus', $q$insert into public.assessment_versions (assessment_id, version) values (pg_temp.id('soumis'), 99)$q$),
  ('serveur', 'modifier une version', 'refus', $q$update public.assessment_versions set conformity_level = 'c'$q$),
  ('serveur', 'effacer une version', 'refus', $q$delete from public.assessment_versions$q$),
  ('chef', 'lire l''accord de l''associé', 'permis', $q$select 1 from public.mission_review_agreements where mission_id = pg_temp.id('mission')$q$),
  ('organisation', 'lire la demande d''accord, comme associé', 'permis', $q$select 1 from public.mission_review_agreements where mission_id = pg_temp.id('mission_client')$q$),
  ('auditeur', 'lire l''accord de l''associé', 'refus', $q$select 1 from public.mission_review_agreements$q$),
  ('chef', 'donner l''accord à la place de l''associé', 'refus', $q$update public.mission_review_agreements set given_at = now(), given_by = pg_temp.id('chef')$q$),
  ('organisation', 'donner son accord sans passer par le serveur', 'refus', $q$update public.mission_review_agreements set given_at = now(), given_by = pg_temp.id('organisation')$q$),
  ('chef', 'appeler la fonction d''accord', 'refus', $q$select public.request_review_agreement(pg_temp.id('mission'), pg_temp.id('chef'))$q$),
  ('auditeur', 'lever une attente sans passer par la fonction', 'refus', $q$delete from public.assessment_waits$q$),
  ('chef', 'reprendre le contrôle d''un collègue', 'refus', $q$select 1 where public.resume_assessment(pg_temp.id('brouillon')) = 'ok'$q$),
  ('auditeur', 'reprendre son contrôle', 'permis', $q$select 1 where public.resume_assessment(pg_temp.id('brouillon')) = 'ok'$q$),
  ('chef', 'mettre en attente le contrôle d''un collègue', 'refus', $q$select 1 where public.wait_for_client(pg_temp.id('brouillon')) = 'ok'$q$),
  ('auditeur', 'motiver un contrôle non applicable', 'permis', $q$update public.control_assessments set conformity_level = 'na', na_reason = 'outsourced', na_details = 'x' where id = pg_temp.id('brouillon')$q$),
  ('approbateur', 'lister les preuves des contrôles', 'refus', $q$select 1 from public.assessment_evidence(array[pg_temp.id('client_approved')])$q$),
  ('seul', 'lister les preuves d''un autre cabinet', 'refus', $q$select 1 from public.assessment_evidence(array[pg_temp.id('brouillon'), pg_temp.id('soumis')])$q$),
  ('auditeur', 'classer une demande de document', 'refus', $q$update public.mission_evidence_requests set status = 'accepted' where id = pg_temp.id('demande')$q$),
  ('auditeur', 'rendre une preuve facultative', 'refus', $q$insert into public.mission_evidence_overrides (mission_id, evidence_name, is_essential, created_by) values (pg_temp.id('mission'), 'x', false, pg_temp.id('auditeur'))$q$),
  ('chef', 'rendre une preuve facultative', 'permis', $q$insert into public.mission_evidence_overrides (mission_id, evidence_name, is_essential, created_by) values (pg_temp.id('mission'), 'x', false, pg_temp.id('chef'))$q$),
  ('chef', 'rendre une preuve facultative au nom d''un collègue', 'refus', $q$insert into public.mission_evidence_overrides (mission_id, evidence_name, is_essential, created_by) values (pg_temp.id('mission'), 'x', false, pg_temp.id('auditeur'))$q$),
  ('partant', 'lister les preuves du contrôle d''un collègue', 'refus', $q$select 1 from public.assessment_evidence(array[pg_temp.id('brouillon'), pg_temp.id('soumis')])$q$),
  -- Plan d'action (00426) : préparé par l'équipe, invisible du client avant l'envoi
  ('auditeur', 'lire le plan en préparation', 'permis', $q$select 1 from public.action_plan_items where id = pg_temp.id('plan_action')$q$),
  ('auditeur', 'lire les écarts d''une action en préparation', 'permis', $q$select 1 from public.action_plan_item_findings where item_id = pg_temp.id('plan_action')$q$),
  ('approbateur', 'lire le plan en préparation', 'refus', $q$select 1 from public.action_plan_items$q$),
  ('approbateur', 'lire les écarts en préparation', 'refus', $q$select 1 from public.action_plan_item_findings$q$),
  ('approbateur', 'savoir qu''un plan se prépare', 'refus', $q$select 1 from public.mission_action_plans where mission_id = pg_temp.id('mission')$q$),
  ('seul', 'lire le plan en préparation d''un autre cabinet', 'refus', $q$select 1 from public.action_plan_items$q$),
  ('seul', 'lire les écarts en préparation d''un autre cabinet', 'refus', $q$select 1 from public.action_plan_item_findings$q$),
  ('seul', 'lire l''envoi du plan d''un autre cabinet', 'refus', $q$select 1 from public.mission_action_plans where mission_id = pg_temp.id('mission')$q$),
  ('archive', 'lire le plan en préparation', 'refus', $q$select 1 from public.action_plan_items$q$),
  ('chef', 'modifier le plan sans passer par la fonction', 'refus', $q$update public.action_plan_items set title = 'x' where id = pg_temp.id('plan_action')$q$),
  ('chef', 'marquer le plan comme envoyé', 'refus', $q$update public.mission_action_plans set sent_at = now() where mission_id = pg_temp.id('mission')$q$),
  ('chef', 'envoyer le plan sans passer par le serveur', 'refus', $q$select public.send_action_plan(pg_temp.id('mission'), pg_temp.id('chef'), 'x', 15, now())$q$),
  ('chef', 'ouvrir le suivi sans passer par le serveur', 'refus', $q$select public.open_action_plan_follow_up(pg_temp.id('mission'), pg_temp.id('chef'), 15)$q$),
  ('chef', 'choisir un plan simplement remis', 'permis', $q$select 1 where public.set_action_plan_options(pg_temp.id('mission'), false, null) in ('ok', 'always')$q$),
  ('auditeur', 'choisir un plan simplement remis', 'refus', $q$select 1 where public.set_action_plan_options(pg_temp.id('mission'), false, null) in ('ok', 'always')$q$),
  ('auditeur', 'retirer une action du plan', 'refus', $q$select 1 where public.decide_action_plan_item(pg_temp.id('plan_action'), (select updated_at from public.action_plan_items where id = pg_temp.id('plan_action')), 'removed', 'risk_accepted', null) <> 'forbidden'$q$),
  ('approbateur', 'retirer une action du plan', 'refus', $q$select 1 where public.decide_action_plan_item(pg_temp.id('plan_action'), (select updated_at from public.action_plan_items where id = pg_temp.id('plan_action')), 'removed', 'risk_accepted', null) <> 'forbidden'$q$),
  ('seul', 'modifier une action d''un autre cabinet', 'refus', $q$select 1 where public.save_action_plan_item(pg_temp.id('plan_action'), now(), 'x', null, '{}') <> 'forbidden'$q$),
  ('auditeur', 'préparer le plan', 'refus', $q$select 1 where public.prepare_action_plan(pg_temp.id('mission')) <> 'forbidden'$q$),
  -- Archivage et suppression : réservés au serveur ; la liste du portail suit le périmètre.
  ('chef', 'supprimer un compte sans passer par le serveur', 'refus', $q$select public.close_account(pg_temp.id('partant'))$q$),
  ('approbateur', 'supprimer un compte', 'refus', $q$select public.close_account(pg_temp.id('partant'))$q$),
  ('chef', 'archiver un compte sans passer par le serveur', 'refus', $q$select public.set_account_active(pg_temp.id('partant'), false)$q$),
  ('chef', 'retirer un accès sans passer par le serveur', 'refus', $q$select public.revoke_portal_access(pg_temp.id('contact'), pg_temp.id('cabinet'), null)$q$),
  ('chef', 'lister les utilisateurs du portail de la mission', 'permis', $q$select 1 from public.portal_users(null, pg_temp.id('mission')) where contact_id = pg_temp.id('contact')$q$),
  ('approbateur', 'lister les utilisateurs du portail', 'refus', $q$select 1 from public.portal_users(null, pg_temp.id('mission'))$q$),
  ('seul', 'lister les utilisateurs du portail d''un autre cabinet', 'refus', $q$select 1 from public.portal_users(null, pg_temp.id('mission'))$q$),
  ('serveur', 'supprimer un compte', 'permis', $q$select 1 where public.close_account(pg_temp.id('partant')) in ('closed', 'erased')$q$),
  -- Compte archivé : il ne lit plus que son propre profil
  ('archive', 'lire son propre profil', 'permis', $q$select 1 from public.users where id = pg_temp.id('archive')$q$),
  ('archive', 'modifier son profil', 'refus', $q$update public.users set job_title = 'x' where id = pg_temp.id('archive')$q$),
  ('archive', 'lire sa mission', 'refus', $q$select 1 from public.missions where id = pg_temp.id('mission')$q$),
  ('archive', 'lire les constats', 'refus', $q$select 1 from public.assessment_findings$q$),
  ('archive', 'lire les contacts du portail', 'refus', $q$select 1 from public.client_portal_contacts$q$),
  ('archive', 'lire les questionnaires', 'refus', $q$select 1 from public.questions$q$),
  ('chef', 'lire les questionnaires', 'permis', $q$select 1 from public.questions$q$),
  ('chef', 'modifier son profil', 'permis', $q$update public.users set job_title = 'x' where id = pg_temp.id('chef')$q$),
  -- Serveur (Edge Functions)
  ('serveur', 'supprimer un risque revu', 'permis', $q$delete from public.risk_scenarios where id = pg_temp.id('risque_revu')$q$),
  ('serveur', 'changer le statut', 'permis', $q$update public.control_assessments set status = 'approved' where id = pg_temp.id('soumis')$q$),
  ('serveur', 'enregistrer une validation', 'permis', $q$insert into public.assessment_validations (assessment_id, stage, decision, validated_by) values (pg_temp.id('soumis'), 'lead_review', 'approved', pg_temp.id('chef'))$q$),
  ('serveur', 'ouvrir un accès portail', 'permis', $q$insert into public.client_mission_access (contact_id, mission_id, permission, granted_by) values (pg_temp.id('contact_tiers'), pg_temp.id('mission'), 'viewer', pg_temp.id('chef'))$q$),
  ('serveur', 'modifier un quota', 'permis', $q$update public.org_quota_limits set limit_value = 2 where organization_id = pg_temp.id('cabinet')$q$);

grant select on ids to authenticated, service_role;

do $$
declare e record; v_n bigint; v_res text;
begin
  for e in select * from essais order by n loop
    v_n := 0; v_res := null;
    begin
      if e.qui = 'serveur' then perform set_config('role', 'service_role', true);
      else perform pg_temp.become(pg_temp.id(e.qui || '_auth')); end if;
      execute e.sql;
      get diagnostics v_n = row_count;
      raise exception using errcode = 'PRB00';
    exception
      when sqlstate 'PRB00' then v_res := case when v_n > 0 then 'permis' else 'refus' end;
      when insufficient_privilege or sqlstate 'P0001' then v_res := 'refus';
      when others then v_res := 'erreur ' || sqlstate || ' ' || left(sqlerrm, 120);
    end;
    insert into bilan values (e.n, e.qui, e.quoi, e.attendu, v_res);
  end loop;
end $$;

select case when attendu = obtenu then 'testé' else 'ÉCHEC collègue' end as resultat,
  qui || ' : ' || quoi as essai, 'attendu ' || attendu || ', obtenu ' || obtenu as detail
from bilan order by (attendu = obtenu), n;
rollback;
