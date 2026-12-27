import { corsHeaders } from './cors.ts'

/** Règles d'étape communes aux fonctions qui font avancer une mission et ses contrôles. */

export const MISSION_CLOSED = 'Cette mission est clôturée : son dossier se consulte seulement.'
export const WITH_CLIENT = 'Ce contrôle est chez le client : lui seul peut se prononcer.'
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

/**
 * Statut d'un contrôle soumis. Le chef de mission ne relit pas son propre travail : il passe à l'associé.
 * Chez le client, « in_review » veut dire « attend le client » : le contrôle corrigé doit d'abord être relu.
 */
export function submittedStatus(isLead: boolean, hasAssociate: boolean, missionStatus: string): 'in_review' | 'submitted' {
  return isLead && hasAssociate && missionStatus !== 'client_review' ? 'in_review' : 'submitted'
}

/** Après les travaux, le périmètre est figé : le client se prononce sur ce que l'équipe a revu. */
export function noNewControl(missionStatus: string): string {
  return missionStatus === 'client_review'
    ? 'Aucun contrôle ne peut être ajouté pendant la validation du client.'
    : 'Pour ajouter un contrôle, renvoyez d’abord la mission aux travaux.'
}
