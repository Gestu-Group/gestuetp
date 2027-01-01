import { useState, type FormEvent } from 'react'
import { ErrorAlert } from '../../../components/ui/ErrorAlert'
import { Modal } from '../../../components/ui/Modal'
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'
import { plural } from '../../../lib/plural'
import { AREA, LABEL } from '../scoping/formStyles'
import type { ReviewActions } from '../review/useReviewActions'

interface DialogProps { actions: ReviewActions; onClose: () => void; onDone: () => void }

function Buttons({ busy, label, onClose }: { busy: boolean; label: string; onClose: () => void }): JSX.Element {
  return (
    <div className="flex flex-wrap justify-end gap-3">
      <button type="button" className={`${SECONDARY_BUTTON} min-h-11`} disabled={busy} onClick={onClose}>Annuler</button>
      <button type="submit" className={`${PRIMARY_BUTTON} min-h-11`} disabled={busy}>{busy ? 'Envoi...' : label}</button>
    </div>
  )
}

/** Le chef de mission demande l'accord de l'associé. */
export function RequestAgreementDialog({ associateName, toAssociate, points, actions, onClose, onDone }: DialogProps & { associateName: string; toAssociate: number; points: number }): JSX.Element {
  const ask = async (e: FormEvent): Promise<void> => { e.preventDefault(); if (await actions.requestAgreement()) onDone() }
  return (
    <Modal open onClose={actions.busy ? () => undefined : onClose} title={`Demander l’accord de ${associateName} ?`}>
      <form onSubmit={(e) => void ask(e)} className="space-y-4 text-sm text-gray-800">
        <p>{associateName} recevra une notification.{toAssociate > 0 ? ` Il lui reste ${plural(toAssociate, 'contrôle', 'contrôles')} à relire avant de donner son accord.` : ''}</p>
        {points > 0 && <p className="rounded-lg border border-gold-500 bg-gold-50 p-3 text-gray-900">{plural(points, 'point reste', 'points restent')} à vérifier de votre côté. Cela ne bloque pas la demande.</p>}
        {actions.error && <ErrorAlert message={actions.error} />}
        <Buttons busy={actions.busy} label="Demander l’accord" onClose={onClose} />
      </form>
    </Modal>
  )
}

/** L'associé approuve l'ensemble. Le serveur refuse si les résultats ont changé depuis sa lecture. */
export function GiveAgreementDialog({ controls, score, actions, onClose, onDone }: DialogProps & { controls: number; score: number | null }): JSX.Element {
  const [comment, setComment] = useState('')
  const give = async (e: FormEvent): Promise<void> => { e.preventDefault(); if (await actions.agree({ controls, score, comment })) onDone() }
  return (
    <Modal open onClose={actions.busy ? () => undefined : onClose} title="Donner votre accord ?">
      <form onSubmit={(e) => void give(e)} className="space-y-4 text-sm text-gray-800">
        <p>Vous approuvez {controls > 1 ? `les ${controls} conclusions` : 'la conclusion'}{score === null ? '' : ` et le score de ${score} %`}. Votre nom et la date sont conservés avec la mission.</p>
        <p>Si un contrôle est renvoyé ensuite, votre accord est annulé et il faudra le redonner.</p>
        <label className={LABEL}>Commentaire pour l&rsquo;équipe <span className="font-normal text-gray-600">(facultatif, le client ne le voit pas)</span>
          <textarea rows={3} maxLength={2000} value={comment} onChange={(e) => setComment(e.target.value)} className={`${AREA} font-normal`} />
        </label>
        {actions.error && <ErrorAlert message={actions.error} />}
        <Buttons busy={actions.busy} label="Donner mon accord" onClose={onClose} />
      </form>
    </Modal>
  )
}
