import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { mfaRefusal } from '../_shared/mfa.ts'
import { ALL_ROLES, findMissionContacts, informClientOfResults } from '../_shared/client-approvers.ts'
import { notifyMany } from '../_shared/notify.ts'
import { remindAwaitedDocuments } from './awaited.ts'
import { remindScopingNote, shareScopingNote, type ScopingNoteRequest } from '../_shared/scoping-note.ts'

// Relance des utilisateurs clients d'une mission (RFC n°17 Lot 3). Remplace l'insert
// REST côté client qui était bloqué par la RLS (pas de policy INSERT pour authenticated).
// Partage aussi la note de cadrage : figer la version et prévenir le client vont ensemble.
// L'appelant doit être chef de mission ou associé (ou l'auditeur du contrôle, pour ses documents attendus) ; l'insert passe par service_role.
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  const json = (b: unknown, status: number): Response =>
    new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) return json({ error: 'Non autorisé' }, 401)

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const token = authHeader.replace('Bearer ', '')
    const mfaDenied = mfaRefusal(token, corsHeaders)
    if (mfaDenied) return mfaDenied
    const { data: { user: caller }, error: authError } = await admin.auth.getUser(token)
    if (authError || !caller) return json({ error: 'Non autorisé' }, 401)

    const { data: callerProfile } = await admin
      .from('users').select('id, organization_id, is_active').eq('auth_id', caller.id).single()
    if (!callerProfile || !callerProfile.is_active) return json({ error: 'Profil introuvable' }, 403)

    const { mission_id, questPending, pendingDocs, observations, scoping_note, waiting_assessment_id } = await req.json() as {
      mission_id: string; questPending?: number; pendingDocs?: number
      /** Rappel sur les résultats transmis, au lieu du cadrage. */
      observations?: boolean
      /** Note de cadrage : la partager, ou rappeler que la réponse est attendue. */
      scoping_note?: ScopingNoteRequest
      /** Contrôle mis de côté : rappeler les documents qu'il attend. */
      waiting_assessment_id?: string
    }
    if (!mission_id) return json({ error: 'mission_id requis' }, 400)

    const { data: mission } = await admin
      .from('missions').select('id, name, cabinet_id, client_id, lead_auditor_id, associate_id, status, observations_due_date').eq('id', mission_id).single()
    if (!mission || mission.cabinet_id !== callerProfile.organization_id) return json({ error: 'Accès interdit' }, 403)
    if (typeof waiting_assessment_id === 'string' && waiting_assessment_id) {
      const r = await remindAwaitedDocuments(admin, mission, callerProfile.id, waiting_assessment_id)
      return json(r.body, r.status)
    }
    if (mission.lead_auditor_id !== callerProfile.id && mission.associate_id !== callerProfile.id) {
      return json({ error: 'Seuls le chef de mission et l\'associé peuvent relancer le client' }, 403)
    }
    if (scoping_note?.action === 'share') {
      const r = await shareScopingNote(admin, mission, callerProfile.id, scoping_note)
      return json(r.body, r.status)
    }
    if (scoping_note?.action === 'remind') {
      const r = await remindScopingNote(admin, mission)
      return json(r.body, r.status)
    }
    if (!mission.client_id) return json({ error: 'Cette mission n\'a pas de client à relancer' }, 400)

    if (observations === true) {
      if (mission.status !== 'client_review') return json({ error: 'Cette mission n\'est plus à l\'étape des observations du client' }, 409)
      // La date limite n'est rappelée que si elle n'est pas passée.
      const today = new Date().toISOString().slice(0, 10)
      const dueDate = mission.observations_due_date && mission.observations_due_date >= today ? mission.observations_due_date : null
      const people = await findMissionContacts(admin, mission, ALL_ROLES)
      if (people.length === 0) return json({ error: 'Aucun contact du client n\'a accès à cette mission' }, 409)
      await informClientOfResults(admin, mission, people, { kind: 'reminder', dueDate })
      return json({ success: true }, 200)
    }

    // Comptes de l'organisation cliente, et contacts invités par le cabinet sur cette mission.
    const [members, contacts] = await Promise.all([
      admin.from('users').select('id').eq('organization_id', mission.client_id).eq('is_active', true),
      admin.from('client_mission_access')
        .select('client_portal_contacts!inner(client_org_id, users!inner(id, is_active))')
        .eq('mission_id', mission_id)
        .eq('client_portal_contacts.client_org_id', mission.client_id)
        .eq('client_portal_contacts.users.is_active', true),
    ])
    if (members.error || contacts.error) {
      console.error('remind-client destinataires:', members.error?.message ?? contacts.error?.message)
      return json({ error: 'Lecture des destinataires impossible' }, 500)
    }
    const invited = (contacts.data ?? []) as unknown as { client_portal_contacts: { users: { id: string } } }[]
    const ids = [...new Set([
      ...((members.data ?? []) as { id: string }[]).map((u) => u.id),
      ...invited.map((c) => c.client_portal_contacts.users.id),
    ])]
    if (ids.length === 0) return json({ success: true, count: 0 }, 200)

    const qp = typeof questPending === 'number' && questPending > 0 ? `${questPending} question(s) du questionnaire en attente` : null
    const pd = typeof pendingDocs === 'number' && pendingDocs > 0 ? `${pendingDocs} document(s) en attente` : null
    const body = [qp, pd].filter(Boolean).join('. ') || 'Merci de compléter les éléments de cadrage.'

    await notifyMany(admin, ids, {
      type: 'invitation',
      title: `Rappel : mission ${mission.name}`,
      body,
      link: `/client/missions/${mission_id}`,
      metadata: { mission_id },
    })

    return json({ success: true, count: ids.length }, 200)
  } catch (err) {
    console.error('remind-client unexpected:', err)
    return json({ error: 'Erreur interne' }, 500)
  }
})
