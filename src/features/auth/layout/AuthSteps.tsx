import { Check } from 'lucide-react'

const STEPS = ['Mot de passe', 'Double vérification'] as const

/** Repère des deux étapes d'activation d'un compte. */
export function AuthSteps({ current }: { current: 1 | 2 }): JSX.Element {
  return (
    <ol aria-label="Activation du compte" className="grid grid-cols-2 gap-3 text-[13px] leading-5">
      {STEPS.map((label, index) => {
        const step = index + 1
        const done = step < current
        const active = step === current
        return (
          <li key={label} aria-current={active ? 'step' : undefined}
            className={`border-t-4 pt-2 ${done || active ? 'border-forest-700 text-forest-700' : 'border-gray-300 text-gray-600'} ${active ? 'font-semibold' : ''}`}>
            {step}. {label}
            {done && <><Check size={14} className="ml-1 inline" aria-hidden="true" /><span className="sr-only">, terminé</span></>}
          </li>
        )
      })}
    </ol>
  )
}
