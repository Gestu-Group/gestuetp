-- Migration 00407 (DOWN) : le rapport national ne compte de nouveau que les actions clôturées.
-- La fonction est reprise telle quelle, à deux conditions près. Sans effet là où elle n'existe pas.
do $$
declare v_def text; v_new text;
begin
  if to_regprocedure('public.get_national_regul_summary(date, date)') is null then return; end if;
  v_def := pg_get_functiondef('public.get_national_regul_summary(date, date)'::regprocedure);
  v_new := replace(v_def, 'filter (where c.status in (''verified'', ''closed''))', 'filter (where c.status = ''closed'')');
  v_new := replace(v_new, 'filter (where c.status not in (''verified'', ''closed'') and', 'filter (where c.status <> ''closed'' and');
  execute v_new;
end $$;
