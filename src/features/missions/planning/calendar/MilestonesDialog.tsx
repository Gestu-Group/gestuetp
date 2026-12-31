import { useState, type FormEvent } from 'react'
import { ErrorAlert } from '../../../../components/ui/ErrorAlert'
import { Modal } from '../../../../components/ui/Modal'
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../../../../components/ui/buttonStyles'
import { HINT, INPUT, LABEL } from '../../scoping/formStyles'
import type { Milestone } from './milestones'
import type { CalendarChange } from './useCalendarSave'
import type { Dates } from './weeks'

interface MilestonesDialogProps {
  milestones: Milestone[]
  /** Dates des domaines, proposées pour les travaux tant qu'aucune date n'est fixée. */
  work: Dates | null
  saving: boolean
  showClient: boolean
  onSave: (changes: CalendarChange[]) => Promise<string | null>
  onClose: () => void
}

export function MilestonesDialog({ milestones, work, saving, showClient, onSave, onClose }: MilestonesDialogProps): JSX.Element {
  const [draft, setDraft] = useState(() => milestones.map((m) => {
    const dates = m.dates ?? (m.slot === 'fieldwork' ? work : null)
    return { ...m, start: dates?.start_date ?? '', end: dates?.end_date ?? '' }
  }))
  const [error, setError] = useState<string | null>(null)
  const set = (slot: string, key: 'start' | 'end', value: string): void => setDraft((d) => d.map((m) => (m.slot === slot ? { ...m, [key]: value } : m)))

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    const wrong = draft.find((m) => (m.start === '') !== (m.end === '') || m.end < m.start)
    if (wrong) { setError(`${wrong.label} : indiquez une date de début et une date de fin, dans l’ordre.`); return }
    const failure = await onSave(draft.map((m) => ({ slot: m.slot, domainId: null, start: m.start || null, end: m.end || null })))
    if (failure) setError(failure)
    else onClose()
  }

  return (
    <Modal open onClose={onClose} title="Grandes étapes de la mission">
      <form noValidate onSubmit={(e) => void submit(e)} className="space-y-4">
        <p className={HINT}>{showClient ? 'Le client voit ces dates dans son espace, une fois le cadrage terminé.' : 'Toute l’équipe voit ces dates.'} Une étape sans date n&rsquo;est pas affichée.</p>
        {draft.map((m) => (
          <fieldset key={m.slot}>
            <legend className="text-sm font-semibold text-gray-900">{m.label}</legend>
            <div className="mt-1 grid gap-3 sm:grid-cols-2">
              <div><label htmlFor={`${m.slot}-debut`} className={`${LABEL} font-normal`}>Du</label><input id={`${m.slot}-debut`} type="date" className={INPUT} value={m.start} onChange={(e) => set(m.slot, 'start', e.target.value)} /></div>
              <div><label htmlFor={`${m.slot}-fin`} className={`${LABEL} font-normal`}>Au</label><input id={`${m.slot}-fin`} type="date" min={m.start || undefined} className={INPUT} value={m.end} onChange={(e) => set(m.slot, 'end', e.target.value)} /></div>
            </div>
          </fieldset>
        ))}
        {error && <ErrorAlert message={error} />}
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" className={`${SECONDARY_BUTTON} min-h-11`} onClick={onClose}>Annuler</button>
          <button type="submit" className={`${PRIMARY_BUTTON} min-h-11`} disabled={saving}>{saving ? 'Enregistrement...' : 'Enregistrer'}</button>
        </div>
      </form>
    </Modal>
  )
}
