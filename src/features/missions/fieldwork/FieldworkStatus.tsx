import { useState } from 'react'
import { PRIMARY_BUTTON } from '../../../components/ui/buttonStyles'
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog'
import { plural } from '../../../lib/plural'
import { useToast } from '../../../hooks/useToast'
import { advanceMissionStatus } from '../advanceMissionStatus'
import type { MissionDetail } from '../useMissionDetail'
import { useMissionStatusEvents } from '../useMissionStatusEvents'
import type { WorkItem } from './fieldworkModel'

interface FieldworkStatusProps { mission: MissionDetail; items: WorkItem[]; canLaunch: boolean; onLaunched: () => void }

/** Renvoi de la mission aux travaux, et passage à la revue interne dès la moitié des contrôles soumis. */
export function FieldworkStatus({ mission, items, canLaunch, onLaunched }: FieldworkStatusProps): JSX.Element | null {
  const toast = useToast()
  const { events } = useMissionStatusEvents(mission.id)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  if (mission.status !== 'fieldwork') return null
  const returned = events.filter((e) => e.event_type === 'returned_to_fieldwork').at(-1)
  const done = items.filter((i) => i.status === 'submitted' || i.status === 'approved').length
  const left = items.length - done

  const launch = async (): Promise<void> => {
    setBusy(true)
    const ok = await advanceMissionStatus(mission.id, 'fieldwork', 'internal_review')
    setBusy(false)
    if (!ok) { toast.error('La revue interne n’a pas été lancée. Réessayez dans un instant.'); return }
    setConfirming(false)
    toast.success('Mission passée en revue interne')
    onLaunched()
  }

  return (
    <>
      {returned && (
        <div className="rounded-xl border border-gold-500 bg-gold-50 p-4 text-[13px] text-gray-900">
          <p className="font-bold">Mission renvoyée pour correction{returned.actor_label ? ` par ${returned.actor_label}` : ''}</p>
          {returned.reason && <p className="mt-1 whitespace-pre-wrap [overflow-wrap:anywhere]">{returned.reason}</p>}
        </div>
      )}
      {canLaunch && done > 0 && done >= items.length / 2 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white px-5 py-3 text-[13px] text-gray-900">
          <p><strong className="font-semibold">{left === 0 ? 'Tous les contrôles sont soumis.' : `${done} contrôles soumis sur ${items.length}.`}</strong> {left === 0 ? 'Vous pouvez lancer la revue interne.' : 'Vous pouvez lancer la revue interne sans attendre les autres.'}</p>
          <button type="button" className={PRIMARY_BUTTON} onClick={() => setConfirming(true)}>Lancer la revue interne</button>
        </div>
      )}
      <ConfirmDialog open={confirming} title="Lancer la revue interne ?" confirmLabel="Lancer la revue" busy={busy} onConfirm={() => void launch()} onClose={() => setConfirming(false)}
        message={left === 0 ? 'Chaque contrôle sera relu et validé avant la suite de la mission.' : `${plural(left, 'contrôle reste', 'contrôles restent')} à évaluer. La revue interne ne se termine pas sans ${left > 1 ? 'eux' : 'lui'}.`} />
    </>
  )
}
