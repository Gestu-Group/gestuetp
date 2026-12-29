-- Migration 00411 (DOWN). Les champs retirés des copies restent dans le catalogue des questions.
alter policy "questions_select_authenticated" on public.questions
  using (exists (select 1 from public.questionnaire_templates qt where qt.id = questions.template_id and qt.is_active = true));

alter policy "question_controls_select_authenticated" on public.question_controls using (true);
