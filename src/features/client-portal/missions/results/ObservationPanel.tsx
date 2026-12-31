import { useState } from 'react'
import { useVocab } from '../../../edition/useVocab'
import { isPast } from '../../../missions/evidenceStatus'
import type { ClientMissionDetail } from '../useClientMissionDetail'
import { ObservationForm } from './ObservationForm'
import { formatDate, isWaiting, type ClientResult } from './clientResults'

interface Props {
  mission: ClientMissionDetail
  result: ClientResult
  canObserve: boolean
  canApprove: boolean
  onSent: () => void
}

/** Ce que le client peut faire sur ce résultat. Une observation n'est jamais obligatoire. */
export function ObservationPanel({ mission, result, canObserve, canApprove, onSent }: Props): JSX.Element {
  const { clientApproverTerm } = useVocab()
  // Après un premier échange, le formulaire ne s'ouvre qu'à la demande.
  const [writing, setWriting] = useState(result.observations.length === 0)
  const due = mission.observations_due_date
  const until = due && !isPast(due) ? ` jusqu'au ${formatDate(due)}` : ''
  const text = 'text-[13.5px] text-gray-700 leading-relaxed'

  if (mission.status === 'closure') return <Panel title="Audit terminé"><p className={text}>Ce résultat ne change plus et ne reçoit plus d&apos;observation.</p></Panel>
  if (result.correcting) return <Panel title="Et maintenant ?"><p className={text}>L&apos;équipe d&apos;audit corrige ce résultat. Vous serez prévenu quand la nouvelle version sera disponible. Vous lisez ici le dernier résultat transmis.</p></Panel>
  if (isWaiting(result)) return <Panel title="Observation envoyée"><p className={text}>L&apos;équipe d&apos;audit l&apos;examine et reste responsable de ses conclusions. Vous serez prévenu de sa décision.</p></Panel>
  if (!canObserve) return <Panel title="Votre observation"><p className={text}>Vous consultez ce résultat. Un contributeur ou un approbateur peut envoyer une observation pour votre organisation.</p></Panel>
  if (!writing) {
    return (
      <Panel title="Et maintenant ?">
        <p className={text}>Vous n&apos;avez rien à faire. Si ce résultat vous semble encore inexact, vous pouvez écrire de nouveau à l&apos;équipe{until}.</p>
        <button type="button" onClick={() => setWriting(true)} className="mt-3 w-full px-4 py-2.5 rounded-lg border border-gray-400 bg-white text-gray-900 text-[14px] font-semibold hover:border-forest-700">Faire une observation</button>
      </Panel>
    )
  }
  return (
    <div className="space-y-4">
      <Panel title="Votre observation"><ObservationForm assessmentId={result.id} canReserve={canApprove} approverTerm={clientApproverTerm} onSent={onSent} /></Panel>
      <Panel title="Ce qu'il faut savoir">
        <ul className={`${text} list-disc pl-4 space-y-1.5`}>
          <li>Vous n&apos;avez rien à faire si vous n&apos;avez pas d&apos;observation.</li>
          <li>L&apos;équipe d&apos;audit examine chaque observation. Elle reste responsable de ses conclusions.</li>
          {until && <li>Vous pouvez répondre{until}.</li>}
        </ul>
      </Panel>
    </div>
  )
}

function Panel({ title, children }: { title: string; children: React.ReactNode }): JSX.Element {
  return <section className="bg-white border border-gray-200 rounded-xl p-5"><h3 className="text-[14px] font-bold text-gray-900 mb-3">{title}</h3>{children}</section>
}
