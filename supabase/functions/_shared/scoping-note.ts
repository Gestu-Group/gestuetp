// Note de cadrage partagée avec le client : la version est figée en base, puis le client est prévenu.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { logActivity } from './audit-log.ts'
import { ALL_ROLES, type ClientMission, emailContacts, findMissionContacts } from './client-approvers.ts'
import type { ClientMailParts } from './email-templates/client-mail.ts'
import { notifyMany } from './notify.ts'

export type ScopingNoteRequest =
  | { action: 'share'; commitments?: string; limits?: string; change_note?: string | null; requested_from?: string | null; expected?: string | null }
  | { action: 'remind' }

interface Reply { status: number; body: Record<string, unknown> }

const REFUSALS: Record<string, Reply> = {
  forbidden: { status: 403, body: { error: 'Seuls le chef de mission et l\'associé peuvent partager la note' } },
  closed: { status: 409, body: { error: 'Cette mission est clôturée' } },
  incomplete: { status: 400, body: { error: 'Renseignez les objectifs et les deux textes de la note avant de la partager' } },
  not_approver: { status: 409, body: { error: 'Cette personne n\'a plus le rôle d\'approbateur sur la mission' } },
  changed: { status: 409, body: { error: 'Le cadrage a changé depuis votre relecture. Relisez le résumé, puis partagez de nouveau' } },
  unchanged: { status: 409, body: { error: 'Rien n\'a changé depuis la dernière version partagée' } },
  invalid: { status: 400, body: { error: 'Un des textes est trop long' } },
}
const FAILED: Reply = { status: 500, body: { error: 'Enregistrement impossible' } }

const COMMON = {
  subject: 'Note de cadrage', cta: 'Lire la note',
  hint: 'La note se lit uniquement dans l\'application, après connexion.',
  why: 'Vous recevez cet e-mail car vous suivez cette mission pour votre organisation.',
}

/** Chemin de la note dans le portail. */
const notePath = (missionId: string): string => `/client/missions/${missionId}/note`

/** Prévient dans l'application et par e-mail. Ne jette jamais : la note est déjà partagée. */
async function informNote(
  admin: SupabaseClient, mission: ClientMission, only: string | null, key: string, words: { title: string; body: string; mail: Pick<ClientMailParts, 'title' | 'body'> },
): Promise<number> {
  try {
    // Un rappel ne concerne que la personne qui peut encore répondre.
    const contacts = await findMissionContacts(admin, mission, only ? ['approver'] : ALL_ROLES)
    const people = only ? contacts.filter((c) => c.id === only) : contacts
    if (people.length === 0) return 0
    await notifyMany(admin, people.map((p) => p.id), {
      type: 'invitation', title: words.title, body: words.body, link: notePath(mission.id), metadata: { mission_id: mission.id },
    })
    await emailContacts(admin, mission, people, { logType: `scoping_note_${key}`, path: notePath(mission.id), parts: { ...COMMON, ...words.mail } })
    return people.length
  } catch (err) {
    console.error('[scoping-note] contacts:', err instanceof Error ? err.message : err)
    return 0
  }
}

export async function shareScopingNote(
  admin: SupabaseClient, mission: ClientMission, userId: string, req: Extract<ScopingNoteRequest, { action: 'share' }>,
): Promise<Reply> {
  const { data, error } = await admin.rpc('share_scoping_note', {
    p_mission: mission.id, p_user: userId, p_commitments: req.commitments ?? null, p_limits: req.limits ?? null,
    p_change_note: req.change_note ?? null, p_requested_from: req.requested_from ?? null, p_expected: req.expected ?? null,
  })
  if (error) {
    console.error('[scoping-note] partage:', error.message)
    return FAILED
  }
  const shared = data as { status: string; id?: string; version?: number; approval?: boolean }
  if (shared.status !== 'ok') return REFUSALS[shared.status] ?? FAILED
  await logActivity(admin, {
    organizationId: mission.cabinet_id, actorUserId: userId, action: 'scoping_note.shared', targetType: 'mission', targetId: mission.id,
    targetLabel: mission.name, summary: `Note de cadrage partagée, version ${shared.version}`, metadata: { version: shared.version },
  })
  let informed = 0
  if (mission.client_id !== mission.cabinet_id) {
    const update = (shared.version ?? 1) > 1
    const ask = shared.approval ? ' Un approbateur peut donner son accord ou signaler un point à corriger.' : ''
    informed = await informNote(admin, mission, null, `v${shared.version}`, {
      title: update ? 'Nouvelle version de la note de cadrage' : 'Note de cadrage à lire',
      body: `Elle décrit ce qui sera audité, les dates et ce qui est attendu de vous.${ask}`,
      mail: {
        title: update ? 'Une nouvelle version de la note de cadrage est disponible' : 'La note de cadrage est disponible',
        body: `l'équipe d'audit a partagé la note de cadrage. Elle décrit ce qui sera audité, les dates et ce qui est attendu de vous.${ask}`,
      },
    })
  }
  return { status: 200, body: { success: true, version: shared.version, informed } }
}

/** Rappel à la personne dont l'accord est attendu. */
export async function remindScopingNote(admin: SupabaseClient, mission: ClientMission & { status: string }): Promise<Reply> {
  if (mission.status === 'closure') return REFUSALS.closed
  const { data, error } = await admin.from('mission_scoping_notes')
    .select('version, approval_requested, requested_from, response').eq('mission_id', mission.id)
    .order('version', { ascending: false }).limit(1).maybeSingle()
  if (error) {
    console.error('[scoping-note] lecture:', error.message)
    return FAILED
  }
  const note = data as { version: number; approval_requested: boolean; requested_from: string | null; response: string | null } | null
  if (!note?.approval_requested || !note.requested_from || note.response) return { status: 409, body: { error: 'Aucune réponse n\'est attendue sur cette note' } }
  const informed = await informNote(admin, mission, note.requested_from, 'rappel', {
    title: 'Rappel : note de cadrage',
    body: 'Votre réponse est attendue : donnez votre accord ou signalez un point à corriger.',
    mail: {
      title: 'Votre réponse sur la note de cadrage',
      body: 'l\'équipe d\'audit attend votre réponse sur la note de cadrage. Vous pouvez donner votre accord ou signaler un point à corriger.',
    },
  })
  return informed > 0 ? { status: 200, body: { success: true } } : { status: 409, body: { error: 'Cette personne ne peut plus répondre sur cette mission' } }
}
