-- Migration 00409 (UP). Échanges avec le client : suivi des documents demandés, réponses, entretiens.
-- Déployer avec les Edge Functions et les écrans du même lot : le dépôt d'un document passe par
-- submit-client-document, et la lecture des entretiens par client_mission_interviews.

-- 1. Entretiens : le client lit ce qui le concerne, pas la fiche de travail de l'équipe.
drop policy if exists "cp_interviews_select" on public.interview_schedules;

create function public.client_mission_interviews(p_mission uuid)
returns table (
  id uuid, title text, scheduled_date date, scheduled_time time, duration_minutes integer,
  location text, status text, auditor_name text, topics text[]
) language sql stable security definer set search_path to 'public' as $$
  select i.id, i.title, i.scheduled_date, i.scheduled_time, i.duration_minutes, i.location, i.status::text,
    nullif(trim(concat_ws(' ', u.first_name, u.last_name)), ''),
    coalesce((
      select array_agg(t.name order by t.name)
      from public.interview_topics it join public.audit_topics t on t.id = it.topic_id
      where it.interview_id = i.id), '{}')
  from public.interview_schedules i
  left join public.users u on u.id = i.auditor_id
  where i.mission_id = p_mission
    and (select public.is_aal2())
    and p_mission in (select public.get_my_client_mission_ids())
  order by i.scheduled_date, i.scheduled_time
$$;
revoke all on function public.client_mission_interviews(uuid) from public, anon;
grant execute on function public.client_mission_interviews(uuid) to authenticated, service_role;

-- 2. Documents : un dépôt du client est enregistré par le serveur.
drop policy if exists "cp_documents_insert" on public.documents;
drop policy if exists "documents_insert_client" on public.documents;

-- Pour l'équipe aussi : son propre nom, et un fichier du dossier de la mission.
create policy "documents_author_and_folder" on public.documents as restrictive for insert to authenticated
  with check (uploaded_by = public.get_my_user_id()
    and starts_with(file_path, 'missions/' || mission_id::text || '/')
    and position('/../' in file_path) = 0);

-- Un contact client dépose par submit-client-document, qui vérifie son rôle, le format et la taille.
create or replace function public.can_add_mission_evidence(p_mission_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.missions m
    where m.id::text = p_mission_id and m.status <> 'closure'
      and (m.id in (select public.get_my_mission_ids())
        or public.is_platform_owner())
  );
$$;

-- 3. Questionnaire : chacun répond en son nom, jusqu'au début de la revue interne.
create function public.can_answer_questionnaire(p_instance uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from public.questionnaire_instances qi
    join public.missions m on m.id = qi.mission_id
    where qi.id = p_instance and m.status in ('initialization', 'scoping', 'planning', 'fieldwork')
      and ((not public.is_client_role() and m.client_id = public.get_my_organization_id())
        or exists (
          select 1 from public.client_mission_access cma
          join public.client_portal_contacts cpc on cpc.id = cma.contact_id
          where cma.mission_id = m.id and cpc.user_id = public.get_my_user_id()
            and cma.permission in ('contributor', 'approver')))
  )
$$;
revoke all on function public.can_answer_questionnaire(uuid) from public, anon;
grant execute on function public.can_answer_questionnaire(uuid) to authenticated, service_role;

drop policy if exists "cp_qr_insert" on public.questionnaire_responses;
drop policy if exists "qr_insert_client" on public.questionnaire_responses;
drop policy if exists "qr_update_client" on public.questionnaire_responses;
create policy "qr_insert_client" on public.questionnaire_responses for insert to authenticated
  with check (responded_by = public.get_my_user_id() and not entered_by_auditor
    and public.can_answer_questionnaire(instance_id));
-- « Je ne sais pas » : un collègue peut compléter. Réponse préremplie : chacun peut la corriger.
-- La réponse prend alors le nom de cette personne.
create policy "qr_update_client" on public.questionnaire_responses for update to authenticated
  using ((responded_by = public.get_my_user_id() or skip_reason = 'unknown' or (is_prefilled and not entered_by_auditor))
    and public.can_answer_questionnaire(instance_id))
  with check (responded_by = public.get_my_user_id() and not entered_by_auditor
    and public.can_answer_questionnaire(instance_id));

-- 4. Le statut d'une demande suit les documents reçus.
-- Après « une autre version est demandée », seul un document plus récent répond à la demande.
create function public.refresh_evidence_requests(p_mission uuid)
returns void language sql security definer set search_path to 'public' as $$
  with etat as (
    select r.id,
      case
        when exists (
          select 1 from public.documents d
          where d.mission_id = r.mission_id
            and (r.auditor_decided_at is null or d.created_at > r.auditor_decided_at)
            and (d.evidence_request_id = r.id
              -- Preuves mutualisées : la colonne n'existe pas encore partout, d'où la lecture par nom.
              or (to_jsonb(d) ->> 'evidence_item_id') = (to_jsonb(r) ->> 'evidence_item_id')
              or position('[EVIDENCE:' || ec.name || ']' in coalesce(d.description, '')) > 0)
        ) then 'uploaded'
        when r.auditor_decided_at is not null then 'reissued'
        else 'pending'
      end as statut
    from public.mission_evidence_requests r
    join public.evidence_catalog ec on ec.id = r.evidence_catalog_id
    where r.mission_id = p_mission and r.status in ('pending', 'reissued', 'uploaded')
  )
  update public.mission_evidence_requests r set status = etat.statut
  from etat where etat.id = r.id and r.status is distinct from etat.statut
    -- Relu après attente du verrou : une décision prise entre-temps est gardée.
    and r.status in ('pending', 'reissued', 'uploaded')
$$;
revoke all on function public.refresh_evidence_requests(uuid) from public, anon, authenticated;
grant execute on function public.refresh_evidence_requests(uuid) to service_role;

create function public.trg_refresh_evidence_requests()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  perform public.refresh_evidence_requests(case when tg_op = 'DELETE' then old.mission_id else new.mission_id end);
  return null;
end $$;
revoke all on function public.trg_refresh_evidence_requests() from public, anon, authenticated;

create trigger trg_documents_refresh_requests
  after insert or delete or update on public.documents
  for each row execute function public.trg_refresh_evidence_requests();
-- Un document déjà au dossier répond tout de suite à une nouvelle demande.
create trigger trg_requests_refresh
  after insert on public.mission_evidence_requests
  for each row execute function public.trg_refresh_evidence_requests();

-- 5. Reprise : demandes restées « en attente » alors que le document est déjà au dossier.
select public.refresh_evidence_requests(m.mission_id)
from (select distinct mission_id from public.mission_evidence_requests) m;
