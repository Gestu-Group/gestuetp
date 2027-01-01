-- Corrige l'orthographe et les accents des questionnaires remis aux clients, et des libellés
-- COBIT et ITIL dont ils sont tirés.
--
-- Une réponse à choix enregistre le libellé choisi : les questions, les questionnaires déjà
-- lancés et les réponses sont donc corrigés ensemble, sinon une réponse ne correspondrait plus
-- à son choix. Seul un texte identique aux accents près est remplacé : une question adaptée
-- et une réponse libre ne changent pas. Rejouable sans effet.

create temp table bons_libelles (texte text not null, cle text primary key) on commit drop;

create function pg_temp.cle(t text) returns text language sql immutable as $$
  select translate(lower(replace(replace(replace(t, '—', '-'), 'œ', 'oe'), 'avez-vous subi au', 'avez-vous subis au')), 'àâäéèêëîïôöùûüç', 'aaaeeeeiioouuuc')
$$;

insert into bons_libelles (texte, cle)
select v.texte, pg_temp.cle(v.texte) from (values
  ('1 - Inexistant : pas de pratique formalisée'),
  ('1 000 à 5 000'),
  ('1 à 3'),
  ('2 - Initial : pratiques ad hoc, non documentées'),
  ('250 à 1 000'),
  ('3 - Défini : politiques et procédures documentées'),
  ('4 - Géré : mesure et suivi des indicateurs'),
  ('4 à 10'),
  ('5 - Optimisé : amélioration continue'),
  ('50 à 250'),
  ('Amélioration continue'),
  ('Améliorer la maturité SSI'),
  ('Analyse métier'),
  ('Analyser les besoins métier et recommander des solutions'),
  ('Annuellement'),
  ('Assurer la définition et la maintenance du cadre de gouvernance'),
  ('Assurer la livraison des bénéfices'),
  ('Aucun'),
  ('Aucun changement majeur'),
  ('Aucun chiffrement'),
  ('Aucune contrainte particulière'),
  ('Aucune externalisation'),
  ('Auto-évaluation globale. Il n''y a pas de mauvaise réponse - cela nous aide à calibrer la mission.'),
  ('Bâtir, Acquérir et Implémenter'),
  ('Capturer la demande de résolution d''incidents et de demandes de service'),
  ('Cartographie des risques SI réalisée au cours des 12 derniers mois.'),
  ('Certification délivrée par un organisme accrédité.'),
  ('Changement de DSI ou RSSI'),
  ('Chiffrement au repos, en transit, messagerie, supports amovibles.'),
  ('Chiffrement complet (transit + repos)'),
  ('Chiffrement des données'),
  ('Chiffrement partiel (transit uniquement)'),
  ('Classification des données'),
  ('Classification formalisée et appliquée'),
  ('Classification partielle'),
  ('Collecter, valider et évaluer les objectifs et indicateurs de performance'),
  ('Combien d''incidents de sécurité majeurs avez-vous subis au cours des 12 derniers mois ?'),
  ('Combien de sites géographiques sont concernés ?'),
  ('Comment est gérée l''attribution des droits d''accès aux systèmes d''information ?'),
  ('Comment est organisée la gouvernance de la sécurité SI dans votre entité ?'),
  ('Comment évaluez-vous la maturité SSI de votre organisation ?'),
  ('Complexité, renouvellement, interdiction de partage, etc.'),
  ('Comprendre et gérer les risques de manière efficace'),
  ('Conformité réglementaire'),
  ('Congés / vacances'),
  ('Contrôle d''accès physique, surveillance, climatisation, etc.'),
  ('Coordonner et exécuter les activités et procédures opérationnelles'),
  ('Deadline réglementaire'),
  ('Des audits de sécurité sont-ils réalisés sur les prestataires ayant accès à vos SI ?'),
  ('Des clauses de confidentialité sont-elles intégrées dans les contrats de travail ?'),
  ('Des mécanismes de chiffrement sont-ils utilisés pour les données sensibles ?'),
  ('Des procédures d''exploitation documentées existent-elles pour les opérations SI courantes ?'),
  ('Des sauvegardes régulières sont-elles réalisées et testées ?'),
  ('Des services IT sont-ils externalisés ?'),
  ('Des sessions de sensibilisation à la sécurité SI sont-elles organisées régulièrement ?'),
  ('Des tests de sécurité sont-ils réalisés avant la mise en production des applications ?'),
  ('Disponibilité limitée des équipes'),
  ('Disposez-vous d''un inventaire des actifs informationnels (matériel, logiciel, données) ?'),
  ('Disposez-vous d''un plan de continuité d''activité (PCA/PRA) ?'),
  ('Disposez-vous d''une certification ISO 27001 ?'),
  ('Disposez-vous d''une politique de sécurité de l''information formalisée ?'),
  ('Disposez-vous d''une politique de sécurité des systèmes d''information (PSSI) interne formalisée ?'),
  ('Disposez-vous d''une procédure de gestion des incidents de sécurité SI ?'),
  ('Document formalisé décrivant les procédures de reprise en cas de sinistre.'),
  ('Document écrit, approuvé par la direction et diffusé aux collaborateurs.'),
  ('Décrivez brièvement le mandat, les missions et le périmètre d''intervention de votre entité.'),
  ('Décrivez les niveaux de gouvernance (décision, pilotage, opérations) et les comités existants.'),
  ('Définir des objectifs de niveaux de service clairs et mesurables'),
  ('Définir et communiquer les exigences de qualité'),
  ('Définir et maintenir les contrôles de processus métier et sécurité de l''information'),
  ('Définir et maintenir les descriptions et relations des ressources et capacités clés'),
  ('Définir et maintenir les structures organisationnelles et processus de management IT'),
  ('Définir la direction de l''organisation et l''allocation des ressources'),
  ('Définir, opérer et surveiller un système de management de la sécurité de l''information'),
  ('Délivrer, Servir et Supporter'),
  ('Déployer le matériel, les logiciels et la documentation nouveaux ou modifiés'),
  ('Développement applicatif'),
  ('Développement et gestion des logiciels'),
  ('En cours d''obtention'),
  ('En cours de mise en place'),
  ('En cours de rédaction'),
  ('Entièrement sécurisé avec contrôle d''accès'),
  ('Exigence investisseur ou maison mère'),
  ('Existe-t-il un Responsable de la Sécurité des Systèmes d''Information (RSSI) nommé ?'),
  ('Existe-t-il un comité de sécurité de l''information ?'),
  ('Existe-t-il une politique encadrant l''utilisation des appareils mobiles et le télétravail ?'),
  ('Existe-t-il une procédure pour le départ ou le changement de poste des agents ?'),
  ('Expirée'),
  ('Formation ou campagne de sensibilisation destinée aux collaborateurs.'),
  ('Forte croissance'),
  ('Fournir une approche cohérente, intégrée et alignée avec l''approche de gouvernance d''entreprise'),
  ('Fournir une approche structurée pour assurer une structuration optimale du personnel IT'),
  ('Fournir une réponse rapide et efficace aux demandes et incidents'),
  ('Fournir une source unique d''information cohérente sur les services'),
  ('Fusion / Acquisition'),
  ('Gestion de la capacité et de la performance'),
  ('Gestion de la continuité des services'),
  ('Gestion de la disponibilité'),
  ('Gestion des accès (IAM)'),
  ('Gestion des déploiements'),
  ('Gestion des incidents'),
  ('Gestion des vulnérabilités'),
  ('Gestion financière des services'),
  ('Gérer la continuité'),
  ('Gérer la disponibilité et la capacité'),
  ('Gérer la définition des exigences'),
  ('Gérer la qualité'),
  ('Gérer les activités financières liées aux TI'),
  ('Gérer les contrôles des processus métier'),
  ('Gérer les opérations'),
  ('Gérer les projets du portefeuille d''investissements de manière coordonnée'),
  ('Gérer les relations entre IT et les parties prenantes métier'),
  ('Gérer tous les changements de manière contrôlée'),
  ('Hébergement / Data center'),
  ('Identifier les solutions et analyser les exigences avant acquisition ou création'),
  ('Identifier les vulnérabilités'),
  ('Identifier, évaluer et réduire les risques liés aux TI'),
  ('Incident de sécurité majeur'),
  ('Infogérance'),
  ('Instance de gouvernance dédiée à la SSI se réunissant périodiquement.'),
  ('Inventaire des actifs'),
  ('Jamais'),
  ('Journalisation / SIEM'),
  ('Les actifs sont-ils classifiés selon leur niveau de sensibilité ?'),
  ('Les contrats avec les prestataires et fournisseurs incluent-ils des clauses de sécurité SI ?'),
  ('Les exigences de sécurité sont-elles prises en compte dans les cahiers des charges d''acquisition de SI ?'),
  ('Les locaux hébergeant des équipements sensibles (salle serveur, baies réseau) sont-ils sécurisés ?'),
  ('Maintenir et améliorer l''utilisation efficace de l''information et des connaissances'),
  ('Maintenir la disponibilité des connaissances pertinentes et fiables'),
  ('Maximiser la probabilité de succès de l''adoption des changements'),
  ('Maximiser le nombre de changements réussis par une évaluation appropriée'),
  ('Messagerie, stockage, applications métier, etc.'),
  ('Migration cloud'),
  ('Migration technique en cours'),
  ('Minimiser l''impact négatif des incidents en restaurant le service normal'),
  ('Moins de 50'),
  ('Niveaux : diffusion restreinte, confidentiel, secret, etc.'),
  ('Nombre de bâtiments ou locaux distincts hébergeant du personnel ou des équipements SI.'),
  ('Non'),
  ('Non sécurisé'),
  ('Non, aucun incident majeur'),
  ('Nouvelle réglementation applicable'),
  ('Observer les services et enregistrer les événements'),
  ('Obtenir l''assurance que les contrôles clés fonctionnent efficacement'),
  ('Obtenir la certification ISO 27001'),
  ('Optimiser la contribution de la valeur métier des processus, services et actifs IT'),
  ('Oui, en cours de validité'),
  ('Oui, formalisé et testé'),
  ('Oui, formalisé mais non testé'),
  ('Oui, plusieurs incidents'),
  ('Oui, ponctuel'),
  ('Oui, régulier (au moins annuel)'),
  ('Oui, un incident'),
  ('Parfois'),
  ('Partiellement sécurisé'),
  ('Pas de classification'),
  ('Pas de processus formel'),
  ('Pas de sauvegarde'),
  ('Plus de 10'),
  ('Plus de 5 000'),
  ('Ponctuellement'),
  ('Pratiques générales de management'),
  ('Processus formalisé avec validation hiérarchique'),
  ('Processus informel'),
  ('Protéger l''information nécessaire à l''organisation'),
  ('Protéger les informations de l''entreprise pour maintenir un niveau de risque acceptable'),
  ('Période de clôture comptable'),
  ('Périodes à éviter, deadlines réglementaires, disponibilité limitée...'),
  ('Quel est l''effectif de votre entité ?'),
  ('Quelle est la mission principale de votre entité ?'),
  ('Quelles fonctions de sécurité sont formalisées dans votre organisation ?'),
  ('Quels sont vos principaux enjeux et attentes vis-à-vis de cette mission de conformité PSSI-ES ?'),
  ('Quels sont vos principaux enjeux pour cette mission ?'),
  ('Questionnaire de prise de connaissance - ISO 27001'),
  ('Questionnaire de prise de connaissance - PSSI-ES'),
  ('Questionnaire de prise de connaissance - format wizard conversationnel (14 questions, 5 sections)'),
  ('Questionnaire initial envoyé à l''entité en début de mission PSSI-ES. Couvre les 11 domaines de l''instruction présidentielle.'),
  ('Rassurer partenaires et clients'),
  ('Rendre les services et fonctionnalités nouveaux ou modifiés disponibles'),
  ('Responsable désigné pour la sécurité de l''information, quel que soit son titre.'),
  ('Restitution des accès, équipements, badges, etc.'),
  ('Restructuration organisationnelle'),
  ('Règle 1 de la PSSI-ES : chaque entité doit désigner un RSSI.'),
  ('Réduire la probabilité et l''impact des incidents en identifiant les causes'),
  ('S''assurer que l''organisation dispose des bonnes personnes avec les bonnes compétences'),
  ('S''assurer que la disponibilité et la performance sont maintenues à un niveau suffisant en cas de sinistre'),
  ('S''assurer que le risque IT ne dépasse pas l''appétence au risque de l''entreprise'),
  ('S''assurer que les applications répondent aux besoins des parties prenantes'),
  ('S''assurer que les changements sont mis en œuvre avec succès'),
  ('S''assurer que les fournisseurs et leurs performances sont gérés de manière appropriée'),
  ('S''assurer que les ressources IT adéquates et suffisantes sont disponibles'),
  ('S''assurer que les services répondent aux exigences définies'),
  ('S''assurer que tous les projets sont livrés avec succès'),
  ('SOC / Surveillance sécurité'),
  ('Sauvegardes avec tests périodiques'),
  ('Sauvegardes régulières'),
  ('Sauvegardes sans test de restauration'),
  ('Semestriellement ou plus'),
  ('Sensibilisation des employés'),
  ('Si oui, quel était le score obtenu et quand ?'),
  ('Soutenir la prise de décision et l''amélioration continue'),
  ('Soutenir la qualité de service convenue en traitant les demandes'),
  ('Suite à un incident de sécurité'),
  ('Support utilisateurs'),
  ('Surveillance et gestion des événements'),
  ('Surveiller, Évaluer et Apprécier'),
  ('Surveiller, évaluer et apprécier l''assurance'),
  ('Surveiller, évaluer et apprécier la conformité aux exigences externes'),
  ('Surveiller, évaluer et apprécier la performance et la conformité'),
  ('Surveiller, évaluer et apprécier le système de contrôle interne'),
  ('Systématiquement'),
  ('Sélectionnez 1 à 3 enjeux prioritaires.'),
  ('Sélectionnez les domaines confiés à un prestataire externe.'),
  ('Sélectionnez tous les changements survenus au cours des 12 derniers mois.'),
  ('Sélectionnez toutes les fonctions en place avec des procédures documentées.'),
  ('Tests d''intrusion'),
  ('Tout événement ayant impacté la confidentialité, l''intégrité ou la disponibilité des systèmes.'),
  ('Un RSSI ou responsable de la sécurité SI est-il nommé ?'),
  ('Un antivirus/antimalware est-il déployé et mis à jour sur l''ensemble du parc ?'),
  ('Un programme de sensibilisation à la sécurité est-il en place ?'),
  ('Une analyse de risques formelle a-t-elle été réalisée récemment ?'),
  ('Une politique de bureau propre et écran verrouillé est-elle en place ?'),
  ('Une politique de mots de passe est-elle définie et appliquée ?'),
  ('Votre entité a-t-elle déjà fait l''objet d''un audit de conformité PSSI-ES ?'),
  ('Votre entité utilise-t-elle des services cloud ? Si oui, lesquels ?'),
  ('Votre organisation a-t-elle connu des changements majeurs récemment ?'),
  ('Votre organisation a-t-elle subi des incidents de sécurité au cours des 12 derniers mois ?'),
  ('Y a-t-il des contraintes de planning à prendre en compte ?'),
  ('Équilibrer besoins actuels et futurs en disponibilité, performance et capacité'),
  ('Établir et entretenir les liens entre l''organisation et ses parties prenantes'),
  ('Établir et maintenir des solutions identifiées alignées avec les exigences'),
  ('Établir et maintenir un plan de continuité des activités IT'),
  ('Établir une architecture commune pour les processus métier et IT'),
  ('Évaluer la conformité aux exigences réglementaires, contractuelles et légales'),
  ('Évaluer, Diriger et Surveiller')
) as v(texte);

create function pg_temp.corrige(t text) returns text language sql stable as $$
  select coalesce((select b.texte from bons_libelles b where b.cle = pg_temp.cle(t)), t)
$$;

-- Corrige une liste de choix, ou une réponse simple ou multiple.
create function pg_temp.corrige_json(j jsonb) returns jsonb language sql stable as $$
  select case jsonb_typeof(j)
    when 'string' then to_jsonb(pg_temp.corrige(j #>> '{}'))
    when 'array' then coalesce((
      select jsonb_agg(case when jsonb_typeof(e) = 'string' then to_jsonb(pg_temp.corrige(e #>> '{}')) else e end order by o)
      from jsonb_array_elements(j) with ordinality x(e, o)), '[]'::jsonb)
    else j end
$$;

create function pg_temp.corrige_question(q jsonb) returns jsonb language sql stable as $$
  select q
    || case when jsonb_typeof(q -> 'text') = 'string' then jsonb_build_object('text', pg_temp.corrige(q ->> 'text')) else '{}'::jsonb end
    || case when jsonb_typeof(q -> 'description') = 'string' then jsonb_build_object('description', pg_temp.corrige(q ->> 'description')) else '{}'::jsonb end
    || case when jsonb_typeof(q -> 'options') = 'array' then jsonb_build_object('options', pg_temp.corrige_json(q -> 'options')) else '{}'::jsonb end
$$;

update public.domains set name = pg_temp.corrige(name) where name is distinct from pg_temp.corrige(name);
update public.controls set name = pg_temp.corrige(name), description = pg_temp.corrige(description), guidance = pg_temp.corrige(guidance)
  where (name, description, guidance) is distinct from (pg_temp.corrige(name), pg_temp.corrige(description), pg_temp.corrige(guidance));
update public.questionnaire_templates set name = pg_temp.corrige(name), description = pg_temp.corrige(description)
  where (name, description) is distinct from (pg_temp.corrige(name), pg_temp.corrige(description));
update public.questions set text = pg_temp.corrige(text), description = pg_temp.corrige(description), options = pg_temp.corrige_json(options),
    expected_answer = pg_temp.corrige(expected_answer), scope_exclude_value = pg_temp.corrige(scope_exclude_value)
  where (text, description, options, expected_answer, scope_exclude_value) is distinct from
    (pg_temp.corrige(text), pg_temp.corrige(description), pg_temp.corrige_json(options), pg_temp.corrige(expected_answer), pg_temp.corrige(scope_exclude_value));

-- Questionnaires déjà lancés : le contenu y est copié au lancement.
update public.questionnaire_instances i set snapshot = s.nouveau
from (
  select id, jsonb_set(
    case when jsonb_typeof(snapshot #> '{template,name}') = 'string'
      then jsonb_set(snapshot, '{template,name}', to_jsonb(pg_temp.corrige(snapshot #>> '{template,name}'))) else snapshot end,
    '{questions}', (select coalesce(jsonb_agg(pg_temp.corrige_question(e) order by o), '[]'::jsonb) from jsonb_array_elements(snapshot -> 'questions') with ordinality x(e, o))
  ) as nouveau
  from public.questionnaire_instances where jsonb_typeof(snapshot -> 'questions') = 'array'
) s where s.id = i.id and i.snapshot is distinct from s.nouveau;

-- Réponses à choix. Leur date ne change pas : le client n'a rien modifié.
alter table public.questionnaire_responses disable trigger trg_questionnaire_responses_updated_at;
update public.questionnaire_responses r
  set response = jsonb_set(r.response, '{value}', pg_temp.corrige_json(r.response -> 'value'))
from public.questionnaire_instances i, lateral jsonb_array_elements(i.snapshot -> 'questions') q
where i.id = r.instance_id and jsonb_typeof(i.snapshot -> 'questions') = 'array'
  and q ->> 'code' = r.question_code and jsonb_typeof(q -> 'options') = 'array'
  and jsonb_typeof(r.response) = 'object' and jsonb_typeof(r.response -> 'value') in ('string', 'array')
  and r.response -> 'value' is distinct from pg_temp.corrige_json(r.response -> 'value');
alter table public.questionnaire_responses enable trigger trg_questionnaire_responses_updated_at;
