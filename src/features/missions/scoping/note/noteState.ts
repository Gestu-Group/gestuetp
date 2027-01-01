import type { MissionScope } from '../../../../types/database.types'
import type { SharedNote } from '../useScopingData'

export type NoteAudience = 'client' | 'information' | 'internal'

/** Points de départ, à relire et à adapter avant chaque partage. */
export const DEFAULT_COMMITMENTS = 'Les documents demandés, dans les délais convenus.\nUn interlocuteur disponible pendant la mission.\nUn accès accompagné aux systèmes audités.'
export const DEFAULT_LIMITS = 'L’audit repose sur les informations et les preuves fournies. Il ne garantit pas l’absence de tout incident.'

export interface NoteTexts { commitments: string; limits: string }
export const noteTexts = (scope: MissionScope | null): NoteTexts => ({
  commitments: scope?.commitments ?? DEFAULT_COMMITMENTS, limits: scope?.limits ?? DEFAULT_LIMITS,
})

export interface NoteStatus { label: string; tone: string }

const CALM = 'bg-gray-100 text-gray-800'
export function noteStatus(note: SharedNote, latest: boolean, audience: NoteAudience): NoteStatus {
  if (note.response === 'agreed') return { label: 'Accord donné', tone: 'bg-green-100 text-green-900' }
  if (note.response === 'correction') return { label: 'Point à corriger', tone: 'bg-gold-200 text-gray-900' }
  if (!latest) return { label: 'Remplacée', tone: CALM }
  if (note.approval_requested) return { label: 'Accord attendu', tone: 'bg-gold-200 text-gray-900' }
  if (audience === 'internal') return { label: 'Enregistrée', tone: CALM }
  return { label: note.read_at ? 'Consultée' : 'Partagée', tone: CALM }
}

/** Résumé pour la liste des parties du cadrage. */
export function noteDetail(notes: SharedNote[], audience: NoteAudience): string {
  const last = notes[0]
  if (!last) return audience === 'internal' ? 'À relire et à enregistrer' : 'À relire et à partager'
  if (last.response === 'agreed') return 'Accord donné'
  if (last.response === 'correction') return 'Point à corriger signalé'
  if (last.approval_requested) return 'Partagée, accord attendu'
  return audience === 'internal' ? `Version ${last.version} enregistrée` : last.read_at ? 'Partagée et consultée' : 'Partagée'
}

export function moment(iso: string): string {
  const d = new Date(iso)
  return `${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} à ${d.getHours()} h ${String(d.getMinutes()).padStart(2, '0')}`
}
