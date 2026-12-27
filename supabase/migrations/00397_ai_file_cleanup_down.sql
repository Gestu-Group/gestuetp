-- Retour arrière de 00397. Avant de l'exécuter, vérifier qu'aucune copie n'attend son effacement :
--   select count(*) from public.ai_file_deletions where deleted_at is null;
-- La liste est perdue avec la table, et les copies restantes ne seraient plus effacées.
select cron.unschedule(jobname) from cron.job where jobname = 'ai-file-cleanup';
drop trigger if exists trg_withdraw_ai_consent on public.cabinet_clients;
drop function if exists public.withdraw_ai_consent();
drop trigger if exists trg_queue_ai_file_deletion on public.documents;
drop function if exists public.queue_ai_file_deletion();
drop table if exists public.ai_file_deletions;
