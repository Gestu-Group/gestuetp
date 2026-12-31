import { useState, type FormEvent } from 'react'
import { ErrorAlert } from '../../../components/ui/ErrorAlert'
import { Modal } from '../../../components/ui/Modal'
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'
import { plural } from '../../../lib/plural'

const WORD = 'CLÔTURER'

interface CloseMissionDialogProps {
  clientName: string
  /** Faux pour une mission menée sur sa propre organisation. */
  canDeliver: boolean
  unexamined: number
  busy: string | null
  error: string | null
  onConfirm: (deliver: boolean) => void
  onClose: () => void
}

export function CloseMissionDialog({ clientName, canDeliver, unexamined, busy, error, onConfirm, onClose }: CloseMissionDialogProps): JSX.Element {
  const [word, setWord] = useState('')
  const [deliver, setDeliver] = useState(canDeliver)
  const ready = word.trim().toLocaleUpperCase('fr') === WORD
  const submit = (e: FormEvent): void => { e.preventDefault(); if (ready && !busy) onConfirm(deliver) }
  return (
    <Modal open onClose={busy ? () => undefined : onClose} title={unexamined > 0 ? 'Clôturer sans examiner une observation ?' : 'Clôturer la mission ?'}>
      <form onSubmit={submit} className="space-y-4 text-sm text-gray-800">
        {unexamined > 0 && (
          <p className="rounded-lg border border-gold-500 bg-gold-50 p-3 text-gray-900">
            {plural(unexamined, 'observation du client n’est pas examinée', 'observations du client ne sont pas examinées')}. Le rapport le mentionnera, et elle{unexamined > 1 ? 's' : ''} ne pourr{unexamined > 1 ? 'ont' : 'a'} plus recevoir de réponse.
          </p>
        )}
        <p>Le score, les résultats et la conclusion ne pourront plus changer. Le rapport final est conservé tel quel avec la mission.</p>
        {canDeliver && (
          <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-gray-400 p-3">
            <input type="checkbox" checked={deliver} disabled={busy !== null} onChange={(e) => setDeliver(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-forest-700" />
            <span><span className="block font-semibold text-gray-900">Remettre le rapport au client maintenant</span><span className="text-[13px] text-gray-700">{clientName} est prévenu et le télécharge dans son espace.</span></span>
          </label>
        )}
        <div>
          <label htmlFor="mot-cloture" className="block font-semibold text-gray-900">Pour confirmer, écrivez {WORD}</label>
          <input id="mot-cloture" value={word} disabled={busy !== null} autoComplete="off" onChange={(e) => setWord(e.target.value)} className="mt-1.5 min-h-11 w-full rounded-lg border border-gray-400 px-3" />
        </div>
        {error && <ErrorAlert message={error} />}
        <div className="flex flex-wrap items-center justify-end gap-3">
          <button type="button" className={SECONDARY_BUTTON} disabled={busy !== null} onClick={onClose}>Annuler</button>
          <button type="submit" className={PRIMARY_BUTTON} disabled={!ready || busy !== null}>{busy ? `${busy}...` : unexamined > 0 ? 'Clôturer quand même' : 'Clôturer la mission'}</button>
        </div>
      </form>
    </Modal>
  )
}
