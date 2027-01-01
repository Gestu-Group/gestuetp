import { useEffect, useState } from 'react'
import { Switch } from '../../../components/ui/Switch'
import { useToast } from '../../../hooks/useToast'
import { supabase } from '../../../lib/supabase'
import { CARD, CARD_TITLE } from '../frame/frameStyles'
import type { PlanDraftApi } from './usePlanDraft'

/** La tâche qui envoie les rappels n'est pas mise en service partout. Null : pas encore su. */
function useRemindersActive(): boolean | null {
  const [active, setActive] = useState<boolean | null>(null)
  useEffect(() => {
    const ac = new AbortController()
    void supabase.rpc('action_reminders_active').abortSignal(ac.signal).then(({ data, error }) => {
      if (ac.signal.aborted) return
      if (error) console.error('action_reminders_active:', error.message)
      setActive(error ? null : data === true)
    })
    return () => ac.abort()
  }, [])
  return active
}

/** Rappels automatiques au client. Rien n'est promis s'ils ne sont pas en service. */
export function RemindersCard({ enabled, draft, canChange }: { enabled: boolean; draft: PlanDraftApi; canChange: boolean }): JSX.Element {
  const toast = useToast()
  const active = useRemindersActive()
  const change = async (reminders: boolean): Promise<void> => {
    const error = await draft.setOptions({ reminders })
    if (error) toast.info(error)
    else toast.success(reminders ? 'Rappels activés' : 'Rappels arrêtés')
  }
  return (
    <section className={`${CARD} text-[13px] text-gray-800`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className={CARD_TITLE}>Rappels automatiques</h2>
        {canChange && active && <Switch label="Rappels automatiques" checked={enabled} disabled={draft.busy} onChange={(v) => void change(v)} />}
      </div>
      <p className="mt-1">{active === false
        ? 'Ils ne sont pas encore en service sur cette plateforme. Relancez le client depuis la liste « Chez le client ».'
        : enabled ? 'Le client est prévenu 7 jours avant l’échéance d’une action et 3 jours avant celle d’une réponse, puis chaque semaine en cas de retard. Vous êtes alerté de chaque retard.'
          : 'Aucun rappel au client ni alerte de retard ne part. Relancez le client depuis la liste « Chez le client ».'}</p>
    </section>
  )
}
