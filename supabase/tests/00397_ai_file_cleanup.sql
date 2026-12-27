-- Essai de 00397, sur la base de test seulement, toujours annulé :
--   begin; <00397 up>; <ce fichier>; select * from r; rollback;
create temp table r(k text, ok boolean) on commit drop;
do $$ declare mi uuid; cl uuid; cb uuid; d uuid; d2 uuid; d3 uuid; begin
 select m.id, m.client_id, m.cabinet_id into mi, cl, cb from missions m join cabinet_clients c on c.cabinet_id=m.cabinet_id and c.client_org_id=m.client_id where m.ai_consent_override is null limit 1;
 insert into r values('mission trouvée', mi is not null);
 update cabinet_clients set ai_consent=true where cabinet_id=cb and client_org_id=cl;
 insert into documents(mission_id,file_name,file_path,anthropic_file_id,ai_sensitivity,uploaded_by) select mi,'a.pdf','t/a','t-eleve','elevee',id from users where organization_id=cb limit 1 returning id into d;
 insert into documents(mission_id,file_name,file_path,anthropic_file_id,ai_sensitivity,uploaded_by) select mi,'b.pdf','t/b','t-faible','faible',id from users where organization_id=cb limit 1 returning id into d2;
 insert into documents(mission_id,file_name,file_path,anthropic_file_id,ai_sensitivity,uploaded_by) select mi,'c.pdf','t/c','t-faible','faible',id from users where organization_id=cb limit 1 returning id into d3;
 update missions set ai_synthesis_cache='{}' where id=mi;
 insert into r values('rien en file au départ', not exists(select 1 from ai_file_deletions));
 update cabinet_clients set ai_consent=false where cabinet_id=cb and client_org_id=cl;
 insert into r values('retrait : copie sensible en file', exists(select 1 from ai_file_deletions where file_id='t-eleve') and (select anthropic_file_id is null from documents where id=d));
 insert into r values('retrait : document faible conservé', (select anthropic_file_id='t-faible' from documents where id=d2));
 insert into r values('retrait : synthèse vidée', (select ai_synthesis_cache is null from missions where id=mi));
 delete from documents where id=d2;
 insert into r values('copie partagée : conservée', not exists(select 1 from ai_file_deletions where file_id='t-faible'));
 delete from documents where id=d3;
 insert into r values('dernier document supprimé : en file', exists(select 1 from ai_file_deletions where file_id='t-faible'));
 insert into r select 'table fermée à '||x, not has_table_privilege(x,'public.ai_file_deletions','select,insert,update,delete') from unnest(array['anon','authenticated']) x;
 insert into r values('tâche planifiée', exists(select 1 from cron.job where jobname='ai-file-cleanup'));
end $$;
