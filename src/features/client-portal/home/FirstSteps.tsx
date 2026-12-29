import { CARD, HomeSection } from './HomeSection'

interface FirstStepsProps {
  /** Le client se prononce sur les résultats ; chez un régulateur, il les consulte. */
  asksDecision: boolean
  approverTerm: string
}

/** Explique la mission à son démarrage, quand le client découvre le portail. */
export function FirstSteps({ asksDecision, approverTerm }: FirstStepsProps): JSX.Element {
  const steps = [
    ['Vous fournissez les documents et répondez au questionnaire', "L'équipe d'audit comprend ainsi votre organisation."],
    ["L'équipe d'audit mène ses travaux", 'Elle peut vous proposer des entretiens.'],
    asksDecision
      ? ['Vous validez ou contestez les résultats', `Une personne ayant le rôle « ${approverTerm} » décide pour votre organisation.`]
      : ['Vous consultez les résultats', 'Vous pouvez adresser vos remarques.'],
    ["Vous suivez le plan d'action", 'Vous répondez à chaque action, puis vous envoyez une preuve.'],
  ]
  return (
    <HomeSection id="deroulement" title="Comment se passe la mission">
      <ol className={`space-y-4 p-5 ${CARD}`}>
        {steps.map(([title, text], i) => (
          <li key={title} className="flex gap-3.5">
            <span aria-hidden="true" className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-forest-50 text-[13px] font-bold text-forest-900">{i + 1}</span>
            <div className="min-w-0 text-[13px]"><p className="font-semibold text-gray-900">{title}</p><p className="mt-0.5 text-gray-700">{text}</p></div>
          </li>
        ))}
      </ol>
    </HomeSection>
  )
}
