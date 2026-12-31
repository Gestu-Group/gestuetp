import { useState } from 'react'
import { useToast } from '../../../../hooks/useToast'
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../../../../components/ui/buttonStyles'
import { dayLabel } from '../../evidenceStatus'
import type { InterviewRescheduleRequest } from '../../../../types/database.types'

interface Props {
  request: InterviewRescheduleRequest
  onMove: () => void
  onKeep: () => Promise<string | null>
}


/** Demande du client, sous l'entretien concerné : l'équipe déplace l'entretien ou garde l'horaire. */
export function RescheduleRequestNote({ request, onMove, onKeep }: Props): JSX.Element {
  const toast = useToast()
  const [sending, setSending] = useState(false)

  const keep = async (): Promise<void> => {
    setSending(true)
    const failure = await onKeep()
    setSending(false)
    if (failure) toast.error(failure)
    else toast.success('Horaire maintenu')
  }

  return (
    <div className="mt-3 rounded-lg border border-gold-500 bg-gold-50 p-3 text-[13px] text-gray-900">
      <p className="font-semibold">{request.requested_by_name ?? 'Le client'} demande un autre horaire, le {dayLabel(request.created_at)}</p>
      <p className="mt-0.5 whitespace-pre-wrap break-words">{request.message}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" onClick={onMove} disabled={sending} className={`${PRIMARY_BUTTON} min-h-11`}>Changer l&apos;horaire</button>
        <button type="button" onClick={() => void keep()} disabled={sending} className={`${SECONDARY_BUTTON} min-h-11`}>{sending ? 'Envoi en cours' : "Garder l'horaire"}</button>
      </div>
    </div>
  )
}
