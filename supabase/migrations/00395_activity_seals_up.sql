-- Migration 00395 : scellement quotidien de toute la piste d'audit.
-- activity_log (00178) est chaînée par organisation, mais aucune empreinte n'en était figée : une
-- réécriture complète d'une chaîne passait inaperçue. Chaque nuit, un sceau fige la tête de chaque
-- journal, et celle du registre du régulateur (probative_log). Il est comparé au sceau de la veille,
-- lié à lui par son empreinte, puis horodaté et envoyé à un témoin externe par probative-seal.

create table if not exists public.activity_seals (
  id bigint generated always as identity primary key,
  sealed_at timestamptz not null,
  -- { "<organization_id>" | "registre" | "sceaux": { "seq": n, "hash": "...", "ok": true } }
  -- Une anomalie porte en plus « since », la date du premier sceau qui l'a constatée.
  entries jsonb not null,
  intact boolean not null,
  prev_hash text not null,
  seal_hash text not null unique
);
comment on table public.activity_seals is
  'Sceaux quotidiens de la piste d''audit : têtes de tous les journaux, chaînés entre eux. Append-only.';

-- À part, car le jeton porte sur l'empreinte d'un sceau déjà enregistré.
create table if not exists public.activity_seal_timestamps (
  id uuid primary key default gen_random_uuid(),
  seal_id bigint not null references public.activity_seals(id),
  tsa_url text not null,
  tst text not null,
  created_at timestamptz not null default now()
);
comment on table public.activity_seal_timestamps is
  'Jetons d''horodatage RFC 3161 des sceaux de la piste d''audit. Append-only.';
create index if not exists idx_activity_seal_timestamps_seal on public.activity_seal_timestamps(seal_id);

create or replace function public.activity_seals_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception '% est append-only : aucune modification ni suppression autorisée', tg_table_name;
end $$;
revoke all on function public.activity_seals_guard() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['activity_seals', 'activity_seal_timestamps'] loop
    execute format('drop trigger if exists trg_%1$s_guard on public.%1$s', t);
    execute format('create trigger trg_%1$s_guard before update or delete on public.%1$s for each row execute function public.activity_seals_guard()', t);
    execute format('drop trigger if exists trg_%1$s_no_truncate on public.%1$s', t);
    execute format('create trigger trg_%1$s_no_truncate before truncate on public.%1$s for each statement execute function public.activity_seals_guard()', t);
    execute format('alter table public.%I enable row level security', t);
    -- Un sceau couvre toutes les organisations : lecture directe réservée au super-administrateur.
    execute format('drop policy if exists "%1$s_select_owner" on public.%1$I', t);
    execute format('create policy "%1$s_select_owner" on public.%1$I for select to authenticated using (public.is_platform_owner() and public.is_aal2())', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
    execute format('grant select on public.%I to authenticated, service_role', t);
  end loop;
end $$;
-- Les sceaux ne se créent que par create_activity_seal().
grant insert on public.activity_seal_timestamps to service_role;

create or replace function public.activity_seal_hash(p_prev text, p_sealed_at timestamptz, p_intact boolean, p_entries jsonb)
returns text
language sql immutable
set search_path = ''
as $$
  select encode(sha256(convert_to(
    p_prev || '|' || to_char(p_sealed_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
    || '|' || p_intact::text || '|' || p_entries::text, 'UTF8')), 'hex');
$$;

-- Rejoue la chaîne des sceaux.
create or replace function public.verify_activity_seals()
returns boolean
language plpgsql stable security definer
set search_path = ''
as $$
declare r record; v_prev text := '';
begin
  for r in select * from public.activity_seals order by id loop
    if r.prev_hash <> v_prev
      or r.seal_hash <> public.activity_seal_hash(r.prev_hash, r.sealed_at, r.intact, r.entries) then
      return false;
    end if;
    v_prev := r.seal_hash;
  end loop;
  return true;
end $$;

create or replace function public.create_activity_seal()
returns public.activity_seals
language plpgsql security definer
set search_path = ''
as $$
declare
  v_last public.activity_seals; v_new public.activity_seals;
  v_entries jsonb := '{}'; v_before jsonb; v_journal text;
  v_seq bigint; v_hash text; v_same boolean; v_ok boolean;
  v_intact boolean; v_at timestamptz := clock_timestamp();
begin
  perform pg_advisory_xact_lock(hashtext('activity_seals'));
  v_intact := public.verify_activity_seals();
  select * into v_last from public.activity_seals order by id desc limit 1;
  -- Entrée « sceaux » : présente seulement si la chaîne des sceaux est elle-même rompue.
  if not v_intact then
    v_entries := jsonb_build_object('sceaux', jsonb_build_object('seq', v_last.id, 'hash', v_last.seal_hash, 'ok', false,
      'since', coalesce(v_last.entries -> 'sceaux' -> 'since', to_jsonb(v_at))));
  end if;

  for v_journal in
    select distinct organization_id::text from public.activity_log
    union select 'registre'
    union select jsonb_object_keys(coalesce(v_last.entries, '{}') - 'sceaux')
  loop
    -- La tête scellée la veille doit toujours exister à l'identique. Sinon elle est conservée telle
    -- quelle dans le nouveau sceau, pour que l'anomalie reste signalée les nuits suivantes.
    v_before := v_last.entries -> v_journal;
    if v_before is not null then
      if v_journal = 'registre' then
        select exists (select 1 from public.probative_log
          where seq = (v_before ->> 'seq')::bigint and hash = v_before ->> 'hash') into v_same;
      else
        select exists (select 1 from public.activity_log
          where organization_id = v_journal::uuid
            and seq = (v_before ->> 'seq')::bigint and hash = v_before ->> 'hash') into v_same;
      end if;
      if not v_same then
        v_entries := v_entries || jsonb_build_object(v_journal,
          jsonb_build_object('since', v_at) || v_before || '{"ok": false}'::jsonb);
        v_intact := false;
        continue;
      end if;
    end if;

    v_seq := null;
    if v_journal = 'registre' then
      select seq, hash into v_seq, v_hash from public.probative_log order by seq desc limit 1;
      select ok into v_ok from public.verify_probative_chain();
    else
      select seq, hash into v_seq, v_hash from public.activity_log
        where organization_id = v_journal::uuid order by seq desc limit 1;
      select ok into v_ok from public.verify_activity_chain(v_journal::uuid);
    end if;
    continue when v_seq is null;
    v_ok := coalesce(v_ok, false);
    v_intact := v_intact and v_ok;
    v_entries := v_entries || jsonb_build_object(v_journal,
      jsonb_build_object('seq', v_seq, 'hash', v_hash, 'ok', v_ok)
      || case when v_ok then '{}'::jsonb
         else jsonb_build_object('since', coalesce(v_before -> 'since', to_jsonb(v_at))) end);
  end loop;

  insert into public.activity_seals (sealed_at, entries, intact, prev_hash, seal_hash)
  values (v_at, v_entries, v_intact, coalesce(v_last.seal_hash, ''),
    public.activity_seal_hash(coalesce(v_last.seal_hash, ''), v_at, v_intact, v_entries))
  returning * into v_new;
  return v_new;
end $$;

-- État du journal de sa propre organisation, sans rien révéler des autres.
create or replace function public.get_my_activity_seal()
returns table(sealed_at timestamptz, intact boolean)
language sql stable security definer
set search_path = ''
as $$
  select s.sealed_at,
    (e.entry ->> 'ok')::boolean and exists (
      select 1 from public.activity_log l
      where l.organization_id = o.id and l.seq = (e.entry ->> 'seq')::bigint and l.hash = e.entry ->> 'hash')
  from (select public.get_my_organization_id() as id) o
  cross join lateral (select * from public.activity_seals order by id desc limit 1) s
  cross join lateral (select s.entries -> o.id::text as entry) e
  where e.entry is not null
    and public.is_aal2()
    and (public.is_platform_owner()
      or public.user_has_cabinet_permission(public.get_my_user_id(), 'can_view_audit_trail'));
$$;

revoke all on function public.activity_seal_hash(text, timestamptz, boolean, jsonb) from public, anon, authenticated;
revoke all on function public.verify_activity_seals() from public, anon, authenticated;
revoke all on function public.create_activity_seal() from public, anon, authenticated;
revoke all on function public.get_my_activity_seal() from public, anon;
grant execute on function public.verify_activity_seals() to service_role;
grant execute on function public.create_activity_seal() to service_role;
grant execute on function public.get_my_activity_seal() to authenticated;
