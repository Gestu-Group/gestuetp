-- Seed: Questionnaire ISO 27001 v2 — Wizard conversationnel
-- Remplace les 15 anciennes questions par 14 revisees (0 textarea obligatoire)
-- Groupees par section : GOV, MAT, OPS, INC, ATT

-- Supprimer les anciennes questions
delete from public.questions
where template_id = '00000000-0000-0000-0000-000000000020';

-- Inserer les nouvelles questions
insert into public.questions (template_id, code, text, description, question_type, options, is_required, sort_order) values

-- ============================================================
-- SECTION 1 : Gouvernance SSI (GOV)
-- ============================================================

('00000000-0000-0000-0000-000000000020', 'GOV-01',
  'Un RSSI ou responsable de la securite SI est-il nomme ?',
  'Responsable designe pour la securite de l''information, quel que soit son titre.',
  'boolean', null, true, 1),

('00000000-0000-0000-0000-000000000020', 'GOV-02',
  'Disposez-vous d''une politique de securite de l''information formalisee ?',
  'Document ecrit, approuve par la direction et diffuse aux collaborateurs.',
  'boolean', null, true, 2),

('00000000-0000-0000-0000-000000000020', 'GOV-03',
  'Disposez-vous d''une certification ISO 27001 ?',
  'Certification délivrée par un organisme accrédité.',
  'single_choice', '["Oui, en cours de validité", "En cours d''obtention", "Non", "Expirée"]', true, 3),

('00000000-0000-0000-0000-000000000020', 'GOV-04',
  'Existe-t-il un comite de securite de l''information ?',
  'Instance de gouvernance dediee a la SSI se reunissant periodiquement.',
  'boolean', null, true, 4),

-- ============================================================
-- SECTION 2 : Maturite & historique (MAT)
-- ============================================================

('00000000-0000-0000-0000-000000000020', 'MAT-01',
  'Une analyse de risques formelle a-t-elle ete realisee recemment ?',
  'Cartographie des risques SI realisee au cours des 12 derniers mois.',
  'boolean', null, true, 5),

('00000000-0000-0000-0000-000000000020', 'MAT-02',
  'Comment évaluez-vous la maturité SSI de votre organisation ?',
  'Auto-évaluation globale. Il n''y a pas de mauvaise réponse - cela nous aide à calibrer la mission.',
  'single_choice', '["1 - Inexistant : pas de pratique formalisée", "2 - Initial : pratiques ad hoc, non documentées", "3 - Défini : politiques et procédures documentées", "4 - Géré : mesure et suivi des indicateurs", "5 - Optimisé : amélioration continue"]', true, 6),

('00000000-0000-0000-0000-000000000020', 'MAT-03',
  'Votre organisation a-t-elle connu des changements majeurs récemment ?',
  'Sélectionnez tous les changements survenus au cours des 12 derniers mois.',
  'multiple_choice', '["Migration cloud", "Restructuration organisationnelle", "Fusion / Acquisition", "Forte croissance", "Nouvelle réglementation applicable", "Changement de DSI ou RSSI", "Incident de sécurité majeur", "Aucun changement majeur"]', true, 7),

-- ============================================================
-- SECTION 3 : Securite operationnelle (OPS)
-- ============================================================

('00000000-0000-0000-0000-000000000020', 'OPS-01',
  'Quelles fonctions de sécurité sont formalisées dans votre organisation ?',
  'Sélectionnez toutes les fonctions en place avec des procédures documentées.',
  'multiple_choice', '["Gestion des accès (IAM)", "Inventaire des actifs", "Chiffrement des données", "Sauvegardes régulières", "Journalisation / SIEM", "Gestion des vulnérabilités", "Tests d''intrusion", "Sensibilisation des employés", "Gestion des incidents", "Classification des données"]', true, 8),

('00000000-0000-0000-0000-000000000020', 'OPS-02',
  'Des services IT sont-ils externalisés ?',
  'Sélectionnez les domaines confiés à un prestataire externe.',
  'multiple_choice', '["Hébergement / Data center", "Infogérance", "SOC / Surveillance sécurité", "Développement applicatif", "Support utilisateurs", "Aucune externalisation"]', true, 9),

('00000000-0000-0000-0000-000000000020', 'OPS-03',
  'Un programme de sensibilisation à la sécurité est-il en place ?',
  'Formation ou campagne de sensibilisation destinée aux collaborateurs.',
  'single_choice', '["Oui, régulier (au moins annuel)", "Oui, ponctuel", "En cours de mise en place", "Non"]', true, 10),

-- ============================================================
-- SECTION 4 : Incidents & continuite (INC)
-- ============================================================

('00000000-0000-0000-0000-000000000020', 'INC-01',
  'Votre organisation a-t-elle subi des incidents de securite au cours des 12 derniers mois ?',
  'Tout evenement ayant impacte la confidentialite, l''integrite ou la disponibilite des systemes.',
  'single_choice', '["Non, aucun incident majeur", "Oui, un incident", "Oui, plusieurs incidents"]', true, 11),

('00000000-0000-0000-0000-000000000020', 'INC-02',
  'Disposez-vous d''un plan de continuité d''activité (PCA/PRA) ?',
  'Document formalisé décrivant les procédures de reprise en cas de sinistre.',
  'single_choice', '["Oui, formalisé et testé", "Oui, formalisé mais non testé", "En cours de rédaction", "Non"]', true, 12),

-- ============================================================
-- SECTION 5 : Attentes & contraintes (ATT)
-- ============================================================

('00000000-0000-0000-0000-000000000020', 'ATT-01',
  'Quels sont vos principaux enjeux pour cette mission ?',
  'Sélectionnez 1 à 3 enjeux prioritaires.',
  'multiple_choice', '["Obtenir la certification ISO 27001", "Identifier les vulnérabilités", "Conformité réglementaire", "Rassurer partenaires et clients", "Améliorer la maturité SSI", "Exigence investisseur ou maison mère", "Suite à un incident de sécurité"]', true, 13),

('00000000-0000-0000-0000-000000000020', 'ATT-02',
  'Y a-t-il des contraintes de planning à prendre en compte ?',
  'Périodes à éviter, deadlines réglementaires, disponibilité limitée...',
  'multiple_choice', '["Période de clôture comptable", "Deadline réglementaire", "Congés / vacances", "Migration technique en cours", "Disponibilité limitée des équipes", "Aucune contrainte particulière"]', false, 14)

on conflict (template_id, code) do update set
  text = excluded.text,
  description = excluded.description;

-- Mettre a jour le template pour reflechir la v2
update public.questionnaire_templates
set version = '2.0',
    description = 'Questionnaire de prise de connaissance — format wizard conversationnel (14 questions, 5 sections)'
where id = '00000000-0000-0000-0000-000000000020';
