import { useState } from 'react'
import { Modal } from '../../../components/ui/Modal'
import { ErrorAlert } from '../../../components/ui/ErrorAlert'
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'
import { supabase } from '../../../lib/supabase'

interface StartFieldworkDialogProps {
  missionId: string
  /** Auditeurs qui seront prévenus. */
  auditors: string[]
  /** Ce qui reste à faire, sans empêcher de commencer. */
  remaining: string[]
  onClose: () => void
  onStarted: () => void
  onRefused: () => void
}

function refusal(code: string | undefined, status: string | undefined): string {
  if (code === 'forbidden') return 'Seuls les responsables de la mission peuvent commencer les travaux.'
  if (code === 'blockers_failed') return 'Un contrôle n’a plus de responsable. Affectez-le, puis réessayez.'
  if (status === 'initialization' || status === 'scoping') return 'Terminez d’abord le cadrage.'
  if (code === 'invalid_status') return 'Les travaux ont déjà commencé. Rechargez la page.'
  return 'Les travaux n’ont pas commencé. Réessayez dans un instant.'
}

export function StartFieldworkDialog({ missionId, auditors, remaining, onClose, onStarted, onRefused }: StartFieldworkDialogProps): JSX.Element {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const who = auditors.length > 1 ? `${auditors.slice(0, -1).join(', ')} et ${auditors.slice(-1)[0]}` : auditors[0]

  const start = async (): Promise<void> => {
    setBusy(true)
    setError(null)
    const { data, error: failure } = await supabase.rpc('transition_mission_to_fieldwork', { p_mission_id: missionId })
    setBusy(false)
    if (failure || !data?.ok) {
      console.error('transition_mission_to_fieldwork:', failure?.message ?? data?.error)
      setError(refusal(data?.error, data?.current_status))
      onRefused()
      return
    }
    onStarted()
  }

  return (
    <Modal open onClose={onClose} title="Commencer les travaux ?">
      <div className="space-y-4 text-[13px] text-gray-800">
        <p>{who ? `${who} ${auditors.length > 1 ? 'seront prévenus et pourront évaluer leurs contrôles' : 'sera prévenu et pourra évaluer ses contrôles'}.` : 'Vous pourrez évaluer vos contrôles.'} Les affectations, le calendrier et les entretiens pourront encore changer.</p>
        {remaining.length > 0 && (
          <div className="rounded-lg border border-gold-500 bg-gold-50 p-3">
            <p className="font-semibold text-gray-900">Il reste</p>
            <ul className="mt-1 list-disc space-y-1 pl-5">{remaining.map((r) => <li key={r}>{r}</li>)}</ul>
          </div>
        )}
        <p className="text-gray-600">Seuls les responsables de la mission peuvent commencer les travaux.</p>
        {error && <ErrorAlert message={error} />}
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" className={`${SECONDARY_BUTTON} min-h-11`} onClick={onClose}>Annuler</button>
          <button type="button" className={`${PRIMARY_BUTTON} min-h-11`} disabled={busy} onClick={() => void start()}>{busy ? 'Enregistrement...' : 'Commencer les travaux'}</button>
        </div>
      </div>
    </Modal>
  )
}
