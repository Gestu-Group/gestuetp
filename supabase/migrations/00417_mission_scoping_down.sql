-- Retour arrière de 00417. Le cadrage saisi, les liens entre risques et contrôles et les notes partagées sont perdus.
create or replace function public.guard_missions_client_writes()
returns trigger language plpgsql set search_path to 'public' as $function$
declare
  -- updated_at et closed_at sont posées par d'autres triggers, jamais par l'appelant.
  v_open constant text[] := array['status', 'audit_conclusion', 'audit_conclusion_comment', 'updated_at', 'closed_at'];
  v_manager boolean;
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    raise exception 'Création de mission réservée au serveur' using errcode = '42501';
  end if;

  if (to_jsonb(new) - v_open) is distinct from (to_jsonb(old) - v_open) then
    raise exception 'Modification de mission réservée au serveur' using errcode = '42501';
  end if;

  v_manager := coalesce(public.get_my_user_id() in (old.lead_auditor_id, old.associate_id), false);

  if new.status is distinct from old.status then
    if old.status = 'scoping' and new.status = 'planning' then
      if not v_manager and not coalesce(public.has_cabinet_permission('can_assign_team'), false) then
        raise exception 'Validation du cadrage non autorisée' using errcode = '42501';
      end if;
    elsif old.status = 'fieldwork' and new.status = 'internal_review' then
      if not v_manager then
        raise exception 'Passage en revue réservé au chef de mission et à l''associé' using errcode = '42501';
      end if;
    else
      raise exception 'Changement de statut réservé au serveur' using errcode = '42501';
    end if;
  end if;

  if new.audit_conclusion is distinct from old.audit_conclusion
     or new.audit_conclusion_comment is distinct from old.audit_conclusion_comment then
    if not v_manager then
      raise exception 'Conclusion réservée au chef de mission et à l''associé' using errcode = '42501';
    end if;
    -- Une mission clôturée sans conclusion peut être complétée une fois, puis tout est figé.
    if old.status = 'closure' and old.audit_conclusion is not null then
      raise exception 'Conclusion figée depuis la clôture' using errcode = '42501';
    end if;
  end if;

  return new;
end;
$function$;
drop function public.finish_scoping(uuid);
drop function public.respond_scoping_note(uuid, boolean, text);
drop function public.mark_scoping_note_read(uuid);
drop function public.share_scoping_note(uuid, uuid, text, text, text, uuid, text);
drop function public.preview_scoping_note(uuid, text, text);
drop function public.scoping_note_informative(uuid);
drop function public.scoping_note_fingerprint(uuid);
drop function public.scoping_note_content(uuid);
drop function public.scoping_note_source(uuid);
drop table public.mission_scoping_notes;

drop function public.save_mission_risk(uuid, uuid, text, text, text, text, uuid[]);
drop table public.mission_risk_controls;
grant all on public.mission_risks to anon, authenticated;
drop policy "mr_delete_leads" on public.mission_risks;
create policy "mr_insert_team" on public.mission_risks for insert to authenticated
  with check (mission_id in (select public.get_my_mission_ids()));
create policy "mr_update_team" on public.mission_risks for update to authenticated
  using (mission_id in (select public.get_my_mission_ids())) with check (mission_id in (select public.get_my_mission_ids()));
create policy "mr_delete_team" on public.mission_risks for delete to authenticated
  using (mission_id in (select public.get_my_mission_ids()));

drop trigger trg_guard_mission_exclusion on public.mission_exclusions;
drop function public.guard_mission_exclusion();
alter table public.mission_exclusions drop column excluded_by, drop column from_client_answer;
grant all on public.mission_exclusions to anon, authenticated;
drop policy "me_insert_leads" on public.mission_exclusions;
drop policy "me_delete_leads" on public.mission_exclusions;
create policy "me_insert_team" on public.mission_exclusions for insert to authenticated
  with check (mission_id in (select public.get_my_mission_ids()));
create policy "me_delete_team" on public.mission_exclusions for delete to authenticated
  using (mission_id in (select public.get_my_mission_ids()));

drop function public.add_scope_to_client(uuid);
drop function public.save_mission_scope(uuid, timestamptz, jsonb);
drop function public.clean_text_list(jsonb);
alter table public.engagement_profiles drop column entities, drop column sites;
drop table public.mission_scope;
