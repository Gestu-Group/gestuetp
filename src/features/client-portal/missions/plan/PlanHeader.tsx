import { Download } from 'lucide-react'
import { InfoPopover } from '../../../../components/ui/InfoPopover'
import { plural } from '../results/clientResults'
import type { countPlan } from './clientPlan'

interface Props {
  counts: ReturnType<typeof countPlan>
  canContribute: boolean
  exporting: boolean
  onExport: () => void
}

export function PlanHeader({ counts, canContribute, exporting, onExport }: Props): JSX.Element {
  const toAnswer = counts['a-repondre']
  const toDo = counts['a-realiser']
  const title = toAnswer > 0
    ? `${plural(toAnswer, 'réponse attendue', 'réponses attendues')}${counts.late > 0 ? `, dont ${counts.late} en retard` : ''}`
    : toDo > 0 ? `${plural(toDo, 'action à réaliser', 'actions à réaliser')}${counts.urgent > 0 ? `, dont ${counts.urgent} en retard ou à compléter` : ''}`
      : counts['en-examen'] > 0 ? 'Vos envois sont chez l\'équipe d\'audit' : 'Toutes vos actions sont terminées'
  const text = toAnswer + toDo === 0
    ? counts['en-examen'] > 0 ? 'Vous serez prévenu dès qu\'elle aura pris une décision.' : 'Vous n\'avez plus rien à faire ici.'
    : canContribute ? toAnswer === 0 ? 'L\'équipe d\'audit a accepté vos réponses. Réalisez chaque action, puis envoyez la preuve.'
      : 'Dites à l\'équipe d\'audit ce que vous comptez faire et pour quand. Une fois votre plan accepté, vous réalisez l\'action et vous envoyez la preuve.'
      : 'Une personne Contributeur ou Approbateur répond pour votre organisation. Vous pouvez suivre l\'avancement.'
  return (
    <section className="bg-white border border-gray-200 rounded-xl p-5 flex items-start justify-between gap-4 flex-wrap">
      <div className="flex-1 min-w-[240px]">
        <h2 id="plan-titre" tabIndex={-1} className="text-[17px] font-bold text-gray-900 outline-none">{title}</h2>
        <p className="text-[13.5px] text-gray-600 leading-relaxed mt-1">{text}</p>
        <div className="h-2 rounded-full bg-gray-100 overflow-hidden mt-4" aria-hidden="true">
          <span className="block h-full bg-success" style={{ width: `${(counts.terminees / counts.total) * 100}%` }} />
        </div>
        <div className="flex items-center gap-1.5 text-[12.5px] text-gray-600 mt-2">
          {plural(counts.terminees, 'action terminée', 'actions terminées')} sur {counts.total}
          <InfoPopover text="Une action est terminée quand l'équipe d'audit a vérifié votre preuve, ou l'a terminée elle-même en expliquant pourquoi." />
        </div>
      </div>
      <button type="button" onClick={onExport} disabled={exporting}
        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-gray-300 bg-white text-[13px] font-semibold text-gray-900 hover:border-forest-700 disabled:opacity-60">
        <Download size={15} aria-hidden="true" /> {exporting ? 'Préparation' : 'Télécharger le plan (Excel)'}
      </button>
    </section>
  )
}
