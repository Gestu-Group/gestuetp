-- Migration 00407 : le rapport national compte une action « vérifiée » comme terminée, comme les autres écrans.
-- La fonction est reprise telle quelle, à deux conditions près. Sans effet là où elle n'existe pas.
do $$
declare v_def text; v_new text;
begin
  if to_regprocedure('public.get_national_regul_summary(date, date)') is null then return; end if;
  v_def := pg_get_functiondef('public.get_national_regul_summary(date, date)'::regprocedure);
  v_new := replace(v_def, 'filter (where c.status = ''closed'')', 'filter (where c.status in (''verified'', ''closed''))');
  v_new := replace(v_new, 'filter (where c.status <> ''closed'' and', 'filter (where c.status not in (''verified'', ''closed'') and');
  if position('c.status in (''verified'', ''closed'')' in v_new) = 0
     or position('c.status not in (''verified'', ''closed'')' in v_new) = 0 then
    raise exception 'get_national_regul_summary : conditions attendues introuvables.';
  end if;
  execute v_new;
end $$;
