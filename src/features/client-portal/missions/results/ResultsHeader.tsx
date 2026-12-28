import { InfoPopover } from '../../../../components/ui/InfoPopover'
import { conformityScore } from '../../../../lib/conformity'
import { plural, scoreBand, type ClientResult, type ResultCounts } from './clientResults'

interface Props {
  results: ClientResult[]
  counts: ResultCounts
  /** Faux si la mission ne demande pas de validation : les résultats se consultent seulement. */
  asksDecision: boolean
  canApprove: boolean
}

function heading({ toValidate, contested }: ResultCounts, canApprove: boolean): string {
  if (toValidate > 0 && !canApprove) return plural(toValidate, 'résultat attend une décision', 'résultats attendent une décision')
  if (toValidate > 0) return `Vous avez ${plural(toValidate, 'résultat', 'résultats')} à valider`
  if (contested > 0) return `${plural(contested, 'résultat contesté est', 'résultats contestés sont')} chez l'équipe d'audit`
  return 'Tous les résultats sont validés'
}

function guidance({ toValidate, contested }: ResultCounts, canApprove: boolean): string {
  if (toValidate === 0) {
    return contested > 0
      ? 'Vous serez prévenu dès que l\'équipe vous répondra. Vous n\'avez rien à faire d\'ici là.'
      : 'Merci, votre validation est terminée. L\'équipe d\'audit peut clôturer la mission.'
  }
  return canApprove
    ? 'Validez ceux avec lesquels vous êtes d\'accord, contestez les autres. L\'équipe d\'audit attend vos réponses pour clôturer la mission.'
    : 'Une personne avec le rôle « Approbateur » doit se prononcer pour votre organisation. Vous pouvez lire les résultats.'
}

export function ResultsHeader({ results, counts, asksDecision, canApprove }: Props): JSX.Element {
  const score = conformityScore(results.map((r) => r.level))
  const band = score === null ? null : scoreBand(score)
  const pct = (n: number): string => `${counts.total > 0 ? (n / counts.total) * 100 : 0}%`
  const progress = `${plural(counts.validated, 'validé', 'validés')} sur ${counts.total}${counts.contested > 0 ? `, ${plural(counts.contested, 'contesté', 'contestés')}` : ''}`

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-4">
      <section className="bg-white border border-gray-200 rounded-xl p-5">
        <h2 className="text-[17px] font-bold text-gray-900">
          {asksDecision ? heading(counts, canApprove) : plural(counts.total, 'résultat', 'résultats')}
        </h2>
        <p className="text-[13.5px] text-gray-600 leading-relaxed mt-1">
          {asksDecision ? guidance(counts, canApprove) : 'Consultez les résultats transmis par l\'équipe d\'audit.'}
        </p>
        {asksDecision && (
          <>
            <div className="flex h-2 rounded-full bg-gray-100 overflow-hidden mt-4" aria-hidden="true">
              <span className="bg-success" style={{ width: pct(counts.validated) }} />
              <span className="bg-gold-500" style={{ width: pct(counts.contested) }} />
            </div>
            <p className="text-[12.5px] text-gray-600 mt-2">{progress}</p>
          </>
        )}
      </section>

      <section className="bg-white border border-gray-200 rounded-xl p-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[13px] font-semibold text-gray-600">Score de conformité</h3>
          <InfoPopover text="Moyenne des résultats notés : conforme 100, largement 75, partiellement 50, non conforme 0. Les non applicables ne comptent pas. C'est le même calcul que celui de l'équipe d'audit. Pendant une correction, votre score garde le dernier résultat transmis et peut donc différer du sien." />
        </div>
        <p className="text-[28px] font-bold leading-tight mt-1" style={{ color: band?.text }}>{score === null ? 'Non noté' : `${score} %`}</p>
        {band && <p className="text-[13px] font-semibold" style={{ color: band.text }}>{band.label}</p>}
      </section>
    </div>
  )
}
