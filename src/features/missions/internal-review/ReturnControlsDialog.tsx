import { useState, type FormEvent } from 'react'
import { ErrorAlert } from '../../../components/ui/ErrorAlert'
import { Modal } from '../../../components/ui/Modal'
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'
import { plural } from '../../../lib/plural'
import { matches } from '../scoping/controls/controlIndex'
import { AREA, CHECK, INPUT, LABEL } from '../scoping/formStyles'
import { isGap, type ReviewEntry } from '../review/reviewModel'
import { readReturnDraft, saveReturnDraft } from '../review/returnDrafts'
import type { ReviewActions } from '../review/useReviewActions'

interface ReturnControlsDialogProps { entries: ReviewEntry[]; agreed: boolean; actions: ReviewActions; onClose: () => void; onDone: (count: number) => void }

/** Renvoi de contrôles choisis, chacun avec son motif. */
export function ReturnControlsDialog({ entries, agreed, actions, onClose, onDone }: ReturnControlsDialogProps): JSX.Element {
  const [search, setSearch] = useState('')
  const [comments, setComments] = useState<Map<string, string>>(new Map())
  const [tried, setTried] = useState(false)
  const rows = [...entries.filter(isGap), ...entries.filter((e) => !isGap(e))]
  // Un contrôle coché reste visible, même si la recherche change.
  const shown = rows.filter((e) => comments.has(e.assessment.id) || matches(e.item, search))
  const count = comments.size
  const set = (id: string, text: string | null): void => setComments((prev) => {
    const next = new Map(prev)
    if (text === null) next.delete(id); else next.set(id, text)
    return next
  })
  const write = (id: string, text: string): void => { set(id, text); saveReturnDraft(id, text) }
  const send = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    setTried(true)
    if (count === 0 || [...comments.values()].some((c) => !c.trim())) return
    if (await actions.giveBack([...comments].map(([assessment_id, comment]) => ({ assessment_id, comment: comment.trim() })))) onDone(count)
  }
  return (
    <Modal open onClose={actions.busy ? () => undefined : onClose} title="Renvoyer des contrôles">
      <form onSubmit={(e) => void send(e)} className="space-y-4 text-[13px] text-gray-800">
        <p>Seuls les contrôles cochés redeviennent modifiables. Les autres ne changent pas et la mission reste en revue interne.</p>
        {agreed && <p className="rounded-lg border border-gold-500 bg-gold-50 p-3 text-gray-900">L&rsquo;associé a déjà donné son accord. Il sera annulé et devra être redonné.</p>}
        <input type="search" aria-label="Chercher un contrôle" placeholder="Chercher un contrôle" value={search} onChange={(e) => setSearch(e.target.value)} className={INPUT} />
        <ul className="max-h-[45vh] divide-y divide-gray-200 overflow-y-auto rounded-lg border border-gray-300">
          {shown.length === 0 && <li className="p-3">Aucun contrôle ne correspond.</li>}
          {shown.map(({ item, assessment: { id } }) => {
            const text = comments.get(id)
            const empty = tried && text !== undefined && !text.trim()
            return (
              <li key={id} className="p-3">
                <label className="flex min-h-11 cursor-pointer items-center gap-3">
                  <input type="checkbox" className={CHECK} checked={text !== undefined} onChange={(e) => set(id, e.target.checked ? readReturnDraft(id) : null)} />
                  <span className="min-w-0 [overflow-wrap:anywhere]"><span className="block font-semibold text-gray-900">{item.code} {item.name}</span><span className="text-gray-700">{item.auditor ? `Évalué par ${item.auditor}` : 'Auditeur inconnu'}</span></span>
                </label>
                {text !== undefined && (
                  <label className={`${LABEL} mt-2`}>Ce qu&rsquo;il faut corriger
                    <textarea rows={2} maxLength={2000} value={text} aria-invalid={empty} onChange={(e) => write(id, e.target.value)} className={`${AREA} font-normal`} />
                    {empty && <span role="alert" className="mt-1 block text-[13px] font-normal text-red-700">Indiquez ce qu&rsquo;il faut corriger.</span>}
                  </label>
                )}
              </li>
            )
          })}
        </ul>
        {tried && count === 0 && <p role="alert" className="text-red-700">Cochez au moins un contrôle.</p>}
        {actions.error && <ErrorAlert message={actions.error} />}
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" className={`${SECONDARY_BUTTON} min-h-11`} disabled={actions.busy} onClick={onClose}>Annuler</button>
          <button type="submit" className={`${PRIMARY_BUTTON} min-h-11`} disabled={actions.busy}>{actions.busy ? 'Envoi...' : count > 0 ? `Renvoyer ${plural(count, 'contrôle', 'contrôles')}` : 'Renvoyer'}</button>
        </div>
      </form>
    </Modal>
  )
}
