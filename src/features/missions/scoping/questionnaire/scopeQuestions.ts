export type QuestionTypeLite = 'boolean' | 'text' | 'textarea' | 'date' | 'number' | 'scale_percent' | 'file' | 'organigramme'

export interface CustomQuestion {
  code: string
  text: string
  question_type: QuestionTypeLite
  options: string[] | null
  is_required: boolean
  section: string | null
}

const ask = (code: string, text: string): CustomQuestion => ({ code, text, question_type: 'textarea', options: null, is_required: false, section: null })

/** Posées au client quand sa fiche ne dit rien de ses sites ni de ses systèmes. */
export const SCOPE_QUESTIONS: CustomQuestion[] = [
  ask('SITES', 'Quels sont les sites concernés par l’audit ? Indiquez un site par ligne.'),
  ask('SYSTEMES', 'Quels sont les principaux systèmes et applications concernés par l’audit ? Indiquez-en un par ligne.'),
]
