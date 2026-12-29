import { evaluateShowIf } from '../../../questionnaire/showIf'
import type { Question } from '../../../../types/database.types'
import type { QuestionnaireResponseData } from '../../../missions/useMissionQuestionnaire'

export type AnswerValue = string | string[]

export interface Answer {
  /** Vide : « Je ne sais pas », à compléter. */
  value: AnswerValue | null
  /** Valeur telle qu'enregistrée, pour les questions qui en dépendent ; null si la question a été passée. */
  raw: unknown
  mine: boolean
  byTeam: boolean
  prefilled: boolean
}

const shown = (v: unknown): string => (v === true ? 'Oui' : v === false ? 'Non' : String(v))

/** Réponses enregistrées, par code de question. */
export function readAnswers(rows: QuestionnaireResponseData[], userId: string | null): Map<string, Answer> {
  return new Map(rows.map((r) => {
    const raw = r.response?.value
    const empty = r.skip_reason === 'unknown' || raw === null || raw === undefined || raw === '' || (Array.isArray(raw) && raw.length === 0)
    const value = r.skip_reason && r.skip_reason !== 'unknown' ? 'Sans objet ou à confirmer' : empty ? null : Array.isArray(raw) ? raw.map(shown) : shown(raw)
    return [r.question_code, { value, raw: r.skip_reason ? null : raw ?? null, mine: r.responded_by === userId, byTeam: r.entered_by_auditor, prefilled: r.is_prefilled }]
  }))
}

export const isAnswered = (answer: Answer | undefined): boolean => answer !== undefined && answer.value !== null

/** Même règle qu'en base (migration 00409) : sa réponse, un « je ne sais pas », ou une réponse préremplie. */
export const canEdit = (answer: Answer | undefined): boolean =>
  answer === undefined || (!answer.byTeam && (answer.mine || answer.prefilled || answer.value === null))

const yesNo = (v: unknown): unknown => (v === 'Oui' ? true : v === 'Non' ? false : v)

/** Questions posées, dans l'ordre : certaines dépendent d'une réponse précédente. */
export function askedQuestions(questions: Question[], answers: Map<string, Answer>): Question[] {
  const values = new Map<string, unknown>([...answers].map(([code, a]) => [code, yesNo(a.raw)]))
  const codes = new Set(questions.map((q) => q.code))
  return questions.filter(({ show_if: rule }) =>
    // L'équipe a pu retirer la question dont celle-ci dépend : elle reste alors posée.
    !rule || !codes.has(rule.question_code) || evaluateShowIf({ ...rule, value: yesNo(rule.value) }, values))
}

export const answerText = (value: AnswerValue): string => (Array.isArray(value) ? value.join(', ') : value)

export function answerAuthor(answer: Answer): string {
  if (answer.byTeam) return "Saisi par l'équipe d'audit"
  if (answer.prefilled) return 'Réponse reprise automatiquement, à vérifier'
  return answer.mine ? 'Répondu par vous' : 'Répondu par un collègue'
}
