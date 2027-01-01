import { useState } from 'react'
import { ErrorAlert } from '../../../components/ui/ErrorAlert'
import { Modal } from '../../../components/ui/Modal'
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'
import { useToast } from '../../../hooks/useToast'
import { supabase } from '../../../lib/supabase'
import type { ScopingItem } from './scopingChecklist'

interface FinishScopingProps { missionId: string; items: ScopingItem[]; onFinished: () => void }

const REFUSALS: Record<string, string> = {
  forbidden: 'Seuls le chef de mission et l’associé peuvent terminer le cadrage.',
  step: 'Le cadrage est déjà terminé. Rechargez la page.',
  empty: 'Gardez au moins un contrôle dans l’audit avant de terminer le cadrage.',
}

/** Fin du cadrage : une décision du chef de mission ou de l'associé, qui voit d'abord ce qui reste. */
export function FinishScoping({ missionId, items, onFinished }: FinishScopingProps): JSX.Element {
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const blocking = items.filter((i) => i.required && !i.done)
  const left = items.filter((i) => !i.required && ((!i.done && !i.optional) || i.waiting))

  const finish = async (): Promise<void> => {
    setBusy(true)
    setError(null)
    const { data, error: rpcError } = await supabase.rpc('finish_scoping', { p_mission_id: missionId })
    setBusy(false)
    if (rpcError || data !== 'ok') {
      if (rpcError) console.error('finish_scoping:', rpcError.message)
      setError(REFUSALS[data ?? ''] ?? 'Le cadrage n’est pas terminé. Réessayez dans un instant.')
      return
    }
    setOpen(false)
    toast.success('Cadrage terminé', { description: 'La planification peut commencer.' })
    onFinished()
  }

  return (
    <>
      <button type="button" className={`${PRIMARY_BUTTON} min-h-11 w-full`} onClick={() => setOpen(true)}>Terminer le cadrage</button>
      <Modal open={open} onClose={() => { setOpen(false); setError(null) }} title="Terminer le cadrage ?">
        <div className="space-y-4 text-[13px] text-gray-800">
          <p>La planification commence. Vous pourrez encore modifier le cadrage et relancer le client.</p>
          {blocking.length > 0 && (
            <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3">
              <p className="font-semibold text-gray-900">Obligatoire avant de terminer</p>
              <ul className="mt-1 list-disc space-y-1 pl-5">{blocking.map((i) => <li key={i.key}>{i.label} : {i.detail.toLowerCase()}</li>)}</ul>
            </div>
          )}
          {left.length > 0 && (
            <div className="rounded-lg border border-gold-400 bg-gold-50 p-3">
              <p className="font-semibold text-gray-900">Conseillé, mais pas terminé</p>
              <ul className="mt-1 list-disc space-y-1 pl-5">{left.map((i) => <li key={i.key}>{i.label} : {i.detail.toLowerCase()}</li>)}</ul>
            </div>
          )}
          {error && <ErrorAlert message={error} />}
          <div className="flex flex-wrap justify-end gap-3">
            <button type="button" className={`${SECONDARY_BUTTON} min-h-11`} onClick={() => setOpen(false)}>Continuer le cadrage</button>
            <button type="button" className={`${PRIMARY_BUTTON} min-h-11`} disabled={busy || blocking.length > 0} onClick={() => void finish()}>{busy ? 'Enregistrement...' : 'Terminer le cadrage'}</button>
          </div>
        </div>
      </Modal>
    </>
  )
}
