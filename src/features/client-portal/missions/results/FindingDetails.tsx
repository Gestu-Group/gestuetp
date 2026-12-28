import { formatDate, type ClientFinding } from './clientResults'

const CLASSIFICATION: Record<ClientFinding['classification'], { label: string; className: string }> = {
  major_nc: { label: 'Écart majeur', className: 'bg-red-50 text-[#A93226]' },
  minor_nc: { label: 'Écart mineur', className: 'bg-gold-50 text-[#7A5C10]' },
  observation: { label: 'Observation', className: 'bg-gray-100 text-gray-700' },
  strength: { label: 'Point fort', className: 'bg-forest-50 text-forest-700' },
}

/** Un constat de l'équipe d'audit : ce qui est relevé, le risque, ce qui est recommandé. */
export function FindingDetails({ finding }: { finding: ClientFinding }): JSX.Element {
  const kind = CLASSIFICATION[finding.classification]
  const parts = [
    { label: 'Constat', text: finding.description },
    { label: 'Risque', text: finding.risk },
    { label: 'Recommandation', text: finding.recommendation },
    { label: 'Échéance proposée', text: finding.proposed_deadline && formatDate(finding.proposed_deadline) },
  ].filter((p) => p.text)
  return (
    <article className="border border-gray-200 rounded-xl p-4">
      <span className={`inline-block text-[12px] font-semibold rounded-full px-2.5 py-0.5 ${kind.className}`}>{kind.label}</span>
      <dl className="mt-3 space-y-3">
        {parts.map((p) => (
          <div key={p.label}>
            <dt className="text-[12.5px] font-semibold text-gray-600">{p.label}</dt>
            <dd className="text-[14px] text-gray-900 leading-relaxed whitespace-pre-wrap break-words">{p.text}</dd>
          </div>
        ))}
      </dl>
    </article>
  )
}
