import { corsHeaders } from './cors.ts'

/** Règles d'étape communes aux fonctions qui font avancer une mission et ses contrôles. */

export const MISSION_CLOSED = 'Cette mission est clôturée : son dossier se consulte seulement.'
/** Terminer le cadrage est une décision du chef de mission ou de l'associé, pas l'effet d'une soumission. */
export const SCOPING_OPEN = 'Le chef de mission doit d’abord terminer le cadrage.'
export const isScoping = (status: string): boolean => status === 'initialization' || status === 'scoping'
export const CHANGED_MEANWHILE = 'Ce contrôle vient d’être modifié. Rechargez la page.'
export const CHECK_FAILED = 'Vérification impossible, réessayez.'

/** Réponse de refus au format attendu par l'interface. */
export function refuse(error: string, status: number): Response {
  return new Response(JSON.stringify({ error }), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
}

/** Les travaux d'un contrôle ne sont modifiables qu'en brouillon ou après un rejet. */
export function isEditable(status: string): boolean {
  return status === 'draft' || status === 'rejected'
}

/** Statut d'un contrôle soumis. Le chef de mission ne relit pas son propre travail : il passe à l'associé. */
export function submittedStatus(isLead: boolean, hasAssociate: boolean): 'in_review' | 'submitted' {
  return isLead && hasAssociate ? 'in_review' : 'submitted'
}

/** Après les travaux, le périmètre est figé : le client lit ce que l'équipe a revu. */
export function noNewControl(missionStatus: string): string {
  return missionStatus === 'client_review'
    ? 'Aucun contrôle ne peut être ajouté une fois les résultats transmis au client.'
    : 'Pour ajouter un contrôle, renvoyez d’abord la mission aux travaux.'
}

/** Le parcours de la mission prévoit-il de transmettre les résultats au client ? Même règle que mission_closure_blocker (00416). */
export function hasClientStep(m: {
  workflow_version?: string | null; kind?: string | null; workflow_disabled_steps?: string[] | null; client_id?: string | null; cabinet_id?: string | null
}): boolean {
  return m.workflow_version !== 'controle' && m.kind !== 'continuous_supervision'
    && m.client_id !== m.cabinet_id && !(m.workflow_disabled_steps ?? []).includes('client_review')
}
