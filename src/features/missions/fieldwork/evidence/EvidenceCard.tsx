import { useRef, useState } from 'react'
import { SensitivityBadge } from '../../../../components/ui/SensitivityBadge'
import { useToast } from '../../../../hooks/useToast'
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog'
import type { Document } from '../../../../types/database.types'
import { TEXT_LINK } from '../../frame/frameStyles'
import { canAwait, type ControlEvidence, type EvidenceItem } from './useControlEvidence'
import { DocumentLink } from './DocumentLink'
import { requestLabel } from './requestLabel'

const ACCEPTED = '.pdf,.png,.jpg,.jpeg,.gif,.webp,.xlsx,.xls,.csv,.doc,.docx'

interface EvidenceCardProps {
  evidence: ControlEvidence
  editable: boolean
  waiting: boolean
  onOpen: (doc: Document) => void
  /** Le contrôle vient d'être mis en attente. */
  onWaiting: () => void
}

export function EvidenceCard({ evidence, editable, waiting, onOpen, onWaiting }: EvidenceCardProps): JSX.Element {
  const toast = useToast()
  const input = useRef<HTMLInputElement>(null)
  const target = useRef<EvidenceItem | undefined>(undefined)
  const [removing, setRemoving] = useState<Document | null>(null)
  const { items, missing, others, fromScoping, busy } = evidence
  const expected = items.filter((i) => i.expected)

  const pick = (item?: EvidenceItem): void => {
    target.current = item
    if (input.current) { input.current.value = ''; input.current.click() }
  }
  const wait = async (item: EvidenceItem): Promise<void> => { if (await evidence.waitForClient([item])) onWaiting() }

  return (
    <section className="space-y-3 rounded-xl border border-gray-200 bg-white p-4 text-[13px]">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-bold text-gray-900">Preuves</h3>
        {expected.length > 0 && <span className="text-gray-700">{expected.length - missing.length} sur {expected.length}</span>}
      </div>
      {evidence.loading && <p className="text-gray-700">Chargement...</p>}
      {evidence.failed && <p role="alert" className="text-red-700">Les preuves ne se chargent pas. <button type="button" className={TEXT_LINK} onClick={evidence.refetch}>Réessayer</button></p>}
      {!evidence.loading && !evidence.failed && items.length === 0 && others.length === 0 && <p className="text-gray-700">Aucune preuve n’est attendue pour ce contrôle.</p>}

      {items.map((i) => i.document_ids.length > 0
        ? i.documents.map((d) => <DocumentLink key={`${i.evidence_catalog_id}-${d.id}`} doc={d} label={i.name} onOpen={onOpen} />)
        : (
          <div key={i.evidence_catalog_id}>
            <p className="font-semibold text-gray-900">{i.name}{!i.expected && <span className="font-normal text-gray-600">, facultative</span>}</p>
            {i.expected && <p className="text-gray-700">{requestLabel(i)}</p>}
            {editable && (
              <div className="flex flex-wrap gap-x-4">
                <button type="button" className={TEXT_LINK} disabled={busy} onClick={() => pick(i)} aria-label={`Ajouter : ${i.name}`}>Ajouter</button>
                {i.expected && !waiting && canAwait(i) && <button type="button" className={TEXT_LINK} disabled={busy} onClick={() => void wait(i)}>{i.request_status === null ? 'Demander et attendre' : 'Attendre le client'}</button>}
              </div>
            )}
            {editable && i.evidence_item_id && fromScoping.map((d) => (
              <button key={d.id} type="button" className={`${TEXT_LINK} text-left`} onClick={() => void evidence.attachFromScoping(d.id, i)}>Utiliser « {d.file_name} », reçu au cadrage</button>
            ))}
          </div>
        ))}

      {others.map((d) => (
        <div key={d.id}>
          <DocumentLink doc={d} onOpen={onOpen} />
          <SensitivityBadge level={d.ai_sensitivity} counts={{ pii: d.ai_pii_count, financial: d.ai_financial_count, secret: d.ai_secret_count }} categories={d.ai_detected_categories} />
          {editable && <button type="button" className={`${TEXT_LINK} ml-6`} onClick={() => setRemoving(d)} aria-label={`Supprimer ${d.file_name}`}>Supprimer</button>}
        </div>
      ))}
      {editable && <button type="button" className={TEXT_LINK} disabled={busy} onClick={() => pick()}>{busy ? 'Envoi en cours...' : 'Ajouter un autre document'}</button>}

      <input ref={input} type="file" className="hidden" accept={ACCEPTED} tabIndex={-1} aria-hidden="true"
        onChange={() => {
          const file = input.current?.files?.[0]
          if (!file) return
          if (file.size === 0) { toast.error('Ce fichier est vide.'); return }
          void evidence.upload(file, target.current)
        }} />
      <ConfirmDialog open={removing !== null} title="Supprimer ce document ?" confirmLabel="Supprimer" variant="danger"
        message={<>« {removing?.file_name} » sera retiré de la mission. Cette action est définitive.</>}
        onClose={() => setRemoving(null)} onConfirm={() => { if (removing) void evidence.remove(removing); setRemoving(null) }} />
    </section>
  )
}
