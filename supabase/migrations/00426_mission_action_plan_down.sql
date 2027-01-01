-- Retour arrière de 00426. Les actions remises sans suivi deviennent closes : l'ancien écran ne connaît pas « delivered ».
do $$
declare v_def text;
begin
  v_def := pg_get_functiondef('public.scoping_note_source(uuid)'::regprocedure);
  execute replace(v_def, '''follow_up'', public.mission_follow_up(m.id), ', '');
  v_def := pg_get_functiondef('public.decide_action(uuid, uuid, text, text, text, integer, timestamptz)'::regprocedure);
  execute replace(v_def, '{open,client_responded,in_progress,proof_submitted}', '{open,client_responded,in_progress}');
  if to_regprocedure('public.get_national_regul_summary(date, date)') is not null then
    v_def := pg_get_functiondef('public.get_national_regul_summary(date, date)'::regprocedure);
    execute replace(v_def, 'and c.status <> ''delivered'' ', '');
  end if;
end $$;
drop function public.action_reminders_active();
drop function public.open_action_plan_follow_up(uuid, uuid, integer);
drop function public.send_action_plan(uuid, uuid, text, integer, timestamptz);
drop function public.set_action_plan_options(uuid, boolean, boolean);
drop function public.mission_follow_up(uuid);
drop function public.decide_action_plan_item(uuid, timestamptz, text, text, text);
drop function public.save_action_plan_item(uuid, timestamptz, text, date, uuid[]);
drop function public.touch_action_plan(uuid);
drop function public.prepare_action_plan(uuid);
drop function public.add_action_plan_item(uuid, uuid[]);
drop function public.action_plan_title(uuid);
drop function public.action_plan_refusal(uuid);
drop table public.action_plan_item_findings;
drop table public.action_plan_items;
drop table public.mission_action_plans;
update public.corrective_action_requests set status = 'closed', verification_comment = coalesce(verification_comment, 'Plan remis sans suivi.') where status = 'delivered';
alter table public.corrective_action_requests drop constraint chk_car_status;
alter table public.corrective_action_requests add constraint chk_car_status
  check (status in ('open', 'client_responded', 'in_progress', 'proof_submitted', 'verified', 'closed'));
alter table public.corrective_action_requests drop column last_reminder_at, drop column covered_findings, drop column title;
