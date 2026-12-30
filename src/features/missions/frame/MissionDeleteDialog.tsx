import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Modal } from '../../../components/ui/Modal'
import { ErrorAlert } from '../../../components/ui/ErrorAlert'
import { invokeEdgeFunction } from '../../../lib/invokeEdgeFunction'
import { SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'
import type { MissionDetail } from '../useMissionDetail'

export function MissionDeleteDialog({ mission, onClose }: { mission: Pick<MissionDetail, 'id' | 'name'>; onClose: () => void }): JSX.Element {
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const remove = async (): Promise<void> => {
    setBusy(true)
    setError(null)
    const res = await invokeEdgeFunction('delete-mission', { mission_id: mission.id })
    setBusy(false)
    if (!res.ok) { setError(res.error ?? 'Suppression impossible'); return }
    navigate('/missions')
  }

  return (
    <Modal open onClose={onClose} title="Supprimer cette mission ?">
      <div className="space-y-4 text-sm text-gray-800">
        <p>
          <strong>{mission.name}</strong> sera supprimée avec ses contrôles, travaux, validations, documents, questionnaires et rapports.
          Cette action est irréversible.
        </p>
        {error && <ErrorAlert message={error} />}
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" className={SECONDARY_BUTTON} onClick={onClose}>Annuler</button>
          <button type="button" onClick={() => void remove()} disabled={busy}
            className="inline-flex min-h-10 items-center rounded-lg bg-red-700 px-4 text-[13px] font-semibold text-white hover:bg-red-800 disabled:opacity-50">
            {busy ? 'Suppression...' : 'Supprimer définitivement'}
          </button>
        </div>
      </div>
    </Modal>
  )
}
