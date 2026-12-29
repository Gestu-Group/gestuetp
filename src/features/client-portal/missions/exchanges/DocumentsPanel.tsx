import { useState, type ReactNode } from 'react'
import { useToast } from '../../../../hooks/useToast'
import { dayLabel } from '../../../missions/evidenceStatus'
import { DeclineDialog } from './DeclineDialog'
import { DocumentRow } from './DocumentRow'
import { ExchangeEmpty, ExchangeProblem, ExchangeStale } from './ExchangeProblem'
import { FilesAssigner } from './FilesAssigner'
import { UnavailableRow } from './UnavailableRow'
import { useDeclineEvidence } from './useDeclineEvidence'
import { useSendDocuments } from './useSendDocuments'
import { uniqueFiles, type RequestedDocument } from './requestedDocuments'
import type { RequestedDocumentsApi } from './useRequestedDocuments'

interface Props {
  missionId: string
  data: RequestedDocumentsApi
  canContribute: boolean
}

function Block({ title, text, children }: { title: string; text: string; children: ReactNode }): JSX.Element {
  return (
    <section className="bg-white border border-gray-200 rounded-xl overflow-hidden">
      <div className="px-4 py-3 border-b border-gray-200">
        <h3 className="text-[15px] font-bold text-gray-900">{title}</h3>
        <p className="text-[13.5px] text-gray-600">{text}</p>
      </div>
      <ul className="divide-y divide-gray-200">{children}</ul>
    </section>
  )
}

export function DocumentsPanel({ missionId, data, canContribute }: Props): JSX.Element {
  const toast = useToast()
  const { groups: { toProvide, sent, unavailable, loose }, files, loaded, error, refetch } = data
  const { sendingTo, send, link } = useSendDocuments(missionId)
  const { declineDocument, cancelDeclaration, submitting } = useDeclineEvidence(refetch)
  const [declining, setDeclining] = useState<string | null>(null)
  const empty = toProvide.length + sent.length + unavailable.length === 0
  const busy = sendingTo !== null || submitting

  if (error && !loaded) {
    return <ExchangeProblem title="Les demandes de documents ne se chargent pas" onRetry={refetch}
      text="Vos fichiers déjà déposés sont enregistrés. Il reste peut-être des documents à fournir." />
  }
  if (!loaded) return <p role="status" className="p-8 text-center text-[13.5px] text-gray-600">Chargement des demandes de documents</p>

  const row = (doc: RequestedDocument): JSX.Element => (
    <DocumentRow key={doc.name} doc={doc} canContribute={canContribute} busy={busy} sending={sendingTo === doc.targetId}
      reusable={uniqueFiles(files).filter((f) => !doc.files.some((x) => x.file_path === f.file_path))}
      onSend={async (list) => {
        const failure = await send(list, doc.targetId)
        if (!failure) { toast.success(list.length > 1 ? `${list.length} fichiers envoyés` : `« ${list[0].name} » envoyé`); refetch() }
        return failure
      }}
      onLink={async (id) => {
        const failure = await link(id, doc.targetId)
        if (!failure) { toast.success(`Document transmis pour « ${doc.name} »`); refetch() }
        return failure
      }}
      onDecline={() => setDeclining(doc.name)} />
  )

  return (
    <div className="space-y-4">
      {error && <ExchangeStale onRetry={refetch} />}
      {empty && <ExchangeEmpty title="Aucun document demandé pour le moment" text="Vous serez prévenu dès que l'équipe d'audit aura besoin d'un document." />}
      {!empty && toProvide.length === 0 && <ExchangeEmpty title="Vous avez répondu à toutes les demandes de documents" text="L'équipe d'audit les examine. Vous serez prévenu s'il lui manque quelque chose." />}
      {toProvide.length > 0 && (
        <Block title={`À fournir (${toProvide.length})`} text={canContribute ? "Commencez par ceux que vous avez déjà. Chaque dépôt est transmis tout de suite à l'équipe d'audit." : 'Une personne Contributeur ou Approbateur peut les déposer.'}>
          {toProvide.map(row)}
        </Block>
      )}
      {canContribute && (
        <FilesAssigner requests={[...toProvide, ...sent]} busy={busy} onSend={send}
          onSent={(count) => { toast.success(count > 1 ? `${count} fichiers envoyés` : 'Fichier envoyé'); refetch() }} />
      )}
      {sent.length + loose.length > 0 && (
        <Block title={`Transmis (${sent.length + loose.length})`} text="L'équipe d'audit peut les consulter. Un fichier transmis ne peut pas être supprimé, pour garder la trace.">
          {sent.map(row)}
          {loose.map((f) => (
            <li key={f.id} className="px-4 py-4">
              <p className="text-[14.5px] font-semibold text-gray-900 break-all">{f.file_name}</p>
              <p className="text-[13px] text-gray-600">Sans demande associée, déposé le {dayLabel(f.created_at)}</p>
            </li>
          ))}
        </Block>
      )}
      {unavailable.length > 0 && (
        <Block title={`Indiqués comme indisponibles (${unavailable.length})`} text="L'équipe d'audit examine votre explication, puis accepte ou vous répond.">
          {unavailable.map((doc) => (
            <UnavailableRow key={doc.name} doc={doc} canCancel={canContribute && doc.status === 'declined_by_client'} busy={busy}
              onCancel={async () => {
                const result = await cancelDeclaration(doc.declinedIds)
                if (result.ok) toast.success(`Vous pouvez de nouveau déposer « ${doc.name} »`); else toast.error(result.error ?? 'Annulation impossible')
              }} />
          ))}
        </Block>
      )}
      {declining !== null && (
        <DeclineDialog name={declining} submitting={submitting} onClose={() => setDeclining(null)}
          onConfirm={async (reason, justification) => {
            // Relu à chaque essai : une partie des demandes a pu passer au précédent.
            const awaitedIds = toProvide.find((d) => d.name === declining)?.awaitedIds ?? []
            const result: { ok: boolean; error?: string } = awaitedIds.length === 0 ? { ok: true } : await declineDocument({ evidenceRequestIds: awaitedIds, reason, justification })
            if (!result.ok) return result.error ?? "Votre explication n'a pas pu être envoyée."
            toast.success("L'équipe d'audit est prévenue")
            setDeclining(null)
            return null
          }} />
      )}
    </div>
  )
}
