import type { QuestionnaireSkipReason } from '../../../../types/database.types'
import type { EvidenceType, QuestionnaireResponseData } from '../../useMissionQuestionnaire'

export const SKIP_LABELS: Record<QuestionnaireSkipReason, string> = {
  rssi_validation: 'À valider avec le responsable de la sécurité',
  no_object: 'Sans objet',
  unknown: 'Je ne sais pas',
}

const EVIDENCE_LABELS: Record<EvidenceType, string> = {
  declared_with_signed_doc: 'Document signé',
  declared_with_doc: 'Document fourni',
  declared_only: 'Sans document à l’appui',
}

/** Texte de la réponse, ou null si la question attend encore. */
export function answerText(r: QuestionnaireResponseData): string | null {
  if (r.skip_reason) return SKIP_LABELS[r.skip_reason]
  const value = r.response?.value
  if (value == null || value === '') return null
  if (typeof value === 'boolean') return value ? 'Oui' : 'Non'
  return Array.isArray(value) ? value.join(', ') : String(value)
}

/** D'où vient la réponse, en une ligne. */
export function answerOrigin(r: QuestionnaireResponseData): string {
  const sources = r.source_documents ?? []
  return [
    r.entered_by_auditor && 'Saisie par votre équipe',
    r.is_prefilled && 'Reprise d’informations déjà connues',
    r.evidence_type && EVIDENCE_LABELS[r.evidence_type],
    sources.length > 0 && `Source : ${sources.join(', ')}`,
    r.ai_confidence !== null && `Confiance de l’analyse : ${r.ai_confidence} %`,
  ].filter(Boolean).join('. ')
}
