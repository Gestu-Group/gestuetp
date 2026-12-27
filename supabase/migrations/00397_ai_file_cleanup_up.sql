-- Migration 00397 : effacer les copies de documents gardées chez Anthropic.
--
-- Un document envoyé à l'IA y laisse une copie (documents.anthropic_file_id). Rien ne l'effaçait quand
-- le document était supprimé, et une copie restait utilisable après le retrait de l'accord du client.
--   1. File d'attente ai_file_deletions, remplie par la base : elle couvre tous les chemins de
--      suppression, y compris celle d'une mission entière.
--   2. Retrait de l'accord : les documents qui en dépendaient perdent leur copie, et la synthèse
--      gardée en mémoire est vidée.
--   3. Tâche planifiée : toutes les 15 minutes, seulement s'il y a une copie à effacer.
--
-- PRÉREQUIS, dans cet ordre : bash scripts/setup-scheduler-secrets.sh <ref>, déployer la fonction
-- ai-file-cleanup, puis cette migration.

create table if not exists public.ai_file_deletions (
  file_id text primary key,
  requested_at timestamptz not null default now(),
  attempts integer not null default 0,
  last_attempt_at timestamptz,
  last_error text,
  deleted_at timestamptz
);
comment on table public.ai_file_deletions is 'Copies de documents à effacer chez Anthropic. Réservée au serveur (service_role).';
create index if not exists idx_ai_file_deletions_pending on public.ai_file_deletions (requested_at) where deleted_at is null;
alter table public.ai_file_deletions enable row level security;
revoke all on public.ai_file_deletions from public, anon, authenticated;
grant select, insert, update, delete on public.ai_file_deletions to service_role;

create or replace function public.queue_ai_file_deletion()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if old.anthropic_file_id is not null
    and (tg_op = 'DELETE' or new.anthropic_file_id is distinct from old.anthropic_file_id)
    and not exists (select 1 from public.documents d where d.anthropic_file_id = old.anthropic_file_id)
  then
    insert into public.ai_file_deletions (file_id) values (old.anthropic_file_id)
    on conflict (file_id) do nothing;
  end if;
  return null;
end $$;
revoke all on function public.queue_ai_file_deletion() from public, anon, authenticated;

drop trigger if exists trg_queue_ai_file_deletion on public.documents;
create trigger trg_queue_ai_file_deletion
  after delete or update of anthropic_file_id on public.documents
  for each row execute function public.queue_ai_file_deletion();

create or replace function public.withdraw_ai_consent()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if old.ai_consent is not true or (tg_op = 'UPDATE' and new.ai_consent is true) then
    return null;
  end if;
  -- Une mission qui porte son propre accord le garde.
  update public.documents d
  set anthropic_file_id = null, anthropic_file_uploaded_at = null, anthropic_file_kind = null
  from public.missions m
  where m.id = d.mission_id and m.cabinet_id = old.cabinet_id and m.client_id = old.client_org_id
    and m.ai_consent_override is not true
    and d.ai_sensitivity in ('elevee', 'non_inspecte') and d.anthropic_file_id is not null;
  update public.missions m
  set ai_synthesis_cache = null, ai_synthesis_at = null
  where m.cabinet_id = old.cabinet_id and m.client_id = old.client_org_id
    and m.ai_consent_override is not true and m.ai_synthesis_cache is not null;
  return null;
end $$;
revoke all on function public.withdraw_ai_consent() from public, anon, authenticated;

drop trigger if exists trg_withdraw_ai_consent on public.cabinet_clients;
create trigger trg_withdraw_ai_consent
  after delete or update of ai_consent on public.cabinet_clients
  for each row execute function public.withdraw_ai_consent();

select cron.schedule(
  'ai-file-cleanup',
  '*/15 * * * *',
  $CRON$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'functions_base_url') || '/functions/v1/ai-file-cleanup',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'edge_anon_key'),
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'ai_cleanup_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  )
  where exists (select 1 from public.ai_file_deletions where deleted_at is null);
  $CRON$
);
