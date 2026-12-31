import type { MissionIndependence, MissionIndependenceDecision } from '../../../../types/database.types'

export type AnswerState = 'to_decide' | 'waiting' | 'decided' | 'none'

type Decided = Pick<MissionIndependenceDecision, 'user_id' | 'answered_at'>

/** Une réponse modifiée après une décision demande une nouvelle décision. */
export function answerState(userId: string, answers: MissionIndependence[], decisions: Decided[]): AnswerState {
  const row = answers.find((a) => a.user_id === userId)
  if (!row?.answer) return 'waiting'
  if (row.answer === 'none') return 'none'
  return decisions.some((d) => d.user_id === userId && d.answered_at === row.answered_at) ? 'decided' : 'to_decide'
}

export const REFUSED: Record<string, string> = {
  forbidden: 'Seuls les responsables de la mission peuvent le faire.',
  closed: 'La mission est clôturée.',
  own_case: 'Personne ne décide de son propre cas : l’autre responsable de la mission doit le faire.',
  changed: 'La réponse a changé ou une décision existe déjà. Fermez cette fenêtre, puis relisez la réponse.',
  replacement: 'Choisissez une autre personne de l’équipe.',
  controls: 'Choisissez au moins un contrôle. Un contrôle déjà soumis garde son auditeur.',
  responsible: 'Les responsables de la mission ne peuvent pas être retirés ici.',
  invalid: 'Complétez les champs demandés.',
}
export const FAILED = 'Rien n’a été enregistré. Réessayez dans un instant.'
