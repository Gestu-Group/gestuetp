import { useAssessmentDeclineSource } from '../useAssessmentDeclineSource'

const REASONS: Record<string, string> = { inexistant: 'le document n’existe pas', non_applicable: 'le document ne s’applique pas', confidentialite: 'le document est confidentiel' }

/** Le constat vient d'un document que le client dit ne pas pouvoir fournir. */
export function DeclineNotice({ assessmentId }: { assessmentId: string }): JSX.Element | null {
  const source = useAssessmentDeclineSource(assessmentId)
  if (!source) return null
  return (
    <div className="rounded-lg bg-gray-100 p-4 text-[13px] text-gray-900">
      <h3 className="font-bold">Un constat a été préparé pour vous</h3>
      <p className="[overflow-wrap:anywhere]">{source.declinerName ?? 'Le client'} a répondu pour « {source.evidenceName} » : {REASONS[source.reason ?? ''] ?? 'le document n’est pas disponible'}. Relisez le constat avant de soumettre.</p>
      {source.justification && <p className="mt-1 text-gray-800 [overflow-wrap:anywhere]">« {source.justification} »</p>}
    </div>
  )
}
