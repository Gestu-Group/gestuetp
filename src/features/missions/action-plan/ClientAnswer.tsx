import { useEffect, useState } from 'react'
import { supabase } from '../../../lib/supabase'
import type { ActionPlanCAR } from '../../reports/generateActionPlanXLSX'
import { CARD, CARD_TITLE } from '../frame/frameStyles'
import { longDate } from '../frame/missionDates'
import { isAfterDeadline } from './actionState'
import { ProofFiles } from './ProofFiles'
import type { ActionEventsState } from './useActionEvents'

/** Nom du responsable choisi par le client ; sans lui, la réponse reste lisible. */
function useResponsible(contactId: string | null, clientId: string | null): string | null {
  const [name, setName] = useState<string | null>(null)
  useEffect(() => {
    setName(null)
    if (!contactId || !clientId) return
    const ac = new AbortController()
    void supabase.from('client_portal_contacts').select('contact_name, email').eq('id', contactId).eq('client_org_id', clientId)
      .abortSignal(ac.signal).maybeSingle<{ contact_name: string | null; email: string }>().then(({ data, error }) => {
        if (ac.signal.aborted) return
        if (error) console.error('useResponsible:', error.message)
        setName(data ? data.contact_name ?? data.email : null)
      })
    return () => ac.abort()
  }, [contactId, clientId])
  return name
}

/** Dernier envoi du client : sa preuve à vérifier, sinon sa réponse. */
export function ClientAnswer({ car, history, clientId }: { car: ActionPlanCAR; history: ActionEventsState; clientId: string | null }): JSX.Element {
  const responsible = useResponsible(car.client_responsible_id, clientId)
  const proof = car.status === 'proof_submitted' ? [...history.events].reverse().find((e) => e.kind === 'proof_submitted') : undefined
  const answer = [...history.events].reverse().find((e) => e.kind === 'responded')
  const later = isAfterDeadline(car) && car.deadline ? `, au lieu du ${longDate(car.deadline)}` : ''
  const rows = [
    { label: 'Ce qui sera fait', text: car.client_action }, { label: 'Pourquoi cet écart existe', text: car.client_root_cause }, { label: 'Responsable', text: responsible },
    { label: 'Date proposée', text: car.client_target_date && `${longDate(car.client_target_date)}${later}` }, { label: 'Motif du report', text: car.client_delay_reason },
  ].filter((r) => r.text)
  return (
    <>
      {car.status === 'proof_submitted' && (
        <section className={`${CARD} text-[13px] text-gray-800`}>
          <h3 className={CARD_TITLE}>Preuve envoyée par le client</h3>
          {history.loading && <p role="status">Chargement de la preuve</p>}
          {history.error && <p role="alert" className="text-red-700">La preuve ne s&rsquo;affiche pas. <button type="button" className="min-h-6 font-semibold underline" onClick={history.retry}>Réessayer</button></p>}
          {proof && <><p>{longDate(proof.created_at)}{proof.author_name ? `, ${proof.author_name}` : ''}</p>{proof.body && <p className="mt-2 whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{proof.body}</p>}<ProofFiles files={proof.proofs} /></>}
        </section>
      )}
      <section className={`${CARD} text-[13px] text-gray-800`}>
        <h3 className={CARD_TITLE}>Réponse du client</h3>
        {rows.length === 0 ? <p className="mt-1">Il n&rsquo;a pas encore répondu.</p> : (
          <>
            {answer && <p>{longDate(answer.created_at)}{answer.author_name ? `, ${answer.author_name}` : ''}</p>}
            <dl className="mt-2 space-y-3">{rows.map((r) => <div key={r.label}><dt className="font-semibold text-gray-900">{r.label}</dt><dd className="whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{r.text}</dd></div>)}</dl>
          </>
        )}
      </section>
    </>
  )
}
