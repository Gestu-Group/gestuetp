import { useEffect, useState, type FormEvent } from 'react'
import { SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'
import { useAuth } from '../../../hooks/useAuth'
import { CARD, CARD_TITLE, TEXT_LINK } from '../frame/frameStyles'
import { AREA, LABEL } from '../scoping/formStyles'
import { useMissionReviewComments } from './useMissionReviewComments'

const at = (iso: string): string => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })

/** Échange entre le chef de mission et l'associé. Le client ne le voit pas. */
export function MessagesCard({ missionId, otherName }: { missionId: string; otherName: string | null }): JSX.Element {
  const { profile } = useAuth()
  const { comments, loading, error, postComment, deleteComment, markAllRead } = useMissionReviewComments(missionId)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (comments.length > 0) markAllRead() }, [comments.length, markAllRead])

  const send = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    if (!text.trim()) return
    setBusy(true)
    if (await postComment(text)) setText('')
    setBusy(false)
  }
  return (
    <section className={CARD}>
      <h2 className={CARD_TITLE}>Échange avec {otherName ?? 'l’équipe'}</h2>
      {error && <p role="alert" className="mt-2 text-[13px] text-red-700">{error}</p>}
      {loading && comments.length === 0 && <p className="mt-2 text-[13px] text-gray-700">Chargement...</p>}
      {comments.length > 0 && (
        <ul className="mt-3 max-h-80 space-y-3 overflow-y-auto text-[13px]">
          {comments.map((c) => (
            <li key={c.id} className="rounded-lg bg-gray-100 p-3">
              <p className="font-semibold text-gray-900">{[c.author?.first_name, c.author?.last_name].filter(Boolean).join(' ') || 'Un membre de l’équipe'} <span className="font-normal text-gray-700">le {at(c.created_at)}</span></p>
              <p className="whitespace-pre-wrap text-gray-900 [overflow-wrap:anywhere]">{c.text}</p>
              {c.author_id === profile?.id && <button type="button" className={TEXT_LINK} onClick={() => void deleteComment(c.id)}>Supprimer</button>}
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={(e) => void send(e)} className="mt-3 space-y-2">
        <label className={LABEL}>Votre message
          <textarea rows={2} maxLength={5000} value={text} onChange={(e) => setText(e.target.value)} className={`${AREA} font-normal`} />
        </label>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[13px] text-gray-700">{otherName ? `${otherName} recevra une notification.` : ''}</p>
          <button type="submit" className={`${SECONDARY_BUTTON} min-h-11`} disabled={busy || !text.trim()}>{busy ? 'Envoi...' : 'Envoyer'}</button>
        </div>
      </form>
    </section>
  )
}
