import { useMemo, useState, type ReactNode } from 'react'
import { FilterBar } from '../../../../components/filters/FilterBar'
import { useFilters, type FilterDef } from '../../../../components/filters/useFilters'
import { CONFORMITY_LEVELS } from '../../../missions/mission-constants'
import { ResultRow } from './ResultRow'
import { inView, needsExam, plural, returnedFirst, type ClientResult, type ResultCounts, type ResultsView } from './clientResults'

interface Props {
  results: ClientResult[]
  counts: ResultCounts
  view: ResultsView
  asksDecision: boolean
  canApprove: boolean
  onView: (view: ResultsView) => void
  onOpen: (id: string) => void
  onApproveAll: () => void
}

const EMPTY: Record<ResultsView, string> = {
  'a-valider': 'Aucun résultat n\'attend votre décision.',
  contestes: 'Aucun résultat n\'est contesté.',
  valides: 'Aucun résultat n\'est encore validé.',
  tous: 'Aucun résultat.',
}

function Block({ title, text, action, children }: { title?: string; text?: string; action?: ReactNode; children: ReactNode }): JSX.Element {
  return (
    <section className="bg-white border border-gray-200 rounded-xl overflow-hidden">
      {title && (
        <div className="px-4 py-3 border-b border-gray-200 flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h3 className="text-[14px] font-bold text-gray-900">{title}</h3>
            {text && <p className="text-[13px] text-gray-600">{text}</p>}
          </div>
          {action}
        </div>
      )}
      <ul className="divide-y divide-gray-100">{children}</ul>
    </section>
  )
}

export function ResultsList({ results, counts, view, asksDecision, canApprove, onView, onOpen, onApproveAll }: Props): JSX.Element {
  const [search, setSearch] = useState('')
  const defs = useMemo<FilterDef[]>(() => [
    { key: 'level', label: 'Niveau', type: 'select', options: CONFORMITY_LEVELS.map((l) => ({ value: l.key, label: l.label })) },
    { key: 'domain', label: 'Domaine', type: 'select', options: [...new Map(results.map((r) => [r.domainId, r.domainName]))].map(([value, label]) => ({ value, label })) },
  ], [results])
  const filters = useFilters(defs)

  const q = search.trim().toLowerCase()
  const shown = results.filter((r) => inView(r, view)
    && (!filters.values.level || r.level === filters.values.level)
    && (!filters.values.domain || r.domainId === filters.values.domain)
    && (!q || `${r.code} ${r.name}`.toLowerCase().includes(q)))
  const gaps = shown.filter(needsExam).sort(returnedFirst)
  const compliant = shown.filter((r) => !needsExam(r))

  const tabs: { key: ResultsView; label: string; n: number }[] = [
    { key: 'a-valider', label: 'À valider', n: counts.toValidate },
    { key: 'contestes', label: 'Contestés', n: counts.contested },
    { key: 'valides', label: 'Validés', n: counts.validated },
    { key: 'tous', label: 'Tous', n: counts.total },
  ]
  const row = (r: ClientResult): JSX.Element =>
    <ResultRow key={r.id} result={r} asksDecision={asksDecision} onOpen={onOpen} action={canApprove && r.state === 'to_validate' ? 'Examiner' : 'Ouvrir'} />

  const approveAll = canApprove && !q && filters.activeCount === 0 && compliant.length > 1 && (
    <button type="button" onClick={onApproveAll} className="px-4 py-2 rounded-lg bg-forest-700 text-white text-[13px] font-semibold hover:bg-forest-900">
      Valider les {compliant.length} ensemble
    </button>
  )

  return (
    <div className="space-y-4">
      {asksDecision && (
        <div role="group" aria-label="Résultats à afficher" className="flex flex-wrap gap-2">
          {tabs.map((t) => (
            <button key={t.key} type="button" aria-pressed={view === t.key} onClick={() => onView(t.key)}
              className={`px-3.5 py-2 rounded-lg text-[13px] font-semibold border transition-colors ${view === t.key ? 'bg-forest-700 text-white border-forest-700' : 'bg-white text-gray-600 border-gray-300 hover:border-forest-700'}`}>
              {t.label} ({t.n})
            </button>
          ))}
        </div>
      )}
      <FilterBar defs={defs} state={filters} search={{ value: search, onChange: setSearch, placeholder: 'Rechercher un code ou un nom' }} />

      {shown.length === 0 && (
        <p className="bg-white border border-gray-200 rounded-xl p-8 text-center text-[13.5px] text-gray-600">
          {q || filters.activeCount > 0 ? 'Aucun résultat ne correspond à votre recherche.' : EMPTY[view]}
        </p>
      )}
      {view !== 'a-valider' && shown.length > 0 && <Block>{shown.map(row)}</Block>}
      {/* Les écarts passent en premier : sans ce rappel, la validation groupée reste loin en bas de page. */}
      {view === 'a-valider' && gaps.length > 0 && approveAll && (
        <div className="flex items-center justify-between gap-3 flex-wrap bg-white border border-gray-200 rounded-xl px-4 py-3">
          <p className="text-[13.5px] text-gray-700">{plural(compliant.length, 'résultat sans écart', 'résultats sans écart')}, affichés après les écarts.</p>
          {approveAll}
        </div>
      )}
      {view === 'a-valider' && gaps.length > 0 && (
        <Block title={plural(gaps.length, 'résultat à examiner', 'résultats à examiner')} text="Ouvrez chacun pour lire le constat avant de répondre.">{gaps.map(row)}</Block>
      )}
      {view === 'a-valider' && compliant.length > 0 && (
        <Block title={plural(compliant.length, 'résultat sans écart', 'résultats sans écart')}
          text="L'équipe d'audit n'a relevé aucun écart. Vous pouvez les ouvrir ou les valider ensemble."
          action={approveAll}>
          {compliant.map(row)}
        </Block>
      )}
    </div>
  )
}
