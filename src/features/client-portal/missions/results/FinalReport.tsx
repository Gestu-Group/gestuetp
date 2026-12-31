import { useState } from 'react'
import { Download, FileText } from 'lucide-react'
import { supabase } from '../../../../lib/supabase'
import { conformityScore } from '../../../../lib/conformity'
import { useToast } from '../../../../hooks/useToast'
import { conclusionLabel } from '../../../missions/closure/auditConclusion'
import { humanSize } from '../../../missions/uploadValidation'
import type { ClientMissionDetail } from '../useClientMissionDetail'
import { formatDate, plural, type ClientResult } from './clientResults'
import type { DeliveredReport } from './useDeliveredReport'

const CARD = 'bg-white border border-gray-200 rounded-xl p-5'

function observationLines(results: ClientResult[]): string[] {
  const all = results.flatMap((r) => r.observations)
  const count = (kind: 'reconsider' | 'reserve', decision: 'changed' | 'kept' | null): number => all.filter((o) => o.kind === kind && o.decision === decision).length
  const changed = all.filter((o) => o.decision === 'changed').length
  const kept = count('reconsider', 'kept')
  const reserves = all.filter((o) => o.kind === 'reserve').length
  const unread = count('reconsider', null)
  return [
    changed > 0 && `${plural(changed, 'observation retenue : le résultat a été revu', 'observations retenues : les résultats ont été revus')}`,
    kept > 0 && `${plural(kept, 'demande examinée, conclusion maintenue', 'demandes examinées, conclusions maintenues')}`,
    reserves > 0 && `${plural(reserves, 'réserve reprise', 'réserves reprises')} dans le rapport`,
    unread > 0 && `${plural(unread, 'demande non examinée', 'demandes non examinées')} avant la clôture`,
  ].filter((l): l is string => typeof l === 'string')
}

interface Props { mission: ClientMissionDetail; report: DeliveredReport; results: ClientResult[] }

/** Rapport remis au client à la fin de l'audit. */
export function FinalReport({ mission, report, results }: Props): JSX.Element {
  const toast = useToast()
  const [opening, setOpening] = useState(false)
  const score = conformityScore(results.map((r) => r.level))
  const lines = observationLines(results)
  const download = async (): Promise<void> => {
    setOpening(true)
    const { data, error } = await supabase.storage.from('mission-reports').createSignedUrl(report.file_path, 120, { download: 'Rapport final.pdf' })
    setOpening(false)
    if (error) { toast.error('Le rapport ne s\'ouvre pas. Réessayez dans un instant.', error); return }
    window.location.assign(data.signedUrl)
  }

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="space-y-4">
        <section className={`${CARD} flex flex-wrap items-center gap-4`}>
          <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-forest-50 text-forest-700"><FileText size={20} /></span>
          <div className="min-w-0 flex-1 basis-48">
            <h2 className="text-[16px] font-bold text-gray-900">Rapport final</h2>
            <p className="text-[13px] text-gray-700">Remis le {formatDate(report.delivered_at)}. PDF{report.file_size ? `, ${humanSize(report.file_size)}` : ''}.</p>
          </div>
          <button type="button" disabled={opening} onClick={() => void download()} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-forest-700 px-4 text-[14px] font-semibold text-white hover:bg-forest-900 disabled:opacity-60 sm:w-auto">
            <Download size={16} aria-hidden="true" /> {opening ? 'Ouverture' : 'Télécharger'}
          </button>
        </section>
        {mission.audit_conclusion && (
          <section className={CARD}>
            <h2 className="text-[14px] font-bold text-gray-900">Conclusion de l&apos;équipe d&apos;audit</h2>
            <p className="mt-2 text-[17px] font-bold text-gray-900">{conclusionLabel(mission.audit_conclusion)}</p>
            {mission.audit_conclusion_comment && <p className="mt-1 whitespace-pre-wrap text-[14px] leading-relaxed text-gray-800 [overflow-wrap:anywhere]">{mission.audit_conclusion_comment}</p>}
          </section>
        )}
        {lines.length > 0 && (
          <section className={CARD}>
            <h2 className="text-[14px] font-bold text-gray-900">Vos observations</h2>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-[14px] text-gray-800">{lines.map((l) => <li key={l}>{l}</li>)}</ul>
          </section>
        )}
      </div>
      <div className="space-y-4">
        {score !== null && <section className={CARD}><h2 className="text-[14px] font-bold text-gray-900">Conformité</h2><p className="mt-1 text-[28px] font-bold text-gray-900">{score} %</p></section>}
        <section className={CARD}>
          <h2 className="text-[14px] font-bold text-gray-900">Et ensuite ?</h2>
          <p className="mt-1 text-[13.5px] leading-relaxed text-gray-700">Si des actions sont attendues, elles figurent dans l&apos;onglet « Plan d&apos;action » et vous êtes prévenu.</p>
        </section>
      </div>
    </div>
  )
}
