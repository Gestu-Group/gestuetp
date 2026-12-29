-- Migration 00411 (UP). Un client répond au questionnaire à partir de la copie figée de sa mission.
-- Le catalogue des questions et leurs liens aux contrôles servent à l'équipe : il n'a pas à les lire.

alter policy "questions_select_authenticated" on public.questions
  using (not (select public.is_client_role())
    and exists (select 1 from public.questionnaire_templates qt where qt.id = questions.template_id and qt.is_active = true));

alter policy "question_controls_select_authenticated" on public.question_controls
  using (not (select public.is_client_role()));

-- Copies déjà envoyées : seuls restent les champs utiles pour répondre (launch-questionnaire fait de même).
update public.questionnaire_instances i
set snapshot = jsonb_set(i.snapshot, '{questions}', (
  select coalesce(jsonb_agg(q.item - 'expected_answer' - 'scope_exclude_value' order by q.n), '[]')
  from jsonb_array_elements(i.snapshot -> 'questions') with ordinality q(item, n)))
where jsonb_typeof(i.snapshot -> 'questions') = 'array'
  and jsonb_path_exists(i.snapshot, '$.questions[*] ? (exists(@.expected_answer) || exists(@.scope_exclude_value))');
