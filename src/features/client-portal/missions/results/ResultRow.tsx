import { ChevronRight } from 'lucide-react'
import { ConformityLevelBadge } from './ConformityLevelBadge'
import { formatDate, isReturned, type ClientResult } from './clientResults'

function note(r: ClientResult, asksDecision: boolean): string | null {
  const last = r.contests.at(-1)
  if (r.state === 'examining' && last) return `Contesté le ${formatDate(last.contested_at)}. En cours d'examen par l'équipe d'audit.`
  if (r.state === 'reviewing' && last) return `Contesté le ${formatDate(last.contested_at)}. Correction en relecture par l'équipe d'audit.`
  if (r.state === 'validated' && asksDecision) return r.reserve ? 'Validé avec réserve' : 'Validé'
  return null
}

interface Props {
  result: ClientResult
  /** « Examiner » si une décision est attendue de cette personne, sinon « Ouvrir ». */
  action: 'Examiner' | 'Ouvrir'
  asksDecision: boolean
  onOpen: (id: string) => void
}

export function ResultRow({ result, action, asksDecision, onOpen }: Props): JSX.Element {
  const text = note(result, asksDecision)
  return (
    <li>
      <button type="button" onClick={() => onOpen(result.id)} aria-label={`${action} ${result.code}, ${result.name}`}
        className="w-full text-left px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-x-4 gap-y-1.5 hover:bg-forest-50/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-forest-700">
        <span className="flex-1 min-w-0">
          <span className="flex items-center gap-2 flex-wrap">
            <span className="font-mono text-[12px] font-semibold text-forest-700">{result.code}</span>
            {isReturned(result) && <span className="text-[12px] font-semibold text-forest-900 bg-forest-100 rounded-full px-2 py-0.5">Réponse reçue</span>}
          </span>
          <span className="block text-[13.5px] font-medium text-gray-900 break-words">{result.name}</span>
          {text && <span className="block text-[12.5px] text-gray-600">{text}</span>}
        </span>
        <span className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
          <ConformityLevelBadge level={result.level} />
          <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-forest-700">{action} <ChevronRight size={14} aria-hidden="true" /></span>
        </span>
      </button>
    </li>
  )
}
