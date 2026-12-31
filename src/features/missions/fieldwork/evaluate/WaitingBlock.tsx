import { useState } from 'react'
import { Clock } from 'lucide-react'
import { supabase } from '../../../../lib/supabase'
import { invokeEdgeFunction } from '../../../../lib/invokeEdgeFunction'
import { SECONDARY_BUTTON } from '../../../../components/ui/buttonStyles'
import { useToast } from '../../../../hooks/useToast'
import { plural } from '../../../../lib/plural'
import { isAwaited } from '../../evidenceStatus'
import { daysLeft, longDate } from '../../frame/missionDates'
import type { EvidenceItem } from '../evidence/useControlEvidence'

function dueText(due: string | null): string {
  const left = daysLeft(due)
  if (!due || left === null) return ''
  return ` Date limite : ${longDate(due)}${left < 0 ? `, dépassée de ${plural(-left, 'jour', 'jours')}` : ''}.`
}

interface WaitingBlockProps {
  missionId: string
  assessmentId: string
  client: string
  items: EvidenceItem[]
  onResumed: () => void
}

/** Contrôle mis de côté : ce qui est attendu, et comment avancer. */
export function WaitingBlock({ missionId, assessmentId, client, items, onResumed }: WaitingBlockProps): JSX.Element {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const awaited = items.filter((i) => i.request_status && isAwaited(i.request_status))

  const remind = async (): Promise<void> => {
    setBusy(true)
    const res = await invokeEdgeFunction('remind-client', { mission_id: missionId, waiting_assessment_id: assessmentId })
    setBusy(false)
    if (res.ok) toast.success('Relance envoyée au client')
    else toast.error(res.status && res.error ? res.error : 'La relance n’est pas partie. Réessayez dans un instant.')
  }
  const resume = async (): Promise<void> => {
    setBusy(true)
    const { data, error } = await supabase.rpc('resume_assessment', { p_assessment: assessmentId })
    setBusy(false)
    if (error || data !== 'ok') {
      console.error('resume_assessment:', error?.message ?? data)
      toast.error('Le contrôle reste en attente. Réessayez dans un instant.')
      return
    }
    onResumed()
  }

  return (
    <section className="space-y-3 text-[13px]">
      <div className="flex gap-3 rounded-xl border border-gray-500 bg-gray-100 p-4">
        <Clock size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-gray-800" />
        <div className="min-w-0 space-y-1">
          <h3 className="font-bold text-gray-900">En attente de {client}</h3>
          {awaited.map((i) => <p key={i.evidence_catalog_id} className="text-gray-900">{i.name}{i.requested_at ? `, demandé le ${longDate(i.requested_at, false)}` : ''}.{dueText(i.due_date)}</p>)}
          <div className="flex flex-wrap gap-2 pt-2">
            <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => void remind()}>Relancer le client</button>
            <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => void resume()}>Reprendre l’évaluation</button>
          </div>
        </div>
      </div>
      <p className="text-gray-800">Votre travail est enregistré. Dès que le document arrive, vous êtes prévenu et le contrôle revient dans « À faire ».</p>
    </section>
  )
}
