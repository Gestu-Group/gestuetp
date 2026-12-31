import { useState, type FormEvent } from 'react'
import { ErrorAlert } from '../../../components/ui/ErrorAlert'
import { Modal } from '../../../components/ui/Modal'
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'
import { useToast } from '../../../hooks/useToast'
import { supabase } from '../../../lib/supabase'
import { useMembers } from '../../members/useMembers'
import type { MissionDetail } from '../useMissionDetail'

const REFUSED: Record<string, string> = {
  forbidden: 'Vous ne pouvez pas remplacer l’associé de cette mission.',
  closed: 'La mission est clôturée : son associé ne change plus.',
  evaluates: 'Cette personne évalue des contrôles de la mission : elle ne peut pas aussi les relire. Affectez-les d’abord à quelqu’un d’autre.',
  not_eligible: 'Cette personne ne peut pas être l’associé : elle doit avoir un compte actif et ne pas être le chef de mission.',
}

interface AssociateDialogProps { mission: MissionDetail; label: string; onClose: () => void; onSaved: () => void }

/** Désigne un autre associé, par exemple si le premier n'est plus disponible. Le droit est vérifié par la base. */
export function AssociateDialog({ mission, label, onClose, onSaved }: AssociateDialogProps): JSX.Element {
  const toast = useToast()
  const { members, loading, error: loadError } = useMembers()
  const [userId, setUserId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const eligible = members.filter((m) => m.is_active && m.id !== mission.lead_auditor_id && m.id !== mission.associate_id)

  const save = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const { data, error: failure } = await supabase.rpc('set_mission_associate', { p_mission_id: mission.id, p_user_id: userId })
    setBusy(false)
    if (failure || data !== 'ok') {
      if (failure) console.error('set_mission_associate:', failure.message)
      setError(REFUSED[String(data)] ?? 'Changement non enregistré. Réessayez dans un instant.')
      return
    }
    toast.success(`${label} remplacé`)
    onSaved()
    onClose()
  }

  return (
    <Modal open onClose={onClose} title={mission.associate_id ? `Remplacer : ${label.toLowerCase()}` : `Désigner : ${label.toLowerCase()}`}>
      <form onSubmit={(e) => void save(e)} className="space-y-4">
        <p className="text-sm text-gray-800">L’associé relit les contrôles et clôture la mission.</p>
        <div>
          <label htmlFor="nouvel-associe" className="mb-1.5 block text-sm font-medium text-gray-900">Personne désignée</label>
          <select id="nouvel-associe" required value={userId} disabled={loading || busy} onChange={(e) => setUserId(e.target.value)} className="min-h-11 w-full">
            <option value="">{loading ? 'Chargement...' : 'Choisir'}</option>
            {eligible.map((m) => <option key={m.id} value={m.id}>{m.first_name} {m.last_name}</option>)}
          </select>
        </div>
        {(error ?? loadError) && <ErrorAlert message={error ?? 'La liste des membres n’a pas pu être chargée.'} />}
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" className={SECONDARY_BUTTON} onClick={onClose}>Annuler</button>
          <button type="submit" className={PRIMARY_BUTTON} disabled={busy || !userId}>{busy ? 'Enregistrement...' : 'Enregistrer'}</button>
        </div>
      </form>
    </Modal>
  )
}
