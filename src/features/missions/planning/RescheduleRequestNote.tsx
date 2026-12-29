import { useState } from 'react'
import { useToast } from '../../../hooks/useToast'
import { dayLabel } from '../evidenceStatus'
import type { InterviewRescheduleRequest } from '../../../types/database.types'

interface Props {
  request: InterviewRescheduleRequest
  onMove: () => void
  onKeep: () => Promise<string | null>
}

const BUTTON = 'min-h-[32px] px-3 py-1.5 rounded-lg text-[12.5px] font-semibold disabled:opacity-60'

/** Demande du client, sous l'entretien concerné : l'équipe déplace l'entretien ou garde l'horaire. */
export function RescheduleRequestNote({ request, onMove, onKeep }: Props): JSX.Element {
  const toast = useToast()
  const [sending, setSending] = useState(false)

  const keep = async (): Promise<void> => {
    setSending(true)
    const failure = await onKeep()
    setSending(false)
    if (failure) toast.error(failure)
    else toast.success('Horaire maintenu, le client est prévenu')
  }

  return (
    <div className="mb-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-[13px] text-amber-900">
      <p className="font-semibold">{request.requested_by_name ?? 'Le client'} demande un autre horaire, le {dayLabel(request.created_at)}</p>
      <p className="mt-0.5 whitespace-pre-wrap break-words">{request.message}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" onClick={onMove} disabled={sending} className={`${BUTTON} bg-forest-700 text-white hover:bg-forest-900`}>Changer l&apos;horaire</button>
        <button type="button" onClick={() => void keep()} disabled={sending} className={`${BUTTON} border border-gray-300 bg-white text-gray-900 hover:border-forest-700`}>{sending ? 'Envoi en cours' : "Garder l'horaire"}</button>
      </div>
    </div>
  )
}
