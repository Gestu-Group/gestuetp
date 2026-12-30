import { InfoPopover } from '../../../components/ui/InfoPopover'
import { plural } from '../../../lib/plural'
import { CARD, CARD_TITLE } from '../frame/frameStyles'

interface ConformityCardProps {
  score: number
  basis: number
  closed: boolean
}

export function ConformityCard({ score, basis, closed }: ConformityCardProps): JSX.Element {
  return (
    <section className={CARD}>
      <div className="flex items-center justify-between gap-2">
        <h2 className={CARD_TITLE}>{closed ? 'Conformité' : 'Conformité provisoire'}</h2>
        <InfoPopover text="Moyenne des contrôles évalués : conforme 100, largement 75, partiellement 50, non conforme 0. Les contrôles non applicables ne comptent pas." />
      </div>
      <p className="mt-2 text-2xl font-bold text-gray-900">{score} %</p>
      <p className="text-[13px] text-gray-700">
        Calculée sur {plural(basis, 'contrôle applicable évalué', 'contrôles applicables évalués')}.{closed ? '' : ' Elle changera avec les suivants.'}
      </p>
    </section>
  )
}
