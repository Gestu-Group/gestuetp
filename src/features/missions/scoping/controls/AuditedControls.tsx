import { useState } from 'react'
import { ChevronDown, Search } from 'lucide-react'
import { SECONDARY_BUTTON } from '../../../../components/ui/buttonStyles'
import type { DomainWithControls } from '../../../frameworks/useFrameworkDetail'
import { CARD, CARD_TITLE, TEXT_LINK } from '../../frame/frameStyles'
import { ROW_BUTTON, TAG } from '../formStyles'
import { matches } from './controlIndex'

interface AuditedControlsProps {
  domains: DomainWithControls[]
  excluded: Set<string>
  suggested: Set<string>
  canEdit: boolean
  onExclude: (control: { id: string; code: string; name: string }) => void
}

const FIRST = 10

export function AuditedControls({ domains, excluded, suggested, canEdit, onExclude }: AuditedControlsProps): JSX.Element {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const [all, setAll] = useState(false)
  const searching = query.trim() !== ''
  const rows = domains.map((d) => {
    const included = d.controls.filter((c) => !excluded.has(c.id))
    return { id: d.id, name: d.name, total: d.controls.length, included, shown: searching ? included.filter((c) => matches(c, query)) : included }
  })
  const total = rows.reduce((n, d) => n + d.included.length, 0)
  const visible = searching ? rows.filter((d) => d.shown.length > 0) : rows

  return (
    <section className={CARD}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className={CARD_TITLE}>Contrôles audités</h2>
        <span className="shrink-0 text-[13px] text-gray-700">{total} inclus</span>
      </div>
      <div className="relative mt-3">
        <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-600" />
        <input type="text" aria-label="Chercher un contrôle" placeholder="Chercher un contrôle" value={query} onChange={(e) => setQuery(e.target.value)} className="min-h-11 w-full rounded-lg border border-gray-400 pl-9 pr-3 text-sm" />
      </div>
      {visible.length === 0 && <p className="mt-4 text-[13px] text-gray-700">Aucun contrôle audité ne correspond à « {query} ».</p>}
      <div className="mt-2 divide-y divide-gray-200">
        {visible.map((d) => {
          const expanded = searching || open === d.id
          const shown = all || searching ? d.shown : d.shown.slice(0, FIRST)
          return (
            <div key={d.id}>
              <button type="button" aria-expanded={expanded} disabled={searching} onClick={() => { setOpen(expanded ? null : d.id); setAll(false) }} className="flex min-h-11 w-full items-center gap-3 py-2 text-left text-[13px]">
                <span className="min-w-0 flex-1 font-semibold text-gray-900">{d.name}</span>
                <span className="shrink-0 text-gray-700">{d.included.length} inclus sur {d.total}</span>
                <ChevronDown size={16} aria-hidden="true" className={`shrink-0 text-gray-600 ${expanded ? 'rotate-180' : ''}`} />
              </button>
              {expanded && (
                <ul className="divide-y divide-gray-100 pb-2">
                  {shown.map((c) => (
                    <li key={c.id} className="flex items-center gap-3 py-2">
                      <div className="min-w-0 flex-1 text-[13px]">
                        <p className="font-medium text-gray-900">{c.name} {suggested.has(c.id) && <span className={`${TAG} bg-gold-200 text-gray-900`}>Exclusion suggérée</span>}</p>
                        <p className="text-gray-600">{c.code}</p>
                      </div>
                      {canEdit && <button type="button" className={`${SECONDARY_BUTTON} ${ROW_BUTTON}`} aria-label={`Exclure ${c.name}`} onClick={() => onExclude(c)}>Exclure</button>}
                    </li>
                  ))}
                  {shown.length < d.shown.length && <li className="py-2"><button type="button" className={TEXT_LINK} onClick={() => setAll(true)}>Afficher les {d.shown.length - shown.length} autres</button></li>}
                </ul>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}
