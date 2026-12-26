-- Sceaux de la piste d'audit (00395) : falsifications simulées et cloisonnement.
-- Tout est annulé. Une ligne « testé » par essai conforme, « ÉCHEC » sinon.
begin;
set local lock_timeout = '5s';
create temp table res (resultat text, essai text, detail text) on commit drop;
create temp table ctx on commit drop as
  select l.organization_id as org, max(l.seq) as top from public.activity_log l
  group by 1 having count(*) >= 5 order by count(*) desc limit 1;

do $$
declare
  o uuid; o2 uuid; s1 public.activity_seals; s2 public.activity_seals; s3 public.activity_seals;
  v boolean; w boolean; r record; p text; n int; u record; a text;
begin
  select org into o from ctx;
  if o is null then raise exception 'Aucun journal assez long pour les essais'; end if;
  select organization_id into o2 from public.activity_log where organization_id <> o limit 1;

  s1 := public.create_activity_seal();
  select string_agg(k, ', ') into p from jsonb_each(s1.entries) e(k, x) where not (x ->> 'ok')::boolean and k <> 'registre';
  insert into res values (case when p is null then 'testé' else 'ÉCHEC' end, 'journaux réels des organisations intacts', coalesce(p, ''));
  -- Le registre de la base de test est rompu depuis le 2026-08-05 : signalé, sans bloquer.
  insert into res select 'INFO', 'registre du régulateur : anomalie connue', '' where not (s1.entries -> 'registre' ->> 'ok')::boolean;
  insert into res select case when s1.intact = not exists (select 1 from jsonb_each(s1.entries) e(k, x) where not (x ->> 'ok')::boolean)
    then 'testé' else 'ÉCHEC' end, 'le résultat global suit chaque journal', '';
  select count(distinct organization_id) into n from public.activity_log;
  insert into res select case when (select count(*) from jsonb_object_keys(s1.entries) k where k <> 'registre') = n
    then 'testé' else 'ÉCHEC' end, 'toutes les organisations sont scellées', n::text;

  insert into public.activity_log (organization_id, action, source) values (o, 'test.sceau', 'system');
  s2 := public.create_activity_seal();
  insert into res select case when (s2.entries -> o::text ->> 'ok')::boolean and s2.prev_hash = s1.seal_hash
    and (s2.entries -> o::text ->> 'seq')::bigint = (s1.entries -> o::text ->> 'seq')::bigint + 1
    then 'testé' else 'ÉCHEC' end, 'activité normale : sceau intact et lié au précédent', '';

  -- Chaque falsification est annulée par l'erreur « annuler » ; les variables, elles, survivent.
  begin
    set local session_replication_role = replica;
    update public.activity_log set summary = 'falsifié' where organization_id = o and seq = 2;
    set local session_replication_role = origin;
    s3 := public.create_activity_seal(); v := (s3.entries -> o::text ->> 'ok')::boolean; w := (s3.entries -> o2::text ->> 'ok')::boolean;
    raise exception 'annuler';
  exception when raise_exception then if sqlerrm <> 'annuler' then raise; end if; end;
  insert into res values (case when v = false then 'testé' else 'ÉCHEC' end, 'ligne modifiée : anomalie', '');
  insert into res values (case when o2 is null then 'NON TESTÉE' when w then 'testé' else 'ÉCHEC' end, 'les autres organisations restent intactes', '');

  begin
    set local session_replication_role = replica;
    p := '';
    for r in select * from public.activity_log where organization_id = o order by seq loop
      a := public.activity_hash(public.activity_canonical(r.seq, r.occurred_at, r.organization_id, r.actor_user_id, r.actor_label,
        r.action, r.target_type, r.target_id, r.target_label, 'réécrit', r.metadata, r.source, p));
      update public.activity_log set summary = 'réécrit', prev_hash = p, hash = a where id = r.id;
      p := a;
    end loop;
    set local session_replication_role = origin;
    select ok into w from public.verify_activity_chain(o);
    s3 := public.create_activity_seal(); v := (s3.entries -> o::text ->> 'ok')::boolean;
    a := s3.entries -> o::text ->> 'since'; s3 := public.create_activity_seal();
    raise exception 'annuler';
  exception when raise_exception then if sqlerrm <> 'annuler' then raise; end if; end;
  insert into res values (case when w then 'testé' else 'ÉCHEC' end, 'réécriture complète : invisible pour la chaîne seule', '');
  insert into res values (case when v = false then 'testé' else 'ÉCHEC' end, 'réécriture complète : anomalie', '');
  insert into res values (case when not (s3.entries -> o::text ->> 'ok')::boolean and a is not null and s3.entries -> o::text ->> 'since' = a then 'testé' else 'ÉCHEC' end, 'l''anomalie reste signalée la nuit suivante', '');

  begin
    set local session_replication_role = replica;
    delete from public.activity_log where organization_id = o and seq = (s2.entries -> o::text ->> 'seq')::bigint;
    set local session_replication_role = origin;
    s3 := public.create_activity_seal(); v := (s3.entries -> o::text ->> 'ok')::boolean;
    raise exception 'annuler';
  exception when raise_exception then if sqlerrm <> 'annuler' then raise; end if; end;
  insert into res values (case when v = false then 'testé' else 'ÉCHEC' end, 'dernière ligne supprimée : anomalie', '');

  begin
    set local session_replication_role = replica;
    delete from public.activity_log where organization_id = o;
    set local session_replication_role = origin;
    s3 := public.create_activity_seal(); v := (s3.entries -> o::text ->> 'ok')::boolean;
    raise exception 'annuler';
  exception when raise_exception then if sqlerrm <> 'annuler' then raise; end if; end;
  insert into res values (case when v = false then 'testé' else 'ÉCHEC' end, 'journal entier supprimé : anomalie', '');

  begin
    set local session_replication_role = replica;
    update public.activity_seals set entries = '{}' where id = s1.id;
    set local session_replication_role = origin;
    v := public.verify_activity_seals(); s3 := public.create_activity_seal(); w := (s3.entries -> 'sceaux' ->> 'ok')::boolean;
    s3 := public.create_activity_seal(); w := w or (s3.entries -> 'sceaux' ->> 'ok')::boolean;
    raise exception 'annuler';
  exception when raise_exception then if sqlerrm <> 'annuler' then raise; end if; end;
  insert into res values (case when v = false and w = false and not s3.intact then 'testé' else 'ÉCHEC' end, 'sceau modifié : anomalie, encore signalée ensuite', '');

  v := false;
  begin update public.activity_seals set intact = true; exception when raise_exception then v := true; end;
  begin delete from public.activity_seals; v := false; exception when raise_exception then null; end;
  begin truncate public.activity_seals cascade; v := false; exception when raise_exception then null; end;
  insert into res values (case when v then 'testé' else 'ÉCHEC' end, 'sceaux ni modifiables, ni supprimables', '');

  -- Qui voit quoi
  for u in
    (select 'collègue habilité' q, x.auth_id, 'aal2' aal, 1 want from public.users x
      where x.organization_id = o and x.is_active and x.role <> 'client' and x.auth_id is not null
        and public.user_has_cabinet_permission(x.id, 'can_view_audit_trail') limit 1)
    union all (select 'collègue habilité sans second facteur', x.auth_id, 'aal1', 0 from public.users x
      where x.organization_id = o and x.is_active and x.role <> 'client' and x.auth_id is not null
        and public.user_has_cabinet_permission(x.id, 'can_view_audit_trail') limit 1)
    union all (select 'membre sans la permission', x.auth_id, 'aal2', 0 from public.users x
      where x.is_active and x.auth_id is not null and not x.is_platform_owner and x.role <> 'client'
        and not public.user_has_cabinet_permission(x.id, 'can_view_audit_trail')
        and exists (select 1 from public.activity_log l where l.organization_id = x.organization_id) limit 1)
    union all (select 'contact client', x.auth_id, 'aal2', 0 from public.users x
      where x.is_active and x.role = 'client' and x.auth_id is not null limit 1)
  loop
    perform set_config('request.jwt.claims', json_build_object('sub', u.auth_id, 'role', 'authenticated', 'aal', u.aal)::text, true);
    set local role authenticated;
    select count(*) into n from public.get_my_activity_seal();
    v := n = u.want;
    a := 'autorisé';
    begin perform public.create_activity_seal(); exception when insufficient_privilege then a := 'refusé'; end;
    select count(*) into n from public.activity_seals;
    if public.is_platform_owner() then n := 0; end if;
    reset role;
    insert into res values (case when v then 'testé' else 'ÉCHEC' end, u.q || ' : état de son journal', u.want::text);
    insert into res values (case when a = 'refusé' and n = 0 then 'testé' else 'ÉCHEC' end, u.q || ' : ni création, ni lecture des sceaux', a || ' ' || n);
  end loop;
  a := 'autorisé';
  set local role anon;
  begin perform public.get_my_activity_seal(); exception when insufficient_privilege then a := 'refusé'; end;
  reset role;
  insert into res values (case when a = 'refusé' then 'testé' else 'ÉCHEC' end, 'visiteur : refusé', '');
end $$;
insert into res select 'NON TESTÉE', 'profils disponibles', count(*)::text from res where essai like '%: état de son journal' having count(*) < 4;
select * from res;
rollback;
