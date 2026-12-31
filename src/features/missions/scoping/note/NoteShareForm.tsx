import { useState, type FormEvent } from 'react'
import { Send } from 'lucide-react'
import { ErrorAlert } from '../../../../components/ui/ErrorAlert'
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../../../../components/ui/buttonStyles'
import { CARD, CARD_TITLE } from '../../frame/frameStyles'
import { AREA, CHECK, HINT, INPUT, LABEL } from '../formStyles'
import type { NoteAudience } from './noteState'
import type { NoteSharing } from './useNoteSharing'

interface NoteShareFormProps {
  audience: NoteAudience
  /** Numéro de la version qui sera créée. */
  version: number
  hasObjectives: boolean
  texts: { commitments: string; limits: string }
  onTexts: (patch: Partial<{ commitments: string; limits: string }>) => void
  sharing: NoteSharing
  onWriteObjectives: () => void
  onInvite: () => void
  onCancel?: () => void
  onDone: (informed: number) => void
}

const TITLES: Record<NoteAudience, string> = { client: 'Partager avec le client', information: 'Partager avec l’organisation', internal: 'Enregistrer la note' }

export function NoteShareForm({ audience, version, hasObjectives, texts, onTexts, sharing, onWriteObjectives, onInvite, onCancel, onDone }: NoteShareFormProps): JSX.Element {
  const [read, setRead] = useState(false)
  const [change, setChange] = useState('')
  const [chosen, setChosen] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const { approvers, approversFailed, busy } = sharing
  const from = chosen ?? approvers?.[0]?.userId ?? ''
  const internal = audience === 'internal'

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    if (!texts.commitments.trim() || !texts.limits.trim()) { setError('Remplissez les deux textes avant de continuer.'); return }
    if (!read) { setError('Relisez les deux textes, puis cochez « J’ai relu ces textes ».'); return }
    setError(null)
    const { refusal, informed } = await sharing.share({ ...texts, change_note: change.trim() || null, requested_from: audience === 'client' && from ? from : null })
    if (refusal) { setError(refusal); setRead(false) } else onDone(informed)
  }

  return (
    <form noValidate onSubmit={(e) => void submit(e)} className="space-y-4">
      <section className={`${CARD} space-y-4`}>
        <div>
          <h2 className={CARD_TITLE}>Textes à relire</h2>
          <p className={`mt-1 ${HINT}`}>Ces textes engagent les deux parties. Adaptez-les à cette mission.</p>
        </div>
        <div>
          <label htmlFor="note-engagements" className={LABEL}>Ce que l&rsquo;organisation auditée s&rsquo;engage à fournir</label>
          <textarea id="note-engagements" rows={4} maxLength={5000} className={AREA} value={texts.commitments} onChange={(e) => { onTexts({ commitments: e.target.value }); setRead(false) }} />
        </div>
        <div>
          <label htmlFor="note-limites" className={LABEL}>Limites de l&rsquo;audit</label>
          <textarea id="note-limites" rows={3} maxLength={5000} className={AREA} value={texts.limits} onChange={(e) => { onTexts({ limits: e.target.value }); setRead(false) }} />
        </div>
        <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-[13px] font-medium text-gray-900"><input type="checkbox" className={CHECK} checked={read} onChange={(e) => setRead(e.target.checked)} /> J&rsquo;ai relu ces textes</label>
      </section>

      <section className={`${CARD} space-y-4`}>
        <h2 className={CARD_TITLE}>{TITLES[audience]}</h2>
        {!hasObjectives && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gold-400 bg-gold-50 p-3 text-[13px] text-gray-900">
            <p className="min-w-0 flex-1 basis-48">Écrivez d&rsquo;abord les objectifs de la mission.</p>
            <button type="button" className={`${SECONDARY_BUTTON} min-h-11`} onClick={onWriteObjectives}>Écrire les objectifs</button>
          </div>
        )}
        {version > 1 && (
          <div>
            <label htmlFor="note-changement" className={LABEL}>Ce qui a changé (facultatif)</label>
            <input id="note-changement" type="text" maxLength={1000} className={INPUT} value={change} onChange={(e) => setChange(e.target.value)} />
          </div>
        )}
        {audience === 'client' && approversFailed && <ErrorAlert message="Les approbateurs du client ne se chargent pas. Rechargez la page avant de partager." />}
        {audience === 'client' && approvers !== null && !approversFailed && (approvers.length > 0 ? (
          <div className="sm:w-96">
            <label htmlFor="note-approbateur" className={LABEL}>Demander l&rsquo;accord de</label>
            <select id="note-approbateur" className={INPUT} value={from} onChange={(e) => setChosen(e.target.value)}>
              {approvers.map((a) => <option key={a.userId} value={a.userId}>{a.name}</option>)}
              <option value="">Personne, pour information seulement</option>
            </select>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-gray-50 p-3 text-[13px] text-gray-800">
            <p className="min-w-0 flex-1 basis-48">Aucun approbateur n&rsquo;est inscrit côté client : la note sera partagée pour information, sans demande d&rsquo;accord.</p>
            <button type="button" className={`${SECONDARY_BUTTON} min-h-11`} onClick={onInvite}>Inviter une personne</button>
          </div>
        ))}
        {error && <ErrorAlert message={error} />}
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" className={`${PRIMARY_BUTTON} min-h-11 w-full gap-2 sm:w-auto`} disabled={busy || !hasObjectives || sharing.current === null || (audience === 'client' && (approvers === null || approversFailed))}><Send size={16} aria-hidden="true" /> {busy ? 'Enregistrement...' : internal ? 'Enregistrer la note' : 'Partager la note'}</button>
          {onCancel && <button type="button" className={`${SECONDARY_BUTTON} min-h-11 w-full sm:w-auto`} disabled={busy} onClick={onCancel}>Annuler</button>}
        </div>
        <p className={HINT}>{audience === 'client' ? 'La mission avance même sans réponse du client.' : audience === 'information' ? 'L’organisation contrôlée est informée. Son accord n’est pas demandé.' : 'Cette version est conservée avec la mission. Elle n’est envoyée à personne.'}</p>
      </section>
    </form>
  )
}
