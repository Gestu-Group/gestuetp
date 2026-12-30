import { useState, type FormEvent } from 'react'
import { supabase } from '../../../lib/supabase'
import { Modal } from '../../../components/ui/Modal'
import { ErrorAlert } from '../../../components/ui/ErrorAlert'
import { useToast } from '../../../hooks/useToast'
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'
import type { MissionDetail } from '../useMissionDetail'
import { longDate } from './missionDates'

interface MissionDateDialogProps {
  mission: Pick<MissionDetail, 'id' | 'start_date' | 'end_date'>
  onClose: () => void
  onSaved: () => void
}

const REFUSED: Record<string, string> = {
  forbidden: 'Seuls le chef de mission et l’associé peuvent changer cette date.',
  closed: 'La mission est clôturée : sa date ne change plus.',
  before_start: 'Choisissez une date après le début de la mission, dans les dix ans.',
}

/** Fin prévue de la mission. Le droit et la cohérence sont vérifiés par la base. */
export function MissionDateDialog({ mission, onClose, onSaved }: MissionDateDialogProps): JSX.Element {
  const toast = useToast()
  const [date, setDate] = useState(mission.end_date?.slice(0, 10) ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const save = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const { data, error: failure } = await supabase.rpc('set_mission_end_date', { p_mission_id: mission.id, p_end_date: date })
    setBusy(false)
    if (failure || data !== 'ok') {
      if (failure) console.error('set_mission_end_date:', failure.message)
      setError(REFUSED[String(data)] ?? 'Date non enregistrée. Réessayez dans un instant.')
      return
    }
    toast.success(`Fin prévue le ${longDate(date)}`)
    onSaved()
    onClose()
  }

  return (
    <Modal open onClose={onClose} title="Changer la date de fin">
      <form onSubmit={(e) => void save(e)} className="space-y-4">
        <div>
          <label htmlFor="mission-end-date" className="mb-1.5 block text-sm font-medium text-gray-900">Fin prévue de la mission</label>
          <input id="mission-end-date" type="date" required value={date} min={mission.start_date?.slice(0, 10)} onChange={(e) => setDate(e.target.value)} className="min-h-11" />
        </div>
        {error && <ErrorAlert message={error} />}
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" className={SECONDARY_BUTTON} onClick={onClose}>Annuler</button>
          <button type="submit" className={PRIMARY_BUTTON} disabled={busy || !date}>{busy ? 'Enregistrement...' : 'Enregistrer'}</button>
        </div>
      </form>
    </Modal>
  )
}
