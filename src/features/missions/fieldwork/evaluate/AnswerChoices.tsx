import type { ReactNode } from 'react'
import { PRIMARY_BUTTON } from '../../../../components/ui/buttonStyles'
import { findingType, type Answer } from './answer'

const text = (a: Answer): [string, string] => {
  if (a.kind === 'nothing') return ['Rien à signaler', 'Conforme.']
  if (a.kind === 'other') return ['Un autre constat', 'À écrire, ou à partir d’un point à vérifier.']
  if (a.kind === 'na') return ['Ce contrôle ne s’applique pas', 'Non applicable. Un motif vous sera demandé.']
  return [a.template.description, findingType(a.template.classification).label]
}

interface AnswerChoicesProps {
  answers: Answer[]
  busy: boolean
  /** « Conforme et suivant » attend de savoir quelles preuves manquent. */
  canSubmit: boolean
  /** Chiffres du clavier actifs. */
  numbers: boolean
  onAnswer: (answer: Answer) => void
  onNothingAndSubmit: () => void
  children?: ReactNode
}

export function AnswerChoices({ answers, busy, canSubmit, numbers, onAnswer, onNothingAndSubmit, children }: AnswerChoicesProps): JSX.Element {
  return (
    <section className="space-y-4">
      <h3 className="text-base font-bold text-gray-900">Qu’avez-vous constaté ?</h3>
      <ul className="divide-y divide-gray-200 overflow-hidden rounded-xl border border-gray-400">
        {answers.map((a, i) => {
          const [title, detail] = text(a)
          return (
            <li key={a.kind === 'template' ? a.template.id : a.kind} className="flex flex-wrap items-center gap-x-3 pr-3 hover:bg-gray-50">
              <button type="button" disabled={busy} onClick={() => onAnswer(a)} className="flex min-h-15 min-w-0 flex-1 basis-64 items-center gap-3 py-2.5 pl-3.5 text-left disabled:opacity-60">
                <span aria-hidden="true" className="h-5 w-5 shrink-0 rounded-full border border-gray-500 bg-white" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-semibold text-gray-900 [overflow-wrap:anywhere]">{title}</span>
                  <span className="block text-[13px] text-gray-700">{detail}</span>
                </span>
                {numbers && i < 9 && <kbd aria-label={`Touche ${i + 1}`} className="hidden h-6 w-6 shrink-0 place-items-center rounded border border-gray-300 bg-white font-sans text-xs text-gray-700 lg:grid">{i + 1}</kbd>}
              </button>
              {a.kind === 'nothing' && <button type="button" disabled={busy || !canSubmit} onClick={onNothingAndSubmit} className={`${PRIMARY_BUTTON} mb-3 ml-11 sm:my-2 sm:ml-auto`}>Conforme et suivant</button>}
            </li>
          )
        })}
      </ul>
      {children}
    </section>
  )
}
