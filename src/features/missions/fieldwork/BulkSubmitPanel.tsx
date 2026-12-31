import { useEffect, useState } from 'react'
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'
import { EVIDENCE_GAP_REASONS } from '../../../lib/constants'
import { invokeEdgeFunction } from '../../../lib/invokeEdgeFunction'
import { plural } from '../../../lib/plural'
import { supabase } from '../../../lib/supabase'
import { useToast } from '../../../hooks/useToast'
import type { AssessmentEvidenceRow, EvidenceGapReason, NaReason } from '../../../types/database.types'
import { INPUT, LABEL } from '../scoping/formStyles'
import { NaReasonFields } from './evaluate/NaReasonFields'
import { showFirstError } from './showFirstError'
import type { WorkItem } from './fieldworkModel'

interface BulkResult { submitted_count: number; results: { assessment_id: string; ok: boolean; reason?: string }[] }
interface BulkSubmitPanelProps { items: WorkItem[]; onCancel: () => void; onDone: (submitted: string[]) => void }

/** Soumettre ensemble des contrôles où il n'y a rien à signaler. */
export function BulkSubmitPanel({ items, onCancel, onDone }: BulkSubmitPanelProps): JSX.Element {
  const toast = useToast()
  const ids = items.flatMap((i) => i.assessment?.id ?? [])
  const key = ids.join(',')
  const [missing, setMissing] = useState<Map<string, string[]> | null>(null)
  const [failed, setFailed] = useState(false)
  const [level, setLevel] = useState<'c' | 'na'>('c')
  const [na, setNa] = useState<{ reason: NaReason | null; details: string }>({ reason: null, details: '' })
  const [gaps, setGaps] = useState<Record<string, EvidenceGapReason | undefined>>({})
  const [refused, setRefused] = useState<Record<string, string>>({})
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const ac = new AbortController()
    void supabase.rpc('assessment_evidence', { p_assessments: key.split(',') }).abortSignal(ac.signal).then(({ data, error }) => {
      if (ac.signal.aborted) return
      if (error) console.error('BulkSubmitPanel:', error.message)
      setFailed(error !== null)
      const found = new Map<string, string[]>()
      for (const r of (data ?? []) as AssessmentEvidenceRow[]) if (r.expected && (r.document_ids ?? []).length === 0) found.set(r.assessment_id, [...(found.get(r.assessment_id) ?? []), r.name])
      setMissing(error ? null : found)
    })
    return () => ac.abort()
  }, [key])

  const submit = async (): Promise<void> => {
    setTried(true)
    if (!missing) return
    if (level === 'na' ? !na.reason || !na.details.trim() : ids.some((id) => missing.has(id) && !gaps[id])) { showFirstError(); return }
    setBusy(true)
    const res = await invokeEdgeFunction<BulkResult>('submit-assessments-bulk', {
      assessment_ids: ids, conformity_level: level, na_reason: na.reason, na_details: na.details,
      missing_evidence: Object.fromEntries(ids.filter((id) => missing.has(id)).map((id) => [id, { reason: gaps[id], details: '' }])),
    })
    setBusy(false)
    if (!res.ok) { toast.error(res.status && res.error ? res.error : 'Les contrôles n’ont pas été soumis. Réessayez dans un instant.'); return }
    const results = res.data?.results ?? []
    const done = results.filter((r) => r.ok).map((r) => r.assessment_id)
    setRefused(Object.fromEntries(results.filter((r) => !r.ok).map((r) => [r.assessment_id, r.reason ?? 'non soumis'])))
    if (done.length > 0) toast.success(done.length > 1 ? `${done.length} contrôles soumis` : 'Contrôle soumis')
    if (done.length < ids.length) toast.warn(`${plural(ids.length - done.length, 'contrôle n’a pas été soumis', 'contrôles n’ont pas été soumis')}. La raison est indiquée sous chacun.`)
    onDone(done)
  }

  return (
    <section aria-label="Soumettre plusieurs contrôles" className="min-w-0 self-start rounded-xl border border-gray-200 bg-white min-[90rem]:col-span-2">
      <div className="space-y-5 p-5 text-[13px]">
        <div className="space-y-2">
          <h2 className="text-xl font-bold text-gray-900">{plural(items.length, 'contrôle sélectionné', 'contrôles sélectionnés')}</h2>
          <p className="text-gray-800">Utilisez cette voie seulement si vous avez vérifié chaque contrôle et qu’il n’y a rien à signaler. Les contrôles à examiner en premier se soumettent un par un.</p>
        </div>
        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-gray-900">Conclusion{items.length > 1 ? ` pour les ${items.length} contrôles` : ''}</legend>
          <div className="divide-y divide-gray-200 rounded-lg border border-gray-400">
            {([['c', 'Conforme', 'Rien à signaler.'], ['na', 'Non applicable', 'Un motif commun vous sera demandé.']] as const).map(([v, label, hint]) => (
              <label key={v} className="flex min-h-14 cursor-pointer items-center gap-3 px-3.5 py-2">
                <input type="radio" name="bulk-level" className="h-5 w-5 shrink-0 accent-forest-700" checked={level === v} onChange={() => setLevel(v)} />
                <span><span className="block font-semibold text-gray-900">{label}</span><span className="text-gray-700">{hint}</span></span>
              </label>
            ))}
          </div>
        </fieldset>
        {level === 'na' && <NaReasonFields title="Pourquoi ces contrôles ne s’appliquent pas" reason={na.reason} details={na.details} showErrors={tried} onReason={(reason) => setNa({ ...na, reason })} onDetails={(details) => setNa({ ...na, details })} />}
        {failed && <p role="alert" className="text-red-700">Les preuves ne se chargent pas. Réessayez dans un instant.</p>}
        <ul className="divide-y divide-gray-200 border-y border-gray-200">
          {items.map((i) => {
            const id = i.assessment?.id ?? ''
            const names = missing?.get(id) ?? []
            return (
              <li key={i.controlId} className="space-y-2 py-3">
                <p className="font-semibold text-gray-900 [overflow-wrap:anywhere]">{i.code} {i.name}</p>
                {level === 'c' && missing && <p className="text-gray-700">{names.length === 0 ? 'Preuves complètes' : plural(names.length, 'preuve attendue manque', 'preuves attendues manquent')}</p>}
                {level === 'c' && names.length > 0 && (
                  <label className={LABEL}>{names.join(', ')} : pourquoi soumettre sans {names.length > 1 ? 'ces preuves' : 'cette preuve'} ?
                    <select value={gaps[id] ?? ''} aria-invalid={tried && !gaps[id]} onChange={(e) => setGaps({ ...gaps, [id]: EVIDENCE_GAP_REASONS.find((r) => r.value === e.target.value)?.value })} className={`${INPUT} font-normal`}>
                      <option value="">Choisir une raison</option>
                      {EVIDENCE_GAP_REASONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                    </select>
                    {tried && !gaps[id] && <span role="alert" data-field-error className="mt-1 block text-[13px] font-normal text-red-700">Choisissez une raison.</span>}
                  </label>
                )}
                {refused[id] && <p role="alert" className="text-red-700">Non soumis : {refused[id]}.</p>}
              </li>
            )
          })}
        </ul>
      </div>
      <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-3 rounded-b-xl border-t border-gray-200 bg-white px-5 py-3 lg:-bottom-6">
        <p className="text-[13px] text-gray-800">{items.length > 1 ? `Un seul message sera envoyé pour les ${items.length}.` : ''}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={onCancel}>Annuler</button>
          <button type="button" className={PRIMARY_BUTTON} disabled={busy || !missing} onClick={() => void submit()}>{busy ? 'Envoi en cours...' : items.length > 1 ? `Soumettre les ${items.length} contrôles` : 'Soumettre le contrôle'}</button>
        </div>
      </div>
    </section>
  )
}
